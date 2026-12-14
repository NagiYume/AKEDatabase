<script setup>
import { computed } from 'vue'
import CombactStatus from './CombactStatus.vue'
import { gameTextHtml } from './runtime/game-text.js'
import { formatNumber } from './runtime/combact-buffs.js'
import { t } from './runtime/combact-model.js'

const props = defineProps({ guide: Object, pool: Array, hidden: Boolean, attack: [Number, String] })
const emit = defineEmits(['update:attack', 'inspect'])
const g = (key, params) => t('guideText.' + key, params)
const head = computed(() => props.guide.headline)
const multi = computed(() => props.guide.items.length > 1)
const valid = computed(() => Number.isFinite(props.attack) && props.attack >= 1 && props.attack <= 10000000)
const number = value => formatNumber(Number(value.toFixed(2)))
const percent = value => formatNumber(Number((value * 100).toFixed(3))) + '%'
const estimate = hit => number(props.attack * hit.total)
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
    <section v-if="guide.items.some(item => item.hit)" class="combact-result">
      <div v-if="head" class="combact-headline">
        <span>{{ guide.combo ? g('combo', { n: head.segments }) : g('oneCast') }}</span>
        <strong>{{ percent(head.total) }}</strong>
        <span>{{ head.damage }} · {{ g('hits', { n: head.count }) }}</span>
        <span v-if="head.formula && head.count > 1">{{ head.formula }}</span>
      </div>
      <div v-if="guide.reading">{{ guide.reading }}</div>
      <p v-else-if="multi" class="combact-note">{{ g('separate') }}</p>
      <div class="combact-example">
        <label>{{ g('attack') }}
          <input class="ake-ui-input" type="number" min="1" max="10000000" step="any" inputmode="decimal" :value="attack"
            @input="emit('update:attack', $event.target.value === '' ? '' : $event.target.valueAsNumber)">
        </label>
        <span v-if="valid && head" aria-live="polite">{{ g('base', { n: estimate(head) }) }}</span>
        <span v-if="!valid" class="combact-note">{{ g('invalid') }}</span>
      </div>
      <p class="combact-note">{{ g('assume') }}</p>
    </section>
    <div class="combact-tags" v-if="!multi && guide.items[0]?.costs?.length">
      <span v-for="cost in guide.items[0].costs" :key="cost">{{ cost }}</span>
    </div>
    <template v-if="multi">
      <h4>{{ g('breakdown') }}</h4>
      <div v-for="line in commonRange" :key="line">{{ line }}</div>
      <div class="combact-scroll" tabindex="0" role="region" :aria-label="g('breakdown')">
        <table>
          <thead><tr>
            <th scope="col">{{ g('move') }}</th><th scope="col">{{ g('perHit') }}</th>
            <th scope="col">{{ g('sum') }}</th><th scope="col" v-if="valid">{{ g('estimate') }}</th>
            <th scope="col">{{ g('panel') }}</th>
          </tr></thead>
          <tbody>
            <tr v-for="item in guide.items" :key="item.id">
              <th scope="row">{{ item.name }}</th>
              <td>{{ item.hit?.formula || '—' }}</td>
              <td><strong>{{ item.hit ? percent(item.hit.total) : '—' }}</strong></td>
              <td v-if="valid">{{ item.hit ? estimate(item.hit) : '—' }}</td>
              <td>{{ item.panel.join(' · ') || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
    <p v-if="guide.items.some(item => item.hit?.count > 1)" class="combact-note">{{ g('rounding') }}</p>
    <p v-if="!guide.items.length">{{ t('noActions') }}</p>
    <section v-for="item in guide.items" :key="item.id" class="combact-reading">
      <h4 v-if="multi">{{ item.name }}</h4>
      <p v-if="item.failed">{{ t('failedAction') }}</p>
      <template v-else>
        <div v-if="multi && item.costs.length" class="combact-tags">
          <span v-for="cost in item.costs" :key="cost">{{ cost }}</span>
        </div>
        <p v-if="!item.hit && item.hasDamage && !item.totals.length" class="combact-note">{{ g('conditional') }}</p>
        <div v-for="line in item.totals" :key="line"><strong>{{ line }}</strong></div>
        <dl v-if="ranges(item).length || item.armor.length" class="combact-facts">
          <div v-if="ranges(item).length">
            <dt>{{ g('range') }}</dt><dd><div v-for="line in ranges(item)" :key="line">{{ line }}</div></dd>
          </div>
          <div v-if="item.armor.length">
            <dt>{{ g('defense') }}</dt>
            <dd>
              <div v-for="line in item.armor" :key="line">{{ line }}</div>
              <small v-if="item.armor.length > 1">{{ g('overlap') }}</small>
            </dd>
          </div>
        </dl>
        <template v-if="item.groups.length">
          <h4 v-if="!multi">{{ g('sequence') }}</h4>
          <ol class="combact-timeline">
            <li v-for="(moment, i) in item.groups" :key="i">
              <div class="combact-time">{{ moment.time }}</div>
              <div><div v-for="line in moment.lines" :key="line">{{ line }}</div></div>
            </li>
          </ol>
        </template>
        <div v-if="item.states.length">
          <strong>{{ g('states') }}</strong>
          <CombactStatus v-for="(state, i) in item.states" :key="i" :entry="state.entry" :context="state.context"
            :pool="pool" :hidden="hidden" />
        </div>
        <button type="button" class="ake-ui-button ake-ui-button--secondary" @click="emit('inspect', item.id)">
          {{ g('details') }}
        </button>
      </template>
    </section>
    <section v-for="(scale, i) in guide.scaling" :key="i">
      <h4>{{ scale.title }}</h4>
      <p>{{ scale.description }}</p>
      <div class="combact-scroll" tabindex="0" role="region" :aria-label="scale.title">
        <table>
          <thead><tr><th v-for="(header, j) in scale.headers" :key="j" scope="col">{{ header }}</th></tr></thead>
          <tbody><tr v-for="(values, j) in scale.rows" :key="j">
            <th scope="row">{{ values[0] }}</th><td v-for="(value, k) in values.slice(1)" :key="k">{{ value }}</td>
          </tr></tbody>
        </table>
      </div>
    </section>
    <section v-if="guide.upgrades.length">
      <h4>{{ g('upgrades') }}</h4>
      <div class="combact-state" v-for="entry in guide.upgrades" :key="entry.id">
        <strong>{{ entry.name }}</strong>
        <div v-if="entry.description" class="combact-copy" v-html="gameTextHtml(entry.description)"></div>
        <div v-if="entry.changes.length" class="combact-tags">
          <span v-for="(change, i) in entry.changes" :key="i">{{ change }}</span>
        </div>
      </div>
    </section>
    <p class="combact-note">{{ g('timeNote') }}</p>
  </div>
</template>
