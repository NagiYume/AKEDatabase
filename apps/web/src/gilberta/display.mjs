import { renderPixels, texture } from './raster.mjs'
import { createWebGLRenderer } from './webgl.mjs'

export async function decodeTexture(sheet) {
    await sheet.decode()
    const surface = document.createElement('canvas')
    surface.width = sheet.naturalWidth
    surface.height = sheet.naturalHeight
    const ctx = surface.getContext('2d')
    ctx.drawImage(sheet, 0, 0)
    const atlas = texture(ctx.getImageData(0, 0, surface.width, surface.height).data, surface.width)
    surface.width = surface.height = 0
    return atlas
}

// The pointer target is stable when a WebGL canvas is replaced by its 2D
// fallback. The two backends share an atlas, a pose and a camera.
export function createDisplay(viewport, atlas, allowGL, changed) {
    const cpu = viewport.querySelector('canvas')
    const gpu = allowGL ? document.createElement('canvas') : null
    let context, image, device, problem = '', attempted = false
    let preferGPU = allowGL
    const display = { canvas: cpu, backend: 'CPU', warning: '' }

    function select() {
        const accelerated = preferGPU && !!device
        const target = accelerated ? gpu : cpu
        if (display.canvas !== target) viewport.replaceChildren(target)
        display.canvas = target
        display.backend = accelerated ? 'WebGL 2' : 'CPU'
        display.warning = preferGPU ? problem : ''
        display.antialias = accelerated && device.antialias
    }

    function initialize() {
        attempted = true
        try {
            device = createWebGLRenderer(gpu, atlas)
            problem = ''
        } catch (error) {
            console.warn('WebGL 2', error)
            problem = 'WebGL 2 初始化失败，已切换到 CPU。'
        }
        select()
    }

    gpu?.addEventListener('webglcontextlost', event => {
        event.preventDefault()
        device = null
        problem = 'WebGL 2 上下文暂时丢失，正在用 CPU 绘制。恢复后会自动切回。'
        select()
        changed()
    })
    gpu?.addEventListener('webglcontextrestored', () => {
        attempted = false
        if (preferGPU) initialize()
        changed()
    })

    display.prefer = enabled => {
        preferGPU = enabled && allowGL
        if (preferGPU && !device) attempted = false
        select()
    }
    display.prepare = () => {
        if (preferGPU && !attempted) initialize()
    }
    display.render = (frame, size, wire, camera) => {
        const canvas = display.canvas
        if (canvas.width !== size) canvas.width = canvas.height = size
        if (canvas === gpu) {
            device.draw(frame, wire, camera)
        } else {
            context ??= cpu.getContext('2d')
            if (!image || image.width !== size) image = context.createImageData(size, size)
            renderPixels(frame, atlas, image.data, size, wire, camera)
            context.putImageData(image, 0, 0)
        }
    }
    const pixel = new Uint8ClampedArray(4)
    display.hit = (frame, camera, u, v, x, y) => {
        if (!frame || u < 0 || v < 0 || u >= 1 || v >= 1) return false
        if (display.canvas === cpu && image) {
            const i = Math.floor(v * image.height) * image.width + Math.floor(u * image.width)
            return image.data[i * 4 + 3] > 24
        }
        // Avoid GPU readback (also works after the compositor releases the
        // drawing buffer). Sample only this point in the last displayed mesh.
        renderPixels(frame, atlas, pixel, 1, false, { x, y, span: camera.span / display.canvas.width })
        return pixel[3] > 24
    }
    display.dispose = () => device?.dispose()
    return display
}

// Pace presentation, never motion. The spring solver gets actual elapsed time.
// A long frame skips missed deadlines instead of building up a queue of frames.
export function createPacer() {
    let start, frames, due, slowWindows, fastWindows, level
    const pacer = {}
    pacer.reset = () => {
        start = frames = due = slowWindows = fastWindows = level = 0
        pacer.fps = null
    }
    pacer.reset()
    pacer.ready = (now, setting, onlyGL) => {
        const target = setting === 'auto' ? (onlyGL && level < 2 ? 60 : 30) : Number(setting)
        pacer.target = target
        const interval = 1000 / target
        if (now + 1 < due) return false
        due = !due || now - due >= interval ? now + interval : due + interval
        if (!start) start = now
        else frames++
        if (now - start >= 1000) {
            const rate = 1000 * frames / (now - start)
            pacer.fps = Math.round(rate)
            frames = 0
            start = now
            if (setting === 'auto') {
                slowWindows = rate < target * .76 ? slowWindows + 1 : 0
                fastWindows = rate >= target * .95 ? fastWindows + 1 : 0
                if (slowWindows >= 2 && level < 2) {
                    level++
                    slowWindows = fastWindows = 0
                } else if (fastWindows >= 8 && level > 0) {
                    level--
                    slowWindows = fastWindows = 0
                }
            }
        }
        return true
    }
    pacer.size = (width, ratio, onlyGL) => {
        const base = Math.min(onlyGL ? 1440 : 800, width * Math.max(onlyGL ? 1.6 : 1.25, ratio))
        return Math.max(1, Math.round(base * [1, .82, .65][level]))
    }
    return pacer
}
