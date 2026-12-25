<script setup>
import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue'
import { contains, prepareCalendar, waitingOperators } from './runtime/gacha-calendar.js'
import { useGachaScroll } from './runtime/gacha-scroll.js'
import { formatCnRange, formatCnRangeParts, formatCnTime } from './runtime/game-time.js'
import { gamePlainText, gameTextHtml } from './runtime/game-text.js'

const props = defineProps({ records: Array, showHidden: Boolean })
const root = ref(null)
const focused = ref('')
const t = window.akeI18n.scope('modules.gacha')
const tr = window.akeI18n.scope('modules.gacha.calendar')
const model = prepareCalendar(props.records)
const now = ref(Date.now())
const byDate = ref(true)
const query = ref('')
const expanded = ref(false)
const { viewport, labelColumn, dateScale, view, frame, align, onScroll } =
    useGachaScroll(model, now, byDate)
const archiveOpen = ref(!view.value)
const waiting = computed(() => waitingOperators(model.banners, now.value))
const regular = computed(() => view.value?.periods.find(pool => contains(pool, now.value)))
const selectedPool = computed(() => {
    const pool = model.entries.get(focused.value)?.group
    const visible = frame.value
    if (!pool || !visible) return null
    return visible.periods.includes(pool) || visible.lanes.some(lane => lane.pools.includes(pool)) ? pool : null
})
const current = computed(() => model.banners.filter(pool => contains(pool, now.value)))
const selectedRecord = computed(() => model.entries.get(focused.value)?.row || null)
const detailGroups = computed(() => {
    const selected = selectedRecord.value
    if (!selected) return current.value.map(pool => ({ pool, weapons: pool.weapons }))
    if (selected.type === 'character') return [{ pool: selected, weapons: selected.weapons }]
    const parents = [...new Set(selected.links.map(link => model.entries.get('character:' + link.poolId)?.row).filter(Boolean))]
    return parents.length ? parents.map(pool => ({ pool, weapons: [selected] })) : [{ pool: null, weapons: [selected] }]
})
const asset = '/public/images/assets/beyond/dynamicassets/gameplay/ui/'
const pad = n => String(n).padStart(2, '0')
const date = time => formatCnTime(time).slice(0, 10)
const md = time => date(time).slice(5).replace('-', '/')
const poolName = pool => pool.name || (props.showHidden ? pool.poolId : t('unnamedPool'))
const name = target => target.name || (props.showHidden ? target.id : t('unnamedItem'))
const matches = text => window.AKEModuleSearch.matches(text, query.value.trim())
const label = pool => pool.number ? tr('number', { n: pad(pool.number) })
    : pool.run.timeId.startsWith('time_joint_') ? tr('special')
    : pool.run.timeId.startsWith('time_rerun_') ? tr('rerun') : t('pool.character')
const role = step => step ? tr('off', { n: step }) : tr('up')
const period = pool => pool.run ? formatCnRange(pool.start, pool.end) : t('periods.unknown')
const summary = pool => gamePlainText(poolName(pool)) + ' · ' + period(pool)
const image = target => asset + 'sprites/' + (target.id.startsWith('chr_') ? 'charicon/icon_' + encodeURIComponent(target.id) : 'itemiconbig/' + encodeURIComponent(target.icon)) + '.png'
function cover(pool) {
    const first = pool.targets[0]
    return first.poster ? asset + 'textures/spaceship/imageposter/largesize/' + encodeURIComponent(first.poster) + '.png' : image(first)
}
function fallback(event, target) {
    const img = event.currentTarget
    delete img.dataset.akeImageFallback
    img.src = image(target)
}
function link(target, weapon = false) {
    return window.__akeRouter.entryAttributes(weapon ? 'v3_weapon' : 'v3_character', target.id, gamePlainText(name(target)))
}
function position([from, to]) {
    return { left: from * 100 + '%', width: (to - from) * 100 + '%' }
}
function point(time) {
    return { left: view.value.position(time) * 100 + '%' }
}
function tickTitle(tick) {
    return tick.events.map(({ pool, kind, time }) =>
        gamePlainText(poolName(pool)) + ' · ' + t('pool.' + kind) + ' ' + formatCnTime(time)).join('\n')
}
function poolRewardLabel(reward) {
    if (reward.kind === 'interval') return reward.start > 0
        ? tr('rewards.intervalStart', { start: reward.start, every: reward.every })
        : tr('rewards.interval', { every: reward.every })
    if (reward.kind === 'freeTenPull') return tr('rewards.freeTenPull', { pulls: reward.pulls })
    return tr('rewards.' + reward.kind, { pulls: reward.pulls })
}
function poolMaterialHtml(target, weapon = false) {
    const attributes = window.__akeRouter.entryAttributes(weapon ? 'v3_weapon' : 'v3_character', target.id,
        gamePlainText(name(target)))
    return window.AKEUI.materialItem({ element: 'a', attributes, variant: 'square',
        name: gamePlainText(name(target)), icon: image(target), rarity: target.starLevel })?.outerHTML || ''
}
function rewardItems(reward) {
    return reward.kind === 'interval' ? reward.rewards.flatMap(entry => entry.items) : reward.items || []
}
function today() {
    query.value = ''
    focusEntry('')
    align()
}
function poolMatch(pool) {
    return matches(poolName(pool)) || pool.targets.some(target => matches(name(target)))
        || pool.poolItems?.some(target => matches(name(target)))
}
const filteredGroups = computed(() => !query.value.trim() ? model.groups : model.groups.filter(group =>
    poolMatch(group) || group.weapons.some(poolMatch)))
const visibleRows = computed(() => frame.value?.rows.filter(row => !query.value.trim()
    || matches(name(row.character)) || matches(poolName(row.pool)) || row.weapons.some(poolMatch)
    || row.blocks.some(block => matches(poolName(block.pool)))) || [])
watch(filteredGroups, groups => {
    if (!query.value.trim()) return
    const pool = groups.find(group => group.type === 'character' && group.start <= now.value)
    if (pool) align(pool)
    archiveOpen.value = !pool && groups.length > 0
})
function poolLink(pool, shopEntry) {
    const label = gamePlainText(poolName(pool))
    if (!shopEntry) return window.__akeRouter.entryAttributes('v3_gacha', pool.entryId, label)
    const title = tr('viewShop', { name: label })
    return { ...window.__akeRouter.entryAttributes('v3_shop', shopEntry, label), title }
}
function focusEntry(id) {
    focused.value = id
    window.__akeRouter.updateUrl('v3_gacha', id || null, { restoreScroll: false })
}
const poolSelection = pool => window.__akeRouter.selectionAttributes('v3_gacha', pool.entryId)
function togglePool(pool) {
    focusEntry(selectedPool.value === pool ? '' : pool.entryId)
}
watch(query, () => {
    if (focused.value) focusEntry('')
}, { flush: 'sync' })

function selectEntry(id) {
    const entry = model.entries.get(id)
    if (!entry) return false
    const { group } = entry
    focused.value = ''
    query.value = ''
    const scheduled = group.type === 'character' && group.start <= now.value
        && entry.row.start <= now.value && group.targets.length > 0
    archiveOpen.value = !scheduled
    if (scheduled) align(group)
    focusEntry(id)
    nextTick(() => {
        if (focused.value !== id || !root.value?.isConnected) return
        root.value.querySelector(scheduled ? '.gc-body .gc-focus' : '.gc-archive .gc-focus')
            ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
    return true
}
defineExpose({ selectEntry })

let timer
function syncClock() {
    clearTimeout(timer)
    if (document.hidden) return
    now.value = Date.now()
    timer = setTimeout(syncClock, 60000 - now.value % 60000)
}
function startClock() {
    if (!root.value?.isConnected) return
    syncClock()
    document.addEventListener('visibilitychange', syncClock)
}
function stopClock() {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', syncClock)
}
onMounted(startClock)
onActivated(startClock)
onDeactivated(stopClock)
onBeforeUnmount(stopClock)
</script>

<template>
  <article ref="root" class="ake-ui-detail gc" data-detail-kind="gacha">
    <div class="gc-tools">
      <template v-if="view">
        <div class="gc-modes">
          <button v-for="mode in [true, false]" :key="String(mode)" type="button" class="ake-ui-button"
            :class="{ 'ake-ui-button--primary': mode === byDate }" :aria-pressed="mode === byDate"
            :disabled="!mode && !view.periods.length" @click="byDate = mode">{{ tr(mode ? 'byDate' : 'byPeriod') }}</button>
        </div>
        <span class="gc-today">{{ tr('todayDate', { date: date(now) }) }}</span>
        <button type="button" class="ake-ui-button" @click="today">{{ tr('today') }}</button>
      </template>
      <input v-model="query" type="search" class="ake-ui-input" :aria-label="tr('search')" :placeholder="tr('search')">
    </div>
    <template v-if="view">
      <div class="gc-legend">
        <span><i class="gc-up"></i>{{ tr('first') }}</span>
        <span><i class="gc-off"></i>{{ tr('possible') }}</span>
        <span><i class="gc-extra"></i>{{ tr('extras') }}</span>
        <span><i class="gc-weapon"></i>{{ tr('available') }}</span>
        <small>{{ tr('panHint') }}</small>
      </div>
      <div ref="viewport" class="gc-scroll" role="region" tabindex="0" :aria-label="t('pool.timeline')"
        @scroll.passive="onScroll">
        <div class="gc-grid" :style="{ '--gc-width': view.width + 'px' }">
          <div class="gc-head">
            <div v-if="byDate" class="gc-row">
              <div class="gc-fixed">{{ tr('calendar') }}</div>
              <div class="gc-track gc-months">
                <span v-for="month in frame.months" :key="month.start" :style="position(view.span(month))">{{ tr('month', { n: month.number, year: month.year }) }}</span>
              </div>
            </div>
            <div class="gc-row">
              <div ref="labelColumn" class="gc-fixed">{{ tr('chartered') }}</div>
              <TransitionGroup tag="div" name="gc-cell" class="gc-track gc-posters">
                <span v-for="gap in frame.gaps" :key="gap.start" class="gc-gap" :style="position(view.span(gap))">{{ tr('gap') }}</span>
                <a v-for="pool in frame.periods" :key="pool.entryId" v-bind="poolSelection(pool)" class="gc-pick gc-poster"
                  :class="{ 'is-current': !selectedPool && pool === regular }" :aria-current="pool === selectedPool"
                  :style="position(view.span(pool))" :title="summary(pool)" @click="togglePool(pool)">
                  <img v-if="pool.targets[0]" :src="cover(pool)" alt="" draggable="false" data-ake-image-fallback="defer" @error="fallback($event, pool.targets[0])">
                  <b>#{{ pad(pool.number) }}</b>
                  <strong v-html="gameTextHtml(poolName(pool))"></strong>
                  <small>{{ md(pool.start) }}{{ Number.isFinite(pool.end) ? '–' + md(pool.end) : '' }}</small>
                </a>
              </TransitionGroup>
            </div>
            <TransitionGroup tag="div" name="gc-slide" class="gc-lanes">
              <div v-for="lane in frame.lanes" :key="lane.index" class="gc-row-slot">
                <div class="gc-row">
                  <div class="gc-fixed">{{ tr('extras') }}</div>
                  <TransitionGroup tag="div" name="gc-cell" class="gc-track gc-lane">
                    <a v-for="pool in lane.pools" :key="pool.entryId" v-bind="poolSelection(pool)" class="gc-pick gc-extra"
                      :aria-current="pool === selectedPool" :style="position(view.span(pool))" :title="summary(pool)"
                      @click="togglePool(pool)">{{ gamePlainText(poolName(pool)) }}</a>
                  </TransitionGroup>
                </div>
              </div>
            </TransitionGroup>
            <div class="gc-row">
              <div class="gc-fixed">{{ tr('operators') }}</div>
              <div ref="dateScale" class="gc-track gc-scale">
                <template v-if="byDate">
                  <span v-for="tick in frame.ticks" :key="tick.day" class="gc-date-tick" :class="{ 'is-today': tick.today }"
                    :data-x="tick.x"
                    :title="tickTitle(tick)">{{ md(tick.time) }}</span>
                </template>
                <template v-else>
                  <span v-for="pool in frame.periods" :key="pool.entryId" class="gc-period"
                    :style="position(view.span(pool))">{{ label(pool) }}</span>
                </template>
              </div>
            </div>
          </div>
          <div class="gc-body">
            <div class="gc-axis">
              <i v-for="pool in frame.periods" :key="pool.poolId" :class="{ 'is-current': !selectedPool && pool === regular }" :style="position(view.span(pool))"></i>
              <i v-if="selectedPool" class="is-selected" :style="position(view.span(selectedPool))"></i>
              <i v-for="tick in frame.ticks" :key="tick.day" class="gc-tick" :style="point(tick.time)"></i>
              <i class="gc-cursor" :style="point(now)"></i>
            </div>
            <TransitionGroup tag="div" name="gc-slide" class="gc-rows">
              <div v-for="row in visibleRows" :key="row.pool.entryId + ':' + row.character.id" class="gc-row-slot">
                <div class="gc-row">
                  <div class="gc-fixed gc-name" :class="{ 'gc-focus': focused === row.pool.entryId || row.weapons.some(w => w.entryId === focused) }">
                    <img :src="image(row.character)" alt="" loading="lazy">
                    <div>
                      <a v-bind="link(row.character)" v-html="gameTextHtml(name(row.character))"></a>
                      <div v-for="weapon in row.weapons" :key="weapon.poolId" class="gc-weapon-links">
                        <a v-for="target in weapon.targets" :key="target.id" v-bind="link(target, true)" :title="summary(weapon)">
                          <img :src="image(target)" alt="" loading="lazy">
                          <span v-html="gameTextHtml(name(target))"></span>
                        </a>
                        <a v-for="id in weapon.shopEntries" :key="id" v-bind="poolLink(weapon, id)" v-html="gameTextHtml(poolName(weapon))"></a>
                      </div>
                    </div>
                  </div>
                  <div class="gc-track gc-bars">
                    <span v-for="block in row.blocks" :key="block.pool.entryId" class="gc-block"
                      :class="'gc-' + block.kind" :style="position(view.span(block.pool))"
                      :title="summary(block.pool)" :aria-label="gamePlainText(name(row.character)) + ' · ' + role(block.step) + ' · ' + summary(block.pool)">
                      {{ block.step ? role(block.step) : block.kind === 'extra' ? label(block.pool) : tr('first') }}
                    </span>
                    <span v-for="(line, i) in row.lines" :key="line.weapon.poolId" class="gc-weapon" :title="summary(line.weapon)"
                      :style="{ ...position(line.bounds), bottom: (6 + i * 6) + 'px' }"></span>
                  </div>
                </div>
              </div>
            </TransitionGroup>
          </div>
        </div>
      </div>
      <p v-if="!visibleRows.length" class="ake-ui-state">{{ tr('empty') }}</p>
      <section class="gc-detail" aria-live="polite">
        <header>
          <strong>{{ selectedRecord ? tr('selectedBanner', { name: gamePlainText(poolName(selectedRecord)) }) : tr('lineup', { date: formatCnTime(now) }) }}</strong>
          <small v-if="!selectedRecord">{{ tr('limitedOnly') }}</small>
        </header>
        <p v-if="!detailGroups.length">{{ selectedRecord ? tr('noPoolDetails') : tr('none') }}</p>
        <div v-for="({ pool, weapons }, groupIndex) in detailGroups" :key="pool?.entryId || weapons[0]?.entryId || groupIndex" class="gc-pool">
          <template v-if="pool">
          <div class="gc-pool-title">
            <b><a v-bind="poolLink(pool)" v-html="gameTextHtml(poolName(pool))"></a></b>
            <span :class="pool.number ? 'gc-up' : 'gc-extra'">{{ label(pool) }}</span>
            <small>{{ period(pool) }}</small>
          </div>
          <div class="gc-cards">
            <div v-for="{ row, step } in pool.lineup" :key="row.character.id" class="gc-card">
              <img :src="image(row.character)" alt="">
              <div>
                <a v-bind="link(row.character)" v-html="gameTextHtml(name(row.character))"></a>
                <span :class="step ? 'gc-off' : pool.number ? 'gc-up' : 'gc-extra'">{{ role(step) }}</span>
                <div v-for="weapon in row.weapons" :key="weapon.poolId" class="gc-card-weapon">
                  <a v-if="!weapon.shopEntries.length" v-bind="poolLink(weapon)" v-html="gameTextHtml(poolName(weapon))"></a>
                  <a v-for="id in weapon.shopEntries" :key="id" v-bind="poolLink(weapon, id)" v-html="gameTextHtml(poolName(weapon))"></a>
                  <a v-for="target in weapon.targets" :key="target.id" v-bind="link(target, true)" v-html="gameTextHtml(name(target))"></a>
                  <small>{{ period(weapon) }}</small>
                  <template v-for="p in weapon.periods" :key="p.kind">
                    <small v-if="p.kind === 'featured'">{{ t('periods.featured') }} · {{ formatCnRange(p.open,p.close) }}</small>
                  </template>
                </div>
              </div>
              <img v-if="row.weapons[0]?.targets[0]" :src="image(row.weapons[0].targets[0])" alt="">
            </div>
          </div>
          <small v-if="pool.number && !pool.members?.length">{{ tr('missingContent') }}</small>
          <section v-if="pool.poolItems?.length" class="gc-pool-detail-block">
            <strong>{{ tr('contents', { n: pool.poolItems.length }) }}</strong>
            <span class="ake-ui-material__items">
              <span v-for="target in pool.poolItems" :key="target.id" v-html="poolMaterialHtml(target)"></span>
            </span>
          </section>
          <section v-if="pool.poolRewards?.length" class="gc-pool-detail-block">
            <strong>{{ tr('rewards.title') }}</strong>
            <ul><li v-for="(reward, rewardIndex) in pool.poolRewards" :key="reward.kind + ':' + rewardIndex">
              {{ poolRewardLabel(reward) }}
              <span v-for="item in rewardItems(reward)" :key="item.id"> · {{ item.name || t('unnamedItem') }} ×{{ item.count }}</span>
            </li></ul>
          </section>
          </template>
          <template v-for="weapon in weapons" :key="weapon.entryId">
            <div class="gc-pool-title">
              <b><a v-bind="poolLink(weapon, weapon.shopEntries[0])" v-html="gameTextHtml(poolName(weapon))"></a></b>
              <span>{{ t('pool.weapon') }}</span>
              <small>{{ period(weapon) }}</small>
            </div>
            <section v-if="weapon.poolItems?.length" class="gc-pool-detail-block">
              <strong>{{ tr('contents', { n: weapon.poolItems.length }) }}</strong>
              <span class="ake-ui-material__items">
                <span v-for="target in weapon.poolItems" :key="target.id" v-html="poolMaterialHtml(target, true)"></span>
              </span>
            </section>
            <section v-if="weapon.poolRewards?.length" class="gc-pool-detail-block">
              <strong>{{ tr('rewards.title') }}</strong>
              <ul><li v-for="(reward, rewardIndex) in weapon.poolRewards" :key="reward.kind + ':' + rewardIndex">
                {{ poolRewardLabel(reward) }}
                <span v-for="item in rewardItems(reward)" :key="item.id"> · {{ item.name || t('unnamedItem') }} ×{{ item.count }}</span>
              </li></ul>
            </section>
          </template>
        </div>
      </section>
      <p class="gc-note">{{ tr('rule') }}</p>
      <section v-if="waiting.length" class="ake-ui-section gc-wait">
        <header class="ake-ui-section__header">
          <h3 class="ake-ui-section__title">{{ tr('wait') }}</h3>
          <small>{{ tr('asOf', { time: formatCnTime(now) }) }}</small>
        </header>
        <div v-if="!expanded" class="gc-ranks">
          <div v-for="{ character, pool, days } in waiting.slice(0, 4)" :key="character.id" class="gc-rank">
            <img :src="image(character)" alt="" loading="lazy">
            <div>
              <a v-bind="link(character)" v-html="gameTextHtml(name(character))"></a>
              <small :title="summary(pool)">{{ tr('ended', { date: date(pool.end) }) }}</small>
            </div>
            <b>{{ tr('days', { n: days }) }}</b>
          </div>
        </div>
        <div v-else class="gc-rank-table">
          <table>
            <thead><tr>
              <th scope="col">{{ tr('operator') }}</th><th scope="col">{{ tr('lastUp') }}</th>
              <th scope="col">{{ t('pool.end') }}</th><th scope="col" aria-sort="descending">{{ tr('wait') }} ↓</th>
            </tr></thead>
            <tbody>
              <tr v-for="{ character, pool, days } in waiting" :key="character.id">
                <th scope="row"><img :src="image(character)" alt="" loading="lazy">
                  <a v-bind="link(character)" v-html="gameTextHtml(name(character))"></a>
                </th>
                <td v-html="gameTextHtml(poolName(pool))"></td>
                <td>{{ formatCnTime(pool.end) }}</td>
                <td><meter min="0" :max="Math.max(1, waiting[0].days)" :value="days" aria-hidden="true"></meter>{{ tr('days', { n: days }) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <button v-if="waiting.length > 4" type="button" class="ake-ui-button" :aria-expanded="expanded" @click="expanded = !expanded">
          {{ expanded ? tr('less') : tr('more', { n: waiting.length }) }}
        </button>
      </section>
    </template>
    <details class="ake-ui-details gc-archive" :open="archiveOpen" @toggle="archiveOpen = $event.target.open">
      <summary><span>{{ tr('all', { n: filteredGroups.reduce((n, g) => n + 1 + g.weapons.length, 0) }) }}</span><span aria-hidden="true">⌄</span></summary>
      <div v-if="filteredGroups.length" class="ake-ui-table-shell" data-variant="embedded" tabindex="0">
        <table class="ake-ui-table">
          <thead><tr><th>{{ t('pool.type') }}</th><th>{{ t('pool.pool') }}</th><th>{{ t('periods.schedule') }}</th></tr></thead>
          <tbody v-for="group in filteredGroups" :key="group.entryId">
            <tr v-for="(row, index) in [group, ...group.weapons]" :key="row.entryId" :class="{ 'gc-focus': focused === row.entryId }">
              <td>{{ t('pool.' + row.type) }}</td>
              <td>
                <span v-if="index">↳ </span>
                <a v-if="!row.shopEntries.length" v-bind="poolLink(row)" v-html="gameTextHtml(poolName(row))"></a>
                <a v-for="id in row.shopEntries" :key="id" v-bind="poolLink(row, id)" v-html="gameTextHtml(poolName(row))"></a>
                <span class="gc-type">{{ t('pool.' + row.type) }}</span>
                <div v-for="target in row.targets" :key="target.id">
                  <template v-for="actor in row.links.filter(l => l.weapon.id === target.id)" :key="actor.character.id">
                    <a v-bind="link(actor.character)" v-html="gameTextHtml(name(actor.character))"></a> →
                  </template>
                  <a v-bind="link(target, row.type === 'weapon')" v-html="gameTextHtml(name(target))"></a>
                </div>
                <details v-if="row.poolItems?.length" class="gc-pool-contents">
                  <summary>{{ tr('contents', { n: row.poolItems.length }) }}</summary>
                  <ul>
                    <li v-for="target in row.poolItems" :key="target.id">
                      <span>{{ tr('rarity', { n: target.starLevel }) }}</span>
                      <a v-bind="link(target, row.type === 'weapon')" v-html="gameTextHtml(name(target))"></a>
                      <span v-if="target.rateUp"> · {{ tr('up') }}</span>
                    </li>
                  </ul>
                </details>
                <details v-if="row.poolRewards?.length" class="gc-pool-contents">
                  <summary>{{ tr('rewards.title') }}</summary>
                  <ul>
                    <li v-for="(reward, rewardIndex) in row.poolRewards" :key="reward.kind + ':' + rewardIndex">
                      <span>{{ poolRewardLabel(reward) }}</span>
                      <template v-for="item in reward.items || []" :key="item.id">
                        · {{ item.name || t('unnamedItem') }} ×{{ item.count }}
                      </template>
                      <template v-for="(extra, extraIndex) in reward.rewards || []" :key="extra.rewardId">
                        <template v-for="item in extra.items" :key="item.id">
                          · {{ item.name || t('unnamedItem') }} ×{{ item.count }}
                        </template>
                      </template>
                    </li>
                  </ul>
                </details>
              </td>
              <td>
                <span v-if="!row.periods.length">{{ t('periods.unknown') }}</span>
                <div v-for="p in row.periods" :key="p.kind">
                  <span class="gc-period-kind">{{ t('periods.' + p.kind) }}</span>
                  <span class="gc-archive-period">
                    <span v-for="part in formatCnRangeParts(p.open,p.close)" :key="part">{{ part }} </span>
                  </span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="ake-ui-state">{{ tr('empty') }}</p>
    </details>
    <p class="gc-note">{{ t('scheduleNote') }}</p>
  </article>
</template>
