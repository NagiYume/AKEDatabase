const { sin, PI } = Math
const clamp = n => Math.max(0, Math.min(1, n))

function smooth(n) {
    const x = clamp(n)
    return x * x * (3 - 2 * x)
}

function pulse(time, start, duration) {
    return sin(PI * clamp((time - start) / duration)) ** 2
}

function blink(t) {
    if (t < 0 || t >= .204) return 0
    return t < .023 ? 1 : t < .046 ? 2 : t < .116 ? 3 : t < .155 ? 2 : 1
}

function flick(t) {
    if (t < 0 || t >= .54) return 0
    return 8.1 * sin(t * 28) * Math.exp(-t * 6.6) + 3 * pulse(t, .235, .16)
}

function idle(t) {
    const breath = t * PI * 2 / 3
    const breathe = sin(breath)
    const flow = sin(t * PI / 2)
    const look = pulse(t, .07, 1.93) - .85 * pulse(t, 4.86, 1.64) + .56 * pulse(t, 8.15, .94)
    let left = 0, right = 0
    for (const start of [.4, 3.38, 6.25, 8.49, 11.04]) {
        left += flick(t - start)
        right += flick(t - start - .122)
    }
    return {
        x: 5.2 * look, y: -2.15 * breathe - .74 * flow,
        angle: flow * .27 + look * 3, squeeze: -.005 * breathe,
        look, turn: 1.44 * look + .44 * flow, lift: -.78 * breathe - .27 * look, nod: .34 * flow,
        blink: blink(t - 1.33) || blink(t - 5.58) || blink(t - 5.91) || blink(t - 8.65) || blink(t - 11.5),
        earL: -left - .88 * breathe, earR: right + .7 * breathe,
        left: 1.5 * sin(breath - .5) - .26 * left, right: -1.88 * sin(breath - .79) + .31 * right,
        staff: .34 * sin(breath - .44), hand: -.44 * breathe
    }
}

function retreat(pose, t, side) {
    // Tuck down behind Data, peek from one side and hesitate before standing up.
    const duck = smooth((t - .09) / .32)
    const peer = smooth((t - .77) / .43)
    const up = smooth((t - 1.45) / .49)
    const sway = pulse(t, .12, .35) - pulse(t, .84, .33) + .45 * pulse(t, 1.52, .34)
    pose.y += 133 * duck - 109 * peer - 24 * up - 3.3 * pulse(t, 1.82, .42)
    pose.x += side * 12 * (duck - up)
    pose.angle += side * (peer - up) * 4.3
    pose.turn += side * (peer - up) * 1.2
    pose.blink = blink(t - .045) || blink(t - 1.29)
    pose.earL -= flick(t - 1.06) + (duck - up) * 4.6
    pose.earR += flick(t - 1.17) + (duck - up) * 3.5
    pose.left -= sway * 3.7
    pose.right += sway * 3.7
}

function react(pose, action, age) {
    if (action.name === 'blink') {
        pose.blink = blink(age) || blink(age - .34)
    } else if (action.name === 'ears') {
        pose.earL -= flick(age) + .8 * flick(age - .45)
        pose.earR += flick(age - .114) + .85 * flick(age - .58)
    } else if (age < .9) {
        const nod = sin(age * PI / .45) ** 2
        const wiggle = sin(age * PI / .225)
        pose.image = action.frames[Math.floor(age / .15) % 3]
        pose.happy = action.name === 'happy'
        pose.x += 2.2 * wiggle
        pose.y -= nod * 7 + pulse(age, 0, .9) * 3
        pose.angle += wiggle * 2
        pose.squeeze -= .009 * nod
    }
}

export function createMotion() {
    let x = 0, y = 0, weight = 0, lag = 0
    let near = false, latched = false, dwell = 0
    let arrival = -10, hiding = -10, side = 1
    return (time, dt, point, action) => {
        const pose = idle(time % 12)
        const dx = point?.x ?? 9, dy = point?.y ?? 9
        const distance = Math.hypot(dx, dy)
        const close = distance < (near ? 3.8 : 3.2)
        if (close && !near && time - arrival > 1.4) arrival = time
        near = close
        if (distance > 1.4) latched = false
        const busy = action && time - action.start < 1.14
        if (!point?.over || busy || latched || time - hiding < 2.25) {
            dwell = 0
        } else {
            dwell += dt
            if (dwell >= (point.touch ? .58 : 2.15)) {
                side = dx > 0 ? -1 : 1
                hiding = time
                latched = true
            }
        }

        // Blend away the idle glance. The eyes lead the head and the hair follows.
        const shy = time - hiding < 2.25
        const strength = near && !busy && !shy ? 1 - smooth((distance - 1.55) / 2.25) : 0
        const follow = 1 - Math.exp(-dt * 7.8)
        const aimX = strength * Math.tanh(dx * 1.65)
        const aimY = strength * Math.tanh((dy - .24) * 1.6)
        weight += (strength - weight) * follow
        x += (aimX - x) * follow
        y += (aimY - y) * follow
        lag += (x - lag) * (1 - Math.exp(-dt * 4.4))
        if (!near && weight < .001 && Math.abs(lag) < .001) x = y = lag = weight = 0
        const glance = pose.look * weight
        pose.angle += x * 3.35 + (x - lag) * 1.2 - 3 * glance
        pose.x += x * 2.2 - 5.2 * glance
        pose.y += y * 2.2 - weight * 1.8
        pose.turn += 1.5 * x - 1.44 * glance
        pose.nod += .56 * x
        pose.lift += .85 * y + .27 * glance
        pose.eyeX = (aimX + x) * .73
        pose.eyeY = (aimY + y) * .43
        pose.left += 2.4 * (x - lag)
        pose.right += 2.9 * (x - lag)
        const age = time - arrival
        if (shy) retreat(pose, time - hiding, side)
        else if (busy) react(pose, action, time - action.start)
        else if (age < .84) {
            pose.earL -= 1.05 * flick(age) + 1.6 * pulse(age, 0, .56)
            pose.earR += .93 * flick(age - .105) + 1.3 * pulse(age, .08, .55)
        }
        pose.shy = shy
        pose.active = shy || busy || age < .84 || Math.abs(x - lag) > .01
            || Math.abs(strength - weight) > .025 || Math.abs(aimY - y) > .02
        return pose
    }
}
