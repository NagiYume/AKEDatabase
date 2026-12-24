// Track the actual staff tip in client pixels. A short velocity filter follows
// the root of the plume, while the end remembers a little more of the turn.
export function createTrail(c) {
    const air = c.createLinearGradient(0, 0, 1, 0)
    air.addColorStop(0, '#76f7ef')
    air.addColorStop(.4, '#43c6c0b8')
    air.addColorStop(1, '#39bdb500')
    let lastX, lastY, vx = 0, vy = 0, lagX = 0, lagY = 0, phase = 0
    let dt, left, top, scale

    function position(x, y, z, seconds, reset) {
        left = x
        top = y
        scale = z
        dt = seconds
        if (reset || !dt) lastX = undefined
    }

    function draw(end, opacity) {
        // The current matrix includes the wrist rotation, body roll and mirror.
        const m = c.getTransform()
        const px = m.a * end + m.c * 294 + m.e
        const py = m.b * end + m.d * 294 + m.f
        const x = left + px * scale, y = top + py * scale
        if (lastX === undefined || Math.hypot(x - lastX, y - lastY) > 200) {
            vx = vy = lagX = lagY = 0
        } else {
            const fast = 1 - Math.exp(-dt * 32)
            const slow = 1 - Math.exp(-dt * 12)
            vx += ((x - lastX) / dt - vx) * fast
            vy += ((y - lastY) / dt - vy) * fast
            lagX += (vx - lagX) * slow
            lagY += (vy - lagY) * slow
        }
        lastX = x
        lastY = y

        // Project the motion back onto the pole. Even when reversing, the
        // ribbon exits the nozzle first and never folds through the sitter.
        const energy = Math.min(1, Math.hypot(lagX, lagY) / 620)
        const along = -(lagX * m.a + lagY * m.b)
        const across = -(lagX * m.c + lagY * m.d)
        const length = Math.max(14, Math.min(134, 24 + energy * 36 + along * .12))
        const bend = Math.max(-72, Math.min(72, -(vx * m.c + vy * m.d) * .075))
        const drift = Math.max(-110, Math.min(110, across * .16))

        // Fit both the curve and its control points inside this small canvas.
        // No larger overlay or per-particle DOM nodes are needed.
        const marginX = Math.min(px, c.canvas.width - px) - 10
        const marginY = Math.min(py, c.canvas.height - py) - 10
        const spread = Math.max(Math.abs(bend), Math.abs(drift))
        const fit = Math.min(1,
            marginX / (Math.abs(m.a) * length + Math.abs(m.c) * spread + 1),
            marginY / (Math.abs(m.b) * length + Math.abs(m.d) * spread + 1))
        if (fit <= 0) return

        const r = 2.5 + energy * 4.5
        const wave = Math.sin(phase * Math.PI * 2) * (1 + energy * 2)
        c.save()
        c.translate(end, 294)
        c.scale(fit, fit)
        c.globalAlpha *= opacity * (.58 + .42 * energy)
        c.fillStyle = air
        c.save()
        c.scale(length, 1)
        c.beginPath()
        c.moveTo(0, -r)
        c.bezierCurveTo(.28, -r, .52, bend - r + wave, 1, drift)
        c.bezierCurveTo(.52, bend + r + wave, .28, r, 0, r)
        c.fill()
        c.beginPath()
        c.moveTo(.1, r + 3)
        c.bezierCurveTo(.34, r + 3, .55, bend + 10, .9, drift + 3)
        c.bezierCurveTo(.55, bend + 7, .34, r + 1, .1, r + 3)
        c.fill()
        c.restore()

        // Sample the same cubic for the sparks. Faster flight sheds them sooner.
        phase = (phase + dt * (.6 + 2.1 * energy)) % 1
        if (energy > .04) {
            c.fillStyle = '#41c9c2'
            c.globalAlpha *= energy
            c.beginPath()
            for (let i = 0; i < 5; i++) {
                const p = (phase + i / 5) % 1, q = 1 - p
                const u = 3 * p * q * q, v = 3 * p * p * q, w = p * p * p
                const sx = length * (.28 * u + .52 * v + w)
                const sy = bend * v + drift * w + 10 * Math.sin(i * 9 + p * 3) * p
                const size = (i % 2 ? 2.6 : 1.8) * Math.sin(Math.PI * p)
                c.moveTo(sx + size, sy)
                c.arc(sx, sy, size, 0, Math.PI * 2)
            }
            c.fill()
        }
        c.restore()
    }

    return { position, draw }
}
