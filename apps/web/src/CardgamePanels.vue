<script setup>
import { computed, ref } from 'vue'
import { gameTextHtml } from './runtime/game-text.js'

const props = defineProps({ panel: { type: Object, required: true } })
const tr = window.akeI18n.scope('modules.cardgame')
const common = window.akeI18n.scope('modules.catalog')
const index = ref(0)
const category = computed(() => props.panel.categories?.[index.value])
const chapter = computed(() => props.panel.chapters?.[index.value])
const rank = ref(props.panel.ranks?.includes(1) ? 1 : props.panel.ranks?.[0])
const query = ref('')
const slot = ref('all')
const matching = computed(() => {
  const keyword = query.value.trim().toLocaleLowerCase()
  return props.panel.items.filter(item => !keyword || window.AKEModuleSearch.matches(item.text, keyword))
})
const options = computed(() => {
  const counts = new Map()
  for (const item of matching.value) counts.set(item.slots, (counts.get(item.slots) || 0) + 1)
  const keys = [...new Set(props.panel.items.map(item => item.slots))]
  return [{ value: 'all', label: common('all'), count: matching.value.length }, ...keys.map(value => ({
    value, count: counts.get(value) || 0,
    label: value === 0 ? tr('noSlot') : tr('slotCount', { count: value ?? '—' })
  }))]
})
const filtered = computed(() => matching.value.filter(item => slot.value === 'all' || item.slots === slot.value))
</script>

<template>
  <template v-if="panel.type === 'relics'">
    <input v-model="query" class="ake-ui-input cg-search" type="search" :placeholder="tr('relicSearch')" :aria-label="tr('relicSearch')" />
    <div class="cg-tabs">
      <button v-for="option in options" :key="String(option.value)" class="ake-ui-button" type="button"
        :aria-pressed="slot === option.value" @click="slot = option.value">
        {{ option.label }} <small>{{ option.count }}</small>
      </button>
    </div>
    <div v-if="filtered.length" class="cg-relic-grid ake-ui-card-grid">
      <article v-for="item in filtered" :key="item.target" class="ake-ui-card cg-relic">
        <header>
          <div v-if="item.image" aria-hidden="true" v-html="item.image"></div>
          <div>
            <h3>{{ item.title }}</h3>
            <div v-html="item.subtitle"></div>
          </div>
        </header>
        <div class="cg-relic-description" v-html="item.body"></div>
      </article>
    </div>
    <div v-else class="ake-ui-state" data-state="empty" role="status">{{ common('noMatches') }}</div>
    <div v-if="panel.links" v-html="panel.links"></div>
  </template>
  <template v-else-if="panel.type === 'rounds' && panel.ranges.length">
    <div class="cg-spread">
      <span>{{ tr('initialHp') }} <strong class="cg-hp" v-html="panel.hp"></strong></span>
      <span>{{ tr('gold') }} / {{ tr('hpLoss') }}</span>
    </div>
    <div class="cg-tabs">
      <button v-for="n in panel.ranks" :key="n" class="ake-ui-button" type="button"
        :aria-pressed="rank === n" @click="rank = n">{{ tr('rankLabel', { rank: n }) }}</button>
    </div>
    <div class="ake-ui-table-shell cg-matrix">
      <table class="ake-ui-table">
        <thead><tr><th scope="col">{{ tr('round') }}</th>
          <th v-for="n in panel.ranks" :key="n" scope="col" :class="{ 'cg-hit': rank === n }">{{ tr('rank') }} {{ n }}</th>
        </tr></thead>
        <tbody>
          <tr v-for="row in panel.ranges" :key="row.start">
            <th scope="row">{{ row.start }}<template v-if="row.start !== row.end">–{{ row.end }}</template></th>
            <td v-for="n in panel.ranks" :key="n" :class="{ 'cg-hit': rank === n }">
              <template v-if="row.cells.has(n)"><span v-html="row.cells.get(n)[0]"></span> / <span v-html="row.cells.get(n)[1]"></span></template>
              <template v-else>—</template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </template>
  <template v-else-if="panel.type === 'guide' && chapter">
    <div class="cg-spread">
      <div><div v-for="date in panel.dates" :key="date">{{ date }}</div></div>
      <div v-if="panel.switchMode" v-html="panel.switchMode"></div>
    </div>
    <div class="cg-tabs">
      <button v-for="(part, i) in panel.chapters" :key="i" class="ake-ui-button" type="button"
        :aria-pressed="index === i" @click="index = i">{{ part.title }}</button>
    </div>
    <article :key="index" class="cg-reading" data-ake-tab-panel>
      <h3>{{ chapter.title }}</h3>
      <div v-for="(paragraph, i) in chapter.text" :key="i" v-html="paragraph"></div>
    </article>
    <div v-if="panel.chapters.length > 1" class="cg-pager">
      <button type="button" class="ake-ui-button" :disabled="!index" @click="index--">{{ tr('previousLesson') }}</button>
      <span role="status">{{ index + 1 }} / {{ panel.chapters.length }}</span>
      <button type="button" class="ake-ui-button" :disabled="index + 1 >= panel.chapters.length" @click="index++">{{ tr('nextLesson') }}</button>
    </div>
    <div v-if="panel.links" v-html="panel.links"></div>
  </template>
  <template v-else-if="category">
    <div class="cg-tabs">
      <button v-for="(group, i) in panel.categories" :key="i" type="button" class="ake-ui-button"
        :aria-pressed="index === i" @click="index = i">
        <span v-html="gameTextHtml(group.title)"></span>
        <small v-if="group.items">{{ group.items.length }}</small>
      </button>
    </div>
    <div v-if="category.html" :key="index" data-ake-tab-panel v-html="category.html"></div>
    <div v-else :key="'hands-' + index" data-ake-tab-panel>
      <div v-for="(item, i) in category.items" :key="i" class="cg-hand-row">
        <strong v-html="item.name"></strong>
        <div v-html="item.example"></div>
        <div v-html="item.desc"></div>
      </div>
    </div>
  </template>
  <div v-else class="ake-ui-state" data-state="empty">{{ common('empty') }}</div>
</template>
