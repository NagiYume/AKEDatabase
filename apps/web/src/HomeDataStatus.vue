<script setup>
import { computed, ref, shallowRef, watch } from 'vue'
import { navigation } from './navigation.js'

const props = defineProps({ data: { type: Object, default: null } })
const t = window.akeI18n.scope('dashboard')
const statusPage = 'https://server-status.akedata.wiki/'
const interval = 60000
const timeFormat = new Intl.DateTimeFormat(window.akeI18n.getLanguageInfo().htmlLang, {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
})
function formatTime(value) {
    if (!value) return '—'
    const date = new Date(value)
    return Number.isFinite(date.getTime()) ? timeFormat.format(date) : '—'
}

const mode = computed(() => {
    if (!props.data) return 'recovery'
    if (props.data.debugMode || props.data.selected.gameVersion === 'local') return 'local'
    return props.data.selection === 'latest' ? 'latest' : 'fixed'
})
const summary = shallowRef(null)
const service = ref('checking')
const lastSync = ref(0)
const remaining = ref(0)
const pending = ref(false)
const manifestFailed = ref(false)
const label = computed(() => {
    if (mode.value !== 'latest') return mode.value
    if (service.value !== 'healthy') return service.value
    if (manifestFailed.value) return 'offline'
    return pending.value ? 'pending' : 'latest'
})
const published = computed(() => {
    const { selected, manifest } = props.data
    if (summary.value?.version === selected.id && summary.value.published_at) return summary.value.published_at
    return selected.publishedAt || manifest.updatedAt
})

function activateUpdate() {
    if (mode.value !== 'latest' && mode.value !== 'recovery') return
    if (pending.value && !navigation.settingsOpen &&
        !navigation.announcementOpen && !navigation.mobileMenuOpen && !document.querySelector('.ake-tutorial')) {
        window.location.reload()
    }
}
watch(() => [navigation.settingsOpen, navigation.announcementOpen, navigation.mobileMenuOpen], activateUpdate)

async function readSummary(signal) {
    const controller = new AbortController()
    const abort = () => controller.abort()
    signal.addEventListener('abort', abort, { once: true })
    const timeout = setTimeout(abort, 8000)
    try {
        const response = await window.akeFetch(statusPage + 'api/summary', {
            cache: 'no-store', credentials: 'omit', akeProgress: false, signal: controller.signal
        })
        if (!response.ok) throw new Error('HTTP ' + response.status)
        const result = await response.json()
        if (!['healthy', 'stopped', 'updating', 'error'].includes(result?.status) ||
            (result.version !== null && typeof result.version !== 'string') ||
            (result.published_at !== null && !Number.isFinite(Date.parse(result.published_at)))) {
            throw new Error('Invalid update service summary')
        }
        return result
    } finally {
        clearTimeout(timeout)
        signal.removeEventListener('abort', abort)
    }
}

async function sync(signal) {
    if (!props.data) return refreshManifest(signal)
    const { selected, baseUrl, defaultBaseUrl } = props.data
    const result = await readSummary(signal).catch(() => null)
    if (signal.aborted) return
    service.value = result?.status ?? 'error'
    if (result) {
        lastSync.value = Date.now()
        if (baseUrl === defaultBaseUrl) summary.value = result
    }

    // A published version is a hint. Only the configured manifest can activate its tables.
    if (baseUrl === defaultBaseUrl && result?.version === selected.id &&
        (!result.published_at || Date.parse(result.published_at) === Date.parse(selected.publishedAt)) &&
        window.akeDataSource.getState().manifestSource !== 'cache' && !manifestFailed.value) {
        activateUpdate()
        return
    }
    await refreshManifest(signal)
}

async function refreshManifest(signal) {
    try {
        const changed = await window.akeDataSource.refreshLatest(signal)
        if (signal.aborted) return
        manifestFailed.value = false
        pending.value = changed
        activateUpdate()
    } catch {
        if (!signal.aborted) manifestFailed.value = true
    }
}

watch(mode, (current, previous, onCleanup) => {
    summary.value = null
    lastSync.value = 0
    pending.value = false
    manifestFailed.value = false
    service.value = 'checking'
    if (current !== 'latest' && current !== 'recovery') return

    const controller = new AbortController()
    // Allow bootstrap to finish. refreshLatest also guards fixed versions when startup failed.
    let next = current === 'recovery' ? Date.now() + interval : 0
    let busy = false
    async function tick() {
        const now = Date.now()
        if (busy || now < next) {
            remaining.value = Math.max(0, Math.ceil((next - now) / 1000))
            return
        }
        next = now + interval
        remaining.value = interval / 1000
        busy = true
        try {
            await sync(controller.signal)
        } finally {
            busy = false
        }
    }
    const timer = setInterval(tick, 1000)
    tick()
    onCleanup(() => {
        clearInterval(timer)
        controller.abort()
    })
}, { immediate: true })
</script>

<template>
    <div v-if="data" class="ake-ui-popover-anchor home-status">
        <button type="button" :data-status="label" data-ake-popover-trigger data-ake-popover-pin
            aria-expanded="false" aria-controls="homeDataInfo">{{ t(label) }}</button>
        <div id="homeDataInfo" class="ake-ui-popover__panel home-status-panel" data-ake-popover-pinnable>
            <dl>
                <div><dt>{{ t('dataVersion') }}</dt><dd>{{ data.selected.id }}</dd></div>
                <div><dt>{{ t('updatedAt') }}</dt><dd :title="t('zone')">{{ formatTime(published) }}</dd></div>
                <template v-if="mode === 'latest'">
                    <div><dt>{{ t('serviceStatus') }}</dt><dd>{{ t(service) }}</dd></div>
                    <div><dt>{{ t('syncedAt') }}</dt><dd :title="t('zone')">{{ formatTime(lastSync) }}</dd></div>
                    <div><dt>{{ t('nextSync') }}</dt><dd>{{ remaining ? t('syncIn', { seconds: remaining }) : t('syncing') }}</dd></div>
                </template>
            </dl>
            <a v-if="mode === 'latest'" :href="statusPage" target="_blank" rel="noopener noreferrer">{{ t('statusPage') }}</a>
        </div>
    </div>
</template>
