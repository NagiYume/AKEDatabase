// Protect the controls that need a precise click. Whole cards and update
// rows are intentionally excluded so that dense lists still allow a landing.
const controls = [
    '.home-wordmark', '.home-title-info', '.home-heading .module-search',
    '.home-heading .module-matches', '#homeDataInfo', '.home-activities h2 button',
    '.home-filters', '.home-more', '.home-subhead button', '.home-info button'
].join(', ')

export function chooseLanding(viewport, bounds, scale, x, y) {
    const blocks = []
    for (const element of viewport.querySelectorAll(controls)) {
        const rect = element.getBoundingClientRect()
        if (!rect.width || !rect.height) continue
        // Expand each obstacle by the head, hair and hanging boots. Only
        // the head captures clicks. The ends of the staff can pass over text.
        const block = {
            left: rect.left - 154 * scale - 6, right: rect.right + 154 * scale + 6,
            top: rect.top - 205 * scale - 6, bottom: rect.bottom + 133 * scale + 6
        }
        if (block.left < bounds.right && block.right > bounds.left &&
            block.top < bounds.bottom && block.bottom > bounds.top) blocks.push(block)
    }

    function blocked(cx, cy) {
        return blocks.some(b => cx > b.left && cx < b.right && cy > b.top && cy < b.bottom)
    }
    if (!blocked(x, y)) return { x, y }

    // Intersections of edges also cover overlapping obstacles (e.g. the
    // search box and its open dropdown). Read layout once, never per frame.
    const xs = [x], ys = [y]
    for (const b of blocks) {
        if (b.left >= bounds.left) xs.push(b.left)
        if (b.right <= bounds.right) xs.push(b.right)
        if (b.top >= bounds.top) ys.push(b.top)
        if (b.bottom <= bounds.bottom) ys.push(b.bottom)
    }
    let best = { x, y }, distance = Infinity
    for (const cx of xs) {
        for (const cy of ys) {
            const cost = (cx - x) ** 2 + (cy - y) ** 2
            if (cost < distance && !blocked(cx, cy)) {
                distance = cost
                best = { x: cx, y: cy }
            }
        }
    }
    return best
}

// Dense lists have no useful permanent exclusion zone. Let the reader
// see beneath a hovering sprite without moving the drag target.
export function watchReading(viewport, canvas) {
    let current
    function clear() {
        current = null
        canvas.classList.remove('is-dimmed')
    }
    function update(event) {
        const link = event.target.closest('.home-row, .home-activity-window .ake-ui-card, .home-info a')
        if (link === current) return
        if (!link) return clear()
        current = link
        const row = link.getBoundingClientRect()
        const sprite = canvas.getBoundingClientRect()
        canvas.classList.toggle('is-dimmed', row.left < sprite.right && row.right > sprite.left &&
            row.top < sprite.bottom && row.bottom > sprite.top)
    }

    const listeners = new AbortController()
    const options = { signal: listeners.signal, passive: true }
    viewport.addEventListener('pointerover', update, options)
    viewport.addEventListener('pointerleave', clear, options)
    viewport.addEventListener('focusin', update, options)
    viewport.addEventListener('focusout', clear, options)
    return () => {
        listeners.abort()
        clear()
    }
}
