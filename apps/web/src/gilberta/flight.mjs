import { clamp, mix, ramp } from './math.mjs'
import { castImpact, flightDuration } from './timing.mjs'

// Time in seconds. Each channel is a monotone cubic through its key poses,
// so scrubbing and normal playback follow the same arc without overshoot.
const { sin, cos, PI, min, max, hypot, atan2 } = Math
const deg = PI / 180

function spline(keys) {
    const slopes = keys.map((row, i) => row.map((value, j) => {
        if (!i || i === keys.length - 1) return 0
        const prev = keys[i-1], next = keys[i+1]
        const a = (value - prev[j]) / (row[0] - prev[0])
        const b = (next[j] - value) / (next[0] - row[0])
        return a * b > 0 ? 2 * a * b / (a + b) : 0
    }))
    return t => {
        const i = keys.findIndex(k => k[0] > t)
        if (i < 1) return (i ? keys.at(-1) : keys[0]).slice(1)
        const a = keys[i-1], b = keys[i], dt = b[0] - a[0], s = (t - a[0]) / dt
        return b.slice(1).map((v, j) => mix(a[j+1], v, s*s*(3-2*s)) +
            s*(1-s)*dt*((1-s)*slopes[i-1][j+1] - s*slopes[i][j+1]))
    }
}

// Centre of mass, clockwise roll and distance scale. Turn once in the
// picture plane so the eyes stay on the same front-facing drawing.
const path = spline([
    [0,0,-235,0,1], [.32,-5,-254,-3,1], [.57,-18,-249,-6,1.02],
    [1.02,-43,-212,-11,.99], [1.27,-66,-282,-14,.995], [1.45,-94,-448,-18,1],
    [1.85,-139,-790,3,1.02], [2.1,-118,-897,42,1],
    [2.42,-59,-975,115,.953], [2.62,-4,-996,176,.928],
    [2.86,67,-976,256,.946], [3.13,112,-916,330,1.01],
    [3.38,91,-833,360,1.024], [3.65,55,-896,351,1.014],
    [3.78,38,-873,352,1.01], [4.07,-31,-686,374,.986],
    [4.16,-34,-701,372,.99], [4.42,-25,-782,357,1.014],
    [4.72,-10,-593,355,1.018], [5.14,4,-226,363,1],
    [5.25,0,-196,357,.99], [5.53,-4,-252,361,1],
    [5.86,0,-235,360,1], [6,0,-235,360,1]
])
const cameraPath = spline([
    [0,0,-240,1660], [1,0,-250,1700], [1.86,-55,-580,2150],
    [2.65,0,-742,2280], [2.99,36,-816,2290], [3.4,46,-683,2190], [3.67,25,-693,2110],
    [3.99,0,-611,2240], [4.33,0,-591,2190], [5.18,0,-247,1730], [5.8,0,-240,1660]
])
// Anatomical flexion, knee bend, outward spread and ankle point, in degrees.
const legs = spline([
    [0,7,10,2,0], [.61,17,28,6,-6], [1.02,32,54,2,-9], [1.37,9,18,8,5],
    [1.76,2,19,19,12], [2,40,80,18,6], [2.25,77,129,14,2],
    [2.54,86,137,11,-6], [2.79,76,119,10,0], [3.07,31,89,17,12],
    [3.43,9,31,29,16], [3.72,12,36,21,9], [3.94,44,87,23,3], [4.1,51,94,19,1],
    [4.33,16,39,14,13], [4.81,2,12,8,13], [5.13,9,21,4,1],
    [5.31,27,51,6,-10], [5.57,5,7,2,4], [5.88,7,10,2,0]
])
// Upper arm, forearm, wrist, extension, palm roll, shoulder raise.
const right = spline([
    [0,19,-62,16,.42,14,0], [.55,28,-70,8,.36,18,-3], [1.12,47,-40,3,.3,45,7],
    [1.62,75,14,16,.85,119,13], [1.94,57,17,-4,.66,90,8],
    [2.32,34,-78,13,.33,39,6], [2.72,31,-86,5,.26,24,2],
    [3.1,57,-36,-13,.5,64,4], [3.48,80,12,9,.87,135,11],
    [3.74,89,18,3,.95,150,14], [4.04,51,-28,-10,.63,76,-9],
    [4.32,69,-7,8,.82,119,5], [4.7,46,-5,-10,.48,84,4],
    [5.2,41,-64,-4,.56,13,-7], [5.5,33,-57,7,.43,19,0], [5.9,19,-62,16,.42,14,0]
])
// The casting hand winds up first, stays extended through the whole circle
// and leads the downward stroke. The wrist follows the elbow into the stop.
const left = spline([
    [0,30,15,15,.48,134,0], [.24,47,38,12,.7,150,4],
    [.52,70,57,12,.85,167,12], [.89,69,51,6,.66,159,9],
    [1.12,57,63,-6,.6,169,11], [1.54,97,39,12,.97,177,18],
    [1.86,85,9,-4,.94,149,11], [2.14,72,2,-9,.79,128,4],
    [2.48,62,9,-4,.78,109,5], [2.8,73,7,8,.9,132,10],
    [3.13,91,21,9,.93,152,14], [3.43,99,40,13,.91,161,17],
    [3.64,111,39,9,1,173,24], [3.76,101,37,3,.94,158,19],
    [3.91,68,13,17,.85,103,4], [4.04,31,-22,-12,1,48,-16],
    [4.15,27,-21,-15,.94,35,-13], [4.43,66,8,9,.82,118,6],
    [4.75,54,15,10,.69,134,8], [5.23,36,21,-5,.34,94,-7],
    [5.54,33,26,16,.56,141,3], [5.93,30,15,15,.48,134,0]
])
const face = spline([
    [0,0,.06,0], [.4,.08,-.1,-4], [.61,0,-.09,-8], [.92,.53,.05,-3],
    [1.22,.6,-.3,5], [1.59,.7,-.55,5], [1.9,.78,-.17,4],
    [2.46,.17,.23,9], [3.1,-.45,.11,-8], [3.57,.51,-.62,-5],
    [3.85,.57,.31,2], [4.04,.15,.88,11], [4.29,.1,.65,4],
    [4.64,-.21,.48,0], [5.25,0,.8,8], [5.6,0,-.21,-3], [5.9,0,.06,0]
])
export function flightPose(t, response) {
    // Ease staggered samples into the same rest frame on both sides of the loop.
    const stagger = ramp(t,0,.3) * (1-ramp(t,5.7,flightDuration))
    const phase = t * PI * 2 / flightDuration
    const [x,y,roll,scale] = path(t)
    const [gx,gy,tilt] = face(t)
    const [,,before] = path(t - .095 * stagger)
    const [,,lag] = path(t - .185 * stagger)
    const pulse = (a,b,c,d) => ramp(t,a,b) * (1-ramp(t,c,d))
    const closed = pulse(2.4,2.55,2.72,2.88) + pulse(5.01,5.18,5.29,5.51)
    const launch = pulse(1.18,1.91,4.48,5.31)
    const burst = pulse(3.71,4.01,4.13,4.48)
    const wind = (path(t-.1*stagger)[1] - y) / 96
    const arms = [right,left].map(curve => {
        const [upper,bend,wrist,open,twist,raise] = curve(t)
        const prev = curve(t-.077*stagger)
        const fingers = [.084,.061,.044,.022].map(delta => curve(t-delta*stagger)[3])
        return { upper,bend,wrist,open,twist,raise,fingers,roll:curve(t-.034*stagger)[4],
            drag: max(-17, min(17, (prev[0]+prev[1]-upper-bend)*.39 + (before-roll)*.19)) }
    })
    return { flight: { t,phase,stagger,x,y,roll:roll*deg,scale,
        tilt:tilt*deg,trail:(lag-roll)*deg,wind,launch,burst }, gx,gy, lids:1-closed,
        wink:1-pulse(.25,.37,.7,.86), winkProgress:(t-.31)/.47,
        smile:pulse(.15,.36,.88,1.14)+pulse(1.47,1.79,2.26,2.46)+pulse(3.12,3.38,3.78,3.96),
        space:{ arms }, targets:response?.targets, hair:response?.hair }
}
export function flightCamera(m) {
    const [x,y,span] = cameraPath(m.flight.t)
    return { x, y, span }
}

// Flexion shortens the projected thigh and shin while the knees keep
// their opposing outward angles. The ankle follows after the knee.
function paintLeg(f, side, root, joint, draw) {
    const name = side < 0 ? 'left' : 'right'
    const [flex,bend,spread,point] = legs(f.t - side * .064 * f.stagger)
    const offset = f.launch * side
    function bone(length, pitch, opening, rest) {
        const horizontal = sin(opening * deg)
        const vertical = cos(opening * deg) * cos(pitch * deg)
        const angle = -atan2(horizontal, vertical)
        const size = rest * (.48 + .52 * hypot(horizontal, vertical))
        return { angle, size, length: length * size }
    }
    const hip = joint(root, side * 62, -4)
    const upper = bone(124, flex + offset * 9, side * spread, .81 + .48 * f.launch)
    const lower = bone(308, flex - bend + offset * 7, side * (spread - 2 - 8 * f.launch), .76)
    const knee = joint(hip, -sin(upper.angle) * upper.length, cos(upper.angle) * upper.length)
    const ankle = joint(knee, -sin(lower.angle) * lower.length, cos(lower.angle) * lower.length)
    draw(name + '-boot', joint(ankle,0,0,lower.angle - side * (point*.48 + 6*f.launch)*deg,.94,.81), 6,6)
    draw(name + '-shin', joint(knee,0,0,lower.angle,.94,lower.size), 6,10)
    draw(name + '-thigh', joint(hip,0,0,upper.angle,.94,upper.size), 6,7)
}

function armPose(m, side, torso, joint, lengths, override, reach) {
    const { launch } = m.flight
    const arm = m.space.arms[side < 0 ? 0 : 1]
    const socket = joint(torso, side*128, -244 - arm.raise, 0, side, 1)
    let { upper, bend } = arm
    let roll = arm.wrist + arm.drag * .16
    let upperLength = lengths.upper * (1 - .06 * launch)
    let projection = 1
    const target = m.targets?.[side < 0 ? 0 : 1]
    const weight = target?.weight ?? 0
    if (weight > .001) {
        const [u, b, span] = reach(socket, target, upper, bend, 'flight')
        upper = u
        bend = b
        upperLength = mix(upperLength, lengths.upper, weight) * span
        projection = span
        roll = mix(roll, -.12 * bend, weight)
    }
    const shoulder = joint(socket, 0, 0, -upper * deg)
    const elbow = joint(shoulder, 0, upperLength)
    const forearm = joint(elbow, 0, 0, -bend * deg)
    const hand = joint(forearm, 0, lengths.forearm * projection, -roll * deg)
    const manual = side < 0 && override != null
    return { side, shoulder, forearm, hand, upper, upperLength, projection, bend, roll,
        weight, drag:arm.drag + (target?.lag ?? 0)*weight, fingers:arm.fingers, open:arm.open,
        space:{ twist:manual ? override : arm.twist, roll:manual ? override : arm.roll, forward:launch * .48 } }
}

function paintCoat(f, body, draw, joint) {
    draw('arm-neck', joint(body,0,-347),5,6)
    draw('coat', (x,y) => {
        const h = ramp(y,-100,215)
        const side = x < 0 ? -1 : 1
        const flare = (f.launch * 39 + f.burst * 35 + 25 * f.wind) * side * h
        const wave = sin(f.phase * 6 - h * 3 + side * .8) * (11 + f.launch * 16) * h
        const twist = f.trail * h * .57
        const dx = x*.91 + flare + wave
        const dy = y*.91 + 36 * f.wind * h
        const p = body(dx*cos(twist)-dy*sin(twist), dy*cos(twist)+dx*sin(twist))
        p[2] = 1 + h * .085 * sin(.049*x+f.phase*8)
        return p
    },16,17)
}

// Move the lid across the iris. Shrinking the whole eye would flatten the pupil.
export function paintEye(m, side, eye, draw, joint, anchors) {
    const wink = side > 0 && m.wink < m.lids
    const aperture = wink ? m.wink : m.lids
    const open = ramp(aperture, .1, .38)
    if (open > 0) {
        const height = .12 + .88 * aperture
        const drop = (1 - aperture) * (wink ? 1 : 9)
        const lid = joint(eye,0,drop,0,1,height)
        draw('white',lid,4,3,open)
        const iris = (x,y) => {
            const u = x*.96 + m.gx*6, v = y*.96 + m.gy*3
            const p = eye(u,v)
            const d = (u/43)**2 + ((v-drop)/(39*height))**2
            p[4] = 1-ramp(d,.85,1.06)
            return p
        }
        draw('iris',iris,10,14,open)
        draw('lashes',joint(lid,0,0,0,side,1),5,4,open)
    }
    if (open < 1) draw(wink ? 'wink' : 'closed',joint(eye,0,0,0,side,1),5,2,1-open)
    if (wink && aperture < .5) {
        const point = eye(40,-5), axis = eye(41,-5)
        anchors.push({ kind:'wink', point, angle:atan2(axis[1]-point[1],axis[0]-point[0])/deg,
            intensity:1-ramp(aperture,.02,.5), progress:m.winkProgress })
    }
}

function paintFace(m, body, draw, joint, anchors) {
    const f = m.flight
    const neck = joint(body,0,-350,f.tilt,1.095,1.095)
    for (const side of [-1,1]) {
        const ear = joint(neck,side*119,-323,side*.052 + f.trail*.14,side*.77,.86)
        draw('ear',ear,4,6)
        const pull = m.hair?.[side < 0 ? 0 : 1]
        const strand = (x,y) => {
            const w = ramp(y + .43*x, 0, 500)
            const drift = f.trail * (.35 + .36*w) - sin(f.roll) * w * .39
            const wave = .065 * sin(f.phase*5 + side*.9 - w*3) + .11 * f.wind
            const fan = side * (.14*f.launch + .35*f.burst - .26*f.wind)
            const angle = drift + wave - fan * (.25 + .75*w)
            const dx = side * (x*.75 + 42*w*f.launch)
            const dy = y*1.115 + w*(f.wind * 52 + 24*sin(f.phase*4+side))
            const p = neck(side*184+dx*cos(angle)-dy*sin(angle), -286+dy*cos(angle)+dx*sin(angle))
            if (pull) {
                p[0] += pull[0]*w
                p[1] += pull[1]*w
            }
            p[2] = 1 + f.burst*.09*w
            return p
        }
        draw('tail',strand,14,16)
        anchors.push({kind:'hair',side,point:strand(319,303)})
    }
    // Both lids, the eye-corner glint and the mouth follow the same
    // curved face surface. The roll never foreshortens a single eye.
    function portrait(x,y) {
        const dome = clamp(1 - (x/262)**2 - ((y+159)/280)**2)
        return neck(x,y + dome*m.gy*18)
    }
    draw('head',portrait,19,18)
    for (const side of [-1,1]) {
        const eye = joint(portrait,70*side,-110,0,.95,.94)
        paintEye(m,side,eye,draw,joint,anchors)
    }
    draw(m.smile > .23 ? 'laugh' : 'smile',joint(portrait,0,-54,0,1,m.smile > .23 ? m.smile : 1),4,3)
}

function flightJoints(f, joint) {
    const centre = joint((u,v) => [u,v], f.x, f.y, f.roll, f.scale, f.scale)
    const root = joint(centre,0,235)
    const body = joint(root,0,0, .024*sin(f.t*PI*2) - f.trail*.092, 1, 1-.047*f.wind)
    return { root, body }
}

export function paintFlight(m, { draw, joint, lengths, anchors, paintArm, reach }, key, override) {
    const f = m.flight
    const { root, body } = flightJoints(f, joint)
    paintCoat(f,body,draw,joint)
    for (const side of [-1,1]) paintLeg(f,side,root,joint,draw)
    paintFace(m,body,draw,joint,anchors)
    for (const side of [-1,1]) paintArm(armPose(m,side,body,joint,lengths,override,reach),key)
    // Sample the casting hand in world space so scrubbing, slow playback and
    // different display rates all leave the same short trail behind the star.
    if (f.t > 1.45 && f.t < castImpact && !m.targets?.[1].weight) {
        const palm = anchors.find(a => a.kind === 'wrist' && a.side > 0)
        palm.trail = [palm.point]
        for (let i=1; i<=8; i++) {
            const sample = flightPose(f.t - i*.024)
            const previous = flightJoints(sample.flight, joint)
            palm.trail.push(armPose(sample,1,previous.body,joint,lengths).hand(0,27))
        }
    }
}
