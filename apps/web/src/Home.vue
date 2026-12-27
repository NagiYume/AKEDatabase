<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import AkeIcon from './AkeIcon.vue'
import ModuleSearch from './ModuleSearch.vue'
import HomeActivities from './HomeActivities.vue'
import HomeDataStatus from './HomeDataStatus.vue'
import HomeWordmark from './HomeWordmark.vue'
import { navigation } from './navigation.js'
import { themes } from './themes.js'
import { clearHistory, homeAdditions, homeHistory, homeKinds } from './runtime/home-data.js'

const t = window.akeI18n.scope('dashboard')
const locale = window.akeI18n.getLanguageInfo().htmlLang
const dateFormat = new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', timeZone: 'Asia/Shanghai' })
const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
const root = ref(null)
const homeSearch = ref(null)
const historySection = ref(null)
const about = window.akeI18n.scope('modules.about')
const data = shallowRef(window.akeDataSource.getState())
const modules = computed(() => new Map(navigation.configurable.map(item => [item.id, item])))
const kinds = computed(() => homeKinds.filter(kind => modules.value.has('v3_' + kind)))
const comparison = computed(() => data.value?.reportComparison)
const published = computed(() => {
    const date = Date.parse(data.value?.selected.publishedAt)
    return Number.isFinite(date) ? dateFormat.format(date) : ''
})
const filter = ref('all')
const entries = shallowRef({})
const failed = ref([])
const loading = ref(true)
const limit = ref(4)
const rows = computed(() => (filter.value === 'all' ? kinds.value : [filter.value]).flatMap(kind => entries.value[kind] || []))
const visits = shallowRef([])
const recent = computed(() => visits.value.filter(row => modules.value.has(row.moduleId)))
const expanded = ref(false)
const now = ref(Date.now())
let timer
let request

function refreshHistory() {
    visits.value = homeHistory()
    now.value = Date.now()
}
function elapsed(time) {
    const minutes = Math.max(0, Math.floor((now.value - time) / 60000))
    if (minutes < 1) return t('now')
    if (minutes < 60) return relative.format(-minutes, 'minute')
    if (minutes < 1440) return relative.format(-Math.floor(minutes / 60), 'hour')
    return relative.format(-Math.floor(minutes / 1440), 'day')
}
function alignHistory() {
    const section = historySection.value
    if (section && document.activeElement === section) section.scrollIntoView({ block: 'start' })
}
function showHistory() {
    expanded.value = true
    historySection.value?.focus({ preventScroll: true })
    nextTick(alignHistory)
}
watch(loading, busy => { if (!busy) alignHistory() }, { flush: 'post' })
function focusSearch() {
    root.value.scrollIntoView({ block: 'start' })
    homeSearch.value?.focus()
}
function link(row) { return window.__akeRouter.entryAttributes(row.moduleId, row.entryId, row.name) }
function open(event, row) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return
    event.preventDefault()
    navigation.openEntryShortcut(row)
}
async function load() {
    request?.abort()
    request = new AbortController()
    const { signal } = request
    loading.value = true
    failed.value = []
    entries.value = {}
    try {
        await window.akeDataSource.ready
        if (signal.aborted) return
        data.value = window.akeDataSource.getState()
        refreshHistory()
        if (!comparison.value) return
        await Promise.all(kinds.value.map(async kind => {
            try {
                const items = await homeAdditions(kind, comparison.value.baseline, signal)
                if (signal.aborted) return
                entries.value = { ...entries.value, [kind]: items }
            } catch {
                if (!signal.aborted) failed.value.push(kind)
            }
        }))
    } catch {
        if (!signal.aborted) failed.value = [...kinds.value]
    } finally {
        if (!signal.aborted) loading.value = false
    }
}
watch(filter, () => { limit.value = 4 })
watch(() => [navigation.ready, navigation.error, kinds.value.join(',')].join(':'), () => {
    if (!kinds.value.includes(filter.value)) filter.value = 'all'
    if (navigation.ready || navigation.error) load()
}, { immediate: true })
onMounted(() => {
    navigation.homeActions = {
        top: () => root.value?.scrollIntoView({ block: 'start' }),
        search: focusSearch, history: showHistory
    }
    timer = setInterval(() => { now.value = Date.now() }, 60000)
    window.addEventListener('storage', refreshHistory)
    window.addEventListener('globalConfigChanged', refreshHistory)
})
onBeforeUnmount(() => {
    navigation.homeActions = null
    request?.abort()
    clearInterval(timer)
    window.removeEventListener('storage', refreshHistory)
    window.removeEventListener('globalConfigChanged', refreshHistory)
})
</script>

<template>
<div class="welcome-home ake-home" ref="root">
    <div class="welcome-home__preferences" id="homeTutorialPreferences" hidden>
        <div id="homeTutorialLanguageField" hidden>
            <label id="homeTutorialLanguageLabel" for="homeTutorialLanguage" data-i18n="settings.language">Language</label>
            <select class="ake-ui-control ake-ui-control--select" id="homeTutorialLanguage" aria-labelledby="homeTutorialLanguageLabel"></select>
        </div>
        <div id="homeTutorialThemes" role="group" data-i18n-aria-label="settings.theme" hidden>
            <button v-for="theme in themes" :key="theme" type="button"
                class="ake-ui-button ake-ui-button--secondary" :data-home-theme="theme"
                :data-i18n="'settings.themes.' + theme"></button>
        </div>
    </div>
    <main class="home-body">
        <div v-if="navigation.error" class="ake-ui-state" data-state="error" data-density="compact" role="alert">{{ navigation.error }}</div>
        <div class="home-heading">
            <div class="home-title">
                <HomeWordmark :show-mascot="navigation.showHomeMascot" />
                <div class="home-title-info">
                    <h1 data-i18n="app.databaseTitle" data-i18n-aria-label="app.title">终末地数据库</h1>
                    <HomeDataStatus :data="data" />
                </div>
                <button id="homeMobileTipButton" class="ake-ui-icon-button home-mobile-tip" data-variant="quiet" type="button" aria-haspopup="dialog" aria-controls="tipModal"
                    :aria-expanded="navigation.announcementOpen" @click="navigation.openAnnouncement?.()"
                    data-i18n-aria-label="home.announcement" data-i18n-title="home.announcement">
                    <AkeIcon name="megaphone" />
                </button>
            </div>
            <ModuleSearch ref="homeSearch" dashboard />
        </div>
        <HomeActivities v-if="data && (modules.has('v3_activity') || modules.has('v3_gacha'))"
            :activities="modules.has('v3_activity')" :gacha="modules.has('v3_gacha')"
            @settled="alignHistory" @open="open" @open-activities="navigation.open(modules.get('v3_activity'))" />
        <div class="home-grid">
            <section class="home-updates">
                <h2>{{ t('updates') }}</h2>
                <div class="ake-ui-filter__options home-filters" role="group" :aria-label="t('updates')">
                    <button v-for="key in ['all', ...kinds]" :key="key" type="button" class="ake-ui-filter__button"
                        :class="{ 'is-active': filter === key }" :aria-pressed="filter === key" @click="filter = key">{{ t(key) }}</button>
                </div>
                <div class="home-date" v-if="comparison">
                    <strong v-if="published">{{ published }}</strong>
                    <span><bdi>{{ comparison.baseline.id }}</bdi> <bdi>→&nbsp;{{ comparison.current.id }}</bdi></span>
                </div>
                <div aria-live="polite">
                    <div v-if="failed.length" class="ake-ui-state" data-state="error" data-density="compact">
                        {{ t('failed', { kinds: failed.map(key => t(key)).join('、') }) }}
                        <button type="button" class="ake-ui-button" @click="load">{{ t('retry') }}</button>
                    </div>
                    <div v-if="!rows.length && (loading || !failed.length)" class="ake-ui-state" data-density="compact"
                        :data-state="loading ? 'loading' : 'empty'">{{ t(loading ? 'loading' : comparison ? 'empty' : 'unavailable') }}</div>
                </div>
                <div v-if="rows.length" :key="filter" data-ake-tab-panel>
                    <a v-for="row in rows.slice(0, limit)" :key="row.kind + row.id" class="home-row"
                        v-bind="link(row)" :data-ake-entry-target="row.kind === 'equip' ? 'self' : undefined"
                        @click="open($event, row)">
                        <img :src="row.icon || modules.get(row.moduleId).navIcon" alt="" />
                        <strong>{{ row.name }}</strong>
                        <span>{{ t(row.released ? 'released' : row.preview ? 'upcoming' : 'added', { kind: t(row.kind) }) }}</span>
                        <span>{{ t('details') }} <AkeIcon name="chevron-right" /></span>
                    </a>
                    <button v-if="rows.length > limit" type="button" class="ake-ui-button home-more" @click="limit += 8">{{ t('more', { count: rows.length - limit }) }}</button>
                </div>
            </section>

            <section ref="historySection" class="home-history" tabindex="-1" :aria-label="t('resume')">
                <div class="home-subhead">
                    <h2>{{ t('resume') }}</h2>
                    <button v-if="expanded && recent.length" type="button" class="ake-ui-button" @click="clearHistory(); refreshHistory()">{{ t('clear') }}</button>
                    <button type="button" class="ake-ui-disclosure-button" :aria-expanded="expanded" @click="expanded = !expanded">
                        {{ t(expanded ? 'less' : 'history') }}<AkeIcon name="chevron-right" />
                    </button>
                </div>
                <div v-if="!recent.length" class="ake-ui-state" data-state="empty" data-density="compact">{{ t('noHistory') }}</div>
                <a v-for="row in recent.slice(0, expanded ? recent.length : 4)" :key="row.moduleId + ':' + row.entryId"
                    class="home-row" v-bind="link(row)" @click="open($event, row)">
                    <img :src="row.icon || modules.get(row.moduleId).navIcon" alt="" />
                    <strong>{{ row.name }}</strong><span>{{ modules.get(row.moduleId).label }}</span><span>{{ elapsed(row.time) }}</span>
                </a>
            </section>

            <aside class="home-info" aria-labelledby="homeInfoTitle">
                <h2 id="homeInfoTitle">{{ t('siteInfo') }}</h2>
                <section>
                    <h3>{{ t('domains') }}</h3>
                    <a href="https://www.akedata.wiki/" target="_blank" rel="noopener noreferrer">www.akedata.wiki <span class="ake-ui-badge" data-tone="accent">{{ t('mainSite') }}</span></a>
                    <a href="https://beta.akedata.wiki/" target="_blank" rel="noopener noreferrer">beta.akedata.wiki <span class="ake-ui-badge" data-tone="muted">{{ t('betaSite') }}</span></a>
                </section>
                <section>
                    <h3>{{ t('contact') }}</h3>
                    <dl>
                        <dt>GitHub</dt>
                        <dd><a href="https://github.com/NagiYume/AKEDatabase" target="_blank" rel="noopener noreferrer">NagiYume/AKEDatabase</a></dd>
                        <dt>Bilibili</dt>
                        <dd><a href="https://space.bilibili.com/694452100" target="_blank" rel="noopener noreferrer">@渚汐奏梦</a></dd>
                        <dt>{{ t('qqGroup') }}</dt><dd>1091817282</dd>
                        <dt>{{ about('contact.email') }}</dt><dd><a href="mailto:contact@akedata.wiki">contact@akedata.wiki</a></dd>
                    </dl>
                </section>
                <section>
                    <h3>{{ t('projects') }}</h3>
                    <a v-if="modules.get('akeblueprint')?.externalUrl" :href="modules.get('akeblueprint').externalUrl" target="_blank" rel="noopener noreferrer">AKEBluePrint <AkeIcon name="arrow-right" /></a>
                    <a href="https://ef.yituliu.cn/" target="_blank" rel="noopener noreferrer">{{ about('partners.yituliuName') }} <AkeIcon name="arrow-right" /></a>
                    <a href="https://opendfieldmap.cn/" target="_blank" rel="noopener noreferrer">{{ about('partners.atlasName') }} <AkeIcon name="arrow-right" /></a>
                </section>
                <button v-if="modules.has('about')" type="button" class="ake-ui-button" @click="navigation.open(modules.get('about'))">
                    {{ t('aboutUs') }} <AkeIcon name="chevron-right" />
                </button>
            </aside>
        </div>
        <footer class="home-footer">
            <!-- renderHomeCountdown owns the translated content after mount. -->
            <div id="homeUpdateCountdown"></div>
            <p data-i18n="home.precisionNote"></p>
            <p data-i18n="home.disclaimer"></p>
            <a href="https://beian.miit.gov.cn/#/Integrated/index" target="_blank" rel="noopener noreferrer">浙ICP备2026014728号-1</a>
        </footer>
    </main>
</div>
</template>
