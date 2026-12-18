import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, ref, watch } from 'vue';
import { calendarView, positionDates, visibleCalendar } from './gacha-calendar.js';

export function useGachaScroll(model, now, byDate) {
    const viewport = ref(null);
    const labelColumn = ref(null);
    const dateScale = ref(null);
    const available = ref(800);
    // A null center follows today. Panning stores a timestamp so resize and mode changes keep the same history.
    const center = ref(null);
    const view = computed(() => calendarView(model, now.value, byDate.value, available.value));
    const maxLeft = computed(() => Math.max(0, (view.value?.width || 0) - available.value));
    const clamp = x => Math.max(0, Math.min(maxLeft.value, x));
    const left = computed(() => {
        if (!view.value) return 0;
        const x = view.value.position(center.value ?? now.value) * view.value.width;
        if (center.value === null && x >= maxLeft.value + available.value * .4) return maxLeft.value;
        return Math.round(clamp(x - available.value / 2));
    });
    const frameLeft = computed(() => view.value?.boundaries.find(x => x <= left.value));
    const frame = computed(() => view.value && visibleCalendar(view.value, frameLeft.value, available.value));
    let dateObserver, labels = [];
    function placeDates() {
        if (!labels.length || !viewport.value?.isConnected) return;
        positionDates(labels, viewport.value.scrollLeft, available.value);
        for (const label of labels) {
            label.el.style.left = label.left + 'px';
            label.el.style.visibility = label.hidden ? 'hidden' : '';
            label.el.style.setProperty('--gc-date-scale', label.scale);
        }
    }
    function observeDates() {
        dateObserver?.disconnect();
        labels = [];
        if (!dateScale.value?.isConnected || !byDate.value) return;
        // Border boxes include the badge padding and are unaffected by horizontal text scaling.
        dateObserver ??= new ResizeObserver(entries => {
            for (const entry of entries) {
                const label = labels.find(item => item.el === entry.target);
                if (label) label.width = entry.borderBoxSize?.[0]?.inlineSize ?? entry.target.offsetWidth;
            }
            placeDates();
        });
        labels = Array.from(dateScale.value.querySelectorAll('.gc-date-tick'), el => {
            dateObserver.observe(el, { box: 'border-box' });
            return { el, x: Number(el.dataset.x), today: el.classList.contains('is-today'), width: el.offsetWidth };
        });
        placeDates();
    }
    function measure() {
        const el = viewport.value;
        if (!el?.isConnected || !labelColumn.value) return;
        const width = el.clientWidth - labelColumn.value.offsetWidth;
        if (width > 0 && width !== available.value) {
            available.value = width;
            nextTick(syncScroll);
        }
    }
    function syncScroll() {
        const el = viewport.value;
        if (!el?.isConnected) return;
        if (Math.abs(el.scrollLeft - left.value) > .75) el.scrollLeft = left.value;
        placeDates();
    }
    function panTo(x) {
        if (!view.value) return;
        center.value = view.value.timeAt((clamp(x) + available.value / 2) / view.value.width);
    }
    function onScroll(event) {
        const el = event.currentTarget;
        if (!el.isConnected || !el.clientWidth) return;
        if (Math.abs(el.scrollLeft - left.value) > 1) {
            stopWheel();
            panTo(el.scrollLeft);
        }
    }

    let animation = 0, target = 0, drag = null, dragged = false;
    function stopWheel() {
        cancelAnimationFrame(animation);
        animation = 0;
    }
    function align(pool = null) {
        stopWheel();
        center.value = pool ? (pool.start + Math.min(pool.end, view.value.end)) / 2 : null;
    }
    function step() {
        target = clamp(target);
        const delta = target - left.value;
        if (Math.abs(delta) < 3) {
            panTo(target);
            animation = 0;
            return;
        }
        panTo(left.value + delta * .32);
        animation = requestAnimationFrame(step);
    }
    function onWheel(event) {
        if (event.ctrlKey || event.metaKey || drag || !maxLeft.value || !event.cancelable) return;
        const amount = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
        const unit = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? available.value : 1;
        const origin = animation ? target : left.value;
        const next = clamp(origin + amount * unit);
        // At either end, let vertical wheel events continue down or up the page.
        if (next === origin && !animation) return;
        event.preventDefault();
        target = next;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            stopWheel();
            panTo(target);
        } else if (!animation) animation = requestAnimationFrame(step);
    }
    function onPointerDown(event) {
        stopWheel();
        dragged = false;
        if (event.pointerType === 'touch' || !event.isPrimary || event.button !== 0 || !maxLeft.value
            || event.target.closest('a:not(.gc-pick),button,input,select')) return;
        const el = event.currentTarget;
        if (event.offsetY >= el.clientHeight && event.target === el) return;
        drag = { id: event.pointerId, x: event.clientX, left: left.value };
    }
    function onPointerMove(event) {
        if (drag?.id !== event.pointerId) return;
        if (!(event.buttons & 1)) return endDrag();
        const distance = drag.x - event.clientX;
        // Leave ordinary clicks on the poster. Capture the viewport only once panning starts.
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
        const el = viewport.value;
        if (drag && el?.hasPointerCapture(drag.id)) el.releasePointerCapture(drag.id);
        el?.classList.remove('is-dragging');
        drag = null;
    }

    let observer;
    function detach() {
        observer?.disconnect();
        dateObserver?.disconnect();
        labels = [];
        stopWheel();
        endDrag();
    }
    function attach() {
        detach();
        if (!viewport.value?.isConnected || !labelColumn.value) return;
        observer = new ResizeObserver(measure);
        observer.observe(viewport.value);
        observer.observe(labelColumn.value);
        measure();
        observeDates();
        nextTick(syncScroll);
    }
    watch([viewport, labelColumn], attach, { flush: 'post' });
    watch([dateScale, frame], observeDates, { flush: 'post' });
    watch(left, syncScroll, { flush: 'post' });
    watch([available, byDate], stopWheel);
    onActivated(attach);
    onDeactivated(detach);
    onBeforeUnmount(detach);
    return { viewport, labelColumn, dateScale, view, frame, align, onScroll, onWheel, onPointerDown, onPointerMove, endDrag, onClickCapture };
}
