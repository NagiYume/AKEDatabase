const { sin, PI } = Math
const clamp = n => Math.max(0, Math.min(1, n))

export function smooth(n) {
    const x = clamp(n)
    return x * x * (3 - 2 * x)
}

export function pulse(time, start, duration) {
    return sin(PI * clamp((time - start) / duration)) ** 2
}

function blink(t) {
    if (t < 0 || t >= .204) return 0
    return t < .023 ? 1 : t < .046 ? 2 : t < .116 ? 3 : t < .155 ? 2 : 1
}

// A small intake of breath on either side of the open mouth.
export function surprise(age) {
    if (age < 0 || age >= .5) return
    return age < .08 || age >= .36 ? 'small' : 'open'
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

function flightPose(t, focus, headX, headY, eyeX, eyeY) {
    const q = PI * t / 6, breath = sin(4 * q + .4), float = sin(3 * q), tilt = sin(3 * q - .9)
    const liftFar = pulse(t, 1.64, 1.14) + .78 * pulse(t, 7.96, 1.15)
    const answer = pulse(t, 2.52, 1.22) + .78 * pulse(t, 8.88, 1.25)
    const glance = (1 - focus) * (pulse(t, .48, 2.5) - .74 * pulse(t, 4.38, 2.15)
        + .79 * pulse(t, 7.3, 2.3) - .45 * pulse(t, 10.14, 1.68))
    const look = glance - headX
    const tw = flick(t - .71) + flick(t - 3.82) + flick(t - 4.17) + flick(t - 8.67) + flick(t - 10.82)
    const twR = flick(t - .86) + flick(t - 4) + flick(t - 4.3) + flick(t - 8.8) + flick(t - 10.95)
    return {
        time: t, x: 3.6 * sin(2 * q), y: 9.1 * float + 1.3 * sin(6 * q - .11), pitch: 3.6 + 1.75 * tilt + .66 * sin(2 * q),
        liftFar,
        leftKnee: liftFar, rightKnee: answer,
        leftReach: .445 + .16 * sin(6 * q + .16) + .365 * liftFar - .145 * answer,
        rightReach: .14 - .15 * sin(6 * q - .22) + .49 * answer - .04 * liftFar,
        back: -.82 + 1.52 * sin(3 * q + .34) - look * 1.48, breath, hem: 3.1 * sin(3 * q - .81) - 1.4 * breath,
        tail: 4 + 2.4 * sin(4 * q - .26) + 1.2 * tilt, tip: 4.6 + 4.4 * sin(4 * q - 1.36) + 1.15 * sin(8 * q - 1.13),
        head: -3.2 + 1.42 * sin(3 * q - .14) - 3.1 * look + .63 * breath + 2.7 * headX,
        nod: 4 * headY,
        look, blink: blink(t - 1.17) || blink(t - 3.73) || blink(t - 4.06) || blink(t - 6.72) || blink(t - 9.47) || blink(t - 11.26),
        eyeX: -1.45 * glance + 2.4 * eyeX, eyeY: .75 * glance + 1.5 * eyeY,
        earL: -tw - 1.32 * breath, earR: twR + .96 * breath,
        left: 2.7 + 2.68 * sin(3 * q - 1.02) + 1.22 * sin(6 * q - .19) - tw * .34 + 2.16 * look,
        right: -3.72 * sin(3 * q - 1.25) - 1.02 * sin(6 * q - .48) + twR * .31 + 1.73 * look
    }
}

// Keep the filters in screen space across a turn. Mirror only the pose.
export function createFlightMotion() {
    let focus = 0, eyeX = 0, eyeY = 0, headX = 0, headY = 0
    let bank = 0, rise = 0, sway = 0, bob = 0
    return (t, dt, vx, vy, direction, pointer) => {
        const speed = Math.hypot(vx, vy)
        const travel = smooth(speed / 260)
        const attention = pointer.weight * (1 - travel)
        const along = travel / Math.max(1, speed)
        let aimX = vx * along, aimY = vy * along
        if (attention) {
            aimX += attention * Math.tanh(pointer.x / 92)
            aimY += attention * Math.tanh(pointer.y / 92)
        }
        const eyes = 1 - Math.exp(-dt * 28), head = 1 - Math.exp(-dt * 7)
        focus += (attention + travel - focus) * eyes
        eyeX += (aimX - eyeX) * eyes
        eyeY += (aimY - eyeY) * eyes
        headX += (eyeX - headX) * head
        headY += (eyeY - headY) * head
        const pose = flightPose(t, focus, headX * direction, headY, eyeX * direction, eyeY)

        // The body leads the loose parts. The difference reverses on braking,
        // so the boots swing past the knees as the torso settles.
        const limit = Math.max(850, speed)
        const follow = 1 - Math.exp(-dt * 21)
        bank += (vx / limit - bank) * follow
        rise += (vy / limit - rise) * follow
        sway += (bank - sway) * head
        bob += (rise - bob) * head
        const lean = bank * direction, lag = sway * direction
        const brake = lag - lean, lift = bob - rise
        pose.tilt = 6 * lean + 3 * brake
        pose.head += 6 * brake
        pose.back += 3 * brake
        pose.nod += 5 * lift
        pose.swing = Math.max(-16, Math.min(16, 3 * lean - 27 * brake))
        pose.leftReach += .35 * lift
        pose.rightReach += .26 * lift
        pose.left += 5 * lag + 3.2 * bob
        pose.right += 4.7 * lag - 3.2 * bob
        pose.tail += 5 * lag - 3 * lean + 3 * bob
        pose.tip += 10 * lag - 6 * lean + 5 * bob
        pose.hem += 5 * lift

        const wind = smooth((Math.hypot(bank, rise) - .58) / .34)
        if (wind) {
            pose.earL += (5 - pose.earL) * wind
            pose.earR += (8 - pose.earR) * wind
            pose.blink = Math.max(pose.blink, Math.round(wind * 3))
        }
        return pose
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
    if (t > 1.63 && t < 2.09) pose.mouth = 'small'
    pose.earL -= flick(t - 1.06) + (duck - up) * 4.6
    pose.earR += flick(t - 1.17) + (duck - up) * 3.5
    pose.left -= sway * 3.7
    pose.right += sway * 3.7
}

function squint(pose, age) {
    // Tip toward the closing eye. The smile follows the lid and lingers as it opens.
    const t = age * 1.18
    const tilt = smooth(t / .24) * (1 - smooth((t - .43) / .4))
    pose.blink = 0
    pose.squint = Math.round(3 * smooth((t - .045) / .12) * (1 - smooth((t - .53) / .14)))
    if (t >= .12 && t < .72) pose.mouth = 'smile'
    pose.turn -= 6 * tilt
    pose.y -= 4 * pulse(t, .025, .5)
    pose.earL -= flick(t - .04)
    pose.earR += .65 * flick(t - .18)
}

function react(pose, action, age) {
    if (action.name === 'ears') {
        pose.earL -= flick(age) + .8 * flick(age - .45)
        pose.earR += flick(age - .114) + .85 * flick(age - .58)
    } else if (action.name === 'squint') {
        squint(pose, age)
    } else if (action.frames && age < .9) {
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
            if (dwell >= 2.15) {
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
            if (age > .08 && age < .5) pose.mouth = 'small'
            pose.earL -= 1.05 * flick(age) + 1.6 * pulse(age, 0, .56)
            pose.earR += .93 * flick(age - .105) + 1.3 * pulse(age, .08, .55)
        }
        pose.shy = shy
        pose.active = shy || busy || age < .84 || Math.abs(x - lag) > .01
            || Math.abs(strength - weight) > .025 || Math.abs(aimY - y) > .02
        return pose
    }
}
