import { clamp, mix, ramp } from './math.mjs'

// Local depth is measured towards the viewer. A right or left shoulder is
// already mirrored by the arm rig, so both wrists use the same thumb axis.
const { sin, cos, hypot, max, PI } = Math
const deg = PI / 180
const pulse = (x, a, b, c, d) => ramp(x, a, b) * (1 - ramp(x, c, d))

export function depthMotion(time, x, y, lift, right, targets, lag) {
    const turn = pulse(time, 1.34, 2.05, 2.27, 2.91)
    const brush = pulse(time, 5.04, 5.79, 6.16, 6.91)
    const reach = targets.map(t => t.weight ? t.weight * ramp(-t.y, 65, 356) : 0)
    const look = lag('look-twist', x, 14, .81)
    const rib = lag('rib-yaw', look * .34 - brush * .17 + lift * .087 + (reach[1] - reach[0]) * .19, 10, .76)
    const hip = lag('hip-yaw', rib * .38 - .057 * right.support, 6, .77)
    const pitch = lag('rib-pitch', y * .115 + right.support * .065 + brush * .045, 10, .81)
    // 0 = dorsum, 90 = thumb edge, 180 = palm. The forearm starts the
    // movement. The wrist follows slightly later and settles after release.
    const angles = [14 + turn * 90 + brush * 128 + right.bank * 10,
        138 + 31 * lift + 14 * sin(time * 4 * PI / 7.6 - .3)]
    const arms = targets.map((target, i) => {
        const side = i ? 1 : -1
        const up = target.weight ? ramp(-target.y, 60, 330) : 0
        const out = target.weight ? ramp(side * target.x, 126, 335) : 0
        const desired = mix(angles[i], 14 + 137 * up + 21 * out, target.weight)
        const twist = lag('twist-' + i, desired, 24, .86)
        const roll = clamp(lag('roll-' + i, twist, 24, .8), 0, 180)
        const forward = (i ? .22 + .23 * lift : .28 * turn + .50 * brush) * (1 - target.weight)
        const near = -side * sin(rib)
        return { twist, roll, forward, scale: 1 + near * .135,
            upper: cos(forward + .22 * near), lower: cos(forward * 1.29 - .17 * near) }
    })
    return { rib, hip, pitch, arms, yaw: x * .45 + (x - look) * .08, nod: y * .29 + pitch * .15 }
}

// Wrap the artwork around a tapered trunk. Sample these same coordinates
// for the shoulder sockets, neck and belt to avoid sliding seams.
export function torsoSurface(space, x, y) {
    const ribs = ramp(-y, 61, 262)
    const hold = ramp(-y, -97, 28)
    const a = mix(space.hip, space.rib, ribs) * hold
    const width = mix(130, 160, ribs)
    const z = (50 + 29 * ribs) * clamp(1 - (x / width) ** 2) * hold
    const depth = z * (cos(a) - 1) - x * sin(a)
    const k = 1 / (1 - depth / 1550)
    return [(x * cos(a) + z * sin(a)) * k,
        (y + 192) * k - 192 + z * sin(space.pitch) * ribs,
        1 + depth * .0016]
}

// A shallow dome keeps the hairline, features and jaw on one surface.
// The chin is close to the pivot, so the neck stays covered when looking up.
export function headSurface(space, x, y) {
    const { yaw, nod } = space
    const v = y + 159
    const dome = clamp(1 - (x / 262) ** 2 - (v / 280) ** 2)
    const z = 151 * dome
    const dx = x * cos(yaw * .74) + z * sin(yaw)
    const dz = z * cos(yaw) - x * sin(yaw)
    const dy = v * cos(nod * .77) + (dz + .37 * x * sin(yaw)) * sin(nod)
    const depth = dz * cos(nod) - v * sin(nod) - z
    const k = 1 / (1 - depth / 2120)
    return [dx * k, dy * k - 159, 1 + .00067 * depth]
}

// The three points are a joint centreline, in hand coordinates. Project it
// before offsetting the two edges so the finger never flattens to zero width.
function ribbon(hand, start, joint, end, length, radius, baseZ) {
    return (x, y) => {
        const t = y / length
        const s = 1 - t
        const dx = (joint[0] - start[0]) * s + (end[0] - joint[0]) * t
        const dy = (joint[1] - start[1]) * s + (end[1] - joint[1]) * t
        const unit = x / max(.01, hypot(dx, dy))
        const u = s*s * start[0] + 2*s*t * joint[0] + t*t * end[0]
        const v = s*s * start[1] + 2*s*t * joint[1] + t*t * end[1]
        const z = s*s * start[2] + 2*s*t * joint[2] + t*t * end[2]
        const p = hand(u + unit * dy, v - unit * dx)
        p[2] = clamp(1 + z * .009, .8, 1.15)
        p[3] = baseZ + z + radius * Math.sqrt(clamp(1 - (x / radius) ** 2))
        return p
    }
}

export function turnGlove(draw, arm, digits, form, roll, baseZ) {
    const { hand, fingers, open, weight } = arm
    const c = cos(roll * deg), s = sin(roll * deg)
    const palm = form(mix(open, 1, weight))
    const grip = clamp((.41 - palm[4]) / .11)
    const spread = palm[1] * deg
    const width = .92 + .08 * palm[0]
    const project = (x, y, z) => [-x * c + z * s, y, x * s + z * c]
    const thickness = 9.8
    const halfWidth = 20 * width
    const radius = hypot(halfWidth * c, thickness * s)
    // The visible depth of an ellipse varies continuously across a turn.
    // Keep the wrist wide enough to meet its band even in profile.
    function shell(x, y) {
        const u = x / 20
        const r = mix(17.4, radius, ramp(y, -7, 21))
        // The little finger curls inward at the edge of a closing fist.
        const tuck = ramp(y, 17, 31) * s * c * (3.6 + 2.8 * grip)
        const p = hand(u * r - tuck * ramp(u * Math.sign(c), 0, 1), y)
        const mid = (thickness ** 2 - halfWidth ** 2) * c * s * u / r
        const z = mid + halfWidth * thickness / radius * Math.sqrt(clamp(1 - u*u))
        p[2] = 1 + .006 * z - .10 * s
        p[3] = baseZ + z - ramp(y, 26, 34) * 6
        return p
    }
    // Each finger bends towards the palm (negative z). This also exposes
    // different amounts of the little and index fingers on the thumb edge.
    for (const [j, [name, baseX, baseY, length]] of digits.entries()) {
        const values = form(mix(fingers[j], 1, weight))
        const [fan, stretch, curl] = values.slice(3 + j * 3)
        const flex = clamp((1 - stretch) / .69)
        const root = baseX * width
        // Offset the knuckles along an arch. Even exactly in profile the four
        // fingers occupy different depths and the thumb can pass over them.
        const arch = [-4, 1, 4, -1][j] * s
        const visible = length * max(stretch, .41)
        const start = project(root, baseY - 3, arch * .92)
        const knuckle = project(root + fan * .54 + curl, baseY + visible * .52, arch - 4 * flex)
        const end = project(root + fan + 1.5 * flex, baseY + visible, arch * 1.30 - (length * .32 + 1) * flex)
        draw('arm-' + name, ribbon(hand, start, knuckle, end, length, 5, baseZ), 4, 9)
        if (flex > .76 && c < -.28) {
            const pad = (flex - .76) / .24 * -c
            draw('arm-pad', (x, y) => {
                const p = hand(end[0] - x, end[1] - 4 - y * pad)
                p[3] = baseZ + end[2] + 5.5
                return p
            }, 3, 5)
        }
    }
    draw('arm-shell', shell, 10, 10)
    // Tangent markings recede at the silhouette. The neutral shell supplies
    // the side view, so there is no mirrored palm texture at ninety degrees.
    if (Math.abs(c) > .02) {
        draw(c > 0 ? 'arm-tendons' : 'arm-creases', (x, y) => {
            const p = shell(-x * c + 7 * s * Math.sign(c), y)
            p[3] += 1.3
            return p
        }, 9, 7)
    }
    // Thumb opposition starts low on the thenar pad. It folds across the
    // first knuckles in a fist instead of revolving around the index finger.
    const reach = 25 * palm[2]
    const base = project(10, 10, -3.5)
    const joint = project(19 + 8 * sin(max(0, spread)), 21 + 6 * grip, -9 - 5 * grip)
    const tip = project(15 + reach * sin(spread) - 7 * grip,
        14 + reach * cos(spread) + 3 * grip, -10 - 8 * grip - 2 * s)
    draw('arm-opposable', ribbon(hand, base, joint, tip, 28, 6.6, baseZ), 6, 10)
}
