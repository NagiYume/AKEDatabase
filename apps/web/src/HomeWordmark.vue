<script setup>
import { defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import BrandArtwork from './BrandArtwork.vue'
import idle from './gilberta/idle.png'

defineProps({ showMascot: { type: Boolean, default: true } })
const HomeGilberta = defineAsyncComponent(() => import('./HomeGilberta.vue'))
const staticMascot = ref(false)
const inFlight = ref(false)
const heldIndex = ref(-1)

// B-Vector/wordmark.svg is 630 × 109. Cut through the gaps at mid-height,
// where the 10° slant crosses each upright physics box (100 units per em).
const cuts = [0, 112, 210, 293, 391, 476, 541, 630]
const letters = cuts.slice(0, -1).map((start, index) => ({
    '--letter-offset': -start / 100 + 'em',
    '--letter-width': (cuts[index + 1] - start) / 100 + 'em'
}))

const wordmark = ref(null)
const canFling = window.matchMedia(
    '(min-width: 1101px) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)'
)
const interactive = ref(canFling.matches)
const maxSpeed = 1650
const maxSpin = 10
const hoverTime = .12
const descentTime = .4
const bodies = []
let bounds
let drag = null
let frame = 0
let previousTime = 0
let returnTimer
let returning = false
let listeners
let resizeObserver

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
const smoothStep = p => p * p * (3 - 2 * p)

function prepare() {
    // Static slots stay in the header. Only their non-interactive glyphs travel.
    const root = wordmark.value
    const viewport = root.closest('.main-content')
    const area = viewport.getBoundingClientRect()
    const { clientWidth, clientHeight } = viewport
    bounds = { left: area.left, right: area.left + clientWidth, top: area.top, bottom: area.top + clientHeight }
    const mark = root.getBoundingClientRect()
    if (mark.top < bounds.top || mark.bottom > bounds.bottom) return false

    for (const slot of root.querySelectorAll('.home-wordmark__slot')) {
        const rect = slot.getBoundingClientRect()
        const x = rect.left + rect.width / 2
        const y = rect.top + rect.height / 2
        const halfWidth = rect.width / 2
        const halfHeight = rect.height / 2
        bodies.push({
            slot, glyph: slot.firstElementChild, halfWidth, halfHeight,
            inverseInertia: 3 / (halfWidth ** 2 + halfHeight ** 2),
            homeX: x, homeY: y, lastX: x, lastY: y, x, y, vx: 0, vy: 0, angle: 0, spin: 0
        })
    }

    listeners = new AbortController()
    const { signal } = listeners
    viewport.querySelector('#homeSearchInput')?.addEventListener('focus', recall, { signal })
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !event.defaultPrevented && !event.isComposing) recall()
    }, { signal })
    // Only scrolling the page changes the letter positions relative to the viewport.
    viewport.addEventListener('scroll', reset, { signal, passive: true })
    document.addEventListener('visibilitychange', reset, { signal })
    window.addEventListener('blur', reset, { signal })
    resizeObserver = new ResizeObserver(() => {
        const rect = root.getBoundingClientRect()
        if (rect.x !== mark.x || rect.y !== mark.y || rect.width !== mark.width || rect.height !== mark.height ||
            viewport.clientWidth !== clientWidth || viewport.clientHeight !== clientHeight) reset()
    })
    resizeObserver.observe(viewport)
    resizeObserver.observe(root)
    return true
}

function startDrag(event) {
    if (event.pointerType === 'touch' || !event.isPrimary || event.button !== 0 || drag || returning) return
    const slot = event.target.closest('.home-wordmark__slot')
    if (!slot || (!bodies.length && !prepare())) return
    const body = bodies.find(item => item.slot === slot)
    if (Math.hypot(body.x - body.homeX, body.y - body.homeY) > 3) return

    clearTimeout(returnTimer)
    drag = {
        body, pointerId: event.pointerId, gripX: event.clientX - body.x, gripY: event.clientY - body.y,
        targetX: body.x, targetY: body.y, vx: 0, vy: 0, time: event.timeStamp
    }
    wordmark.value.setPointerCapture(event.pointerId)
    event.preventDefault()
}

function moveDrag(event) {
    if (drag?.pointerId !== event.pointerId) return
    const x = event.clientX - drag.gripX
    const y = event.clientY - drag.gripY
    const dx = x - drag.targetX
    const dy = y - drag.targetY
    if (!dx && !dy) return
    if (heldIndex.value < 0) {
        if (Math.hypot(dx, dy) < 3) return
        heldIndex.value = bodies.indexOf(drag.body)
        inFlight.value = true
    }
    const seconds = Math.max(8, event.timeStamp - drag.time) / 1000
    drag.vx = dx / seconds
    drag.vy = dy / seconds
    drag.targetX = x
    drag.targetY = y
    drag.time = event.timeStamp
    requestFrame()
}

function releaseDrag() {
    if (!drag) return
    const { pointerId } = drag
    drag = null
    heldIndex.value = -1
    if (wordmark.value.hasPointerCapture(pointerId)) wordmark.value.releasePointerCapture(pointerId)
}

function finishDrag(event) {
    if (drag?.pointerId !== event.pointerId) return
    const { body, vx, vy, time, gripX, gripY } = drag
    if (heldIndex.value >= 0) {
        // A quick release can arrive before the next animation frame.
        simulate(clamp(event.timeStamp - previousTime, 1, 16) / 1000)
        previousTime = event.timeStamp
        const thrown = event.timeStamp - time < 90
        setVelocity(body, thrown ? vx : 0, thrown ? vy : 0)
        const lever = gripX * body.vy - gripY * body.vx
        const followThrough = (body.vx - body.vy * .6) / Math.hypot(body.halfWidth, body.halfHeight)
        body.spin = clamp(lever * body.inverseInertia * .16 + followThrough * .21, -maxSpin, maxSpin)
    }
    releaseDrag()
    if (inFlight.value) requestFrame()
    else reset()
}

function cancelDrag(event) {
    if (drag?.pointerId === event.pointerId) reset()
}

function setVelocity(body, vx, vy) {
    const speed = Math.hypot(vx, vy)
    const scale = speed > maxSpeed ? maxSpeed / speed : 1
    body.vx = vx * scale
    body.vy = vy * scale
}

function addSpin(body, change) {
    body.spin = clamp(body.spin + change, -maxSpin, maxSpin)
}

function projectedRadius(body, x, y) {
    return body.halfWidth * Math.abs(x * body.cos + y * body.sin)
        + body.halfHeight * Math.abs(y * body.cos - x * body.sin)
}

function bounceOffWall(body, nx, ny, radius) {
    // An angled letter hits with its leading corner. A flat face uses its center.
    const localX = nx * body.cos + ny * body.sin
    const localY = ny * body.cos - nx * body.sin
    const arm = (Math.abs(localX) > .01 ? Math.sign(localX) * body.halfWidth * localY : 0)
        - (Math.abs(localY) > .01 ? Math.sign(localY) * body.halfHeight * localX : 0)
    const approach = body.vx * nx + body.vy * ny + body.spin * arm
    if (approach <= 0) return

    const impulse = approach * 1.68 / (1 + arm ** 2 * body.inverseInertia)
    body.vx -= nx * impulse
    body.vy -= ny * impulse
    addSpin(body, -arm * impulse * body.inverseInertia)

    const slideSpeed = body.vy * nx - body.vx * ny + body.spin * radius
    const friction = clamp(slideSpeed / (1 + radius ** 2 * body.inverseInertia), -impulse * .22, impulse * .22)
    body.vx += ny * friction
    body.vy -= nx * friction
    addSpin(body, -radius * friction * body.inverseInertia)
}

function collideWithBounds(body) {
    const x = clamp(body.x, bounds.left + body.extentX, bounds.right - body.extentX)
    const y = clamp(body.y, bounds.top + body.extentY, bounds.bottom - body.extentY)
    if (body.x !== x) bounceOffWall(body, Math.sign(body.x - x), 0, body.extentX)
    if (body.y !== y) bounceOffWall(body, 0, Math.sign(body.y - y), body.extentY)
    body.x = x
    body.y = y
}

function collideLetters(first, second) {
    const dx = second.x - first.x
    const dy = second.y - first.y
    if (Math.abs(dx) >= first.extentX + second.extentX || Math.abs(dy) >= first.extentY + second.extentY) return

    let depth = Infinity
    let nx = 0
    let ny = 0
    // Test both rotated rectangles' local axes and use the shallowest overlap.
    for (const [x, y] of [[first.cos, first.sin], [-first.sin, first.cos], [second.cos, second.sin], [-second.sin, second.cos]]) {
        const distance = dx * x + dy * y
        const overlap = projectedRadius(first, x, y) + projectedRadius(second, x, y) - Math.abs(distance)
        if (overlap <= 0) return
        if (overlap >= depth) continue
        const sign = distance < 0 ? -1 : 1
        depth = overlap
        nx = sign * x
        ny = sign * y
    }

    // The held glyph follows the pointer while its neighbors yield to it.
    const firstFree = drag?.body !== first
    const secondFree = drag?.body !== second
    const firstShare = firstFree && secondFree ? .5 : firstFree ? 1 : 0
    first.x -= nx * depth * firstShare
    first.y -= ny * depth * firstShare
    second.x += nx * depth * (1 - firstShare)
    second.y += ny * depth * (1 - firstShare)

    // The center of the overlap along the face gives each letter a different lever arm.
    const tangentDistance = dy * nx - dx * ny
    const firstRadius = projectedRadius(first, -ny, nx)
    const secondRadius = projectedRadius(second, -ny, nx)
    const contact = (Math.max(-firstRadius, tangentDistance - secondRadius)
        + Math.min(firstRadius, tangentDistance + secondRadius)) / 2
    const firstArm = -contact
    const secondArm = tangentDistance - contact
    const approachSpeed = (first.vx - second.vx) * nx + (first.vy - second.vy) * ny
        + first.spin * firstArm - second.spin * secondArm
    if (approachSpeed <= 0) return

    const impulse = approachSpeed * 1.8 / (2 + firstArm ** 2 * first.inverseInertia + secondArm ** 2 * second.inverseInertia)
    if (firstFree) {
        setVelocity(first, first.vx - nx * impulse, first.vy - ny * impulse)
        addSpin(first, -firstArm * impulse * first.inverseInertia)
    }
    if (secondFree) {
        setVelocity(second, second.vx + nx * impulse, second.vy + ny * impulse)
        addSpin(second, secondArm * impulse * second.inverseInertia)
    }
}

function simulate(seconds) {
    // Sweep the held letter through the whole pointer path, including narrow Data glyphs.
    let steps = Math.ceil(seconds / .004)
    if (drag) {
        const { body, targetX, targetY } = drag
        const dx = clamp(targetX, bounds.left + body.halfWidth, bounds.right - body.halfWidth) - body.x
        const dy = clamp(targetY, bounds.top + body.halfHeight, bounds.bottom - body.halfHeight) - body.y
        steps = Math.max(steps, Math.ceil(Math.hypot(dx, dy) / 7))
        drag.stepX = dx / steps
        drag.stepY = dy / steps
        setVelocity(body, dx / seconds, dy / seconds)
    }
    for (let i = 0; i < steps; i++) advance(seconds / steps)
}

function advance(seconds) {
    const damping = Math.exp(-3.8 * seconds)
    const spinDamping = Math.exp(-4.6 * seconds)
    for (const body of bodies) {
        if (drag?.body === body) {
            body.spin = 0
            body.angle = 0
            body.x += drag.stepX
            body.y += drag.stepY
        } else {
            body.spin *= spinDamping
            body.angle += body.spin * seconds
            body.vx *= damping
            body.vy *= damping
            body.x += body.vx * seconds
            body.y += body.vy * seconds
        }
        body.cos = Math.cos(body.angle)
        body.sin = Math.sin(body.angle)
        body.extentX = projectedRadius(body, 1, 0)
        body.extentY = projectedRadius(body, 0, 1)
        collideWithBounds(body)
    }

    // Repeat separation when a letter is squeezed between a neighbor and a wall.
    for (let pass = 0; pass < 3; pass++) {
        for (let first = 0; first < bodies.length; first++) {
            for (let second = first + 1; second < bodies.length; second++) {
                collideLetters(bodies[first], bodies[second])
            }
            collideWithBounds(bodies[first])
        }
    }
}

function recall() {
    if (returning || !bodies.length) return
    releaseDrag()
    clearTimeout(returnTimer)
    returning = true
    for (const body of bodies) {
        const dx = body.x - body.homeX
        const dy = body.y - body.homeY
        const distance = Math.hypot(dx, dy)
        if (distance < .5 && Math.abs(body.angle) < .01) continue
        body.landing = {
            dx, dy, angle: Math.atan2(Math.sin(body.angle), Math.cos(body.angle)),
            height: Math.min(body.halfHeight * .6, body.homeY - body.halfHeight - bounds.top),
            tilt: -Math.sign(dx || 1) * .1, approach: .24 + Math.min(distance / 2700, .26), elapsed: 0
        }
    }
    requestFrame()
}

// Lift to the original column, hover, then settle. Returning letters no longer push their neighbors.
function land(body, seconds) {
    const flight = body.landing
    flight.elapsed += seconds
    const { elapsed, approach, height, tilt } = flight
    const remaining = Math.max(0, 1 - elapsed / approach) ** 3
    const hover = smoothStep(clamp((elapsed - approach) / hoverTime, 0, 1))
    const descent = clamp((elapsed - approach - hoverTime) / descentTime, 0, 1)
    const lift = (1 - remaining) * (1 - smoothStep(descent))
    body.x = body.homeX + flight.dx * remaining
    body.y = body.homeY + flight.dy * remaining - height * lift
    body.angle = flight.angle * remaining + tilt * (1 - hover * 1.2) * lift
    if (descent === 1) body.landing = null
}

function paint(body, seconds) {
    const { x, y, angle, glyph, halfWidth, halfHeight } = body
    const dx = x - body.lastX
    const dy = y - body.lastY
    body.lastX = x
    body.lastY = y
    const speed = Math.hypot(dx, dy) / Math.max(seconds, .008)
    const style = glyph.style
    style.translate = `${x - body.homeX}px ${y - body.homeY}px`
    style.rotate = `${angle}rad`
    const landing = body.landing
    const braking = landing && landing.elapsed >= landing.approach
    const glow = braking ? clamp((landing.approach + hoverTime + descentTime - landing.elapsed) / descentTime, 0, .85)
        : clamp((speed - 35) / 550, 0, .95)
    style.setProperty('--trail-opacity', glow)
    if (!glow) return
    if (braking) {
        style.removeProperty('--jet-offset')
        style.removeProperty('--trail-angle')
        style.setProperty('--trail-length', .22 + glow * .6)
        return
    }
    // Find the trailing edge along the velocity vector in the glyph's local coordinates.
    const direction = Math.atan2(dy, dx) - angle
    const edge = Math.min(halfWidth / Math.abs(Math.cos(direction)), halfHeight / Math.abs(Math.sin(direction)))
    style.setProperty('--jet-offset', `${edge * .92}px`)
    style.setProperty('--trail-angle', `${direction}rad`)
    style.setProperty('--trail-length', .22 + Math.min(speed * .05 / (2 * halfHeight), 2.5))
}

function tick(time) {
    frame = 0
    const seconds = clamp(time - previousTime, 1, 32) / 1000
    previousTime = time
    if (returning) {
        for (const body of bodies) if (body.landing) land(body, seconds)
    } else {
        simulate(seconds)
    }

    let moving = Boolean(drag)
    for (const body of bodies) {
        paint(body, seconds)
        if (returning) {
            if (body.landing) moving = true
        } else {
            if (Math.hypot(body.vx, body.vy) < 12) setVelocity(body, 0, 0)
            if (Math.abs(body.spin) < .06) body.spin = 0
            if (body.vx || body.vy || body.spin) moving = true
        }
    }
    if (moving) frame = requestAnimationFrame(tick)
    else if (returning) reset()
    else returnTimer = setTimeout(recall, 450)
}

function requestFrame() {
    if (frame) return
    previousTime = performance.now()
    frame = requestAnimationFrame(tick)
}

function reset() {
    if (!bodies.length) return
    releaseDrag()
    listeners.abort()
    resizeObserver.disconnect()
    clearTimeout(returnTimer)
    cancelAnimationFrame(frame)
    frame = 0
    returning = false
    inFlight.value = false
    for (const body of bodies) body.glyph.removeAttribute('style')
    bodies.length = 0
}

function updateInteraction(event) {
    reset()
    interactive.value = event.matches
}

onMounted(() => canFling.addEventListener('change', updateInteraction))
onBeforeUnmount(() => {
    canFling.removeEventListener('change', updateInteraction)
    reset()
})
</script>

<template>
    <div class="home-brand" :class="{ 'has-mascot': showMascot }">
        <HomeGilberta v-if="showMascot && interactive && !staticMascot" :in-flight="inFlight"
            @unavailable="staticMascot = true" />
        <div v-else-if="showMascot" class="home-gilberta" aria-hidden="true">
            <img :src="idle" alt="" draggable="false">
        </div>
        <div v-if="interactive" ref="wordmark" class="home-wordmark" aria-hidden="true"
            :class="{ 'is-moving': inFlight, 'is-grabbed': heldIndex >= 0 }"
            @pointerdown="startDrag" @pointermove="moveDrag" @pointerup="finishDrag"
            @pointercancel="cancelDrag" @lostpointercapture="cancelDrag" @dblclick="recall">
            <span v-for="(letter, index) in letters" :key="index" class="home-wordmark__slot" :style="letter">
                <span class="home-wordmark__glyph" :class="{ 'is-held': index === heldIndex }">
                    <BrandArtwork variant="wordmark" />
                </span>
            </span>
        </div>
        <BrandArtwork v-else class="home-wordmark" variant="wordmark" aria-hidden="true" />
    </div>
</template>
