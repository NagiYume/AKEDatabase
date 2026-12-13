<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { dragTarget, movedPastTap } from './gilberta/pointer.mjs'
import { castRate, chargeEnd, flightDuration } from './gilberta/timing.mjs'
import regions from './assets/gilberta-regions.json'
import sheet from './assets/gilberta-sheet.webp'
import rest from './assets/gilberta-rest.webp'

const props = defineProps({ charging: Boolean })
const emit = defineEmits(['recall', 'charge', 'discharge', 'cancel-charge'])
const anchor = ref(null)
const handle = ref(null)
const motion = window.matchMedia('(prefers-reduced-motion: no-preference)')
const rider = { x: 0, y: 0, vx: 0, vy: 0 }
const mood = ref('idle')
const casting = ref(false)
let moodTimer
let sleepTimer
let lastActivity = 0
let patDistance = 0
let lastStroke = 0
let sway = 0
let momentum = 0
let curl = 0
let curlVelocity = 0
let reversals = 0
let lastSpeed = 0
let airborne = false
let coast = 0
let ignoreClick = false
let lastTap = -Infinity
let pokes = 0

// The letter physics advances the cast. Seated motion only needs frames
// while the character is visible, and sleeps when the page is hidden.
let actor, loading, observer, visible = false, disposed = false
let pending = 0, lastDraw = 0, castTime = 0, room = Infinity
let gaze = null, grip = null, pull = null
const ready = ref(false)
const art = ref(null)
const viewport = ref(null)
const back = ref(null)
const front = ref(null)
const palm = ref(null)
const grips = ref([])

function schedule() {
    if (!pending && actor && visible && !document.hidden && motion.matches) {
        pending = requestAnimationFrame(draw)
    }
}

function draw(now) {
    pending = 0
    if (!actor || !visible || document.hidden || !motion.matches) return
    const active = casting.value || props.charging
    const fps = actor.accelerated && (active || grip || mood.value === 'wave' || mood.value === 'pet') ? 60 : 30
    if (lastDraw && now - lastDraw < 1000 / fps - 1) return schedule()
    const dt = lastDraw ? Math.min(.1, (now-lastDraw)/1000) : 0
    lastDraw = now
    actor.draw(dt, { time: active ? castTime : null, charging: props.charging, room, gaze, pull, sway, curl, mood: mood.value })
    ready.value = true
    if (active || mood.value !== 'sleepy' || grip) schedule()
}

async function loadActor() {
    if (loading || actor || !visible || !motion.matches) return
    loading = true
    try {
        const { createActor, loadTexture } = await import('./gilberta/home.mjs')
        const atlas = await loadTexture(sheet)
        if (disposed || !motion.matches) return
        actor = createActor({
            art: art.value, viewport: viewport.value, front: front.value,
            back: back.value, palm: palm.value, grips: grips.value
        }, atlas, regions, schedule)
        schedule()
    } catch (error) {
        console.warn('Gilberta artwork unavailable', error)
    } finally {
        loading = false
    }
}

function refresh() {
    lastDraw = 0
    if (motion.matches && visible && !document.hidden) {
        if (!actor) loadActor()
        else schedule()
    } else {
        cancelAnimationFrame(pending)
        pending = 0
        if (!motion.matches) {
            clearTimeout(sleepTimer)
            sleepTimer = 0
            ready.value = false
            actor?.dispose()
            actor = null
        }
    }
}

function grab(event) {
    if (!event.isPrimary || event.button !== 0 || grip || props.charging || casting.value) return
    const node = event.currentTarget
    const part = actor?.handles.get(node)
    if (!part) return
    wake()
    ignoreClick = false
    node.setPointerCapture(event.pointerId)
    grip = {
        node, part, id: event.pointerId, unit: 680 / parseFloat(getComputedStyle(anchor.value).fontSize),
        clientX: event.clientX, clientY: event.clientY, threshold: 4, moved: false
    }
}

function movePart(event) {
    if (!grip || event.pointerId !== grip.id) return
    if (!grip.moved && !movedPastTap(grip, event)) return
    grip.moved = true
    const dx = (event.clientX - grip.clientX) * grip.unit
    const dy = (event.clientY - grip.clientY) * grip.unit
    pull = dragTarget(grip.part, dx, dy)
}

function dropPart(event) {
    if (!grip || (event?.pointerId != null && event.pointerId !== grip.id)) return
    const { node, id, moved } = grip
    pull = grip = null
    if (node.hasPointerCapture(id)) node.releasePointerCapture(id)
    if (moved) lastTap = -Infinity
    else if (event?.type === 'pointerup') interact(event)
}

function react(next, duration = 0) {
    clearTimeout(moodTimer)
    mood.value = next
    schedule()
    if (duration) moodTimer = setTimeout(() => { mood.value = 'idle' }, duration)
}

function wake(event) {
    if (event?.key === 'Escape' && props.charging) emit('cancel-charge')
    lastActivity = performance.now()
    if (mood.value === 'sleepy') react('surprised', 420)
    if (motion.matches && !sleepTimer) sleepTimer = setTimeout(doze, 45000)
}

function doze() {
    sleepTimer = 0
    if (!motion.matches) return
    const remaining = 45000 - (performance.now() - lastActivity)
    if (remaining > 0) sleepTimer = setTimeout(doze, remaining)
    else if (mood.value === 'idle' && !props.charging && !casting.value) react('sleepy')
    else sleepTimer = setTimeout(doze, 2000)
}

watch(() => props.charging, active => {
    wake()
    if (active) {
        lastTap = -Infinity
        pokes = 0
        castTime = 0
        dropPart()
        react('focused')
    } else if (!casting.value && mood.value === 'focused') react('idle')
})

function reset(k) {
    dropPart()
    rider.x = k?.x ?? 0
    rider.y = k ? k.y - k.halfHeight : 0
    rider.vx = rider.vy = coast = 0
    airborne = ignoreClick = false
    lastTap = -Infinity
    sway = momentum = curl = curlVelocity = reversals = lastSpeed = pokes = 0
    react('idle')
    castTime = 0
    anchor.value.style.removeProperty('translate')
    anchor.value.style.removeProperty('rotate')
    casting.value = false
    lookAway()
}

function release(drag) {
    rider.x = drag.targetX
    rider.y = drag.targetY
    rider.vx *= .32
    rider.vy *= .32
    coast = 1.35
    airborne = ignoreClick = true
    lastTap = -Infinity
    if (reversals >= 3) react('dizzy', 1400)
    else react('surprised', 550)
    reversals = lastSpeed = 0
}

function cast(power, seat) {
    dropPart()
    castTime = power * chargeEnd
    room = Math.max(980, Math.min(rider.y, seat.homeY - seat.halfHeight) * 680 / seat.fontSize)
    airborne = casting.value = true
    coast = rider.vx = rider.vy = pokes = 0
    react('focused')
    return castTime
}

// The ends of the ponytails trail the roots, including after a fast change of direction.
function swing(dx, seconds) {
    const speed = dx / Math.max(seconds, .008)
    const target = Math.max(-.32, Math.min(.32, speed / 4200))
    momentum += ((target - sway) * 145 - momentum * 17) * seconds
    sway += momentum * seconds
    curlVelocity += ((sway * .38 - curl) * 94 - curlVelocity * 13) * seconds
    curl += curlVelocity * seconds
    const settling = Math.abs(sway) + Math.abs(curl) > .001 || Math.abs(momentum) + Math.abs(curlVelocity) > .012
    if (!settling) sway = momentum = curl = curlVelocity = 0
    return settling
}

// Share the letters' clock and home-relative coordinates. Only the seat follows K's rotation.
function step(k, letters, bounds, seconds, drag, power) {
    if (casting.value) {
        castTime += seconds * castRate
        if (castTime >= flightDuration) {
            casting.value = false
            react('happy', 680)
        }
    } else if (props.charging) castTime = power * chargeEnd
    const previousX = rider.x
    const size = k.fontSize
    const held = drag?.body === rider && drag.moved
    // Clamp the destination too, or a K against the wall can keep the spring running forever.
    const keepX = x => Math.max(size * .52, Math.min(bounds.right - size * .55, x))
    const clearance = size * 1.43
    const keepY = y => Math.max(clearance, Math.min(bounds.bottom - size * .69, y))
    // Keep the field on the levitating K. A previously thrown letter can
    // be far from home, so only track the vertical range of the hover.
    const hover = Math.max(-size * .66, Math.min(0, k.y - k.homeY))
    const top = casting.value ? k.homeY - k.halfHeight + hover : k.y - k.cos * k.halfHeight
    const targetX = keepX(casting.value ? k.homeX : k.x + k.sin * k.halfHeight)
    const targetY = keepY(top)
    const tilted = !casting.value && (k.cos < .88 || top < clearance)
    const thrown = !casting.value && !k.landing && Math.hypot(k.vx, k.vy) > 1050
    if (held) {
        if (mood.value !== 'surprised') react('surprised')
        if (Math.abs(drag.vx) > 500) {
            if (drag.vx * lastSpeed < 0) reversals++
            lastSpeed = drag.vx
        }
        airborne = true
        rider.x = drag.targetX
        rider.y = drag.targetY
    } else {
        if (!airborne && !props.charging && (tilted || thrown)) {
            react('surprised', 650)
            airborne = true
            rider.vx = k.vx * .14
            rider.vy = -175
            coast = .85
        }
        if (airborne && coast > 0) {
            coast = Math.max(0, coast - seconds)
            rider.x += rider.vx * seconds
            rider.y += rider.vy * seconds
            rider.vx *= Math.exp(-6 * seconds)
            rider.vy *= Math.exp(-6 * seconds)
        } else if (airborne && !tilted && !thrown) {
            const pull = 1 - Math.exp(-10 * seconds)
            rider.x += (targetX - rider.x) * pull
            rider.y += (targetY - rider.y) * pull
            if (Math.hypot(targetX - rider.x, targetY - rider.y) < .5) airborne = false
        }
        if (!airborne) {
            rider.x = targetX
            rider.y = targetY
        }
    }
    rider.x = keepX(rider.x)
    rider.y = keepY(rider.y)
    const x = rider.x - k.homeX
    const y = rider.y - k.homeY + k.halfHeight
    const settling = swing(rider.x - previousX, seconds)
    room = rider.y * 680 / size
    const tilt = (airborne || casting.value ? 0 : k.sin * .6) - sway * .54
    anchor.value.style.translate = `${x}px ${y}px`
    anchor.value.style.rotate = `${Math.max(-.28, Math.min(.28, tilt))}rad`
    if (!airborne && mood.value === 'idle' && letters.some(letter => {
        if (letter === k || letter.landing || Math.hypot(letter.vx, letter.vy) < 680) return false
        const dx = rider.x - letter.x
        const dy = rider.y - size * .69 - letter.y
        return dx * letter.vx + dy * letter.vy > 0 && Math.hypot(dx, dy) < size * .6 + letter.halfWidth
    })) react('flinch', 370)
    return casting.value || settling || (airborne && (coast > 0 || (!tilted && !thrown)))
}

function interact(event) {
    if (!motion.matches || props.charging || (event.detail && ignoreClick)) return
    wake()
    if (casting.value) return
    if ((!event.detail && event.type === 'click') || event.timeStamp - lastTap < 380) {
        lastTap = -Infinity
        emit('recall')
    } else {
        const rect = handle.value.getBoundingClientRect()
        const onFace = Math.abs(event.clientY - rect.top - rect.height * .49) < rect.height * .16
        pokes = onFace ? (event.timeStamp - lastTap < 1350 ? pokes + 1 : 1) : 0
        lastTap = event.timeStamp
        if (pokes >= 3) {
            pokes = 0
            react('pout', 1250)
            return
        }
        react('wave', 1730)
    }
}

function look(event) {
    if (!motion.matches || !visible || event.pointerType === 'touch') return
    wake()
    if (props.charging || casting.value) return
    const rect = handle.value.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const dx = event.clientX - (rect.left + rect.width * .5)
    const dy = event.clientY - (rect.top + rect.height * .49)
    const radius = Math.max(rect.width * .85, Math.hypot(dx, dy))
    gaze = [dx / radius, dy / radius]
    if (!event.buttons && event.target === handle.value && dy < -rect.height * .13 && !airborne) {
        if (event.timeStamp - lastStroke > 320) patDistance = 0
        lastStroke = event.timeStamp
        patDistance += Math.min(Math.abs(event.movementX), rect.width * .45)
        if (patDistance > rect.width * .85 && mood.value !== 'pet') {
            patDistance = 0
            react('pet', 2360)
        }
    }
}

function lookAway() {
    patDistance = 0
    gaze = null
}

function onMotionChange() {
    refresh()
    if (motion.matches) wake()
}

onMounted(() => {
    wake()
    observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting
        refresh()
    })
    observer.observe(art.value)
    motion.addEventListener('change', onMotionChange)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('pointerdown', wake)
    window.addEventListener('keydown', wake)
    window.addEventListener('blur', dropPart)
    window.addEventListener('pointermove', look, { passive: true })
    document.documentElement.addEventListener('pointerleave', lookAway)
})
onBeforeUnmount(() => {
    disposed = true
    dropPart()
    observer.disconnect()
    clearTimeout(moodTimer)
    clearTimeout(sleepTimer)
    cancelAnimationFrame(pending)
    actor?.dispose()
    actor = null
    motion.removeEventListener('change', onMotionChange)
    document.removeEventListener('visibilitychange', refresh)
    window.removeEventListener('pointerdown', wake)
    window.removeEventListener('keydown', wake)
    window.removeEventListener('blur', dropPart)
    window.removeEventListener('pointermove', look)
    document.documentElement.removeEventListener('pointerleave', lookAway)
})
defineExpose({ rider, reset, release, cast, casting, step })
</script>

<template>
    <div ref="anchor" class="home-gilberta" :class="{ 'is-casting': casting, 'is-charging': charging, 'is-ready': ready }">
        <div ref="art" class="home-gilberta__art" aria-hidden="true">
            <img v-if="!ready" :src="rest" alt="" />
            <svg ref="back" />
            <div ref="viewport" class="home-gilberta__viewport"></div>
            <svg ref="front" />
        </div>
        <button
            ref="handle" class="home-gilberta__handle" type="button"
            aria-label="Gilberta" data-i18n-aria-label="home.gilberta" data-i18n-title="home.gilberta"
            @pointerdown="ignoreClick = false" @click="interact"
        ></button>
        <span
            v-for="part in ['wrist', 'left-hair', 'right-hair']" :key="part" ref="grips"
            class="home-gilberta__grip" :data-part="part" aria-hidden="true"
            @pointerdown.stop.prevent="grab" @pointermove="movePart" @pointerup="dropPart"
            @pointercancel="dropPart" @lostpointercapture="dropPart" @contextmenu.prevent
        ></span>
        <button
            ref="palm" class="home-gilberta__palm" type="button" :aria-pressed="charging" :aria-disabled="casting"
            aria-label="Gravity Field" data-i18n-aria-label="home.gravityField" data-i18n-title="home.gravityField"
            @pointerdown.stop.prevent="emit('charge', $event)" @pointerup="emit('discharge', $event)"
            @pointercancel="emit('cancel-charge', $event)" @lostpointercapture="emit('cancel-charge', $event)"
            @keydown.space.prevent="emit('charge', $event)" @keyup.space.prevent="emit('discharge', $event)"
            @click="!$event.detail && interact($event)" @blur="emit('cancel-charge')" @contextmenu.prevent
        ></button>
    </div>
</template>
