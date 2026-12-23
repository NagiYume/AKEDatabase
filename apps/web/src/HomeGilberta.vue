<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createSprite } from './gilberta/sprite.js'
import { createMotion } from './gilberta/motion.js'
import idle from './gilberta/idle.png'
import happy1 from './gilberta/happy-1.png'
import happy2 from './gilberta/happy-2.png'
import happy3 from './gilberta/happy-3.png'
import stars1 from './gilberta/stars-1.png'
import stars2 from './gilberta/stars-2.png'
import stars3 from './gilberta/stars-3.png'

const props = defineProps({ inFlight: Boolean })
const t = window.akeI18n.scope('dashboard')
const canvas = ref(null)
const button = ref(null)
const playing = ref(false)
const shy = ref(false)
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
const sequences = { happy: [happy1, happy2, happy3], stars: [stars1, stars2, stars3] }
const cache = new Map()
let observer, visible = false, listeners
let context, original, sprite, motion, lastPose
let clock = 0, previous = 0, frame, timer
let pointer, pendingPointer, touchId, suppressTap = false
let action, lastAction

async function loadImage(url) {
    const image = new Image()
    image.decoding = 'async'
    image.src = url
    await image.decode()
    return image
}

function play(event) {
    if (!playing.value || shy.value || (suppressTap && event.detail)) return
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
    if (!event.isPrimary || (event.pointerType === 'touch' && event.pointerId !== touchId)) return
    pendingPointer = event
}

function press(event) {
    if (!event.isPrimary || event.button !== 0) return
    suppressTap = false
    if (event.pointerType === 'touch') touchId = event.pointerId
    track(event)
}

function clearPointer() {
    pendingPointer = null
    pointer = null
    touchId = null
}

function release(event) {
    if (event.pointerId === touchId) clearPointer()
}

function target() {
    // Coalesce pointer events, and don't read layout again while the pointer is still.
    if (!pendingPointer) return pointer
    const { clientX, clientY, pointerType, target: element } = pendingPointer
    pendingPointer = null
    const rect = canvas.value.parentElement.getBoundingClientRect()
    if (!rect.width || !rect.height) return null
    // Normalize against the face, independently of the responsive wordmark size.
    pointer = {
        x: ((clientX - rect.left) * 292 / rect.width - 146) / 61,
        y: ((clientY - rect.top) * 185 / rect.height - 132) / 57,
        touch: pointerType === 'touch', over: element === button.value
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
    else if (sprite && !reduced.matches) sprite(context, pose)
    else context.drawImage(original, 0, 0)
    context.restore()
}

function tick(stamp) {
    const dt = previous ? Math.min((stamp - previous) / 1000, .1) : 0
    previous = stamp
    clock += dt
    const pose = motion(clock, dt, target(), action)
    lastPose = pose
    shy.value = pose.shy
    if (pose.shy && touchId != null) suppressTap = true
    draw(pose)
    // Sleep between draws instead of polling at the display refresh rate.
    const interval = 1000 / (pose.active ? 30 : 15)
    const delay = Math.max(0, interval - (performance.now() - stamp) - 8)
    timer = setTimeout(() => { frame = requestAnimationFrame(tick) }, delay)
}

function stop() {
    listeners?.abort()
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    clearPointer()
    action = null
    lastPose = null
    previous = 0
    shy.value = false
    playing.value = false
}

function sync() {
    stop()
    if (!canvas.value || !visible || document.hidden || props.inFlight || !original) return
    if (!reduced.matches && sprite === undefined) {
        try {
            sprite = createSprite(original)
        } catch {
            // Browsers that block canvas pixel reads can still display the original artwork.
            sprite = null
        }
    }
    if (reduced.matches || !sprite) {
        draw({ x: 0, y: 0, angle: 0, squeeze: 0 })
        return
    }
    motion = createMotion()
    listeners = new AbortController()
    const options = { signal: listeners.signal, passive: true }
    window.addEventListener('pointermove', track, options)
    window.addEventListener('pointerup', release, options)
    window.addEventListener('pointercancel', clearPointer, options)
    window.addEventListener('blur', clearPointer, options)
    window.addEventListener('resize', clearPointer, options)
    document.documentElement.addEventListener('pointerleave', clearPointer, options)
    document.addEventListener('scroll', clearPointer, { ...options, capture: true })
    playing.value = true
    frame = requestAnimationFrame(tick)
}

watch(() => props.inFlight, flying => {
    // Freeze a startled expression for the short CSS slide, then let the
    // letter physics run without a second animation loop.
    if (flying && lastPose && !lastPose.shy && !lastPose.image) {
        draw({ ...lastPose, blink: 3, earL: -5, earR: 5 })
    }
    sync()
    if (!flying && playing.value) action = { name: 'ears', start: clock }
})
onMounted(async () => {
    context = canvas.value.getContext('2d')
    if (!context) return
    try {
        original = await loadImage(idle)
    } catch {
        return
    }
    if (!canvas.value) return
    observer = new IntersectionObserver(entries => {
        visible = entries.at(-1).isIntersecting
        sync()
    })
    observer.observe(canvas.value.parentElement)
    reduced.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
})

onBeforeUnmount(() => {
    observer?.disconnect()
    reduced.removeEventListener('change', sync)
    document.removeEventListener('visibilitychange', sync)
    stop()
})
</script>

<template>
    <div class="home-gilberta" :class="{ 'is-hiding': inFlight }">
        <canvas ref="canvas" width="292" height="185" aria-hidden="true"></canvas>
        <button v-if="playing" ref="button" type="button" :aria-label="t('mascotAction')" :disabled="shy"
            @pointerdown="press" @click="play" @contextmenu="touchId != null && $event.preventDefault()"></button>
    </div>
</template>
