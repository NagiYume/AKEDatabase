// Coordinates are in the 408 × 336 "jie" activity frames. Keep the hair, ear
// roots and face on one texture so that a turn cannot open a seam between them.
import { smooth } from './motion.js'

const radians = Math.PI / 180
const width = 408
const height = 336
// A 4 px gutter separates the 48 × 72 eye from the column of 24 × 18
// mouths to prevent color bleed when the head tilts.
const mouthRows = { smile: 0, open: 20, small: 40 }

function layer(w = width, h = height) {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    return canvas.getContext('2d')
}

function fill(context, path, color) {
    context.fillStyle = color
    context.fill(new Path2D(path))
}

function eyelid(head, level) {
    const lid = layer(108, 52)
    lid.translate(-180, -164)
    const left = 'M185.2 184L193.8 171Q200 168 207.1 169.4Q212.5 181 224.4 187L224 212Q203 213 189.6 209Z'
    const right = 'M240.2 184L246.8 169.5Q257 165 269 169L282.3 181Q284 193 278 210Q265 213 243 212Z'
    lid.clip(new Path2D(left + right))
    lid.fillStyle = '#ffeee1'
    lid.fillRect(181, 164, 108, 50)
    fill(lid, 'M181 163H211V173Q192 170 184 185Z M240 162H274V169Q254 166 247 174L240 184Z', '#ffd9be')
    for (const x of [201, 267]) {
        lid.beginPath()
        lid.ellipse(x, 219, 11, 10, 0, 0, Math.PI * 2)
        lid.fill()
    }
    lid.strokeStyle = '#190e0b'
    lid.lineCap = 'round'
    lid.lineWidth = 3.7
    if (level === 3) {
        lid.stroke(new Path2D('M190 193 Q203 203 216 194 M248 194 Q262 203 277 192'))
    } else {
        const y = level === 2 ? 196 : 187
        lid.save()
        lid.clip(new Path2D(`M180 ${y} Q205 ${y - 2} 226 ${y} H242 Q261 ${y - 2} 284 ${y} V215 H180Z`))
        lid.drawImage(head, 82, 27)
        lid.restore()
        lid.stroke(new Path2D(`M188 ${y} Q203 ${y - 3} 219 ${y + 1} M246 ${y + 1} Q263 ${y - 3} 280 ${y - 1}`))
    }
    return lid.canvas
}

const falloff = (lo, hi, value) => smooth((value - lo) / (hi - lo))

// Only the tips of the ears and ponytails move. Precompute the falloff and
// weighted pivot offsets once, and only visit those pixels during playback.
function field(key, cx, cy, left, top, right, bottom, weight) {
    const gaze = key === 'gaze'
    const indices = [], targets = [], xs = [], ys = []
    const w = right - left, h = bottom - top
    for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
            const amount = weight(x, y)
            if (!amount) continue
            indices.push(y * width + x)
            targets.push((y - top) * w + x - left)
            xs.push(gaze ? amount : (x - cx) * amount)
            if (!gaze) ys.push((y - cy) * amount)
        }
    }
    return {
        key, left, top, w, h, indices: Int32Array.from(indices), targets: Uint16Array.from(targets), xs: Float32Array.from(xs), ys: Float32Array.from(ys),
        previousX: 0, previousY: 0
    }
}

function createFields() {
    return [
        field('earL', 208, 94, 165, 35, 241, 81, (_, y) => 1 - falloff(59, 81, y)),
        field('earR', 275, 96, 240, 35, 312, 81, (_, y) => 1 - falloff(59, 81, y)),
        field('left', 156, 137, 95, 164, 179, 288, (x, y) => {
            const edge = 147 + 30 * falloff(190, 221, y)
            return falloff(164, 219, y) * (1 - falloff(edge - 18, edge, x))
        }),
        field('right', 325, 138, 298, 166, 395, 286, (x, y) => {
            const edge = 330 + 6 * falloff(184, 201, y) - 37 * falloff(204, 232, y)
            return falloff(166, 217, y) * falloff(edge, edge + 13, x)
        }),
        field('gaze', 0, 0, 189, 173, 281, 213, (x, y) => {
            const center = x < 233 ? 205 : 262
            return (1 - falloff(12, 16, Math.abs(x - center))) * falloff(174, 183, y) * (1 - falloff(204, 212, y))
        })
    ]
}

function animateHead(head) {
    const fields = createFields()
    const source = head.getImageData(0, 0, width, height).data
    const colors = new Uint32Array(source.buffer)
    // Each field owns a tightly cropped buffer. Preserve all untouched texels,
    // including those at the fixed ear roots and the ponytail seams.
    for (const zone of fields) {
        const { left, top, w, h } = zone
        zone.frame = head.createImageData(w, h)
        zone.pixels = zone.frame.data
        zone.output = new Uint32Array(zone.pixels.buffer)
        for (let row = 0; row < h; row++) {
            const start = (top + row) * width + left
            zone.output.set(colors.subarray(start, start + w), row * w)
        }
    }

    // Always interpolate the original texture. Alpha-weighted samples keep the
    // contour clean over both the light and dark themes.
    function sample(zone, j, dx, dy) {
        const x = Math.floor(dx), y = Math.floor(dy)
        const q = zone.indices[j] + x + y * width
        const index = zone.targets[j]
        const color = colors[q]
        if (color === colors[q + 1] && color === colors[q + width] && color === colors[q + width + 1]) {
            zone.output[index] = color
            return
        }
        const pixels = zone.pixels
        const fx = dx - x, fy = dy - y
        const i = q * 4, k = i + 4 * width, dest = index * 4
        const a = (1 - fx) * (1 - fy) * source[i + 3], b = fx * (1 - fy) * source[i + 7]
        const c = (1 - fx) * fy * source[k + 3], d = fx * fy * source[k + 7]
        const alpha = a + b + c + d
        if (alpha < .5) {
            zone.output[index] = 0
            return
        }
        for (let channel = 0; channel < 3; channel++) {
            pixels[dest + channel] = (a * source[i + channel] + b * source[i + channel + 4]
                + c * source[k + channel] + d * source[k + channel + 4]) / alpha
        }
        pixels[dest + 3] = alpha
    }

    return pose => {
        for (const zone of fields) {
            const { key, indices, xs, ys } = zone
            const gaze = key === 'gaze'
            // Quantize only the local deformation, never the global pose.
            // Even at the longest lock the error stays under 0.1 CSS pixel.
            const x = gaze ? (pose.blink ? 0 : Math.round(pose.eyeX * 8) / 8)
                : Math.round(pose[key] * 8) / 8 * radians
            const y = gaze && !pose.blink ? Math.round(pose.eyeY * 8) / 8 : 0
            if (x === zone.previousX && y === zone.previousY) continue
            zone.previousX = x
            zone.previousY = y
            if (!x && !y) {
                for (let j = 0; j < indices.length; j++) zone.output[zone.targets[j]] = colors[indices[j]]
            } else if (gaze) {
                for (let j = 0; j < indices.length; j++) sample(zone, j, -x * xs[j], -y * xs[j])
            } else {
                const sin = Math.sin(x), cos = Math.cos(x) - 1
                for (let j = 0; j < indices.length; j++) {
                    sample(zone, j, xs[j] * cos + ys[j] * sin, ys[j] * cos - xs[j] * sin)
                }
            }
            head.putImageData(zone.frame, zone.left, zone.top)
        }
        return head.canvas
    }
}

// Pre-cut at the original coordinates. The left ponytail continues behind
// the upright staff so rotating it away doesn't reveal a missing strip.
export function createSprite({ head, expressions, coat, staff }) {
    const plate = layer()
    plate.drawImage(head, 82, 27)
    const hairAndEyes = animateHead(plate)
    const lashes = [1, 2, 3].map(level => eyelid(head, level))

    function drawHead(context, pose) {
        context.drawImage(hairAndEyes(pose), 0, 0)
        if (pose.blink) {
            context.drawImage(lashes[pose.blink - 1], 180, 164)
        } else if (pose.squint) {
            // Use the existing in-between lids on one side. The other eye keeps tracking.
            if (pose.squint < 3) context.drawImage(lashes[pose.squint - 1], 0, 0, 48, 52, 180, 164, 48, 52)
            else context.drawImage(expressions, 0, 0, 48, 72, 178, 146, 48, 72)
        }
        if (pose.mouth) context.drawImage(expressions, 52, mouthRows[pose.mouth], 24, 18, 222, 209, 24, 18)
    }

    function peek(context, pose) {
        context.drawImage(coat, 160, 207)
        context.save()
        context.translate(234 + pose.nod, 231 + pose.lift)
        context.rotate(pose.turn * radians)
        context.translate(-234, -231)
        drawHead(context, pose)
        context.restore()
        context.save()
        context.translate(165, 235 + pose.hand)
        context.rotate(pose.staff * radians)
        context.translate(-165, -235)
        context.drawImage(staff, 50, 22)
        context.restore()
    }
    return { peek, drawHead }
}
