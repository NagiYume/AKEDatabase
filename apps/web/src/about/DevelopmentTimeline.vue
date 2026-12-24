<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import AkeIcon from "../AkeIcon.vue"
import { bindTimelinePan } from "../runtime/timeline-pan.js"
import TimelineGuide from "./TimelineGuide.vue"
import { developmentHistory } from "./history.js"

const t = window.akeI18n.scope("modules.about.history")
const entries = developmentHistory(window.akeI18n.getLanguage())
const months = []
entries.forEach(({ date }, index) => {
    const key = date.slice(0, 7)
    if (months.at(-1)?.key === key) return
    const [year, month] = key.split("-")
    const startsYear = months.at(-1)?.year !== year
    months.push({ key, index, year, month, startsYear })
})

const imageErrors = ref(new Set())
const rail = ref(null)
const monthBar = ref(null)
const walking = ref(false)
const forward = ref(false)
const current = ref(entries.length - 1)
const atStart = ref(false)
const atEnd = ref(true)
// Keep the clicked month selected while the rail passes through intervening months.
// Several short months can also share the same final scroll position.
const destination = ref(null)
const month = computed(() => destination.value?.key ??
    (atEnd.value ? entries.at(-1) : entries[current.value])?.date.slice(0, 7))
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
const maxLeft = () => Math.max(0, rail.value.scrollWidth - rail.value.clientWidth)
let pan, monthPan, resize, stopTimer
let stops = []
let previousLeft = 0
let pitch = 0
let firstCrossing = 0

function onScroll() {
    const x = rail.value.scrollLeft
    if (x !== previousLeft) {
        forward.value = x > previousLeft
        walking.value = true
        clearTimeout(stopTimer)
        stopTimer = setTimeout(() => { walking.value = false }, 170)
        previousLeft = x
    }
    syncPosition()
}

function syncPosition() {
    if (!pitch) return
    const end = maxLeft()
    const x = Math.max(0, Math.min(rail.value.scrollLeft, end))
    const left = x / pitch
    atStart.value = x <= 1
    atEnd.value = x >= end - 1
    current.value = Math.min(entries.length - 1, Math.round(left))

    // One pitch to unfold behind the guide. Fold back as the joint exits on the left.
    const front = atEnd.value ? entries.length : (x - firstCrossing) / pitch
    const reduced = reducedMotion.matches
    for (const [index, stop] of stops.entries()) {
        let progress = Math.max(0, Math.min(1, front - index, index + 1.25 - left))
        if (reduced) progress = Math.round(progress)
        if (progress === stop.progress) continue
        stop.progress = progress
        stop.el.style.setProperty("--reveal", progress)
    }
}

function layout() {
    const el = rail.value
    if (!el.clientWidth) return
    const first = el.firstElementChild.getBoundingClientRect()
    const guide = el.parentElement.querySelector(".history-guide").getBoundingClientRect()
    pitch = first.width
    // The end of the first stop is halfway along its two-stop card.
    firstCrossing = el.scrollLeft + first.right - guide.left
    if (destination.value) goTo(destination.value.index * pitch, false, destination.value)
    else goTo(atEnd.value ? maxLeft() : current.value * pitch, false)
    previousLeft = el.scrollLeft
    syncPosition()
    revealMonth(false)
}

function revealMonth(smooth) {
    const bar = monthBar.value
    const selected = bar?.querySelector("[aria-current]")
    if (!selected) return
    const left = selected.offsetLeft
    const right = left + selected.offsetWidth
    if (left >= bar.scrollLeft && right <= bar.scrollLeft + bar.clientWidth) return
    monthPan?.stopWheel()
    bar.scrollTo({
        left: left < bar.scrollLeft ? left : right - bar.clientWidth,
        behavior: smooth && !reducedMotion.matches ? "smooth" : "instant",
    })
}

watch(month, () => revealMonth(true), { flush: "post" })

function goTo(left, smooth = true, targetMonth = null) {
    pan?.stopWheel()
    destination.value = targetMonth
    rail.value.scrollTo({
        left,
        behavior: smooth && !reducedMotion.matches ? "smooth" : "instant",
    })
}

function step(direction) {
    goTo(rail.value.scrollLeft + direction * pitch)
}

onMounted(() => {
    const el = rail.value
    if (!el) return
    pan = bindTimelinePan(el, {
        left: () => el.scrollLeft, width: () => el.clientWidth, maxLeft,
        panTo: x => { el.scrollLeft = x },
        draggable: ".history-card",
    })
    const bar = monthBar.value
    monthPan = bindTimelinePan(bar, {
        left: () => bar.scrollLeft, width: () => bar.clientWidth,
        maxLeft: () => bar.scrollWidth - bar.clientWidth,
        panTo: x => { bar.scrollLeft = x },
    })
    stops = Array.from(el.children, el => ({ el, progress: 0 }))
    layout()
    resize = new ResizeObserver(layout)
    resize.observe(el)
    reducedMotion.addEventListener("change", syncPosition)
})

onBeforeUnmount(() => {
    clearTimeout(stopTimer)
    reducedMotion.removeEventListener("change", syncPosition)
    resize?.disconnect()
    pan?.dispose()
    monthPan?.dispose()
})
</script>

<template>
    <section v-if="entries.length" class="ake-ui-section ake-about__history" data-variant="surface" aria-labelledby="history-title">
        <header class="ake-ui-section__header history-header">
            <h2 class="ake-ui-section__title" id="history-title">{{ t("title") }}</h2>
            <div class="history-actions">
                <span class="ake-ui-muted">{{ month.slice(0, 4) }}<span class="history-month-number">.{{ month.slice(5) }}</span></span>
                <button type="button" class="ake-ui-icon-button" :disabled="atStart"
                    :aria-label="t('previous')" @click="step(-1)"><AkeIcon name="chevron-left" /></button>
                <button type="button" class="ake-ui-icon-button" :disabled="atEnd"
                    :aria-label="t('next')" @click="step(1)"><AkeIcon name="chevron-right" /></button>
                <button type="button" class="ake-ui-button" :disabled="atEnd && month === months.at(-1).key" @click="goTo(maxLeft(), false)">
                    {{ t("latest") }}
                </button>
            </div>
        </header>
        <div class="ake-ui-section__body">
            <div class="history-stage" :class="{ 'is-walking': walking, 'is-forward': forward }">
                <ol ref="rail" class="history-rail" tabindex="0" :aria-label="t('browse')"
                    @wheel.passive="destination = null" @pointerdown="destination = null" @keydown="destination = null"
                    @scroll.passive="onScroll" @keydown.left.prevent="step(-1)" @keydown.right.prevent="step(1)"
                    @keydown.home.prevent="goTo(0, false)" @keydown.end.prevent="goTo(maxLeft(), false)">
                    <li v-for="entry in entries" :key="entry.key" class="history-stop">
                        <span class="history-joint" aria-hidden="true"></span>
                        <article class="history-card">
                            <img v-if="entry.image && !imageErrors.has(entry.key)" class="history-art"
                                :data-style="entry.imageStyle" :src="entry.image" alt="" data-no-image-fallback
                                loading="lazy" decoding="async" draggable="false" @error="imageErrors.add(entry.key)" />
                            <div class="history-copy">
                                <div class="history-meta">
                                    <time :datetime="entry.date">{{ entry.date.replaceAll("-", ".") }}</time>
                                    <span v-if="entry.version">{{ entry.version }}</span>
                                </div>
                                <h3>{{ entry.title }}</h3>
                                <p>{{ entry.summary }}</p>
                            </div>
                        </article>
                    </li>
                </ol>
                <TimelineGuide />
            </div>
            <div ref="monthBar" class="history-months" role="group" :aria-label="t('months')">
                <button v-for="m in months" :key="m.key" type="button" class="ake-ui-button"
                    :class="{ 'starts-year': m.startsYear }" :title="t('jump', m)"
                    :aria-current="month === m.key ? 'date' : undefined"
                    :aria-label="t('jump', m)" @click="goTo(m.index * pitch, true, m)">
                    {{ m.startsYear ? m.year : t("month", m) }}
                </button>
            </div>
        </div>
    </section>
</template>
