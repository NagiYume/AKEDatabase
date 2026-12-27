import { pulse, smooth } from './motion.js'

// All joints and cuts use the same 408 × 336 source space as the resting sprite.
// Keep the two hands on one staff transform through lift, rotation and landing.
export function createFlightPainter({ coat: jacketArt, staff, tail: tailArt, hem, boot, skirt }, drawHead) {
    const pi = Math.PI, rad = pi / 180, sin = Math.sin, cos = Math.cos
    const ink = '#100908', black = '#272425'
    const shapes = new Map()

    function path(d) {
        if (!shapes.has(d)) shapes.set(d, new Path2D(d))
        return shapes.get(d)
    }

    function paint(c, d, color, line = 0, edge = ink) {
        const shape = path(d)
        if (color) {
            c.fillStyle = color
            c.fill(shape)
        }
        if (line) {
            c.lineWidth = line
            c.strokeStyle = edge
            c.lineCap = 'round'
            c.lineJoin = 'round'
            c.stroke(shape)
        }
    }

    const stroke = (c, d, w = 2.55, color = ink) => paint(c, d, null, w, color)

    function scope(c, x, y, a, draw, sx = 1, sy = sx) {
        c.save()
        c.translate(x, y)
        c.rotate(a * rad)
        c.scale(sx, sy)
        draw()
        c.restore()
    }

    function swing(c, x, y, a, draw) {
        scope(c, x, y, a, () => {
            c.translate(-x, -y)
            draw()
        })
    }
    const baseAngle = 62.1, pivotX = 211, pivotY = 241.5
    const dx = 164.5 - pivotX, dy = 235 - pivotY
    const gx = dx * cos(baseAngle * rad) + dy * sin(baseAngle * rad)
    const gy = dy * cos(baseAngle * rad) - dx * sin(baseAngle * rad)
    const mix = (a, b, t) => a + (b - a) * t
    const ease = (a, b, t) => smooth((t - a) / (b - a))

    // Swing the hand + cuff around the shoulder until the shaft reaches the other palm.
    function seat(s, turn) {
        const roll = s.back * .42 * rad
        const x = pivotX - 293, y = (pivotY - 282) * (1 + s.breath * .018)
        const bx = y * sin(roll) - x * cos(roll), by = 3 - x * sin(roll) - y * cos(roll)
        const rest = (Math.atan2(by, bx) - Math.asin(gy / Math.hypot(bx, by))) / rad
        const grip = 293 + gx - Math.sqrt(bx * bx + by * by - gy * gy)
        const angle = mix(baseAngle + roll / rad, rest, turn)
        return { angle, grip, px: 293 - bx, py: 285 - by }
    }

    function perch(c, sit, draw) {
        scope(c, sit.px, sit.py, sit.angle, () => {
            c.translate(gx - sit.grip, gy - 294)
            draw()
        })
    }

    function shaft(c, sit, end) {
        c.save()
        c.beginPath()
        c.moveTo(sit.grip - 21, 294)
        c.lineTo(end, 294)
        c.lineCap = 'round'
        for (const [color, width] of [[ink, 10.1], ['#646e71', 5.1]]) {
            c.strokeStyle = color
            c.lineWidth = width
            c.stroke()
        }
        for (const x of [end - 29, end - 16]) {
            c.fillStyle = '#f6624f'
            c.fillRect(x, 291.42, 5.4, 5.16)
        }
        c.restore()
    }

    function staffHead(c, gripX) {
        scope(c, gripX, 294, 0, () => {
            stroke(c, 'M-67 0 H-8', 10.1)
            stroke(c, 'M-67 0 H-3', 5.1, '#646e71')
        })
        scope(c, gripX, 295.45, -baseAngle, () => {
            c.translate(-164.5, -235)
            c.clip(path('M33 10 H134 V99 L147.5 140 L139.4 175 L139.7 176 L130 181 L124.5 166 L33 165Z'))
            c.drawImage(staff, 50, 22)
            stroke(c, 'M135.7 108 L146.7 140 L138.5 175.5 L140.5 179', 2.35)
        })
    }

    // Join the two source cuts before rotation. This retains the glove seam
    // at subpixel angles without decoding a second full-size character.
    const cuff = document.createElement('canvas')
    cuff.width = 72
    cuff.height = 76
    const sleeve = cuff.getContext('2d')
    sleeve.drawImage(jacketArt, 20, 1)
    sleeve.drawImage(staff, -90, -184)

    function rightArm(c, grip) {
        // Keep the glove, black wrist tab and red sleeve on the same cel.
        scope(c, grip, 294, 0, () => {
            paint(c, 'M5 -22 L14 -36 L31 -36 L28 -13 L16 -12Z', black, 2.4)
            c.save()
            c.clip(path('M-13 0 Q-10 -12 -2 -12 L-3 -16 L10 -29 Q21 -12 34 -24 L40 -16 L35 -4 H39 V4 H34 Q29 10 21 5 L17 4 Q22 11 13 17 L6 10 Q-6 16 -13 4Z'))
            c.rotate(-baseAngle * rad)
            c.translate(-164.5, -235)
            c.drawImage(cuff, 140, 206)
            c.restore()
            stroke(c, 'M-15 0 H15', 10.1)
            stroke(c, 'M-18 0 H13', 5.1, '#646e71')
        })
    }
    // Project only the span between the knee and ankle. The boot tip moves
    // as a whole. Sample one continuous outline to avoid a seam in the sock.
    // Share a bounded strip of quarter-pixel projections across both legs.
    // Only a previously unseen length needs a resample and a pixel upload.
    const { width: w, height: h } = boot
    const slots = new Uint8Array(32)
    const strip = document.createElement('canvas')
    strip.width = w * slots.length
    strip.height = h
    const ctx = strip.getContext('2d')
    ctx.drawImage(boot, 0, 0)
    const source = ctx.getImageData(0, 0, w, h).data
    const frame = ctx.createImageData(w, h), out = frame.data
    const knee = 17, ankle = 34, stride = 4 * w
    out.set(source.subarray(0, knee * stride))

    function drawBoot(c, length) {
        const key = Math.round(length * 4)
        const slot = key % slots.length
        if (slots[slot] !== key) {
            const distance = key / 4
            for (let y = knee; y < h; y++) {
                const f = y < knee + distance ? knee + (y - knee) * (ankle - knee) / distance : y + ankle - knee - distance
                const row = Math.floor(f), frac = f - row
                let j = stride * y
                if (row >= h - 1) {
                    out.fill(0, j)
                    break
                }
                for (let i = row * stride, end = i + stride; i < end; i += 4, j += 4) {
                    const a = (1 - frac) * source[i + 3], b = frac * source[i + stride + 3], sum = a + b
                    out[j + 3] = sum
                    if (sum < .5) continue
                    for (let k = 0; k < 3; k++) {
                        out[j + k] = (source[i + k] * a + source[i + stride + k] * b) / sum
                    }
                }
            }
            ctx.putImageData(frame, slot * w, 0)
            slots[slot] = key
        }
        c.drawImage(strip, slot * w, 0, w, h, 207, 282, w, h)
    }

    function leg(c, near, s) {
        // Screen left leads. Project the swing in depth and compensate for
        // the pole tilt so the other boot can hang nearly vertically.
        const flex = near ? s.rightReach : s.leftReach
        const lift = near ? s.rightKnee : s.leftKnee
        const x = mix(near ? 254 : 223, near ? 243.5 : 219, s.raise) - 1.15 * lift
        const y = mix(298, near ? 293.5 : 290.6, s.raise) - 1.35 * lift
        const side = sin(flex) * sin(near ? .19 : .24), down = cos(flex)
        const angle = mix(near ? -16 : 0, (near ? 3.6 : 9.3) - .68 * s.pitch, s.raise) + Math.atan2(side, down) / rad
        scope(c, x, y, angle + s.swing * s.raise * (near ? .78 : 1), () => {
            c.translate(-223, -298)
            drawBoot(c, 17 * Math.hypot(side, down))
        })
    }

    function tail(c, s) {
        // The hidden root follows the pelvis. Only the free curl gets the
        // secondary rotation, with the join beneath the coat and the shaft.
        swing(c, 243, 273, s.tail, () => {
            paint(c, 'M238 267 L268 266 L276 286 L250 286 L239 280Z', '#6d3c2f')
            swing(c, 272, 277, s.tip, () => {
                c.translate(4, -1.4)
                c.drawImage(tailArt, 228, 257)
            })
        })
    }

    function coat(c, s) {
        paint(c, 'M209 246 Q230 239 262 248 L267 262 L251 292 L206 287 L199 263Z', black, 2.5)
        swing(c, 260, 270, s.hem * .6, () => c.drawImage(hem, 253, 257))
    }

    function uniform(c, s) {
        leg(c, false, s)
        leg(c, true, s)
        c.save()
        c.translate(236, 270)
        c.transform(1, .061 * s.raise + .023 * (s.leftKnee - s.rightKnee), -.14 * s.raise, 1 - .116 * s.raise - .036 * (s.leftKnee + s.rightKnee), 0, 0)
        c.translate(-236, -270)
        c.drawImage(skirt, 205, 264)
        c.restore()
    }

    function cut(c, d) {
        c.save()
        c.clip(path(d))
        c.drawImage(jacketArt, 160, 207)
        c.restore()
    }

    function jacket(c, s) {
        // Keep the small shoulder opening, the left sleeve, mitten and both
        // locks together on the original upper-body cel. Pivot near her palm.
        c.save()
        c.translate(293, 282)
        c.rotate(s.back * .42 * rad)
        c.scale(1, 1 + s.breath * .018)
        c.translate(-293, -282)
        paint(c, 'M190 197 L285 191 Q296 192 292.8 231 L276 237 L261 243 L254 237 L200 226Z', '#6d3c2f')
        stroke(c, 'M291 204 Q295 215 293.65 226.5', 2.5)
        paint(c, 'M211 217 L263 218 Q266 229 256 237 L256 255 L212 256Z', black)
        cut(c, 'M194 221 L216 217 L254 218 L259 236 L271 227 L280 227 L293 223 L301 236 L289 246 L305 261 L301 269 Q309 280 297 285 L291 286 L284 284 L280 285 L268 274 L259 274 L257 271 Q234 276 212 271 L219 255 L205 260 L200 257 L204 254 Q189 251 190 242 L195 230Z')
        stroke(c, 'M257.5 237 L267.6 229.2', 1.85)
        swing(c, 211, 256, 7 * s.raise + .48 * s.hem - s.back * .42 + 2.4 * s.liftFar, () => {
            c.translate(0, 256)
            c.scale(1, .9)
            c.translate(0, -256)
            cut(c, 'M201 254 L206 258 Q214 257 220 253 L203 318 L184 315 L178 307Z')
        })
        c.restore()
    }

    // A unit gradient is reusable at both ends of the staff.
    let glow
    function aura(c, x, y, r, opacity) {
        if (!glow) {
            glow = c.createRadialGradient(0, 0, 0, 0, 0, 1)
            glow.addColorStop(0, '#99fff8')
            glow.addColorStop(1, '#59e3db00')
        }
        c.save()
        c.translate(x, y)
        c.scale(r, r)
        c.globalAlpha *= opacity
        c.fillStyle = glow
        c.fillRect(-1, -1, 2, 2)
        c.restore()
    }

    function shine(c, x, y, r, alpha, tilt = 0) {
        scope(c, x, y, tilt, () => {
            c.globalAlpha *= alpha
            paint(c, 'M0 -1 Q.09 -.12 .74 0 Q.09 .1 0 1 Q-.09 .1 -.74 0 Q-.09 -.12 0 -1Z', '#45bfb7')
            paint(c, 'M0 -.6 L.24 0 L0 .6 L-.24 0Z', '#e1fffb')
        }, r)
    }

    function magic(c, s, gripX, end) {
        const t = s.time, a = t * pi / 6
        aura(c, end, 294, 15, .78)
        c.save()
        c.translate(gripX - 182.9, 1.45)
        aura(c, 74, 280, 26, .29)
        const blink = .5 + .5 * sin(a * 6 + .72)
        c.save()
        c.globalAlpha *= .13 + .48 * blink
        paint(c, 'M58 274 L76 275 L89 286 L78 286 Z', '#d2fffc')
        c.restore()
        shine(c, 74, 280, 5.6 * blink, .86 * blink, 8)
        shine(c, 52, 240 + 3 * sin(3 * a), 6.8, .5 + .4 * cos(4 * a), 18)
        shine(c, 97, 333 + 4 * sin(3 * a + .6), 4.6, .5 + .4 * sin(5 * a), -5)
        c.restore()
        shine(c, end + 2, 294, 5.2 + 1.3 * cos(a * 6), 1, 6)
    }

    return (c, s, progress, yaw, trail) => {
        const u = progress, t = s.time
        const tilt = s.tilt
        const kick = .025 * pulse(u, .04, .3) - .035 * pulse(u, .72, .2)
        const turn = ease(.18, .765, u)
        const sitDown = ease(.37, .87, u)
        const extend = ease(.34, .73, u)
        const settle = pulse(u, .70, .25) - .36 * pulse(u, .91, .09)
        const tuck = pulse(u, .25, .53)
        const swish = pulse(u, .14, .38) - .63 * pulse(u, .51, .38)
        const standing = 1 - ease(0, .54, u)
        s.head = s.head * (1 - standing) + standing * (.4 * sin(pi * t / 2) + 1.2 * s.look) - 3 * swish + settle * 2.4
        s.back *= .35 + .65 * turn
        s.breath *= .65 + .35 * turn
        s.hem += swish * 3.5
        s.tail = s.tail * (.42 + .58 * turn) + swish * 5 + settle * 3
        s.tip = s.tip * (.28 + .72 * turn) - tuck * 4
        s.left += 3.2 * swish - 3.3 * settle + tilt * .38
        s.right += 2.6 * swish + 2.1 * settle + tilt * .3
        s.earL -= 3.8 * swish + settle * 3
        s.earR += 3.6 * swish + settle * 3
        s.leftKnee = s.leftKnee * sitDown + tuck * 1.1
        s.rightKnee = s.rightKnee * sitDown + tuck * .65
        s.leftReach = mix(.06, s.leftReach, sitDown) + tuck * .59 - .11 * settle
        s.rightReach = mix(.04, s.rightReach, sitDown) + tuck * .39 - .05 * settle
        s.liftFar = s.liftFar * sitDown + tuck * 1.28
        s.raise = sitDown
        s.eyeY += tuck * 1.25
        const sit = seat(s, turn)
        // Foreshorten the two exposed ends as the pole turns into depth.
        // The span under the hands stays intact on both sides of the flip.
        const end = mix(sit.grip + 42, 362 - 54 * yaw, extend)
        const spin = mix(.33 * sin(pi * t / 2) + 2.6 * s.look, s.pitch, sitDown) + tilt - 6.7 * swish + 1.35 * settle
        scope(c, 310, 160, spin, () => {
            c.translate(-239, -149)
            if (u > .55 && yaw < .75 && s.sleep < 1) {
                perch(c, sit, () => trail.draw(end, ease(.55, .88, u) * (1 - smooth(yaw / .75)) * (1 - s.sleep)))
            }
            tail(c, s)
            coat(c, s)
            perch(c, sit, () => {
                shaft(c, sit, end)
                rightArm(c, sit.grip)
            })
            uniform(c, s)
            jacket(c, s)
            scope(c, 236 + s.back * .77 - 1.5 * s.look, 230 - 1.7 * s.breath - 1.6 * s.look + 2.7 * settle + s.nod, s.head, () => {
                c.translate(-234, -231)
                drawHead(c, s)
            })
            perch(c, sit, () => {
                c.save()
                c.translate(sit.grip, 294)
                c.scale(1 - .94 * yaw, 1)
                c.translate(-sit.grip, -294)
                staffHead(c, sit.grip)
                c.restore()
                if (u > .44 && yaw < .35) {
                    c.save()
                    c.globalAlpha *= ease(.44, .82, u) * (1 - yaw / .35)
                    if (s.sleep) aura(c, end, 294, 11, .52 * s.sleep)
                    if (s.sleep < 1) {
                        c.globalAlpha *= 1 - s.sleep
                        magic(c, s, sit.grip, end)
                    }
                    c.restore()
                }
            })
        }, 1 - .18 * kick - .08 * yaw, 1 + kick)
    }
}
