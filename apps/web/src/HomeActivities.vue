<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { activityName, activityStatus, getCountdownText } from './runtime/activity-schedule.js'
import { loadGachaRecords } from './runtime/gacha-periods.js'
import { contains, sortedPeriods } from './runtime/gacha-calendar.js'
import { cnTimestamp, formatCnRangeParts } from './runtime/game-time.js'
import { gamePlainText } from './runtime/game-text.js'

const props = defineProps({ activities: Boolean, gacha: Boolean })
const emit = defineEmits(['settled', 'open', 'openActivities'])
const t = window.akeI18n.scope('dashboard')
const poolText = window.akeI18n.scope('modules.gacha')
const now = ref(Date.now())
let timer

function entry(moduleId, entryId, name) {
    return { moduleId, entryId, name, link: window.__akeRouter.entryAttributes(moduleId, entryId, name) }
}

async function loadActivities(signal) {
    const rows = await window.AKEV3.activitySchedule(signal)
    const byStart = row => Number.isFinite(row.start) ? row.start : Infinity
    return rows.map(item => ({
        ...entry('v3_activity', item.activityId, gamePlainText(activityName(item))),
        icon: item.tabImg, start: cnTimestamp(item.openTime), end: cnTimestamp(item.closeTime)
    })).sort((a, b) => byStart(a) - byStart(b))
}

async function loadBanners(signal) {
    const records = await loadGachaRecords(window.AKEV3.tables, { bannersOnly: true, signal })
    const showHidden = window.akeData.getConfig().showHidden
    return sortedPeriods(records).filter(pool => Number.isFinite(pool.start)).map(pool => {
        const name = gamePlainText(pool.name || (showHidden ? pool.poolId : poolText('unnamedPool')))
        const targets = pool.targets.map(target => gamePlainText(target.name || (showHidden ? target.id : poolText('unnamedItem'))))
        return {
            ...entry('v3_gacha', pool.entryId, name),
            icon: pool.targets.length ? window.AKEV3.icon('character', pool.targets[0].id) : '',
            targets: targets.join(' / '), start: pool.start, end: pool.end
        }
    })
}

// Load each source independently so a failed request does not hide the other columns.
function useSchedule(key, load) {
    const rows = shallowRef([])
    const status = shallowRef(null)
    const attempt = ref(0)
    watch([() => props[key], attempt], async ([enabled], previous, onCleanup) => {
        rows.value = []
        if (!enabled) return
        const controller = new AbortController()
        const { signal } = controller
        onCleanup(() => controller.abort())
        status.value = { state: 'loading', label: key + 'Loading' }
        try {
            const result = await load(signal)
            if (signal.aborted) return
            rows.value = result
            status.value = null
        } catch {
            if (signal.aborted) return
            status.value = { state: 'error', label: key + 'Failed' }
        }
        refresh()
        await nextTick()
        if (!signal.aborted) emit('settled')
    }, { immediate: true })
    return { rows, get status() { return status.value }, retry: () => attempt.value++ }
}

const events = useSchedule('activities', loadActivities)
const banners = useSchedule('gacha', loadBanners)
const groups = computed(() => {
    const result = []
    const time = now.value
    if (props.gacha) {
        const rows = banners.rows.value.filter(pool => contains(pool, time))
        result.push({ key: 'gacha', title: 'activeBanners', empty: 'noActiveBanners', rows, source: banners })
    }
    if (props.activities) {
        const active = []
        const upcoming = []
        for (const row of events.rows.value) {
            const state = activityStatus(row.start, row.end, time)
            if (state === 'active') active.push(row)
            if (state === 'upcoming') upcoming.push(row)
        }
        result.push({ key: 'active', title: 'activeEvents', empty: 'noActiveEvents', rows: active, source: events },
            { key: 'upcoming', title: 'upcomingEvents', empty: 'noUpcomingEvents', rows: upcoming, source: events })
    }
    return result
})

const visibleRows = 3

function scrollAttributes(group) {
    if (group.rows.length <= visibleRows) return {}
    return { class: 'scrollable', tabindex: 0, role: 'region', 'aria-label': t(group.title) }
}

function syncScrollHint(viewport) {
    const { scrollHeight, clientHeight, scrollTop } = viewport
    const frame = viewport.parentElement
    const range = scrollHeight - clientHeight
    frame.classList.toggle('has-overflow', range > 1)
    if (range <= 1) return

    // The track spans the outer border on compact cards, including both edges.
    const track = viewport.offsetHeight
    const thumb = Math.max(20, track * clientHeight / scrollHeight)
    const progress = Math.max(0, Math.min(1, scrollTop / range))
    frame.style.setProperty('--thumb-height', thumb + 'px')
    frame.style.setProperty('--thumb-offset', (track - thumb) * progress + 'px')
}

// Measure the full grid, so constraining its parent never changes the measured row heights.
function fitSchedule(list) {
    const viewport = list.parentElement
    if (list.childElementCount <= visibleRows) {
        viewport.style.removeProperty('--schedule-height')
    } else {
        const first = list.firstElementChild.getBoundingClientRect()
        const last = list.children[visibleRows - 1].getBoundingClientRect()
        viewport.style.setProperty('--schedule-height', (last.bottom - first.top) + 'px')
    }
    syncScrollHint(viewport)
}

const listObserver = new ResizeObserver(entries => {
    for (const { target } of entries) fitSchedule(target)
})
const vScheduleList = {
    mounted(list) {
        fitSchedule(list)
        listObserver.observe(list)
    },
    updated(list, { value, oldValue }) {
        if (value !== oldValue) fitSchedule(list)
    },
    beforeUnmount(list) { listObserver.unobserve(list) }
}

function refresh() {
    clearTimeout(timer)
    if (document.hidden) return
    const time = Date.now()
    now.value = time
    let boundary = Infinity
    for (const group of groups.value) {
        for (const row of group.rows) {
            boundary = Math.min(boundary, group.key === 'upcoming' ? row.start : row.end)
        }
    }
    const nextPool = banners.rows.value.find(pool => pool.start > time)
    boundary = Math.min(boundary, nextPool?.start ?? Infinity)
    if (!Number.isFinite(boundary)) return
    const step = boundary - time <= 60000 ? 1000 : 60000
    timer = setTimeout(refresh, Math.min(step - time % step, boundary - time))
}

onMounted(() => document.addEventListener('visibilitychange', refresh))
onBeforeUnmount(() => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', refresh)
})
</script>

<template>
    <div class="home-activities">
        <section v-for="group in groups" :key="group.key" :class="{ 'home-activities__gacha': group.key === 'gacha' }">
            <h2>
                <template v-if="group.key === 'gacha'">
                    {{ t(group.title) }}<span v-if="!group.source.status" class="ake-ui-badge" data-tone="accent">{{ group.rows.length }}</span>
                </template>
                <button v-else type="button" @click="emit('openActivities')">
                    {{ t(group.title) }}<span v-if="!group.source.status" class="ake-ui-badge"
                        :data-tone="group.key === 'active' ? 'accent' : 'muted'">{{ group.rows.length }}</span>
                </button>
            </h2>
            <div v-if="group.source.status" class="ake-ui-state" :data-state="group.source.status.state" data-density="compact" role="status">
                {{ t(group.source.status.label) }}
                <button v-if="group.source.status.state === 'error'" type="button" class="ake-ui-button" @click="group.source.retry">{{ t('retry') }}</button>
            </div>
            <div v-else-if="!group.rows.length" class="ake-ui-state" data-state="empty" data-density="compact">{{ t(group.empty) }}</div>
            <div v-else class="home-activity-frame">
                <div class="home-activity-window" v-bind="scrollAttributes(group)"
                     @scroll.passive="syncScrollHint($event.currentTarget)">
                    <ul v-schedule-list="group.rows.length" class="ake-ui-card-grid" data-size="full">
                        <li v-for="row in group.rows" :key="row.entryId">
                            <a class="ake-ui-card is-interactive" data-ake-component="card" data-layout="aligned"
                                v-bind="row.link" @click="emit('open', $event, row)">
                                <div class="ake-ui-card__content">
                                    <img v-if="row.icon" :src="row.icon" alt="" loading="lazy" />
                                    <h3 class="ake-ui-card__title">{{ row.name }}</h3>
                                    <span v-if="row.targets" class="home-up">UP · {{ row.targets }}</span>
                                    <span class="home-activity-time">
                                        <span v-if="group.key === 'upcoming'">{{ getCountdownText(row.start, false, now) }}</span>
                                        <span v-else-if="Number.isFinite(row.end)">{{ getCountdownText(row.end, true, now) }}</span>
                                        <span class="home-activity-range">
                                            <span v-for="part in formatCnRangeParts(row.start, row.end)" :key="part">{{ part }}</span>
                                        </span>
                                    </span>
                                </div>
                            </a>
                        </li>
                    </ul>
                </div>
            </div>
        </section>
    </div>
</template>
