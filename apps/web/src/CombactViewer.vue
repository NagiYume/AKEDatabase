<script setup>
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import AkeDetails from './AkeDetails.vue'
import CombactStatus from './CombactStatus.vue'
import CombactGuide from './CombactGuide.vue'
import CombactBrief from './CombactBrief.vue'
import { activationLine, allLevels, describeGroup, levelChanges, briefText as b } from './runtime/combact-brief.js'
import { prepareBuffAttributes } from './runtime/buff-title.js'
import { gamePlainText, gameTextHtml } from './runtime/game-text.js'
import { combatUrl } from './runtime/combat-sources.js'
import {
  analyzeCharacter, analyzeSelection, groupDescription, groupType, levelsFor, loadIndexes, t
} from './runtime/combact-model.js'

const props = defineProps({ row: Object, roster: Array, tables: Object, hidden: Boolean, issue: Function })
const group = shallowRef(props.row.groups[0])
const overview = ref(true)
const ready = ref(false)
const root = ref(null)
const levels = computed(() => overview.value ? allLevels(props.row, props.tables.SkillPatchTable) : levelsFor(group.value, props.tables.SkillPatchTable))
const level = ref(levels.value.at(-1) ?? 1)
const levelSelect = ref(null)
const tab = ref('guide')
const attack = ref(1000)
const result = shallowRef(null)
const character = shallowRef(null)
const failed = ref(false)
const relatedError = ref(false)
const relatedBusy = ref(false)
const model = computed(() => describeGroup(group.value, props.tables.SkillPatchTable, level.value, result.value?.guide?.finalStrike))
const compareLevel = ref(null)
const support = ref('')
const references = computed(() => [
  previous.value != null && { id: 'compare', title: b('showLevel') },
  model.value.description && { id: 'original', title: b('panel') },
  levels.value.length > 1 && comparison.value.length && { id: 'table', title: t('guideText.levels') },
  model.value.terms.length && { id: 'terms', title: t('terms') }
].filter(Boolean))
const visible = ref(new Map())
const batch = 40
const shown = (item, i) => visible.value.get(item.id) ?? (i === 0 ? batch : 0)
function toggleSteps(item, event) {
  if (event.target.open && !visible.value.has(item.id)) visible.value.set(item.id, batch)
}
const previous = computed(() => levels.value.includes(compareLevel.value) && compareLevel.value !== level.value
  ? compareLevel.value : levels.value.filter(n => n < level.value).at(-1) ?? levels.value.find(n => n > level.value))
const changes = computed(() => levelChanges(group.value, props.tables.SkillPatchTable, previous.value, level.value))
const comparison = computed(() => {
  const rows = levels.value.map(n => groupDescription(group.value, props.tables.SkillPatchTable, n).common)
  const columns = new Map()
  const cells = rows.map(values => {
    const byName = new Map()
    for (const value of values) {
      const name = gamePlainText(value.name)
      const key = JSON.stringify([value.skillId, name])
      columns.set(key, name)
      if (!byName.has(key)) byName.set(key, [])
      byName.get(key).push(gamePlainText(value.value))
    }
    return byName
  })
  return [...columns].map(([key, name]) => ({ name, values: cells.map(map => map.get(key)?.join(' / ') || '—') }))
})
const source = window.akeDataSource?.getState?.()
const history = source && source.selection !== 'latest'
const frame = n => n == null ? t('event') : t('frame', { n })
const skillUrl = id => combatUrl('v3_skill', id, { level: level.value })
const caption = row => [gamePlainText(row.name), gamePlainText(row.value)].filter(Boolean).join(' ')
const title = item => [item.name, ...item.values.slice(0, 2).map(caption)].join(' · ')
const actionsRoot = ref(null)
async function inspect(id) {
  tab.value = 'flow'
  await nextTick()
  focusAction(id)
}
function focusAction(id) {
  const index = result.value.actions.findIndex(action => action.id === id)
  const panel = actionsRoot.value?.querySelectorAll('.combact-action')[index]
  if (!panel) return
  if (!visible.value.has(id)) visible.value.set(id, batch)
  panel.open = true
  panel.querySelector('summary')?.focus({ preventScroll: true })
  panel.scrollIntoView({ block: 'nearest' })
}
const unavailable = event => { event.target.hidden = true }

let indexes
let request
let options
async function load(retry = false) {
  request?.abort()
  request = new AbortController()
  const { signal } = request
  result.value = character.value = options = null
  failed.value = relatedBusy.value = relatedError.value = false
  if (overview.value) {
    if (!ready.value) {
      await prepareBuffAttributes()
      if (!signal.aborted) ready.value = true
    }
    return
  }
  if (retry) indexes = null
  try {
    const assets = indexes || await loadIndexes(props.hidden)
    if (signal.aborted) return
    if (!assets.missingBuffs) indexes = assets
    const selection = {
      ...assets, signal, group: group.value, level: level.value,
      row: props.row, tables: props.tables, issue: props.issue
    }
    const data = await analyzeSelection(selection)
    if (signal.aborted) return
    options = selection
    result.value = data
    if (tab.value === 'links') loadCharacter()
  } catch (error) {
    if (signal.aborted) return
    props.issue('load-failed', 'SkillData', group.value.key, error.message)
    failed.value = true
  }
}
async function loadCharacter() {
  if (!options || character.value || relatedBusy.value) return
  const selection = options
  relatedBusy.value = true
  relatedError.value = false
  try {
    const data = await analyzeCharacter(selection, result.value)
    if (!selection.signal.aborted) character.value = data
  } catch (error) {
    if (selection.signal.aborted) return
    props.issue('links-failed', 'CharGrowthTable', props.row.id, error.message)
    relatedError.value = true
  } finally {
    if (!selection.signal.aborted) relatedBusy.value = false
  }
}
function selectGroup(item, jump = false) {
  if (!item || overview.value || item !== group.value && tab.value === 'links') tab.value = 'guide'
  overview.value = !item
  if (item) group.value = item
  support.value = ''
  compareLevel.value = null
  if (!levels.value.includes(level.value)) level.value = levels.value.at(-1) ?? 1
  if (jump) nextTick(() => {
    root.value?.querySelector('.combact-groups [aria-pressed="true"]')?.focus({ preventScroll: true })
    root.value?.scrollIntoView({ block: 'start' })
  })
}
watch(tab, value => { if (value === 'links') loadCharacter() })
watch([overview, group, level], () => {
  visible.value = new Map()
  nextTick(() => { if (levelSelect.value) window.AKEUI.refreshSelect(levelSelect.value) })
  load()
}, { immediate: true })
onBeforeUnmount(() => request?.abort())
</script>

<template>
  <div class="combact" ref="root">
    <nav class="combact-groups" :aria-label="t('groups')">
      <button type="button" class="combact-home" :aria-pressed="overview" @click="selectGroup(null)">
        <strong>{{ b('title') }}</strong>
      </button>
      <button v-for="item in row.groups" :key="item.key" type="button" :aria-pressed="!overview && item === group"
        @click="selectGroup(item)">
        <img v-if="item.iconPath" :src="item.iconPath" alt="" @error="unavailable">
        <span><small>{{ groupType(item) }}</small><strong>{{ item.title }}</strong></span>
      </button>
    </nav>
    <section class="ake-ui-section">
      <header class="ake-ui-section__header">
        <h3 class="ake-ui-section__title">{{ overview ? b('home') : group.title }}</h3>
        <div v-show="levels.length" class="combact-level">
          <select class="ake-ui-control ake-ui-control--select" ref="levelSelect" :aria-label="t('levelLabel')" v-model.number="level">
            <option v-for="n in levels" :key="n" :value="n">{{ t('level', { n }) }}</option>
          </select>
        </div>
      </header>
      <div class="ake-ui-section__body">
        <p v-if="history" class="combact-note">{{ t('history') }}</p>
        <CombactBrief v-if="overview && ready" :issue="issue" :row="row" :roster="roster" :tables="tables" :level="level" :hidden="hidden"
          @select="selectGroup($event, true)" />
        <div v-else-if="overview" role="status" class="ake-ui-state" data-state="loading">{{ t('loading') }}</div>
        <template v-else>
        <code v-if="hidden">{{ group.key }}</code>
        <div v-if="model.costs.length" class="combact-tags"><span v-for="cost in model.costs" :key="cost">{{ cost }}</span></div>
        <div class="combact-overview">
          <p v-if="model.trigger"><strong>{{ b('conditions') }}</strong> {{ activationLine(model.trigger) }}</p>
          <p v-for="(line, i) in model.lines" :key="i">{{ line }}</p>
          <p class="combact-aside" v-for="(line, i) in model.notes" :key="'note' + i">{{ line }}</p>
        </div>
        <dl class="combact-values" v-if="model.common.length && group.skillGroupType !== 0">
          <div v-for="(value, index) in model.common" :key="index">
            <dt v-html="gameTextHtml(value.name)"></dt><dd v-html="gameTextHtml(value.value)"></dd>
          </div>
        </dl>
        <article v-for="(variant, index) in model.variants" :key="variant.id" class="combact-form">
          <strong v-html="gameTextHtml(variant.name || t('variant', { n: index + 1 }))"></strong>
          <div v-if="variant.condition" v-html="gameTextHtml(variant.condition)"></div>
          <div class="combact-copy" v-if="variant.description" v-html="gameTextHtml(variant.description)"></div>
          <dl class="combact-values" v-if="variant.rows.length">
            <div v-for="(value, i) in variant.rows" :key="i">
              <dt v-html="gameTextHtml(value.name)"></dt><dd v-html="gameTextHtml(value.value)"></dd>
            </div>
          </dl>
        </article>
        <p v-if="model.unresolvedCount" class="combact-note">{{ t('missingValues') }}</p>
        <div v-if="references.length" class="combact-jumps combact-references" role="group" :aria-label="b('references')">
          <button v-for="item in references" :key="item.id" class="ake-ui-button ake-ui-button--secondary"
            type="button" :aria-expanded="support === item.id" :aria-pressed="support === item.id"
            @click="support = support === item.id ? '' : item.id">{{ item.title }}</button>
        </div>
        <div v-if="support === 'compare'" class="combact-reference">
          <div class="combact-row-select combact-jumps" role="group" :aria-label="b('rankFrom')">
            <button v-for="n in levels.filter(n => n !== level)" :key="n" class="ake-ui-button ake-ui-button--secondary"
              type="button" :aria-pressed="previous === n" @click="compareLevel = n">{{ t('level', { n }) }}</button>
          </div>
          <p><strong>{{ b('comparison', { a: previous, b: level }) }}</strong></p>
          <p v-if="!changes.length" class="combact-note">{{ b('unchanged') }}</p>
          <dl v-else class="combact-facts">
            <div v-for="entry in changes" :key="entry.key">
              <dt>{{ [entry.form, entry.label].filter(Boolean).join(' · ') }}</dt>
              <dd>{{ entry.from }} → <strong>{{ entry.to }}</strong></dd>
            </div>
          </dl>
        </div>
        <div v-if="support === 'original'" class="combact-reference">
          <div class="combact-copy" v-html="gameTextHtml(model.description)"></div>
          <dl class="combact-values" v-if="model.common.length && group.skillGroupType === 0">
            <div v-for="(value, index) in model.common" :key="index">
              <dt v-html="gameTextHtml(value.name)"></dt><dd v-html="gameTextHtml(value.value)"></dd>
            </div>
          </dl>
        </div>
        <div v-if="support === 'table'" class="combact-reference">
          <div class="combact-scroll" tabindex="0" role="region" :aria-label="t('guideText.levels')">
            <table>
              <thead><tr>
                <th scope="col">{{ t('levelLabel') }}</th>
                <th v-for="n in levels" :key="n" scope="col" :data-current="n === level">{{ n }}</th>
              </tr></thead>
              <tbody><tr v-for="(entry, i) in comparison" :key="i">
                <th scope="row">{{ entry.name }}</th>
                <td v-for="(value, j) in entry.values" :key="j" :data-current="levels[j] === level">{{ value }}</td>
              </tr></tbody>
            </table>
          </div>
        </div>
        <div v-if="support === 'terms'" class="combact-reference">
          <div v-for="term in model.terms" :key="term.id">
            <strong v-html="gameTextHtml(term.name)"></strong>
            <div class="combact-copy" v-html="gameTextHtml(term.description)"></div>
          </div>
        </div>
        </template>
      </div>
    </section>

    <template v-if="!overview">
    <div class="ake-ui-segmented" role="group" :aria-label="t('views')">
      <button v-for="key in ['guide', 'flow', 'statuses', 'links']" :key="key" type="button"
        class="ake-ui-segmented__button" :aria-pressed="key === tab" @click="tab = key">{{ t(key) }}</button>
    </div>
    <div v-if="failed || (tab === 'links' && relatedError)" class="ake-ui-state" data-state="error" role="alert">
      <p>{{ t('failed') }}</p>
      <button class="ake-ui-button" type="button" @click="load(true)">{{ t('retry') }}</button>
    </div>
    <div v-else-if="!result || (tab === 'links' && !character)" role="status" class="ake-ui-state" data-state="loading">
      {{ t(tab === 'links' ? 'loadingAll' : 'loading') }}
    </div>
    <div v-else :key="tab" ref="actionsRoot" data-ake-tab-panel>
      <div class="combact-notice" v-if="result.retryable || (tab === 'links' && character?.retryable)">
        <span>{{ t('partial') }}</span>
        <button class="ake-ui-button ake-ui-button--secondary" type="button" @click="load(true)">{{ t('retry') }}</button>
      </div>
      <CombactGuide v-if="tab === 'guide' && result.guide" :guide="result.guide" :pool="result.statuses"
        v-model:attack="attack" :hidden="hidden" @inspect="inspect" />
      <template v-else-if="tab === 'flow' || tab === 'guide'">
        <p v-if="tab === 'guide'" class="combact-note">{{ t('partial') }}</p>
        <nav v-if="result.actions.length > 1" class="combact-jumps" :aria-label="t('flow')">
          <button type="button" class="ake-ui-button ake-ui-button--secondary" v-for="(item, i) in result.actions"
            :key="i" @click="focusAction(item.id)">{{ item.name }}</button>
        </nav>
        <p class="combact-note">{{ t('scope') }}</p>
        <p v-if="!result.actions.length">{{ t('noActions') }}</p>
        <AkeDetails v-for="(item, i) in result.actions" :key="i" :title="title(item)" class="combact-action" :open="i === 0"
          @toggle="toggleSteps(item, $event)">
          <template v-if="shown(item, i)">
          <div class="combact-action-head">
            <span v-if="item.frames != null">{{ t('length', { n: item.frames }) }}</span>
            <strong v-if="item.next.length">{{ t('next') }} → {{ item.next.join(' / ') }}</strong>
            <a v-if="item.id && !item.failed" :href="skillUrl(item.id)">{{ t('inspect') }}</a>
          </div>
          <code v-if="hidden">{{ item.id }}</code>
          <p v-if="item.failed">{{ t('failedAction') }}</p>
          <p v-else-if="!item.steps.length" class="combact-note">{{ t('emptyEffects') }}</p>
          <ol class="combact-timeline">
            <li v-for="(step, pos) in item.steps.slice(0, shown(item, i))" :key="pos" :data-kind="step.kind">
              <div class="combact-time">{{ frame(step.frame) }}
                <small v-if="step.chain.length && step.local != null">{{ t('local', { n: step.local }) }}</small>
              </div>
              <div>
                <div v-if="step.chain.length" class="combact-path">{{ step.chain.map(x => x.label).join(' → ') }}</div>
                <strong>{{ step.sentence }}</strong>
                <small v-if="step.sources.length > 1"> · {{ t('records', { n: step.sources.length }) }}</small>
                <div v-for="variant in step.variants" :key="variant">{{ variant }}</div>
                <CombactStatus v-if="step.status" :entry="step.status" :hidden="hidden" :pool="result.statuses" />
                <CombactStatus v-for="entry in step.references" :key="entry.id" :entry="entry" :hidden="hidden" :pool="result.statuses" :context="t('check')" />
                <template v-if="hidden">
                  <code v-for="call in step.chain" :key="call.id">{{ call.id }}</code>
                  <code v-for="(path, j) in step.sources" :key="j">{{ path }}</code>
                </template>
              </div>
            </li>
          </ol>
          <button v-if="shown(item, i) < item.steps.length" class="ake-ui-button ake-ui-button--secondary" type="button"
            @click="visible.set(item.id, shown(item, i) + batch)">
            {{ b('moreSteps', { n: Math.min(batch, item.steps.length - shown(item, i)), all: item.steps.length }) }}
          </button>
          <AkeDetails v-if="item.windows.length" :title="t('windows')">
            <div v-for="(window, j) in item.windows" :key="j" class="combact-related">
              <span>{{ frame(window.startFrame) }}<template v-if="window.endFrame != null"> – {{ frame(window.endFrame) }}</template></span>
              <strong>{{ t(window.relation) }} → {{ window.label }}</strong>
              <div v-if="window.conditions.length">{{ window.conditions.join(' · ') }}</div>
              <CombactStatus v-for="entry in window.references" :key="entry.id" :entry="entry" :hidden="hidden" :pool="result.statuses" :context="t('check')" />
              <code v-if="hidden">{{ window.command }} {{ window.id }} · {{ window.path }}</code>
            </div>
          </AkeDetails>
          <AkeDetails v-if="item.calls.length" :title="t('calls', { n: item.calls.length })">
            <div v-for="(call, index) in item.calls" :key="index" class="combact-related">
              <span>{{ frame(call.startFrame) }} · {{ call.label }}</span>
              <span>{{ call.conditions.join(' · ') }}</span>
              <span v-if="call.noEffect">{{ t('emptyEffects') }}</span>
              <a :href="skillUrl(call.id)">{{ hidden ? call.id : call.move || t('inspectChild', { n: index + 1 }) }}</a>
              <code v-if="hidden">{{ call.path }}</code>
            </div>
          </AkeDetails>
          <p class="combact-note" v-if="item.warnings.length">{{ t('incompleteAction') }}</p>
          <template v-if="hidden">
            <code v-for="(warning, j) in item.warnings" :key="j">{{ warning.code }} {{ warning.skillId }} {{ warning.path }}</code>
          </template>
          </template>
        </AkeDetails>
      </template>
      <template v-else-if="tab === 'statuses'">
        <p class="combact-note">{{ t('statusScope') }}</p>
        <p v-if="!result.statuses.length">{{ result.incomplete ? t('unavailable') : t('emptyStatuses') }}</p>
        <section v-for="entry in result.statuses" :key="entry.id" class="combact-state">
          <h4>{{ t('buff', { n: entry.n }) }} {{ entry.title }}</h4>
          <div class="combact-tags"><span v-for="use in entry.uses" :key="use">{{ use }}</span></div>
          <CombactStatus v-for="(variant, j) in entry.variants" :key="j" :entry="variant" :hidden="hidden" :pool="result.statuses"
            :context="entry.variants.length > 1 ? t('context', { n: j + 1 }) : ''" :expanded="j === 0" />
        </section>
      </template>
      <template v-else-if="character">
        <p class="combact-note">{{ t('linkScope') }}</p>
        <h4>{{ t('shared') }}</h4>
        <p v-if="!character.shared.length">{{ character.incomplete ? t('unavailable') : t('emptyLinks') }}</p>
        <section v-for="(status, i) in character.shared" :key="i" class="combact-state">
          <strong>{{ status.title || t('sharedStatus', { n: i + 1 }) }}</strong>
          <dl class="combact-facts">
            <div v-for="(entry, j) in status.sources" :key="j">
              <dt>{{ entry.source }}</dt>
              <dd><div v-for="use in entry.uses" :key="use">{{ use }}</div></dd>
            </div>
          </dl>
        </section>
        <h4>{{ t('upgrades') }}</h4>
        <section v-for="(entry, i) in character.upgrades" :key="i" class="combact-state">
          <strong>{{ entry.name }}</strong>
          <div v-if="entry.description" class="combact-copy" v-html="gameTextHtml(entry.description)"></div>
          <p v-else-if="entry.missing">{{ t('unavailable') }}</p>
          <div v-if="entry.matches.length" class="combact-tags">
            <span v-for="match in entry.matches" :key="match">{{ match }}</span>
          </div>
          <CombactStatus v-for="(variant, j) in entry.states" :key="j" :entry="variant" :hidden="hidden" :pool="character.statuses" />
          <code v-if="hidden">{{ entry.id }}</code>
        </section>
        <AkeDetails v-if="character.statuses.length" :title="t('attached')">
          <template v-for="entry in character.statuses" :key="entry.id">
            <CombactStatus v-for="(variant, j) in entry.variants" :key="j" :entry="variant" :hidden="hidden" :pool="character.statuses" />
          </template>
        </AkeDetails>
      </template>
      <p class="combact-note" v-if="!result.retryable && (tab === 'links' ? !character?.retryable && character?.incomplete : result.incomplete)">
        {{ t('partial') }}
      </p>
    </div>
    </template>
  </div>
</template>
