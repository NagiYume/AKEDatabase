// Each timeline owns its date scale and scroll position. Share input handling across DOM and Vue views.
export function bindTimelinePan(viewport, { left, width, maxLeft, panTo, draggable }) {
    const clamp = x => Math.max(0, Math.min(maxLeft(), x));
    const controller = new AbortController();
    const { signal } = controller;
    let animation = 0, target = 0, position = 0, velocity = 0, lastFrame = 0;
    let drag = null, dragged = false;
    function stopWheel() {
        cancelAnimationFrame(animation);
        animation = 0;
        velocity = 0;
    }
    function step(time) {
        // A critically damped spring preserves velocity between wheel ticks. Keep subpixels
        // here since both scrollLeft and the calendar's rendered position can be rounded.
        const elapsed = Math.max(0, Math.min(time - lastFrame, 64)) / 1000;
        lastFrame = time;
        const rate = 36;
        const decay = Math.exp(-rate * elapsed);
        target = clamp(target);
        const offset = position - target;
        const slope = velocity + rate * offset;
        position = target + (offset + slope * elapsed) * decay;
        velocity = (velocity - rate * slope * elapsed) * decay;
        if (Math.abs(position - target) < .5 && Math.abs(velocity) < 20) {
            animation = 0;
            velocity = 0;
            panTo(target);
            return;
        }
        panTo(position);
        animation = requestAnimationFrame(step);
    }
    function onWheel(event) {
        if (event.ctrlKey || event.metaKey || drag || !maxLeft() || !event.cancelable) return;
        const amount = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
        if (!amount) return;
        const unit = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? width() : 1;
        // Reversing cancels the pending distance instead of first consuming it.
        if (animation && (target - position) * amount < 0) stopWheel();
        const origin = animation ? target : left();
        const next = clamp(origin + amount * unit);
        if (next === origin && !animation) return;
        event.preventDefault();
        target = next;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            stopWheel();
            panTo(target);
        } else if (!animation) {
            position = origin;
            lastFrame = performance.now();
            animation = requestAnimationFrame(step);
        }
    }
    function onPointerDown(event) {
        stopWheel();
        dragged = false;
        if (event.pointerType === 'touch' || !event.isPrimary || event.button !== 0 || !maxLeft()
            || event.target.closest('button,input,select')
            || (event.target.closest('a') && !event.target.closest(draggable))) return;
        const el = event.currentTarget;
        if (event.offsetY >= el.clientHeight && event.target === el) return;
        drag = { id: event.pointerId, x: event.clientX, left: left() };
    }
    function onPointerMove(event) {
        if (drag?.id !== event.pointerId) return;
        if (!(event.buttons & 1)) return endDrag();
        const distance = drag.x - event.clientX;
        // Leave ordinary clicks on the link. Capture the viewport only once panning starts.
        if (!dragged) {
            if (Math.abs(distance) < 5) return;
            dragged = true;
            event.currentTarget.setPointerCapture(event.pointerId);
            event.currentTarget.classList.add('is-dragging');
        }
        panTo(drag.left + distance);
    }
    function onClickCapture(event) {
        if (!dragged || !event.detail) return;
        dragged = false;
        event.preventDefault();
        event.stopPropagation();
    }
    function endDrag() {
        const el = viewport;
        if (drag && el.hasPointerCapture(drag.id)) el.releasePointerCapture(drag.id);
        el.classList.remove('is-dragging');
        drag = null;
    }

    viewport.addEventListener('wheel', onWheel, { passive: false, signal });
    viewport.addEventListener('pointerdown', onPointerDown, { signal });
    viewport.addEventListener('pointermove', onPointerMove, { signal });
    viewport.addEventListener('pointerup', endDrag, { signal });
    viewport.addEventListener('pointercancel', endDrag, { signal });
    viewport.addEventListener('lostpointercapture', endDrag, { signal });
    viewport.addEventListener('click', onClickCapture, { capture: true, signal });
    viewport.addEventListener('dragstart', event => event.preventDefault(), { signal });

    function dispose() {
        controller.abort();
        stopWheel();
        endDrag();
    }
    return { stopWheel, dispose };
}
