import { ramp } from './math.mjs'
import { createMotion, createRig, flightCamera, flightPose } from './rig.mjs'
import { cameras } from './raster.mjs'
import { createDisplay, decodeTexture } from './display.mjs'
import { gravityLayers, palmEnergy } from './field.mjs'

const em = 680

export function loadTexture(src) {
    const sheet = new Image()
    sheet.src = src
    return decodeTexture(sheet)
}

export function createActor(nodes, atlas, regions, refresh) {
    const { art, viewport, front, back, palm, grips } = nodes
    const model = createRig(regions)
    const advance = createMotion()
    viewport.replaceChildren(document.createElement('canvas'))
    const display = createDisplay(viewport, atlas, true, refresh)
    const handles = new Map()
    const controls = Object.fromEntries(grips.map(node => [node.dataset.part, node]))
    let clock = 0, lastMood, elapsed, hasEffects = false
    let hint = 0, heldArm, heldLight = 0, release = 0

    function seated(dt, state) {
        const { mood, gaze, pull, sway, curl } = state
        clock += dt
        elapsed = lastMood === mood ? elapsed + dt : 0
        lastMood = mood
        const wave = mood === 'wave'
        const pet = mood === 'pet'
        const sleeping = mood === 'sleepy'
        const actionTime = wave ? 2.99 + elapsed : pet ? 4.7 + elapsed : 0
        const m = advance(clock, dt, {
            actionTime, pull, gaze: sleeping ? [0, .85] : gaze
        })
        // Momentum comes from dragging either the rider or K. Only the loose
        // lengths of each tail respond, leaving the ties pinned to the head.
        for (const strand of m.hair) strand[0] -= sway * 246 + curl * 328
        if (sleeping || mood === 'flinch') m.lids = 0
        if (pet || mood === 'happy') {
            m.smile = .75
            if (pet && elapsed < .65) m.lids = 0
        }
        if (mood === 'surprised') {
            m.lids = 1
            m.gy = -.8
            m.smile = .43
        }
        if (mood === 'dizzy') {
            m.gx = Math.cos(elapsed * 17)
            m.gy = Math.sin(elapsed * 17)
        }
        if (mood === 'pout' || mood === 'dizzy') m.smile = -1
        return m
    }

    function locate(element, anchor) {
        const [x,y] = anchor.point
        element.style.translate = `${x/em}em ${y/em}em`
        if (element !== palm) handles.set(element, anchor)
    }

    function draw(dt, state) {
        const { time, room } = state
        const active = time != null
        const pose = active ? flightPose(time) : seated(dt, state)
        // Keep hover, keyboard focus and the idle twinkle on the same
        // animated star. Hold the prompt until the charge can take it over.
        const phase = clock % 7.4
        const idle = ramp(phase,5,5.7) * (1-ramp(phase,5.7,7.4))
        let energy
        if (active) {
            energy = palmEnergy(time)
            hint = Math.min(hint, 1-ramp(time,.57,.95))
            heldArm = state.charging ? pose.space.arms[1] : null
            heldLight = energy
            release = heldArm ? 1 : 0
        } else {
            const target = palm.matches(':hover, :focus-visible') ? 1 : idle
            hint += Math.max(-dt/.26, Math.min(dt/.19, target-hint))
            // On cancellation lower the same arm while its light fades.
            release = Math.max(0, release-dt/.28)
            const weight = ramp(release,0,1)
            energy = heldLight * weight
            if (weight && heldArm) {
                for (const key of ['upper','bend','wrist','open']) {
                    pose.left[key] += (heldArm[key]-pose.left[key])*weight
                }
            }
        }
        const camera = active ? flightCamera(pose) : cameras.full
        const frame = model(pose)
        display.prepare()
        const pixels = Math.min(display.backend === 'CPU' ? 400 : 640,
            Math.ceil(viewport.clientWidth * Math.max(1.65, window.devicePixelRatio)))
        if (!pixels) return
        display.render(frame, pixels, false, camera)
        if (active) {
            // The wordmark sits near the top on phones. Pull the camera out
            // around K during the high arc, restoring exact scale on landing.
            const air = ramp(time,.91,1.96) * (1-ramp(time,4.4,5.42))
            const zoom = 1 - air * (1 - Math.min(1, room / 1890))
            const { x,y,span } = camera
            const dx = x*zoom/em, dy = (y*zoom-cameras.full.y)/em
            art.style.transform = `translate(${dx}em, ${dy}em) scale(${zoom*span/cameras.full.span})`
            lastMood = null
        } else if (hasEffects) art.style.removeProperty('transform')
        const effects = active || energy > 0 || hint > 0 || frame.anchors.some(a => a.kind === 'wink')
        if (effects) {
            const { x,y,span } = camera
            const box = [x-span/2, y-span/2, span, span].join(' ')
            const fx = gravityLayers(time ?? 0, frame.anchors, 'home-gilberta', energy, ramp(hint,0,1))
            for (const layer of [back,front]) layer.setAttribute('viewBox', box)
            back.innerHTML = fx.back
            front.innerHTML = fx.front
        } else if (hasEffects) {
            back.replaceChildren()
            front.replaceChildren()
        }
        hasEffects = effects
        const part = (kind, side) => frame.anchors.find(a => a.kind === kind && a.side === side)
        locate(palm, part('wrist', 1))
        if (!active) {
            locate(controls.wrist, part('wrist', -1))
            locate(controls['left-hair'], part('hair', -1))
            locate(controls['right-hair'], part('hair', 1))
        }
    }

    return {
        draw,
        handles,
        get accelerated() { return display.backend === 'WebGL 2' },
        dispose() {
            display.dispose()
            viewport.replaceChildren()
            back.replaceChildren()
            front.replaceChildren()
            art.style.removeProperty('transform')
        }
    }
}
