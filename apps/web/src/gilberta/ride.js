import { createTrail } from './trail.js'
import { createFlightMotion, pulse, smooth, surprise } from './motion.js'
import { chooseLanding, watchReading } from './landing.js'

const idleSeconds = 45
const maxGlide = 48
const turnDistance = 44
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const mix = (from, to, amount) => from + (to - from) * amount

// Use the actual face anchor of the cropped 292 × 185 stage. All drag and
// docking coordinates stay in client pixels, including after a sidebar resize.
export function createRide(canvas, button, paint, rest) {
    const anchor = canvas.parentElement
    const viewport = anchor.closest('.main-content')
    const context = canvas.getContext('2d')
    const trail = createTrail(context)
    const motion = createFlightMotion()
    // A pickup that wakes her already has a reaction, timed to the eyes opening.
    const reactToLift = !rest.wakeReaction
    const pointer = { x: 0, y: 0, weight: 0 }
    let home, bounds, scale, dirty, lastScale
    let progress = 0, hold = 0, behind = 0
    let facingRight = false, turn = 0, idle = 0, settling = 0
    let landingDelay = -1
    let x, y, destX, destY, goal = 0
    let offsetX = 0, offsetY = 0, lastLeft, lastTop, positioned = false

    function measure() {
        const rect = anchor.getBoundingClientRect()
        const k = rect.width / 292
        home = { x: rect.left + 146 * k, y: rect.top + 132 * k, edge: rect.bottom, k }
        // Some containers establish a local origin for fixed descendants.
        // Recheck it only on a layout change, using the last applied translation.
        if (lastLeft != null && anchor.classList.contains('is-away')) {
            const box = canvas.getBoundingClientRect()
            offsetX = box.left - lastLeft
            offsetY = box.top - lastTop
            positioned = true
        }
        const area = viewport.getBoundingClientRect()
        const w = viewport.clientWidth, h = viewport.clientHeight
        // Reserve room for either end of the pole. Changing direction must
        // never push the head away from the point held by the user.
        scale = Math.min(.42, k * 1.2, w / 640, h / 440)
        bounds = {
            left: area.left + 310 * scale, right: area.left + w - 310 * scale,
            ceiling: area.top, top: area.top + 150 * scale, bottom: area.top + h - 232 * scale
        }
        dirty = false
    }

    function invalidate() {
        dirty = true
        landingDelay = .14
        lookAway()
    }

    function lookAway() {
        pointer.weight = behind = 0
    }

    // Use the stable face anchor, excluding the floating offset. No layout read
    // and no change to the draggable hit area while her eyes track the pointer.
    function lookAt(clientX, clientY) {
        if (goal !== 1 || progress < .95 || !scale) return false
        const dx = clientX - x, dy = clientY - y
        const distanceSquared = dx * dx + dy * dy
        if (distanceSquared >= (220 * scale) ** 2) {
            lookAway()
            return false
        }
        pointer.x = dx / scale
        pointer.y = dy / scale
        pointer.weight = 1 - smooth((Math.sqrt(distanceSquared) / scale - 165) / 55)
        return true
    }

    function move(event, grip) {
        if (dirty) measure()
        const dx = event.clientX - grip.x, dy = event.clientY - grip.y
        if (dx || dy) {
            // Keep drawing through the last bit of follow-through. A stationary
            // pointer with capture does not need the full drag frame rate.
            settling = .2
            // A 32 ms velocity filter, independent of pointer report rate.
            // Movements sharing a timestamp belong to the same time interval.
            const ms = Math.max(0, event.timeStamp - grip.time)
            const weight = -Math.expm1(-ms / 32)
            if (ms) grip.gain = 1000 * weight / ms
            const gain = grip.gain ?? 0
            grip.vx = (1 - weight) * grip.vx + dx * gain
            grip.vy = (1 - weight) * grip.vy + dy * gain
            grip.x = event.clientX
            grip.y = event.clientY
            grip.time = event.timeStamp

            // Measure travel since the last extremum, not every small reversal.
            grip.extreme = facingRight ? Math.max(grip.extreme, grip.x) : Math.min(grip.extreme, grip.x)
            if (Math.abs(grip.x - grip.extreme) >= turnDistance) {
                facingRight = !facingRight
                grip.extreme = grip.x
            }
        }
        destX = event.clientX - grip.dx
        destY = event.clientY - grip.dy
        const distance = Math.hypot((destX - home.x) / 125, (destY - home.y) / 105)
        grip.near = distance < home.k
        // A small tug lifts her slightly. Once clear, she stays seated all
        // the way back to the wordmark until the pointer is released.
        if (goal < 1) goal = grip.detached || !grip.near ? 1 : .17 * distance / home.k
    }

    function release(near, grip, time) {
        lookAway()
        dirty = true
        idle = 0
        goal = near ? 0 : 1
        landingDelay = near ? -1 : 0
        if (near) {
            facingRight = false
            return
        }
        settling = .4
        if (!grip) return
        const speed = Math.hypot(grip.vx, grip.vy)
        const recent = 1 - smooth((time - grip.time) / 85)
        if (speed <= 75 || !recent) return
        const distance = Math.min(maxGlide, (speed - 75) * .066) * recent
        destX += distance * grip.vx / speed
        destY += distance * grip.vy / speed
    }

    // Only the small drawing surface travels. The original anchor remains
    // measurable behind Data, and only the head button accepts pointer input.
    function place(node, left, top, width, height, resizing) {
        // Leave transform to the CSS hide/reveal transition behind Data.
        const tx = left - offsetX, ty = top - offsetY
        if (node === canvas) {
            lastLeft = tx
            lastTop = ty
        }
        node.style.translate = `${tx}px ${ty}px`
        if (resizing) {
            node.style.width = `${width}px`
            node.style.height = `${height}px`
        }
    }

    function tick(t, elapsed, held, lettersMoving) {
        // Cap the physics step, not the time spent visibly away from Data.
        const dt = Math.min(elapsed, .1)
        // The first tick uses the initial measurement. Calibrate after placing the canvas.
        if (dirty || (!positioned && lastLeft != null)) measure()
        if (held) idle = 0
        else if (goal === 1) {
            idle += elapsed
            if (idle >= idleSeconds) release(true)
        }

        // Wait for a deliberate pause beyond the far ear, not a passing cursor.
        const pastEar = (facingRight ? -pointer.x : pointer.x) > 120
        behind = !held && !settling && pointer.weight > .45 && pastEar ? behind + dt : 0
        if (behind >= .34) {
            facingRight = !facingRight
            behind = 0
        }

        // Complete the turn while seated so the upright staff always returns
        // to the original side of the wordmark.
        const step = dt * (1 + .48 * (1 - progress))
        if (goal || (!lettersMoving && !turn)) progress += clamp(goal - progress, -step, step)
        if (!progress && !held && !lettersMoving && !goal) return false
        const turnGoal = facingRight && progress >= .8 ? 1 : 0
        turn += clamp(turnGoal - turn, -dt / .3, dt / .3)
        const mirrored = turn >= .5
        const yaw = Math.sin(Math.PI * turn) ** 2

        destX = clamp(destX, bounds.left, bounds.right)
        destY = clamp(destY, bounds.top, bounds.bottom)
        if (!held && goal === 1 && landingDelay >= 0) {
            landingDelay -= dt
            if (landingDelay <= 0) {
                const target = chooseLanding(viewport, bounds, scale, destX, destY)
                if (target.x !== destX || target.y !== destY) settling = .4
                destX = target.x
                destY = target.y
                landingDelay = -1
            }
        }

        const rate = 1 - Math.exp(-dt * 15)
        hold = mix(hold, Number(held), rate)
        settling = Math.max(0, settling - dt)
        const follow = 1 - Math.exp(-dt * (held ? 36 : 10))
        const lastX = x, lastY = y
        x = clamp(mix(x, destX, follow), bounds.left, bounds.right)
        y = clamp(mix(y, destY, follow), bounds.top, bounds.bottom)

        // Rise while still small. The home header has much less clearance
        // above the lowercase letters than a full-size floating character.
        const direction = mirrored ? -1 : 1
        const perSecond = dt && goal ? 1 / dt : 0
        const pose = motion(t, dt, (x - lastX) * perSecond, (y - lastY) * perSecond, direction, pointer)
        rest.apply(pose, true)
        if (reactToLift && goal === 1 && progress < .5) pose.mouth = surprise(progress)
        if (yaw > .74) pose.blink = 3
        const lift = smooth(progress / .3)
        const free = smooth((progress - .24) / .43)
        const z = mix(.575 * home.k, scale, smooth((progress - .25) / .65))
        const crest = Math.max(bounds.ceiling + 133 * z, home.edge - 204 * z)
        const cx = mix(home.x, x, smooth(progress / .47)) + z * pose.x * free * (1 - hold)
        const homeY = Math.max(home.y, bounds.ceiling - 160 * z)
        const cy = mix(mix(homeY, crest, lift), y, free) + z * (pose.y * free * (1 - hold) - 13 * yaw
            + 9 * pulse(progress, .717, .202) - 2.6 * pulse(progress, .91, .09))
        const left = cx - (mirrored ? 250 : 310) * z, top = cy - 160 * z
        place(canvas, left, top, canvas.width * z, canvas.height * z, z !== lastScale)
        place(button, cx - 117 * z, cy - 102 * z, 234 * z, 212 * z, z !== lastScale)
        lastScale = z
        trail.position(left, top, z, dt, progress <= .55 || yaw >= .75 || pose.sleep === 1)

        context.clearRect(0, 0, canvas.width, canvas.height)
        context.save()
        if (progress < .36) {
            const edge = 160 + (home.edge - cy) / z
            context.beginPath()
            context.rect(0, 0, canvas.width, mix(edge, canvas.height, smooth((progress - .13) / .23)))
            context.clip()
        }
        if (mirrored) {
            context.translate(canvas.width, 0)
            context.scale(-1, 1)
        }
        paint(context, pose, progress, yaw, trail)
        context.restore()
        return true
    }

    function dispose() {
        stopReading()
        observer.disconnect()
        viewport.removeEventListener('scroll', invalidate)
        canvas.removeAttribute('style')
        button.removeAttribute('style')
        canvas.width = 292
        canvas.height = 185
    }

    measure()
    x = destX = home.x
    y = destY = home.y
    canvas.width = 560
    canvas.height = 416
    const stopReading = watchReading(viewport, canvas)
    const observer = new ResizeObserver(invalidate)
    observer.observe(viewport)
    observer.observe(anchor)
    viewport.addEventListener('scroll', invalidate, { passive: true })
    return {
        move, release, tick, dispose, lookAt, lookAway,
        get busy() { return progress !== goal || (turn > 0 && turn < 1) || settling > 0 }
    }
}
