import { clamp, mix, ramp } from './math.mjs'
import { depthMotion, turnGlove, headSurface, torsoSurface } from './perspective.mjs'
import { paintEye, paintFlight, flightPose, flightCamera } from './flight.mjs'
export { flightPose, flightCamera }

// The seated and airborne poses share the same mesh, hands and drag targets.
const rad = Math.PI / 180
const { sin, cos, atan2, min, max } = Math
const identity = (x, y) => [x, y]

// Child joint coordinates before projection. x reflects for the character's right arm.
function joint(parent, x, y, angle = 0, sx = 1, sy = 1) {
    const c = cos(angle), s = sin(angle)
    return (u, v) => parent(x + u * sx * c - v * sy * s, y + u * sx * s + v * sy * c)
}

function track(keys, time) {
    const i = keys.findIndex(row => row[0] >= time)
    if (i < 0) return keys.at(-1).slice(1)
    if (!i) return keys[0].slice(1)
    const a = keys[i - 1], b = keys[i]
    const k = ramp(time, a[0], b[0])
    return b.slice(1).map((end, j) => mix(a[j + 1], end, k))
}

const look = [
    [0, 0, .06], [.86, -.83, -.2], [1.46, -.87, -.31], [2.18, .75, .12],
    [2.81, .72, -.32], [3.48, .24, -.26], [4.55, .12, -.07],
    [5.34, -.31, .6], [6.12, -.28, .47], [6.9, .48, .12], [7.6, 0, .06]
]
export const duration = look.at(-1)[0]
// Arm rows: time, upper arm, forearm, wrist, open fingers. Rotation is local.
const wave = [
    [0, 30, 22, 15, .48], [.14, 22, 12, 5, .26], [.41, 70, 78, 30, 1],
    [.6, 63, 64, 5, .77], [.81, 72, 85, 31, 1], [1, 62, 65, 9, .77],
    [1.23, 47, 52, 20, .64], [1.53, 26, 18, 10, .38], [1.74, 30, 22, 15, .48]
]

// Between contacts the arm moves freely. Time, upper arm, local elbow angle,
// wrist, hand shape, and how far the palm is released from its support.
const rightArm = [
    [0,    26, -64,  12, .42, 0],
    [.92,  30, -72,  17, .36, 0],
    [1.34, 34, -84,  21, .27, .53],
    [1.66, 42, -79,  26, .36, 1],
    [2.07, 42, -24, -17, .55, 1],
    [2.28, 33, -12, -23, .59, 1],
    [2.68, 30, -71,  12, .35, .72],
    [2.97, 24, -62,  17, .46, 0],
    [4.44, 24, -62,  17, .46, 0],
    [4.86, 29, -75,  12, .32, .19],
    [5.12, 40, -72,  19, .27, 1],
    [5.38, 48, -15, -12, .39, 1],
    [5.63, 56,  53, -24, .57, 1],
    [5.87, 61,  78,   4, .48, 1],
    [6.06, 62,  73,   8, .39, 1],
    [6.29, 57,  51, -14, .32, 1],
    [6.49, 49,  20, -26, .53, 1],
    [6.83, 31, -52,  -6, .32, 1],
    [7.14, 25, -68,  14, .39, .22],
    [7.32, 26, -64,  12, .42, 0],
    [7.6,  26, -64,  12, .42, 0]
]

// Hand keys run from a loose fist to a full wave. The final key is a pointing
// hand for inspection. Each finger has its own lateral reach, length and curl.
// Palm width, thumb angle and reach, then little, ring, middle and index.
const gloveKeys = [
    [0,    1, -38, .97,  1, .31, -1,   1, .32, -1,  0, .31, 0,   -1, .36,  1],
    [.27, .9,  12, .86,  2, .48, -2,   3, .53, -1,  3, .63, 0,    5, .74,  1],
    [.47, .97, 23, .96,  0, .84, -2,   1, .92, -1,  1, .97, 0,    3, .94,  1],
    [.67, .52, 34, .89,  0, .73,  2,  -3, .85,  2, -2, .93, 3,    0, .98,  3],
    [1,    1,  52,   1, -10, .98,-1,  -5, .99,  0,  2,   1, 0,    9, .99,  1],
    [2, .955,  12, .78,  1, .32, -1,   1, .37, -1,  2, .44, 0,    1,   1,  1]
]
export const handKeys = { fist: 0, hold: .27, hang: .47, edge: .67, open: 1, point: 2 }
const digits = [
    ['little', -15, 29, 26], ['ring', -5, 32, 33],
    ['middle', 5, 33, 38], ['index', 15, 31, 35]
]

export function createMotion() {
    const springs = new Map()
    const targets = [{}, {}]
    // Semi-implicit integration with bounded substeps keeps even a fast drag stable.
    function follow(name, target, rate, damping, dt) {
        let state = springs.get(name)
        if (!state) {
            state = { value: target, velocity: 0 }
            springs.set(name, state)
        }
        const n = max(1, Math.ceil(dt * 150))
        const step = dt / n
        for (let i = 0; i < n; i++) {
            state.velocity += ((target - state.value) * rate * rate - 2 * rate * damping * state.velocity) * step
            state.value += state.velocity * step
        }
        return state.value
    }
    return (time, dt, input = {}) => {
        const t = time % duration
        // Hold scripted gestures at rest without stopping gaze, breathing,
        // blinking or the springs that respond to pointer movement.
        const actionTime = input.actionTime ?? t
        const [gx, gy] = input.gaze || track(look, t)
        const x = follow('head-x', gx, 12, .81, dt)
        const y = follow('head-y', gy, 12, .81, dt)
        const chest = follow('chest', x, 8, .8, dt)
        const w = actionTime - 2.99
        const lift = ramp(w, 0, .36) * (1 - ramp(w, 1.03, 1.68))
        const phase = t * Math.PI * 4 / duration
        // The free left wrist follows the forearm, then the fingers unfurl.
        const [arm, elbow] = track(wave, w)
        const [, , wrist, open] = track(wave, w - .055)
        const upper = arm + 8 * sin(phase) * (1 - lift)
        const bend = elbow + 16 * sin(phase - .42) * (1 - lift)
        const rotation = upper + bend
        const offset = clamp(follow('cuff', rotation, 16, .58, dt) - rotation, -35, 35)
        const left = {
            upper, bend, open, offset,
            wrist: follow('hand', wrist, 29, .58, dt) + offset * .22,
            fingers: [13, 16, 20, 24].map((rate, i) =>
                clamp(follow('finger' + i, open, rate, .68, dt)))
        }
        for (const [i, side] of [-1, 1].entries()) {
            const active = input.pull?.kind === 'wrist' && input.pull.side === side
            const target = targets[i]
            if (active) {
                if (!target.active) {
                    // Each grab begins at this hand's displayed position.
                    springs.delete('wrist-x' + side)
                    springs.delete('wrist-y' + side)
                    springs.delete('drape' + side)
                }
                target.dx = input.flight ? input.pull.x : clamp(input.pull.x, -490, 490)
                target.dy = input.flight ? input.pull.y : clamp(input.pull.y, -570, 140)
            }
            target.active = active
            target.weight = follow('reach' + side, active ? 1 : 0, active ? 32 : 15, 1, dt)
            if (target.dx === undefined) continue
            target.x = follow('wrist-x' + side, target.dx, 42, 1, dt)
            target.y = follow('wrist-y' + side, target.dy, 42, 1, dt)
            target.lag = clamp((follow('drape' + side, target.y, 13, .62, dt) - target.y) * .17, -18, 18)
        }
        const right = balance(actionTime, dt, chest, x - chest, phase)
        const space = depthMotion(actionTime, x, y, lift, right, targets, (name, value, speed, damping) =>
            follow(name, value, speed, damping, dt))
        const roots = follow('roots', x, 9.5, .52, dt)
        const mid = follow('locks', roots, 8, .54, dt)
        const tips = follow('ends', mid, 6.4, .55, dt)
        const pulling = input.pull && input.pull.kind === 'hair' ? input.pull : null
        const hair = [-1, 1].map(side => {
            const drag = axes => follow('hair' + side + axes, pulling?.side === side ? pulling[axes] : 0, 15, .53, dt)
            return [drag('x'), drag('y')]
        })
        const lids = lift > .1 ? 1 : min(...[1.57, 4.73, 6.14].map(b => ramp(Math.abs(t - b), .01, .105)))
        return { phase, gx, gy, x, chest, lift, lids, mid, tips, hair, targets, left, right, space,
            wink: ramp(Math.abs(w - .81), .09, .17), winkProgress: (w - .68) / .26,
            smile: ramp(w, .05, .33) * (1 - ramp(w, 1.09, 1.53)),
            cloth: follow('fabric', lift, 10, .53, dt) - lift,
            hem: follow('coat', chest, 6, .49, dt) - chest }
    }

    function balance(t, dt, chest, turn, phase) {
        const [arm, elbow, wrist, shape, free] = track(rightArm, t)
        const lag = (name, value, rate, damping = .8) => follow(name, value, rate, damping, dt)
        const held = targets[0].weight
        const support = ramp(t, 2.74, 3.38) * (1 - ramp(t, 4.02, 4.66)) * (1 - held)
        const brush = ramp(t, 5.17, 5.85) * (1 - ramp(t, 6.08, 6.76)) * (1 - held)
        const pull = held ? clamp((-targets[0].x - 125) / 250, -.7, 1) * held : 0
        const lift = held ? ramp(-targets[0].y, 115, 370) * held : 0
        const sway = lag('balance', .58 * support - .47 * brush + .53 * pull, 12)
        const shoulder = lag('clavicle', 13 * brush + 12 * lift - 6 * support + 7 * turn, 17)
        const upper = lag('upper', arm + turn * 13 + 4 * chest, 23)
        const bend = lag('elbow', elbow - turn * 9, 19, .74)
        const roll = lag('wrist', wrist + 5 * turn, 17, .72)
        const release = clamp(lag('release', free, 24, .93) + .32 * ramp(Math.abs(turn), .32, .85) * (1 - support))
        const relaxed = shape + .022 * sin(phase * 2)
        // Roll to the little-finger edge on the way down, then spread the
        // fingertips in sequence after the heel of the palm takes the load.
        const landing = ramp(t, 2.56, 2.91) * (1 - ramp(t, 2.91, 3.19))
            + ramp(t, 6.76, 7.21) * (1 - ramp(t, 7.21, 7.49))
        const bank = lag('forearm-turn', .58 * release - .95 * brush + .6 * landing, 15, .74)
        const fingers = [13, 15, 18, 21].map((speed, j) => {
            const curl = (j - 1.5) * (.016 + .035 * brush)
            return clamp(lag('knuckle' + j, relaxed + curl - (.105 - .018 * j) * landing, speed, .73))
        })
        const cloth = lag('right-sleeve', upper + bend, 14, .64) - (upper + bend)
        const flick = ramp(t, 5.82, 6.08) * (1 - ramp(t, 6.08, 6.34))
        return { support, sway, shoulder, upper, bend, roll, release, fingers, cloth, bank,
            open: lag('palm', relaxed, 20), pull,
            brush: lag('hair-brush', flick * (1 - held), 15, .36) }
    }
}

// A single indexed triangle batch. Vertices carry position, UV, light and opacity.
export function createRig(regions) {
    const lengths = { upper: 128, forearm: 110 }
    const vertices = new Float32Array(8192 * 6)
    const depth = new Float32Array(vertices.length / 6)
    const indices = new Uint16Array(8192 * 6)
    let count, cursor
    const anchors = []
    // Only the gloves have a local depth axis. Their cuffs and the rest
    // of the costume retain their original painter's order on the GPU.
    const gloveRanges = []
    function draw(name, map, cols = 1, rows = 1, opacity = 1) {
        if (opacity <= 0) return
        const r = regions[name]
        const base = cursor / 6
        for (let j = 0; j <= rows; j++) {
            for (let i = 0; i <= cols; i++) {
                const u = i / cols, v = j / rows
                const p = map(r.x + u * r.w, r.y + v * r.h)
                depth[cursor / 6] = p[3] ?? 0
                vertices[cursor++] = p[0]
                vertices[cursor++] = p[1]
                vertices[cursor++] = r.u + u * r.du
                vertices[cursor++] = r.v + v * r.dv
                vertices[cursor++] = p[2] ?? 1
                vertices[cursor++] = opacity * (p[4] ?? 1)
                if (!i || !j) continue
                const d = base + j * (cols + 1) + i
                const b = d - cols - 1
                indices[count++] = b - 1
                indices[count++] = b
                indices[count++] = d
                indices[count++] = b - 1
                indices[count++] = d
                indices[count++] = d - 1
            }
        }
    }

    function paintHead(m, body, rightHand) {
        const tilt = .032 * sin(m.phase * .5) + m.x * .094 - .045 * m.lift
        const [neckX, neckY] = torsoSurface(m.space, 0, -352)
        const [chinX, chinY] = headSurface(m.space, 0, 0)
        const neck = joint(body, neckX - chinX * .31, neckY - chinY * .65, tilt, 1.095, 1.095)
        // The hair ties stay at the rim of the face, so they travel less than the nose.
        function project(x, y) {
            const [u, v, light] = headSurface(m.space, x, y)
            const p = neck(u, v)
            p[2] = light
            return p
        }
        for (const [i, side] of [-1, 1].entries()) {
            const [rx, ry] = project(184 * side, -286)
            const wind = .055 * sin(m.phase + i * 1.9)
            const [dx, dy] = m.hair[i]
            const near = -side * sin(m.space.yaw)
            const root = joint(identity, rx, ry, tilt + wind,
                side * .8 * (1 + near * .16), 1.23 * (1 + near * .078))
            function lock(x, y) {
                const p = root(x, y)
                // Weighted controls along the lock, with the root pinned.
                const d = clamp((y + .42 * x) / 492)
                const weight = d * d * (2 - d)
                const bend = (m.mid - m.x) * 73 * d + (m.tips - m.mid) * 119 * weight
                let push = dx * weight + bend
                let rise = dy * weight + side * bend * .23
                // Limit compression along the lock, keeping sideways curl free.
                const excess = min(0, .56 * side * push + .83 * rise + 141 * d)
                push -= .56 * side * excess
                rise -= .83 * excess
                p[0] += push + 19 * sin(m.phase * 1.5 - d * 3 + i) * weight
                p[1] += rise + 14 * sin(m.phase - d * 3 + i) * d
                return p
            }
            // Only deflect the curl within reach of the fingertips. Dragging
            // the wrist uses the same contact area as the idle gesture.
            let touch = 0
            if (side < 0) {
                const [fx, fy] = rightHand(0, 53)
                const distance = (x, y) => {
                    const [px, py] = lock(x, y)
                    return Math.hypot(px - fx, py - fy)
                }
                touch = 1 - ramp(min(distance(130, 249), distance(203, 245), distance(258, 260)), 36, 110)
            }
            function tail(x, y) {
                const p = lock(x, y)
                if (!touch) return p
                const t = ramp(y + .42 * x, 58, 365)
                p[0] -= touch * t * (14 + 35 * m.right.brush)
                p[1] -= touch * t * (19 + 15 * m.right.brush)
                return p
            }
            draw('tail', tail, 12, 14)
            anchors.push({ kind: 'hair', side, point: tail(319, 303) })
            const [ex, ey] = project(side * 119, -323)
            const twitch = .13 * ramp(sin(m.phase * 1.5 + i * 2), .94, 1)
            draw('ear', joint(identity, ex, ey, tilt + side * (.052 + twitch + m.x * side * .095),
                side * .843 * (1 + near * .14), .942 * (1 + near * .072)), 3, 5)
        }
        draw('head', project, 18, 17)
        for (const side of [-1, 1]) {
            const far = max(0, side * sin(m.space.yaw))
            const eyeX = side * (70 - 7 * far)
            const eye = joint(project, eyeX, -110, 0, .96 - far * .11, .96 * cos(m.space.nod))
            paintEye(m, side, eye, draw, joint, anchors)
        }
        draw(m.smile > .23 ? 'laugh' : 'smile', joint(project, 0, -54, 0, 1,
            m.smile < 0 ? -.85 : m.smile > .23 ? m.smile : 1), 4, 2)
    }

    // Two-link reach in shoulder space. As the resting arm swings forward,
    // foreshorten its projection so the elbow can pass in front of the body.
    function reach(root, target, upper, bend, mode = 'seated') {
        if (target.weight < .001) return [upper, bend, 1]
        const [x0, y0] = root(0, 0)
        const [xx, xy] = root(1, 0), [yx, yy] = root(0, 1)
        const det = (xx - x0) * (yy - y0) - (xy - y0) * (yx - x0)
        const dx = target.x - x0, dy = target.y - y0
        const y = (dy * (xx - x0) - dx * (xy - y0)) / det
        const x = (dx * (yy - y0) - dy * (yx - x0)) / det
        const { upper: a, forearm: b } = lengths
        // The resting wrist is slightly inboard of the shoulder. Guide a
        // vertical drag around the joint, keeping its angle continuous as the
        // hand passes above it. A reach across the chest stays on the inside.
        let direction
        if (mode !== 'seated') direction = atan2(x, y)
        else {
            const around = ramp(x, -162, -78)
            const clearance = ramp(y, -125, -5) * (1 - ramp(y, 0, 126))
            const guided = mix(x, max(x, 76), clearance)
            const overhead = y < 0 ? Math.PI - atan2(guided, -y) : atan2(guided, y)
            const across = atan2(min(x, 0), max(y, 22))
            direction = mix(across, min(3.37, overhead), around)
        }
        const distance = min(Math.hypot(x, y), a + b)
        const pole = mode === 'flight' ? Math.sign(bend || 1) : mode === 'planted' ? -1 : 2 * ramp(direction, -.18, .85) - 1
        const elbow = pole * Math.acos(clamp((max(distance, 124)**2 - a*a - b*b) / (2*a*b), -1, 1))
        const shoulder = direction - atan2(b * sin(elbow), a + b * cos(elbow))
        if (mode === 'planted') return [clamp(shoulder / rad, -36, 144), elbow / rad]
        const projection = max(.53, distance / Math.hypot(a + b * cos(elbow), b * sin(elbow)))
        // During a flip the resting shoulder can cross ±180°. Return by the shorter arc.
        const angle = mode === 'flight' ? shoulder / rad + 360 * Math.round((upper - shoulder / rad) / 360)
            : clamp(shoulder / rad, -36, 144)
        return [mix(upper, angle, target.weight),
            mix(bend, elbow / rad, target.weight), mix(1, projection, target.weight)]
    }

    function rightPose(root, leg, motion) {
        // Place the middle of the palm on the thigh in world space. The elbow
        // is then free to fold as the chest moves over the supported hand.
        const { support, release } = motion
        const [px, py] = leg(-23 + 5 * support, -14 + 4 * support)
        const angle = -27 - 12 * support
        const palmLength = 29 - support * 3
        const target = {
            x: px + palmLength * sin(angle * rad),
            y: py - palmLength * cos(angle * rad), weight: 1
        }
        const [arm, elbow] = reach(root, target, 0, 0, 'planted')
        const [x, y] = root(0, 0), [vx, vy] = root(0, 1)
        const torsoAngle = atan2(x - vx, vy - y) / rad
        const wrist = angle - arm - elbow - torsoAngle
        return {
            upper: mix(arm, motion.upper, release),
            bend: mix(elbow, motion.bend, release),
            wrist: mix(wrist, motion.roll, release),
            open: motion.open,
            fingers: motion.fingers
        }
    }

    function coatSleeve(arm) {
        const { shoulder, forearm, projection, upper, bend, drag, space } = arm
        const length = arm.upperLength
        const twistAngle = (space.twist - 90) * rad
        const cuffAngle = clamp(bend * .66 + drag * .46, -71, 71) * rad
        const direction = clamp(bend * .90 + drag * .24, -94, 94) * rad
        const arc = sin(direction), drop = cos(direction)
        // A common curved seam for the red outer panel and the lining. The
        // shoulder end stays fixed while the wide cuff lags and hangs down.
        function fabric(x, y) {
            const t = clamp((y - 36) / 130)
            const sweep = 44 * t ** 3 + max(0, y - 166)
            const twist = cuffAngle * ramp(y, 43, 156) + .08 * sin(twistAngle) * t
            const along = y < 122 ? length * y / 122 : length + (y - 122) * (.55 + .45 * projection)
            const gravity = 8 * t * t
            const crease = sin(x * .066 + bend * .033) * ramp(y, 70, 105) * (1 - ramp(y, 114, 151))
            const strain = Math.abs(bend) / 100
            const bias = 6 * sin(twistAngle) * t * (1 - (x / 62) ** 2)
            const rim = 1 + t * space.forward * .17
            const p = shoulder((x * rim + bias) * cos(twist) + arc * sweep + (drag * .65 - sin(upper * rad) * 8) * t * t,
                along - (x * rim + bias) * sin(twist) + (drop - 1) * sweep + gravity * cos(upper * rad) + crease * strain * 4)
            p[2] = 1 + .11 * crease * strain - .08 * t * sin(x * .07 + twist)
            return p
        }
        draw('arm-lining', fabric, 13, 11)
        draw('arm-inner', (x, y) => {
            const p = forearm(x + 5 * sin(twistAngle) * ramp(y, 21, 98) * (1 - (x / 23) ** 2), y * projection)
            p[2] = .72 + .28 * ramp(y, 21, 68)
            return p
        }, 5, 9)
        draw('arm-coat', fabric, 13, 18)
        draw('arm-tuck', joint(fabric, 0, 103 - Math.abs(bend) * .056,
            bend * .19 * rad, .94, .62 + Math.abs(bend) * .004), 8, 5)
        const yoke = joint(shoulder, 0, 0, (upper - 24) * .085 * rad, 1, .9 + .1 * projection)
        draw('arm-yoke', (x, y) => {
            const loose = ramp(y, 0, 58)
            return yoke(x + loose * (drag * .23 - sin(upper * rad) * 3),
                y + loose * (cos(upper * rad) * 3 - x * drag * .005))
        }, 8, 10)
    }

    function solveArm(m, body, side, leg, override) {
        const right = side < 0
        const i = right ? 0 : 1
        const target = m.targets[i]
        const space = m.space.arms[i]
        const rise = target.weight ? ramp(-target.y, 140, 390) * target.weight : 0
        const socketX = right ? -128 - 9 * m.right.pull : 128 + 4 * rise
        const socketY = right ? -244 - m.right.shoulder : -244 - 14 * m.lift - 11 * rise
        const [sx, sy] = torsoSurface(m.space, socketX, socketY)
        const root = joint(body, sx, sy, 0, side * space.scale, space.scale)
        const { upper: u, bend: b, wrist, open, fingers } = right ? rightPose(root, leg, m.right) : m.left
        const [upper, bend, reachScale] = reach(root, target, u, b)
        // Only free swings foreshorten. An IK target already determines the
        // two projected lengths, including the palm resting on the thigh.
        const free = (right ? m.right.release : 1) * (1 - target.weight)
        const upperLength = lengths.upper * reachScale * mix(1, space.upper, free)
        const projection = reachScale * mix(1, space.lower, free)
        const shoulder = joint(root, 0, 0, -upper * rad)
        const elbow = joint(shoulder, 0, upperLength)
        const forearm = joint(elbow, 0, 0, -bend * rad)
        const roll = mix(wrist, clamp(-bend * .14, -16, 16), target.weight)
        const pressure = right ? m.right.support : 0
        const hand = joint(forearm, 0, lengths.forearm * projection, -roll * rad,
            1 + pressure * .04, 1 - pressure * .103)
        const swing = (right ? 3 * m.hem : m.cloth * 19)
            + (right ? m.right.cloth : m.left.offset) * .45 + 3 * sin(m.phase)
        const drag = clamp(mix(swing, -(target.lag ?? 0), target.weight), -13, 13)
        const rotation = right && override != null ? { ...space, roll: override, twist: override } : space
        return { side, hand, shoulder, forearm, projection, upperLength, upper, bend, roll, drag,
            open, fingers, weight: target.weight, space: rotation }
    }

    function paintArm(arm, key) {
        const { side, hand, forearm, projection, roll, space } = arm
        const wrist = { kind: 'wrist', side, point: hand(0, 27), pivot: hand(0, 0),
            start: forearm(0, lengths.forearm * projection - 28), end: hand(0, 64) }
        anchors.push(wrist)
        coatSleeve(arm)
        const band = joint(forearm, 0, lengths.forearm * projection, -roll * rad * .24)
        gloveRanges.push(count)
        turnGlove(draw, arm, digits, value => track(gloveKeys, key ?? value), space.roll,
            gloveRanges.length === 1 ? 100 : 300)
        gloveRanges.push(count)
        const spin = cos(space.twist * rad)
        draw('arm-band', (x, y) => {
            const p = band(x + 8 * spin * (1 - (x / 19) ** 2), y + .09 * x * spin)
            p[2] = 1 - .16 * x * spin / 19
            return p
        }, 9, 4)
    }

    function frame() {
        return { vertices: vertices.subarray(0, cursor), indices: indices.subarray(0, count), depth, anchors, gloveRanges }
    }
    return (m, key, override) => {
        count = cursor = anchors.length = gloveRanges.length = 0
        if (m.flight) {
            paintFlight(m, { draw, joint, lengths, anchors, paintArm, reach }, key, override)
            return frame()
        }
        const breath = sin(m.phase)
        const lean = .021 * sin(m.phase * .5) - .049 * m.lift + .062 * m.chest
        const sway = m.right.sway
        const waist = joint(identity, 0, 0, lean, 1, 1 + breath * .018)
        const body = joint(waist, -9 * sway, 6 * m.right.support, -.062 * sway,
            1 - .041 * m.chest ** 2, 1)
        const [neckX, neckY] = torsoSurface(m.space, 0, -352)
        draw('arm-neck', joint(body, neckX, neckY, m.space.yaw * .38), 5, 6)
        draw('coat', (x, y) => {
            const loose = ramp(y, -107, 225)
            const chest = ramp(-y, 70, 316)
            const coatX = x + loose * (m.hem * 54 + 13 * sin(m.phase - x * .006))
            const coatY = y - chest * (x / 127) * m.lift * 11 + loose * (8 * breath + m.hem * x * .04)
            const [u, v, light] = torsoSurface(m.space, coatX * .91, coatY * .91)
            const p = body(u, v)
            // Clavicle motion deforms the collar and shoulder, falling off
            // at the spine. Blend back into the seated pelvis at the belt.
            const shoulder = ramp(-x, 12, 142) * ramp(-y, 95, 245)
            const [baseX, baseY] = waist(u, v)
            const rib = ramp(-y, 10, 230)
            p[0] = mix(baseX, p[0], rib) - 9 * shoulder * m.right.pull
            p[1] = mix(baseY, p[1], rib) - shoulder * (m.right.shoulder + m.lift * 11)
            p[2] = light + chest * .13 * m.chest * sin(x * .011)
            return p
        }, 16, 17)
        const legs = [-1, 1].map((side, i) => {
            const stride = sin(m.phase + i * Math.PI + .45)
            const yaw = m.space.hip
            const hip = joint(identity, side * 62 * cos(yaw) + 25 * sin(yaw), -4 - 12 * side * yaw,
                -side * .035 + .048 * stride + yaw * .09, .94 * (1 - side * yaw * .15), .81)
            return { stride, hip }
        })
        const rightArmPose = solveArm(m, body, -1, legs[0].hip, override)
        const [px, py] = rightArmPose.hand(0, 36)
        for (const [i, { stride, hip }] of legs.entries()) {
            const contact = i === 0 ? (1 - m.right.release) * (1 - rightArmPose.weight) : 0
            draw(i ? 'right' : 'left', (x, y) => {
                const k = ramp(y, 110, 510)
                const p = hip(x + k * (13 * stride + m.hem * 25), y - k * (24 + 24 * stride + 22 * m.lift))
                if (contact && y < 90) {
                    const shade = 1 - ramp(Math.hypot(p[0] - px, p[1] - py - 8), 9, 61)
                    p[2] = 1 - .38 * contact * shade
                }
                return p
            }, 5, 14)
        }
        paintHead(m, body, rightArmPose.hand)
        paintArm(rightArmPose, key)
        paintArm(solveArm(m, body, 1), key)
        return frame()
    }
}
