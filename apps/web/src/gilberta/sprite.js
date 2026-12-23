// Coordinates are in the 408 × 336 "jie" activity frames. Keep the hair, ear
// roots and face on one texture so that a turn cannot open a seam between them.
const radians = Math.PI / 180
const width = 408
const height = 336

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

function separate(image) {
    const staff = new Path2D('M38 13 H137 L136 103 L147.5 140 L139 176 L163 222 Q177 219 177 232 Q187 244 178 250 L191 275 L182 278 L176 266 L169 251 L166 258 L152 256 L155 244 Q146 232 155 225 L130 177 L119 162 H37Z')
    const coat = new Path2D('M154 251 L167 238 L174 225 L173 213 L186 215 V222 Q200 234 231 234 Q260 234 281 218 Q298 222 315 204 L303 230 V251 L329 283 L355 330 H154Z')
    const hand = layer()
    hand.clip(staff)
    hand.drawImage(image, 0, 0)

    const body = layer()
    // Continue the collar and cuff underneath the moving edges.
    fill(body, 'M194 219 L268 211 L278 222 L270 233 L258 237 L225 241 L194 227Z', '#272425')
    fill(body, 'M218 225 L257 220 L254 236 Q237 244 219 238Z', '#a49e9b')
    fill(body, 'M191 217 H213 L209 238 L194 228 Z M261 215 L292 207 L291 223 L267 233Z', '#6d3c2f')
    fill(body, 'M163 230 Q178 221 192 235 L182 258 L170 256Z', '#272425')
    fill(body, 'M169 229 Q179 224 188 232 L182 251 L175 256Z', '#e25d50')
    body.globalCompositeOperation = 'destination-in'
    body.drawImage(image, 0, 0)
    body.globalCompositeOperation = 'source-over'
    body.clip(coat)
    const behindStaff = new Path2D()
    behindStaff.rect(0, 0, width, height)
    behindStaff.addPath(staff)
    body.clip(behindStaff, 'evenodd')
    body.drawImage(image, 0, 0)

    const head = layer()
    head.drawImage(image, 0, 0)
    head.globalCompositeOperation = 'destination-out'
    head.fill(coat)
    head.fill(staff)
    head.globalCompositeOperation = 'destination-over'
    head.save()
    head.clip(staff)
    fill(head, 'M136 130 L155 145 L170 174 L165 222 L143 213 L129 188 L126 173Z', '#a47563')
    fill(head, 'M146 232 L169 226 L164 245 L141 248Z', '#6d3c2f')
    fill(head, 'M141 181 L168 182 L172 225 L165 242 L148 236Z', '#a47563')
    head.globalCompositeOperation = 'destination-in'
    head.drawImage(image, 0, 0)
    head.restore()
    return { body: body.canvas, hand: hand.canvas, head }
}

function eyelid(image, level) {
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
        lid.drawImage(image, 0, 0)
        lid.restore()
        lid.stroke(new Path2D(`M188 ${y} Q203 ${y - 3} 219 ${y + 1} M246 ${y + 1} Q263 ${y - 3} 280 ${y - 1}`))
    }
    return lid.canvas
}

function smooth(lo, hi, value) {
    const f = Math.min(1, Math.max(0, (value - lo) / (hi - lo)))
    return f * f * (3 - 2 * f)
}

// Only the tips of the ears and ponytails move. Precompute the falloff and
// weighted pivot offsets once, and only visit those pixels during playback.
function field(key, cx, cy, left, top, right, bottom, weight) {
    const gaze = key === 'gaze'
    const indices = [], xs = [], ys = []
    for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
            const amount = weight(x, y)
            if (!amount) continue
            indices.push(y * width + x)
            xs.push(gaze ? amount : (x - cx) * amount)
            if (!gaze) ys.push((y - cy) * amount)
        }
    }
    return {
        key, indices: Int32Array.from(indices), xs: Float32Array.from(xs), ys: Float32Array.from(ys),
        previousX: 0, previousY: 0
    }
}

function createFields() {
    return [
        field('earL', 208, 94, 165, 35, 241, 81, (_, y) => 1 - smooth(59, 81, y)),
        field('earR', 275, 96, 240, 35, 312, 81, (_, y) => 1 - smooth(59, 81, y)),
        field('left', 156, 137, 95, 164, 179, 288, (x, y) => {
            const edge = 147 + 30 * smooth(190, 221, y)
            return smooth(164, 219, y) * (1 - smooth(edge - 18, edge, x))
        }),
        field('right', 325, 138, 298, 166, 395, 286, (x, y) => {
            const edge = 330 + 6 * smooth(184, 201, y) - 37 * smooth(204, 232, y)
            return smooth(166, 217, y) * smooth(edge, edge + 13, x)
        }),
        field('gaze', 0, 0, 189, 173, 281, 213, (x, y) => {
            const center = x < 233 ? 205 : 262
            return (1 - smooth(12, 16, Math.abs(x - center))) * smooth(174, 183, y) * (1 - smooth(204, 212, y))
        })
    ]
}

function animateHead(head) {
    const fields = createFields()
    const frame = head.getImageData(0, 0, width, height)
    const pixels = frame.data
    const source = pixels.slice()
    const colors = new Uint32Array(source.buffer)
    const output = new Uint32Array(pixels.buffer)

    // Always interpolate the original texture. Alpha-weighted samples keep the
    // contour clean over both the light and dark themes.
    function sample(index, dx, dy) {
        const x = Math.floor(dx), y = Math.floor(dy)
        const q = index + x + y * width
        const color = colors[q]
        if (color === colors[q + 1] && color === colors[q + width] && color === colors[q + width + 1]) {
            output[index] = color
            return
        }
        const fx = dx - x, fy = dy - y
        const i = q * 4, k = i + 4 * width, dest = index * 4
        const a = (1 - fx) * (1 - fy) * source[i + 3], b = fx * (1 - fy) * source[i + 7]
        const c = (1 - fx) * fy * source[k + 3], d = fx * fy * source[k + 7]
        const alpha = a + b + c + d
        if (alpha < .5) {
            output[index] = 0
            return
        }
        for (let channel = 0; channel < 3; channel++) {
            pixels[dest + channel] = (a * source[i + channel] + b * source[i + channel + 4]
                + c * source[k + channel] + d * source[k + channel + 4]) / alpha
        }
        pixels[dest + 3] = alpha
    }

    return pose => {
        let dirty = false
        for (const zone of fields) {
            const { key, indices, xs, ys } = zone
            const gaze = key === 'gaze'
            const x = gaze ? (pose.blink ? 0 : pose.eyeX) : pose[key] * radians
            const y = gaze && !pose.blink ? pose.eyeY : 0
            if (x === zone.previousX && y === zone.previousY) continue
            zone.previousX = x
            zone.previousY = y
            dirty = true
            if (!x && !y) {
                for (const index of indices) output[index] = colors[index]
            } else if (gaze) {
                for (let j = 0; j < indices.length; j++) sample(indices[j], -x * xs[j], -y * xs[j])
            } else {
                const sin = Math.sin(x), cos = Math.cos(x) - 1
                for (let j = 0; j < indices.length; j++) {
                    sample(indices[j], xs[j] * cos + ys[j] * sin, ys[j] * cos - xs[j] * sin)
                }
            }
        }
        if (dirty) head.putImageData(frame, 0, 0, 95, 35, 300, 253)
        return head.canvas
    }
}

export function createSprite(image) {
    const { body, hand, head } = separate(image)
    const hairAndEyes = animateHead(head)
    const lashes = [1, 2, 3].map(level => eyelid(image, level))
    return (context, pose) => {
        context.drawImage(body, 0, 0)
        context.save()
        context.translate(234 + pose.nod, 231 + pose.lift)
        context.rotate(pose.turn * radians)
        context.translate(-234, -231)
        context.drawImage(hairAndEyes(pose), 0, 0)
        if (pose.blink) context.drawImage(lashes[pose.blink - 1], 180, 164)
        context.restore()
        context.save()
        context.translate(165, 235 + pose.hand)
        context.rotate(pose.staff * radians)
        context.translate(-165, -235)
        context.drawImage(hand, 0, 0)
        context.restore()
    }
}
