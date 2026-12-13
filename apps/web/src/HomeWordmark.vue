<script setup>
import { defineAsyncComponent, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { clamp, mix, ramp } from './gilberta/math.mjs'
import { castImpact, castRate } from './gilberta/timing.mjs'

const HomeGilberta = defineAsyncComponent(() => import('./HomeGilberta.vue'))
const aglinaEnabled = ref(false)
const wordmark = ref(null)
const gilberta = ref(null)
const charge = shallowRef(null)
const canFling = window.matchMedia(
    '(min-width: 1101px) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)'
)
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const maxSpeed = 2200
const stopSpeed = 12
const maxSpin = 12
const stopSpin = .06
const hoverTime = .13
const descentTime = .52
const chargeTime = 1.15
const bodies = []
let seat
let bounds
let drag = null
let frame = 0
let previousTime = 0
let layoutObserver

window.akeVersionReady.then(version => {
    aglinaEnabled.value = version.aglina === true
})

// K may already be moving when the character finishes loading.
watch(gilberta, character => {
    if (!character || !seat) return
    character.reset(seat)
    requestFrame()
})

function measureLayout() {
    const home = wordmark.value.closest('.welcome-home')
    const area = home.getBoundingClientRect()
    bounds = {
        left: 0,
        right: area.width,
        top: 0,
        bottom: area.height
    }

    for (const body of bodies) {
        const rect = body.glyph.getBoundingClientRect()
        const style = getComputedStyle(body.glyph)
        body.halfWidth = parseFloat(style.width) / 2
        body.halfHeight = parseFloat(style.height) / 2
        body.fontSize = parseFloat(style.fontSize)
        body.inverseInertia = 3 / (body.halfWidth ** 2 + body.halfHeight ** 2)
        // The DOM can still show the charged pose after cancelCharge restored the model.
        const homeX = rect.left - area.left + rect.width / 2 - body.offsetX
        const homeY = rect.top - area.top + rect.height / 2 - body.offsetY
        body.x += homeX - body.homeX
        body.y += homeY - body.homeY
        body.homeX = homeX
        body.homeY = homeY
    }
}

function prepareBodies() {
    if (bodies.length) return true
    const glyphs = [...wordmark.value.querySelectorAll('.home-wordmark__glyph')]
    if (glyphs.some(letter => letter.getAnimations().some(animation => animation.playState === 'running'))) return false
    for (const glyph of glyphs) {
        const body = {
            glyph, homeX: 0, homeY: 0, offsetX: 0, offsetY: 0,
            x: 0, y: 0, vx: 0, vy: 0, angle: 0, spin: 0, renderedAngle: 0
        }
        bodies.push(body)
        if (glyph.classList.contains('home-wordmark__letter--k')) seat = body
    }
    measureLayout()
    gilberta.value?.reset(seat)
    return true
}

function startDrag(event) {
    if (!canFling.matches || !event.isPrimary || event.pointerType === 'touch' || event.button !== 0) return
    if (drag || charge.value || gilberta.value?.casting) return
    const handle = event.target.closest('.home-wordmark__glyph, .home-gilberta__handle')
    if (!handle || !prepareBodies()) return
    const body = bodies.find(letter => letter.glyph === handle) || gilberta.value?.rider
    if (!body || body.landing) return
    const rect = handle.getBoundingClientRect()
    body.vx = body.vy = 0
    if (body.glyph) body.spin = 0
    drag = {
        body, handle, pointerId: event.pointerId,
        pointerX: event.clientX, pointerY: event.clientY,
        gripX: event.clientX - (rect.left + rect.width / 2),
        gripY: event.clientY - (rect.top + rect.height / 2),
        targetX: body.x, targetY: body.y,
        vx: 0, vy: 0, time: event.timeStamp
    }
    handle.classList.add('is-grabbed')
    handle.setPointerCapture(event.pointerId)
    if (body.glyph) event.preventDefault()
}

function moveDrag(event) {
    if (drag?.pointerId !== event.pointerId) return

    const dx = event.clientX - drag.pointerX
    const dy = event.clientY - drag.pointerY
    if (!dx && !dy) return
    if (!drag.body.glyph && !drag.moved && Math.hypot(dx, dy) < 4) return
    drag.moved = true

    const seconds = Math.max(12, event.timeStamp - drag.time) / 1000
    drag.targetX += dx
    drag.targetY += dy
    drag.pointerX = event.clientX
    drag.pointerY = event.clientY
    drag.vx = dx / seconds
    drag.vy = dy / seconds
    drag.time = event.timeStamp
    requestFrame()
}

function finishDrag(event) {
    if (drag?.pointerId !== event.pointerId) return
    drop(event.type === 'pointerup' && event.timeStamp - drag.time < 90)
}

function drop(thrown) {
    const { body, vx, vy, gripX, gripY } = drag
    setVelocity(body, thrown ? vx : 0, thrown ? vy : 0)
    if (!body.glyph) {
        if (drag.moved) gilberta.value?.release(drag)
    } else if (thrown) {
        const lever = gripX * body.vy - gripY * body.vx
        const followThrough = (body.vx - body.vy * .6) / Math.hypot(body.halfWidth, body.halfHeight)
        addSpin(body, lever * body.inverseInertia * .16 + followThrough * .21)
    }
    releaseDrag()
    requestFrame()
}

function releaseDrag() {
    if (!drag) return
    const { handle, pointerId } = drag
    drag = null
    handle.classList.remove('is-grabbed')
    if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId)
}

function resetLetter(event) {
    if (!canFling.matches || event.button !== 0 || charge.value || gilberta.value?.casting) return
    const glyph = event.target.closest('.home-wordmark__glyph')
    const body = bodies.find(letter => letter.glyph === glyph)
    if (!body || body.landing || drag) return
    land(body)
    requestFrame()
}

function startCharge(event) {
    if (event.repeat || event.isPrimary === false || event.button > 0 || reducedMotion.matches) return
    if (!gilberta.value || drag || charge.value || gilberta.value.casting || !prepareBodies()) return
    const { currentTarget: handle, pointerId } = event
    if (pointerId != null) handle.setPointerCapture(pointerId)
    charge.value = {
        handle, pointerId, elapsed: 0, power: 0,
        origins: bodies.map(({ x, y, angle, vx, vy, spin, landing }) => ({ x, y, angle, vx, vy, spin, landing }))
    }
    for (const body of bodies) {
        body.landing = null
        body.vx = body.vy = body.spin = 0
    }
    requestFrame()
}

function endCharge(event) {
    const hold = charge.value
    if (!hold || event.pointerId !== hold.pointerId) return
    clearCharge()
    recallAll(hold.power)
}

function clearCharge() {
    const hold = charge.value
    if (!hold) return
    charge.value = null
    wordmark.value.style.removeProperty('--gil-power')
    if (hold.pointerId != null && hold.handle.hasPointerCapture(hold.pointerId)) {
        hold.handle.releasePointerCapture(hold.pointerId)
    }
}

function cancelCharge(event) {
    const hold = charge.value
    if (!hold || (event?.pointerId != null && event.pointerId !== hold.pointerId)) return
    // Losing focus or capture must not recall letters the user had already scattered.
    bodies.forEach((body, i) => Object.assign(body, hold.origins[i]))
    clearCharge()
    requestFrame()
}

function cancelInteraction() {
    cancelCharge()
    if (drag) drop(false)
}

// Leave the seated figure room above K on short and narrow home layouts.
function liftScale() {
    const headroom = (seat.homeY - seat.halfHeight) / seat.fontSize
    return clamp((headroom - 1.47) / .65, .12, 1)
}

function advanceCharge(hold, seconds) {
    hold.elapsed += seconds
    if (hold.power < 1) {
        hold.power = ramp(hold.elapsed, 0, chargeTime)
        wordmark.value.style.setProperty('--gil-power', hold.power)
    }
    const lift = hold.power * seat.fontSize * liftScale()
    bodies.forEach((body, i) => {
        const from = hold.origins[i]
        const phase = hold.elapsed * 2.4 + i * 1.37
        body.x = from.x + lift * ((i - 1) * .07 + .04 * Math.sin(phase))
        body.y = from.y - lift * (.48 + .105 * Math.cos(phase))
        body.angle = from.angle + hold.power * .19 * Math.sin(phase * .76)
    })
}

function recallAll(power = 0) {
    if (!gilberta.value || drag || charge.value || gilberta.value.casting || !prepareBodies()) return
    const castStart = gilberta.value.cast(power, seat)
    bodies.forEach((body, index) => land(body, castStart, index, power))
    requestFrame()
}

function land(body, castStart, index = 0, power = 0) {
    const distance = Math.hypot(body.homeX - body.x, body.homeY - body.y)
    const approachTime = clamp(.28 + distance / 3600, .32, .56)
    // A held charge has already played part of the cast. Vary the hover
    // duration so K hits the floor on the pulse even when thrown far away.
    const casting = castStart != null
    const lift = casting ? liftScale() : 1
    const delay = casting ? (.12 + index * .036) * (1 - power) : 0
    const descentStart = casting
        ? castImpact + (index - 1) * .026 - castStart - delay - descentTime
        : approachTime + hoverTime
    body.landing = {
        x: body.x - body.homeX,
        y: body.y - body.homeY,
        angle: Math.atan2(Math.sin(body.angle), Math.cos(body.angle)),
        tilt: Math.sign(body.homeX - body.x || 1) * .1,
        hoverHeight: body.halfHeight * (.58 + power * .54) * lift,
        approachTime, descentStart,
        phase: index * 1.37,
        drift: casting ? .14 * lift : 0,
        elapsed: -delay, rate: casting ? castRate : 1
    }
    body.vx = body.vy = body.spin = 0
}

function advanceLanding(body, seconds) {
    const landing = body.landing
    const { hoverHeight, approachTime, descentStart } = landing
    landing.elapsed += seconds * landing.rate
    if (landing.elapsed < 0) return
    if (landing.elapsed < approachTime) {
        const progress = 1 - (1 - landing.elapsed / approachTime) ** 3
        body.x = body.homeX + mix(landing.x, 0, progress)
        body.y = body.homeY + mix(landing.y, -hoverHeight, progress)
        body.angle = mix(landing.angle, landing.tilt, progress)
    } else if (landing.elapsed < descentStart) {
        const t = (landing.elapsed - approachTime) / (descentStart - approachTime)
        const progress = ramp(t)
        const drift = landing.drift * Math.sin(Math.PI * t) ** 2
        const phase = landing.phase + landing.elapsed * 3.2
        const sway = drift * Math.sin(phase)
        body.x = body.homeX + body.halfHeight * .32 * sway
        body.y = body.homeY - mix(hoverHeight, hoverHeight * .9, progress) - body.halfHeight * drift * Math.cos(phase)
        body.angle = mix(landing.tilt, -landing.tilt * .25, progress) + .6 * sway
    } else {
        const descent = clamp((landing.elapsed - descentStart) / descentTime, 0, 1)
        const progress = ramp(descent)
        body.x = body.homeX
        body.y = body.homeY - hoverHeight * .9 * (1 - progress)
        body.angle = -landing.tilt * .25 * (1 - progress)
        landing.descent = descent
    }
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
    if (!body.landing) {
        if (body.x !== x) bounceOffWall(body, Math.sign(body.x - x), 0, body.extentX)
        if (body.y !== y) bounceOffWall(body, 0, Math.sign(body.y - y), body.extentY)
    }
    body.x = x
    body.y = y
}

function collideLetters(first, second) {
    if ((first.landing && first.landing.descent === undefined) || (second.landing && second.landing.descent === undefined)
        || (first.landing && second.landing)) return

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

    // Clear an occupied landing spot while keeping the returning letter on course.
    const firstShare = first.landing ? 0 : second.landing ? 1 : .5
    const secondShare = 1 - firstShare
    first.x -= nx * depth * firstShare
    first.y -= ny * depth * firstShare
    second.x += nx * depth * secondShare
    second.y += ny * depth * secondShare
    if (first.landing || second.landing) return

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
    first.vx -= nx * impulse
    first.vy -= ny * impulse
    second.vx += nx * impulse
    second.vy += ny * impulse
    addSpin(first, -firstArm * impulse * first.inverseInertia)
    addSpin(second, secondArm * impulse * second.inverseInertia)
}

function advance(seconds) {
    if (charge.value) advanceCharge(charge.value, seconds)
    const damping = Math.exp(-3.2 * seconds)
    const spinDamping = Math.exp(-3.8 * seconds)
    for (const body of bodies) {
        if (body.landing) {
            advanceLanding(body, seconds)
        } else {
            body.spin *= spinDamping
            body.angle += body.spin * seconds
        }
        body.cos = Math.cos(body.angle)
        body.sin = Math.sin(body.angle)
        body.extentX = projectedRadius(body, 1, 0)
        body.extentY = projectedRadius(body, 0, 1)
        if (drag?.body === body) {
            const targetX = clamp(drag.targetX, bounds.left + body.extentX, bounds.right - body.extentX)
            const targetY = clamp(drag.targetY, bounds.top + body.extentY, bounds.bottom - body.extentY)
            setVelocity(body, (targetX - body.x) * 45, (targetY - body.y) * 45)
        } else {
            body.vx *= damping
            body.vy *= damping
        }
        body.x += body.vx * seconds
        body.y += body.vy * seconds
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

function updateTrail(body, dx, dy, elapsed) {
    const descent = body.landing?.descent
    const speed = descent === undefined ? Math.hypot(dx, dy) / Math.max(elapsed, .008) : 0
    const opacity = descent === undefined
        ? clamp((speed - 45) / 540, 0, .95)
        : Math.min(descent / .18, (1 - descent) / .72, 1)
    const style = body.glyph.style
    if (opacity <= 0) {
        style.removeProperty('--wordmark-trail-opacity')
        return
    }

    if (descent !== undefined) {
        style.setProperty('--wordmark-trail-anchor', '.46em')
        style.setProperty('--wordmark-trail-scale', .18 + opacity * .54)
        style.setProperty('--wordmark-trail-angle', '-90deg')
    } else {
        const length = body.halfWidth * .8 + Math.min(speed * .085, body.halfHeight * 2.8)
        style.removeProperty('--wordmark-trail-anchor')
        style.setProperty('--wordmark-trail-scale', length / body.fontSize)
        style.setProperty('--wordmark-trail-angle', `${Math.atan2(dy, dx) - body.angle}rad`)
    }
    style.setProperty('--wordmark-trail-opacity', opacity)
}

function tick(time) {
    frame = 0
    const scripted = charge.value || gilberta.value?.casting
    const elapsed = clamp(time - previousTime, 0, scripted ? 100 : 32) / 1000
    previousTime = time
    // The charge and cast set absolute poses. Only free motion needs substeps.
    const steps = scripted ? 1 : Math.max(1, Math.ceil(elapsed / .004))
    for (let step = 0; step < steps; step++) advance(elapsed / steps)

    let moving = Boolean(drag || charge.value)
    for (const body of bodies) {
        const x = body.x - body.homeX
        const y = body.y - body.homeY
        const inMotion = body.vx ** 2 + body.vy ** 2 >= stopSpeed ** 2
        const showTrail = body.landing || inMotion
        updateTrail(body, showTrail ? x - body.offsetX : 0, showTrail ? y - body.offsetY : 0, elapsed)
        if (x !== body.offsetX || y !== body.offsetY) {
            body.glyph.style.translate = `${x}px ${y}px`
            body.offsetX = x
            body.offsetY = y
        }
        if (body.angle !== body.renderedAngle) {
            body.glyph.style.rotate = `${body.angle}rad`
            body.renderedAngle = body.angle
        }
        if (inMotion) moving = true
        else if (body.vx || body.vy) body.vx = body.vy = 0
        if (Math.abs(body.spin) >= stopSpin) moving = true
        else if (body.spin) body.spin = 0
        if (body.landing?.descent === 1) body.landing = null
        if (body.landing) moving = true
    }
    const flying = gilberta.value?.step(seat, bodies, bounds, elapsed, drag, charge.value?.power ?? 0)
    if (moving || flying) frame = requestAnimationFrame(tick)
}

function requestFrame() {
    if (frame) return
    previousTime = performance.now()
    frame = requestAnimationFrame(tick)
}

function updateLayout() {
    if (!bodies.length) return
    if (gilberta.value?.casting) return resetMotion()
    cancelCharge()
    releaseDrag()
    measureLayout()
    gilberta.value?.reset(seat)
    requestFrame()
}

function resetMotion() {
    clearCharge()
    releaseDrag()
    cancelAnimationFrame(frame)
    frame = 0
    gilberta.value?.reset()
    seat = null
    for (const body of bodies) {
        const style = body.glyph.style
        style.removeProperty('translate')
        style.removeProperty('rotate')
        style.removeProperty('--wordmark-trail-scale')
        style.removeProperty('--wordmark-trail-angle')
        style.removeProperty('--wordmark-trail-anchor')
        style.removeProperty('--wordmark-trail-opacity')
    }
    bodies.length = 0
}

onMounted(() => {
    layoutObserver = new ResizeObserver(updateLayout)
    const home = wordmark.value.closest('.welcome-home')
    layoutObserver.observe(home)
    layoutObserver.observe(wordmark.value)
    window.addEventListener('resize', updateLayout)
    window.addEventListener('blur', cancelInteraction)
    canFling.addEventListener('change', resetMotion)
    reducedMotion.addEventListener('change', resetMotion)
})

onBeforeUnmount(() => {
    layoutObserver.disconnect()
    window.removeEventListener('resize', updateLayout)
    window.removeEventListener('blur', cancelInteraction)
    canFling.removeEventListener('change', resetMotion)
    reducedMotion.removeEventListener('change', resetMotion)
    resetMotion()
})
</script>

<template>
    <div
        ref="wordmark"
        class="welcome-home__wordmark"
        :class="{ 'has-gilberta': aglinaEnabled }"
        @pointerdown="startDrag"
        @pointermove="moveDrag"
        @pointerup="finishDrag"
        @pointercancel="finishDrag"
        @lostpointercapture="finishDrag"
        @dblclick="resetLetter"
    >
        <h1 class="home-wordmark__title" aria-label="AKEData">
            <span class="home-wordmark__letters" aria-hidden="true">
                <span v-for="letter in ['a', 'k', 'e']" :key="letter" class="home-wordmark__glyph home-wordmark__letter" :class="`home-wordmark__letter--${letter}`">
                    <span class="home-wordmark__face"></span>
                    <span class="home-wordmark__grab-area"></span>
                </span>
            </span>
            <span class="home-wordmark__data" aria-hidden="true">
                <span v-for="(letter, index) in 'Data'" :key="index" class="home-wordmark__glyph">
                    {{ letter }}<span class="home-wordmark__grab-area"></span>
                </span>
            </span>
        </h1>
        <HomeGilberta
            v-if="aglinaEnabled"
            ref="gilberta" :charging="!!charge" @recall="recallAll"
            @charge="startCharge" @discharge="endCharge" @cancel-charge="cancelCharge"
        />
    </div>
</template>
