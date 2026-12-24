<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createSprite } from './gilberta/sprite.js'
import { createMotion } from './gilberta/motion.js'
import { createFlightPainter } from './gilberta/flight.js'
import { createRide } from './gilberta/ride.js'
import head from './gilberta/head.png'
import coat from './gilberta/coat.png'
import staff from './gilberta/staff.png'
import tail from './gilberta/tail.png'
import hem from './gilberta/hem.png'
import boot from './gilberta/boot.png'
import skirt from './gilberta/skirt.png'
import happy1 from './gilberta/happy-1.png'
import happy2 from './gilberta/happy-2.png'
import happy3 from './gilberta/happy-3.png'
import stars1 from './gilberta/stars-1.png'
import stars2 from './gilberta/stars-2.png'
import stars3 from './gilberta/stars-3.png'

const props = defineProps({ inFlight: Boolean })
const emit = defineEmits(['unavailable'])
const t = window.akeI18n.scope('dashboard')
const canvas = ref(null)
const button = ref(null)
const playing = ref(false)
const shy = ref(false)
const away = ref(false)
const dragging = ref(false)
const sequences = { happy: [happy1, happy2, happy3], stars: [stars1, stars2, stars3] }
const cache = new Map()
let observer, visible = false, listeners
let context, parts, sprite, motion, lastPose
let clock = 0, previous = 0, nextDraw = 0, frame, timer
let pointer, pendingPointer, grip, suppressTap = false
let paintFlight, ride
let action, lastAction

async function loadImage(url) {
    const image = new Image()
    image.decoding = 'async'
    image.src = url
    await image.decode()
    return image
}

function play(event) {
    if (!playing.value || shy.value || event.pointerType === 'touch' || (suppressTap && event.detail)) return
    if (ride) {
        ride.release(true)
        return
    }
    const choices = ['blink', 'ears', 'happy', 'stars'].filter(name => name !== lastAction)
    const name = choices[Math.floor(Math.random() * choices.length)]
    lastAction = name
    if (!sequences[name]) {
        action = { name, start: clock }
        return
    }

    // A first tap gives immediate feedback while the three original cels load.
    // A later tap, drag or unmount cancels the pending reaction.
    const pending = { name: 'ears', start: clock }
    action = pending
    if (!cache.has(name)) {
        cache.set(name, Promise.all(sequences[name].map(loadImage)).catch(() => {
            cache.delete(name)
            return null
        }))
    }
    cache.get(name).then(frames => {
        if (frames && action === pending && !shy.value) action = { name, frames, start: clock }
    })
}

function track(event) {
    if (!event.isPrimary || event.pointerType === 'touch') return
    if (grip?.id === event.pointerId) {
        if (!dragging.value) {
            if (Math.hypot(event.clientX - grip.x, event.clientY - grip.y) < 4) return
            dragging.value = true
            suppressTap = true
            action = null
            clearPointer()
            if (!ride) {
                paintFlight ??= createFlightPainter(parts, sprite.drawHead)
                ride = createRide(canvas.value, button.value, paintFlight)
                away.value = true
                ride.tick(clock % 12, 0, true, false)
            }
            // Wake up immediately, even when the idle loop is sleeping at 15 fps.
            clearTimeout(timer)
            cancelAnimationFrame(frame)
            previous = performance.now()
            nextDraw = 0
            frame = requestAnimationFrame(tick)
        }
        ride.move(event, grip)
    } else if (!ride) pendingPointer = event
}

function press(event) {
    if (!event.isPrimary || event.button !== 0 || event.pointerType === 'touch' || grip) return
    const rect = button.value.getBoundingClientRect()
    grip = {
        id: event.pointerId, x: event.clientX, y: event.clientY, detached: Boolean(ride),
        time: event.timeStamp, vx: 0, vy: 0, extreme: event.clientX,
        dx: event.clientX - rect.left - rect.width / 2, dy: event.clientY - rect.top - rect.height / 2
    }
    suppressTap = false
    button.value.setPointerCapture(event.pointerId)
    clearPointer()
}

function clearPointer() {
    pendingPointer = null
    pointer = null
}

function endGrip(cancelled, time) {
    if (!grip) return
    const { id, near, detached } = grip
    if (dragging.value) ride.release(cancelled ? !detached : near, cancelled ? null : grip, time)
    grip = null
    dragging.value = false
    if (button.value?.hasPointerCapture(id)) button.value.releasePointerCapture(id)
}

function release(event) {
    if (grip?.id !== event.pointerId) return
    track(event)
    endGrip(false, event.timeStamp)
}

function cancel(event) {
    if (grip?.id === event.pointerId) endGrip(true)
}

function blur() {
    endGrip(true)
    clearPointer()
}

function target() {
    // Coalesce pointer events, and don't read layout again while the pointer is still.
    if (!pendingPointer) return pointer
    const { clientX, clientY, target: element } = pendingPointer
    pendingPointer = null
    const rect = canvas.value.parentElement.getBoundingClientRect()
    if (!rect.width || !rect.height) return null
    // Normalize against the face, independently of the responsive wordmark size.
    pointer = {
        x: ((clientX - rect.left) * 292 / rect.width - 146) / 61,
        y: ((clientY - rect.top) * 185 / rect.height - 132) / 57,
        over: element === button.value
    }
    return pointer
}

function draw(pose) {
    context.clearRect(0, 0, 292, 185)
    context.save()
    // Keep the original pose anchored at the feet as the canvas crops the lower body.
    context.translate(146 + pose.x, 236 + pose.y)
    context.rotate(pose.angle * Math.PI / 180)
    context.scale(.575 * (1 + pose.squeeze * .48), .575 * (1 - pose.squeeze))
    context.translate(-239, -330)
    if (pose.image) context.drawImage(pose.image, pose.happy ? -13 : 2, pose.happy ? -2 : 1)
    else sprite.peek(context, pose)
    context.restore()
}

function tick(stamp) {
    // A high-refresh display can deliver the requested frame early. Preserve
    // the drawing cadence without resampling any pixels on those callbacks.
    if (stamp + 1 < nextDraw) {
        frame = requestAnimationFrame(tick)
        return
    }
    const dt = previous ? Math.max(0, Math.min((stamp - previous) / 1000, .1)) : 0
    previous = stamp
    clock += dt
    let fps = 15
    if (ride) {
        if (ride.tick(clock % 12, dt, Boolean(grip), props.inFlight)) {
            fps = dragging.value || ride.busy ? 60 : 30
        } else {
            ride.dispose()
            ride = null
            away.value = false
            if (!visible) return stop()
            motion = createMotion()
            action = { name: 'ears', start: clock }
        }
    }
    if (!ride) {
        const pose = motion(clock, dt, target(), action)
        lastPose = pose
        shy.value = pose.shy
        draw(pose)
        if (pose.active) fps = 30
    }
    // Carry the deadline across fractional refresh intervals, but never try
    // to catch up on a backlog after a stall.
    const interval = 1000 / fps
    nextDraw = (nextDraw && stamp - nextDraw < interval ? nextDraw : stamp) + interval
    const delay = nextDraw - performance.now() - 8
    if (delay <= 0) frame = requestAnimationFrame(tick)
    else timer = setTimeout(() => { frame = requestAnimationFrame(tick) }, delay)
}

function stop() {
    listeners?.abort()
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    blur()
    action = null
    lastPose = null
    previous = nextDraw = 0
    shy.value = false
    playing.value = false
}

function sync() {
    stop()
    if (!canvas.value || document.hidden || (!ride && (!visible || props.inFlight))) return
    if (!sprite) {
        if (!parts) prepare()
        return
    }
    if (!ride) motion = createMotion()
    listeners = new AbortController()
    const options = { signal: listeners.signal, passive: true }
    window.addEventListener('pointermove', track, options)
    window.addEventListener('pointerup', release, options)
    window.addEventListener('pointercancel', cancel, options)
    window.addEventListener('blur', blur, options)
    window.addEventListener('resize', clearPointer, options)
    document.documentElement.addEventListener('pointerleave', clearPointer, options)
    document.addEventListener('scroll', clearPointer, { ...options, capture: true })
    playing.value = true
    frame = requestAnimationFrame(tick)
}

watch(() => props.inFlight, flying => {
    if (ride) return
    // Freeze a startled expression for the short CSS slide, then let the
    // letter physics run without a second animation loop.
    if (flying && lastPose && !lastPose.shy && !lastPose.image) {
        draw({ ...lastPose, blink: 3, earL: -5, earR: 5 })
    }
    sync()
    if (!flying && playing.value) action = { name: 'ears', start: clock }
})

// Only decode the seven cuts when the header first becomes visible. Keep
// flight-only pixel buffers out of the normal peek path until the first drag.
async function prepare() {
    parts = {}
    try {
        const sources = { head, coat, staff, tail, hem, boot, skirt }
        await Promise.all(Object.entries(sources).map(async ([name, url]) => {
            parts[name] = await loadImage(url)
        }))
        if (!canvas.value) return
        sprite = createSprite(parts)
    } catch {
        // The static wordmark still works if pixel reads or a layer are unavailable.
        if (canvas.value) emit('unavailable')
        return
    }
    sync()
}

onMounted(() => {
    context = canvas.value.getContext('2d')
    if (!context) return emit('unavailable')
    observer = new IntersectionObserver(entries => {
        visible = entries.at(-1).isIntersecting
        if (!ride) sync()
    })
    observer.observe(canvas.value.parentElement)
    document.addEventListener('visibilitychange', sync)
})

onBeforeUnmount(() => {
    observer?.disconnect()
    document.removeEventListener('visibilitychange', sync)
    stop()
    ride?.dispose()
})
</script>

<template>
    <div class="home-gilberta" :class="{ 'is-hiding': inFlight && !away, 'is-away': away, 'is-dragging': dragging }">
        <canvas ref="canvas" width="292" height="185" aria-hidden="true"></canvas>
        <button v-if="playing || away" ref="button" type="button" :aria-label="t('mascotAction')" :disabled="shy"
            @pointerdown="press" @lostpointercapture="cancel" @click="play"></button>
    </div>
</template>
