import { clamp } from './math.mjs'

// Hit the arm as drawn on the most recent frame, including the wrist band
// and tips of the fingers. The CSS-pixel margin matters on small screens.
function pickPart(view, x, y, unitsPerPixel, touch) {
    const padding = unitsPerPixel * (touch ? 23 : 14)
    let nearest, distance = Infinity
    for (const a of view.frame?.anchors ?? []) {
        const wrist = a.kind === 'wrist'
        if (!wrist && a.kind !== 'hair') continue
        let [px, py] = a.point
        if (wrist) {
            const dx = a.end[0] - a.start[0], dy = a.end[1] - a.start[1]
            const projection = ((x - a.start[0]) * dx + (y - a.start[1]) * dy) / (dx * dx + dy * dy || 1)
            const t = clamp(projection)
            px = a.start[0] + dx * t
            py = a.start[1] + dy * t
        }
        const d = Math.hypot(x - px, y - py)
        if (d > Math.max(wrist ? 49 : 132, padding)) continue
        // A hand in front of a ponytail must still be grabbable.
        const score = wrist ? d - 40 : d
        if (score < distance) {
            nearest = a
            distance = score
        }
    }
    return nearest
}

export function hitCharacter(view, camera, e, dragging = false) {
    const rect = view.viewport.getBoundingClientRect()
    const u = (e.clientX - rect.left) / rect.width, v = (e.clientY - rect.top) / rect.height
    const x = (u - .5) * camera.span + camera.x, y = (v - .5) * camera.span + camera.y
    if (dragging) return { x, y }
    const anchor = pickPart(view, x, y, camera.span / rect.width, e.pointerType === 'touch')
    // Background and effect layers do not contribute to a tap on the actor.
    const onCharacter = !!anchor || view.display.hit(view.frame, camera, u, v, x, y)
    return { x, y, anchor, onCharacter }
}

export function movedPastTap(press, e) {
    return Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) >= press.threshold
}

// Hair takes a displacement, wrists take a target in the rig's coordinates.
export function dragTarget({ kind, side, pivot }, dx, dy) {
    return kind === 'hair'
        ? { kind, side, x: clamp(dx, -175, 175), y: clamp(dy, -145, 145) }
        : { kind, side, x: pivot[0] + dx, y: pivot[1] + dy }
}
