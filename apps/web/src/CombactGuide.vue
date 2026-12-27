<script setup>
import { computed } from 'vue'
import CombactRoutes from './CombactRoutes.vue'
import CombactBenefits from './CombactBenefits.vue'
import CombactStatus from './CombactStatus.vue'
import CombactScale from './CombactScale.vue'
import AkeDetails from './AkeDetails.vue'
import { gameTextHtml } from './runtime/game-text.js'
import { formatNumber } from './runtime/combact-buffs.js'
import { t } from './runtime/combact-model.js'

const props = defineProps({ guide: Object, pool: Array, hidden: Boolean, attack: [Number, String] })
const emit = defineEmits(['update:attack', 'inspect'])
const g = (key, params) => t('guideText.' + key, params)
const head = computed(() => props.guide.headline)
const hasHits = computed(() => props.guide.items.some(item => item.hit))
const controlled = computed(() => props.guide.items.filter(item => item.control))
const multi = computed(() => props.guide.items.filter(item => !item.auxiliary).length > 1)
const valid = computed(() => Number.isFinite(props.attack) && props.attack >= 1 && props.attack <= 10000000)
const number = value => formatNumber(Number(value.toFixed(2)))
const percent = value => formatNumber(Number((value * 100).toFixed(3))) + '%'
const differs = computed(() => head.value && props.guide.basic && percent(head.value.total) !== props.guide.basic.value)
const estimate = hit => number(props.attack * hit.total)
const upgrades = computed(() => {
  const talents = new Map()
  const rest = []
  for (const entry of props.guide.upgrades) {
    if (!entry.talent || entry.talent.index == null) { rest.push(entry); continue }
    const levels = talents.get(entry.talent.index) || []
    levels.push(entry)
    talents.set(entry.talent.index, levels)
  }
  return [...talents.values()].map(levels => {
    levels.sort((a, b) => b.talent.level - a.talent.level)
    return { ...levels[0], earlier: levels.slice(1) }
  }).concat(rest)
})
const commonRange = computed(() => {
  const normal = props.guide.items.filter(item => item.normal)
  if (normal.length < 2) return []
  return normal[0].range.filter(line => normal.every(item => item.range.includes(line)))
})
function ranges(item) {
  return item.normal ? item.range.filter(line => !commonRange.value.includes(line)) : item.range
}
</script>

<template>
  <div class="combact-guide">
    <section v-if="guide.basic || hasHits || controlled.length" class="combact-result">
      <div v-if="head" class="combact-headline">
        <span>{{ guide.combo ? g('combo', { n: head.segments }) : g('oneCast') }}</span>
        <strong>{{ percent(head.total) }}</strong>
        <span>{{ head.damage }} · {{ g('hits', { n: head.count }) }}</span>
        <span v-if="head.formula && head.count > 1">{{ head.formula }}</span>
      </div>
      <div v-for="variant in head?.variants || []" :key="variant.level">
        {{ g('unlocks', { n: variant.level, value: percent(variant.value) }) }}
        <span v-if="head.count > 1"> · {{ variant.formula }}</span>
      </div>
      <div v-if="guide.reading">{{ guide.reading }}</div>
      <div v-if="guide.basic && (!head || differs)" class="combact-headline">
        <span>{{ guide.basic.title }}</span>
        <strong>{{ guide.basic.value }}</strong>
        <span>{{ guide.basic.formula }}</span>
      </div>
      <p v-if="guide.basic && !head" class="combact-note">{{ g('basicCaution') }}</p>
      <p v-else-if="multi && !head" class="combact-note">{{ g('separate') }}</p>
      <p v-if="differs" class="combact-note">{{ g('bothTotals') }}</p>
      <p v-for="item in controlled" :key="item.id" class="combact-control">
        <strong>{{ item.name }}</strong> · {{ item.control }}
      </p>
      <div v-if="hasHits" class="combact-example">
        <label>{{ g('attack') }}
          <input class="ake-ui-input" type="number" min="1" max="10000000" step="any" inputmode="decimal" :value="attack"
            @input="emit('update:attack', $event.target.value === '' ? '' : $event.target.valueAsNumber)">
        </label>
        <span v-if="valid && head" aria-live="polite">{{ g('base', { n: estimate(head) }) }}</span>
        <span v-if="!valid" class="combact-note">{{ g('invalid') }}</span>
      </div>
      <p v-if="hasHits" class="combact-note">{{ g('assume') }}</p>
    </section>
    <CombactScale v-for="(scale, i) in guide.scaling" :key="i" :scale="scale" />
    <template v-if="multi">
      <h4>{{ g('breakdown') }}</h4>
      <div v-for="line in commonRange" :key="line">{{ line }}</div>
      <div class="combact-scroll combact-breakdown" tabindex="0" role="region" :aria-label="g('breakdown')">
        <table>
          <thead><tr>
            <th scope="col">{{ g('move') }}</th><th scope="col">{{ g('perHit') }}</th>
            <th scope="col">{{ g('sum') }}</th><th scope="col" v-if="valid && hasHits">{{ g('estimate') }}</th>
            <th scope="col">{{ g('panel') }}</th>
          </tr></thead>
          <tbody>
            <tr v-for="item in guide.items" :key="item.id" :data-estimate="valid && hasHits">
              <th scope="row">{{ item.name }}</th>
              <td><span aria-hidden="true">{{ g('perHit') }}</span>{{ item.hit?.formula || '—' }}</td>
              <td><span aria-hidden="true">{{ g('sum') }}</span><strong>{{ item.hit ? percent(item.hit.total) : '—' }}</strong></td>
              <td v-if="valid && hasHits"><span aria-hidden="true">{{ g('estimate') }}</span>{{ item.hit ? estimate(item.hit) : '—' }}</td>
              <td class="combact-listed"><span aria-hidden="true">{{ g('panel') }}</span>{{ item.panel.join(' · ') || '—' }}
                <div v-if="item.through" class="combact-note">{{ g('through', { value: item.through }) }}</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
    <p v-if="!differs && guide.items.some(item => item.hit?.count > 1)" class="combact-note">{{ g('rounding') }}</p>
    <p v-if="!guide.items.length">{{ t('noActions') }}</p>
    <section v-for="item in guide.items" :key="item.id" class="combact-reading">
      <h4 v-if="multi || item.auxiliary">{{ item.auxiliary ? g('passive') : item.name }}</h4>
      <p v-if="item.failed">{{ t('failedAction') }}</p>
      <template v-else>
        <div v-if="multi && item.costs.length" class="combact-tags">
          <span v-for="cost in item.costs" :key="cost">{{ cost }}</span>
        </div>
        <p v-if="!item.hit && item.hasDamage && !item.totals.length && !guide.scaling.length && !item.triggered.length" class="combact-note">{{ g('conditional') }}</p>
        <div v-for="line in item.totals" :key="line"><strong>{{ line }}</strong></div>
        <p v-if="item.alternate && (item.groups.length || item.armor.length)" class="combact-note">{{ g('branches') }}</p>
        <AkeDetails v-if="ranges(item).length || item.armor.length" class="combact-timing" :title="g('safety')">
          <dl class="combact-facts">
          <div v-if="ranges(item).length">
            <dt>{{ g('range') }}</dt><dd><div v-for="line in ranges(item)" :key="line">{{ line }}</div></dd>
          </div>
          <div v-if="item.armor.length">
            <dt>{{ g('defense') }}</dt>
            <dd>
              <div v-for="line in item.armor" :key="line">{{ line }}</div>
              <small v-if="!item.alternate && item.armor.length > 1">{{ g('overlap') }}</small>
            </dd>
          </div>
          </dl>
        </AkeDetails>
        <template v-if="item.groups.length">
          <h4 v-if="!multi">{{ g('sequence') }}</h4>
          <ol class="combact-timeline">
            <li v-for="(moment, i) in item.groups" :key="i">
              <div class="combact-time">{{ moment.time }}</div>
              <div>
                <template v-for="(point, j) in moment.summary" :key="j">
                  <CombactRoutes v-if="point.route" :route="point.route">{{ point.line }}</CombactRoutes>
                  <div v-else>{{ point.line }}</div>
                </template>
              </div>
            </li>
          </ol>
        </template>
        <div v-if="item.triggered.length" class="combact-follow">
          <h4 v-if="!multi">{{ g('triggered') }}</h4>
          <p v-if="item.triggered.length > 2 && item.triggered.some(x => x.conditions.length > 1)" class="combact-note">{{ g('branch') }}</p>
          <dl class="combact-facts">
            <div v-for="(trigger, i) in item.triggered" :key="i">
              <dt>{{ trigger.when }}</dt>
              <dd>
                <CombactRoutes :route="trigger">
                  <div v-for="line in trigger.lines" :key="line">{{ line }}</div>
                </CombactRoutes>
              </dd>
            </div>
          </dl>
        </div>
        <CombactBenefits :rows="item.benefits" :with-title="!multi" />
        <AkeDetails v-if="item.states.length" :title="g('states')">
          <CombactStatus v-for="(state, i) in item.states" :key="i" :entry="state.entry" :context="state.context"
            :pool="pool" :hidden="hidden" />
        </AkeDetails>
        <button type="button" class="ake-ui-button ake-ui-button--secondary" @click="emit('inspect', item.id)">
          {{ g('details') }}
        </button>
      </template>
    </section>
    <section v-if="guide.upgrades.length">
      <h4>{{ g('upgrades') }}</h4>
      <div class="combact-state" v-for="entry in upgrades" :key="entry.id">
        <strong>{{ entry.name }}</strong>
        <div v-if="entry.description" class="combact-copy" v-html="gameTextHtml(entry.description)"></div>
        <AkeDetails v-if="entry.earlier?.length" :title="g('moreRanks')">
          <div v-for="rank in entry.earlier" :key="rank.id">
            <strong>{{ rank.name }}</strong>
            <div class="combact-copy" v-html="gameTextHtml(rank.description)"></div>
          </div>
        </AkeDetails>
        <div v-if="entry.changes.length" class="combact-tags">
          <span v-for="(change, i) in entry.changes" :key="i">{{ change }}</span>
        </div>
      </div>
    </section>
    <p class="combact-note">{{ g('timeNote') }}</p>
  </div>
</template>
