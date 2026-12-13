// Bundled by export.mjs for offline playback without a local server.
import { castRate, flightDuration } from '../../apps/web/src/gilberta/timing.mjs'
import { clamp, mix } from '../../apps/web/src/gilberta/math.mjs'
import { duration, createMotion, createRig, flightCamera, flightPose, handKeys } from '../../apps/web/src/gilberta/rig.mjs'
import { gravityLayers } from '../../apps/web/src/gilberta/field.mjs'
import { cameras } from '../../apps/web/src/gilberta/raster.mjs'
import { createDisplay, createPacer, decodeTexture } from '../../apps/web/src/gilberta/display.mjs'
import { dragTarget, hitCharacter, movedPastTap } from '../../apps/web/src/gilberta/pointer.mjs'

// Chapter start and preview times use the rig's source seconds.
const flightPhases = [
    [0, '起手眨眼', .54], [.9, '托起重力场', 1.21], [1.39, '腾空', 1.8], [1.97, '旋转一周', 2.62],
    [3.3, '举手蓄势', 3.63], [3.76, '下砸', 3.98], [4.1, '重力爆发', 4.18], [4.46, '回落坐稳', 5.25]
]

// The logo, effects and mesh share world coordinates. Keep these SVG layers
// outside the viewport as the WebGL fallback may replace its canvas.
function createScene(viewport, index) {
    const layer = () => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        svg.setAttribute('aria-hidden', 'true')
        return svg
    }
    const back = layer(), front = layer()
    viewport.before(back)
    viewport.after(front)
    let lastTime, lastCamera
    return (camera, t, anchors) => {
        const { x, y, span } = camera
        if (camera !== lastCamera) {
            const box = [x-span/2, y-span/2, span, span].join(' ')
            front.setAttribute('viewBox', box)
            back.setAttribute('viewBox', box)
            const offset = (start, centre) => (0.5 + (start-centre)/span) * 100 + '%'
            viewport.parentElement.style.setProperty('--scene',
                'translate(' + offset(-1500,x) + ',' + offset(-2050,y) + ') scale(' + 3000/span + ')')
            lastCamera = camera
        }
        if (t == null && lastTime == null) return
        lastTime = t
        const layers = t == null ? { back:'', front:'' } : gravityLayers(t, anchors, 'cast-' + index)
        back.innerHTML = layers.back
        front.innerHTML = layers.front
    }
}

async function startPreview(regions) {
    const byId = id => document.getElementById(id)
    const atlas = await decodeTexture(byId('sheet'))
    const pacer = createPacer()
    const stage = byId('stage')
    const rate = byId('fps')
    const stats = byId('stats')
    const model = createRig(regions)
    const views = [...stage.querySelectorAll('.viewport')].map((viewport, i) => ({
        viewport, scene: createScene(viewport, i),
        display: createDisplay(viewport, atlas, i === 1, refresh)
    }))
    let camera = cameras.full, shot = camera
    let casting = true, effects = true
    const phases = byId('phases')
    const chapters = flightPhases.map(([start, label, preview]) => {
        const button = document.createElement('button')
        button.textContent = label
        button.onclick = () => seek(preview, false)
        phases.append(button)
        return { start, button }
    })
    let gloveKey, rollOverride
    const rotation = byId('rotation')
    const autoRoll = byId('auto-roll')
    const timeline = byId('time')
    const play = byId('play')
    const controls = {}
    const hint = byId('hint')
    const instructions = '单击人物挥手，拖动手掌或发尾后松开回弹。'
    let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches
    let slow = false, wire = false, drag = null
    let clock = 0, last = 0, pending = 0, settle = 0
    let advance, pose

    let visible = true
    function schedule() {
        if (!pending && visible && !document.hidden) pending = requestAnimationFrame(update)
    }

    function refresh() {
        pacer.reset()
        last = 0
        schedule()
    }

    function update(now) {
        pending = 0
        const layout = stage.dataset.layout
        const b = views[1].display
        if (layout !== 'a') b.prepare()
        const onlyGL = layout === 'b' && b.backend === 'WebGL 2'
        if (!pacer.ready(now, rate.value, onlyGL)) return schedule()
        const elapsed = last ? Math.min(.15, (now - last) / 1000) : 0
        last = now
        const dt = elapsed * (slow ? .35 : 1)
        // Keep the current gesture from moving away while the user grabs it.
        const length = casting ? flightDuration : duration
        const playback = casting ? castRate : 1
        if (playing && !drag?.anchor) clock = (clock + dt * playback) % length
        if (playing || drag || settle > 0) {
            settle = Math.max(0, settle - dt)
            if (casting) {
                const response = drag || settle > 0 ? advance(clock, dt, controls) : null
                pose = flightPose(clock, response)
            } else pose = advance(clock, dt, controls)
        }
        if (casting) {
            const current = chapters.findLast(chapter => clock >= chapter.start)
            for (const chapter of chapters) {
                const state = String(chapter === current)
                if (chapter.button.getAttribute('aria-current') !== state) chapter.button.setAttribute('aria-current', state)
            }
        }
        // Both backends receive exactly the same pose, camera and effect anchors.
        const frame = model(pose, gloveKey, rollOverride)
        if (camera === cameras.hand || (casting && camera !== cameras.full)) {
            // Do not move the hit area out from under the pointer during a drag.
            if (!drag?.anchor || shot.span !== camera.span) {
                const side = camera === cameras.left ? 1 : -1
                const [x, y] = frame.anchors.find(a => a.kind === 'wrist' && a.side === side).point
                const k = camera === cameras.hand ? 1 : camera === cameras.arms ? 0 : .66
                shot = { x: mix(pose.flight?.x ?? x, x, k), y: mix(pose.flight?.y ?? y, y, k), span: camera.span }
            }
        } else shot = casting ? flightCamera(pose) : camera
        let width
        for (const view of views) {
            const cssWidth = view.viewport.clientWidth
            if (!cssWidth) continue
            width = pacer.size(cssWidth, devicePixelRatio, onlyGL)
            view.frame = frame
            const wink = frame.anchors.some(a => a.kind === 'wink')
            view.scene(shot, effects && (casting || wink) ? (casting ? clock : 0) : null, frame.anchors)
            view.display.render(frame, width, wire, shot)
        }
        const active = playing || drag || settle > 0
        const speed = active ? (pacer.fps == null ? '测量中' : pacer.fps + ' / ' + pacer.target + ' FPS') : '已暂停'
        const details = [speed, width + ' px']
        if (layout !== 'a' && b.antialias) details.push('AA')
        const message = details.join(' · ')
        if (stats.textContent !== message) stats.textContent = message
        if (byId('engine-name').textContent !== b.backend) byId('engine-name').textContent = b.backend
        const warning = layout === 'a' ? '' : b.warning
        const notice = byId('fallback')
        if (notice.textContent !== warning) {
            notice.textContent = warning
            notice.hidden = !warning
        }
        const degrees = Math.round(rollOverride ?? pose.space.arms[0].roll)
        rotation.value = degrees
        byId('degrees').textContent = degrees + '°'
        timeline.value = clock / playback
        byId('clock').textContent = (clock / playback).toFixed(2) + ' / ' + (length / playback).toFixed(2)
        if (active) schedule()
        else {
            last = 0
            pacer.reset()
        }
    }

    function setPlaying(state) {
        playing = state
        if (!playing) {
            controls.gaze = null
            settle = 0
        }
        play.textContent = playing ? '暂停' : '播放'
        refresh()
    }

    // Rewind the spring model as well as the clock. Scrubbing backwards must
    // never inherit the velocity from a different pose or an earlier drag.
    function seek(t, resume, cast = casting) {
        release()
        casting = cast
        controls.flight = cast
        phases.hidden = !casting
        byId('cast').setAttribute('aria-pressed', String(casting))
        timeline.max = casting ? flightDuration / castRate : duration
        clock = t
        advance = createMotion()
        if (casting) pose = flightPose(t)
        else for (let i = 90; i >= 0; i--) pose = advance(duration + t - i / 60, 1 / 60)
        settle = 0
        setPlaying(resume)
    }

    function setView(name) {
        release()
        stage.dataset.layout = name
        for (const btn of document.querySelectorAll('[data-view]')) {
            btn.setAttribute('aria-pressed', String(btn.dataset.view === name))
        }
        refresh()
    }

    function release() {
        if (drag) {
            const { canvas, id } = drag
            drag = null
            canvas.style.cursor = ''
            hint.textContent = instructions
            if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
            settle = 1.4
        }
        controls.pull = controls.gaze = null
        schedule()
    }

    function playWave() {
        if (camera === cameras.right || camera === cameras.hand) setCamera('arms')
        seek(2.99, true, false)
    }

    for (const view of views) {
        const canvas = view.viewport
        function move(e) {
            if (drag && drag.id !== e.pointerId) return
            const { x, y, anchor, onCharacter } = hitCharacter(view, shot, e, !!drag?.anchor)
            if (drag && !drag.moved) {
                if (!movedPastTap(drag, e)) return
                drag.moved = true
                if (drag.anchor) {
                    const part = drag.anchor.kind === 'hair' ? '发尾' : drag.anchor.side < 0 ? '右手' : '左手'
                    hint.textContent = '正在拖动' + part + '，松开后回到原动作。'
                }
            }
            if (drag?.anchor) {
                controls.pull = dragTarget(drag.anchor, x - drag.x, y - drag.y)
            } else {
                canvas.style.cursor = anchor ? 'grab' : onCharacter ? 'pointer' : 'default'
                if (playing || drag) controls.gaze = [clamp(x / 615, -1, 1), clamp((y + 476) / 560, -1, 1)]
            }
        }
        canvas.addEventListener('pointerdown', e => {
            if (drag || !e.isPrimary || e.button !== 0) return
            canvas.setPointerCapture(e.pointerId)
            drag = { canvas, id: e.pointerId, ...hitCharacter(view, shot, e),
                clientX: e.clientX, clientY: e.clientY, threshold: e.pointerType === 'touch' ? 8 : 4, moved: false }
            if (drag.anchor) canvas.style.cursor = 'grabbing'
            schedule()
        })
        canvas.addEventListener('pointermove', move)
        canvas.addEventListener('pointerleave', () => {
            if (!drag) controls.gaze = null
        })
        for (const evt of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            canvas.addEventListener(evt, e => {
                if (drag?.id !== e.pointerId || drag.canvas !== canvas) return
                const tap = evt === 'pointerup' && drag.onCharacter && !drag.moved && !movedPastTap(drag, e)
                release()
                if (tap) playWave()
            })
        }
        canvas.addEventListener('contextmenu', e => e.preventDefault())
    }

    play.onclick = () => setPlaying(!playing)
    function setCamera(name) {
        release()
        byId('camera').value = name
        camera = cameras[name]
        stage.classList.toggle('detail', camera !== cameras.full)
    }
    byId('camera').onchange = e => setCamera(e.target.value)
    rate.onchange = refresh
    byId('engine').onchange = e => {
        views[1].display.prefer(e.target.value === 'auto')
        if (stage.dataset.layout === 'a') setView('b')
        else refresh()
    }
    byId('glove').onchange = e => {
        gloveKey = handKeys[e.target.value]
        schedule()
    }
    function setRoll(angle) {
        rollOverride = angle
        autoRoll.setAttribute('aria-pressed', String(angle == null))
        schedule()
    }
    rotation.oninput = () => setRoll(rotation.valueAsNumber)
    autoRoll.onclick = () => setRoll()
    byId('cast').onclick = () => {
        setCamera('full')
        byId('glove').value = 'auto'
        gloveKey = undefined
        setRoll()
        seek(0, true, true)
    }
    byId('effects').onclick = e => {
        effects = !effects
        e.currentTarget.setAttribute('aria-pressed', String(effects))
        schedule()
    }
    byId('daily').onclick = () => seek(0, true, false)
    byId('wave').onclick = playWave
    byId('brush').onclick = () => {
        if (camera === cameras.left) setCamera('right')
        seek(4.7, true, false)
    }
    byId('wire').onclick = e => {
        wire = !wire
        e.currentTarget.setAttribute('aria-pressed', String(wire))
        schedule()
    }
    byId('slow').onclick = e => {
        slow = !slow
        e.currentTarget.setAttribute('aria-pressed', String(slow))
    }
    timeline.oninput = () => seek(timeline.valueAsNumber * (casting ? castRate : 1), false)
    for (const btn of document.querySelectorAll('[data-view]')) btn.onclick = () => setView(btn.dataset.view)
    window.addEventListener('resize', refresh)
    window.addEventListener('blur', release)
    function visibility() {
        if (document.hidden || !visible) {
            cancelAnimationFrame(pending)
            pending = 0
            release()
        } else refresh()
    }
    document.addEventListener('visibilitychange', visibility)
    if (typeof IntersectionObserver !== 'undefined') {
        new IntersectionObserver(([entry]) => {
            if (visible !== entry.isIntersecting) {
                visible = entry.isIntersecting
                visibility()
            }
        }).observe(stage)
    }
    window.addEventListener('pagehide', e => {
        if (!e.persisted) views[1].display.dispose()
    })
    hint.textContent = instructions
    seek(0, playing)
}
