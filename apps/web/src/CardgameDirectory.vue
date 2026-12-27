<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import CatalogList from './CatalogList.vue'

const props = defineProps({
  plugin: String, rows: Array, activeId: String, showIds: Boolean, emptyMessage: String, query: String
})
const tr = window.akeI18n.scope('modules.cardgame')
const root = ref(null)
const folded = reactive(new Set())
const order = ['blackjack', 'doudizhu', 'multiplayer', 'shared']
const sectionKey = row => row.id === 'relics' ? 'blackjack' : row.groupKey
const groups = computed(() => {
  const sections = new Map(order.map(key => [key, { key, rows: [] }]))
  const home = []
  for (const row of props.rows) {
    const item = { id: row.id, name: row.name, changeAttributes: row.changeAttributes }
    if (row.id === 'overview') {
      home.push(item)
      continue
    }
    const key = sectionKey(row)
    if (!sections.has(key)) sections.set(key, { key, rows: [] })
    const group = sections.get(key)
    group.icon ||= row.groupIcon
    group.title ||= tr(key)
    group.rows.push(item)
  }
  const visible = [...sections.values()].filter(group => group.rows.length)
  for (const group of visible) {
    const guides = group.rows.filter(row => row.id.startsWith('guide:'))
    if (guides.length === 1 && group.key !== 'shared') guides[0].name = tr('guide')
  }
  return { home, visible }
})
const listProps = computed(() => ({
  plugin: props.plugin, activeId: props.activeId, showIds: props.showIds, emptyMessage: props.emptyMessage
}))
function toggle(key) {
  if (folded.has(key)) folded.delete(key)
  else folded.add(key)
}
async function revealCurrent() {
  const row = props.rows.find(row => row.id === props.activeId)
  if (!row) return
  if (row.id !== 'overview') folded.delete(sectionKey(row))
  await nextTick()
  const list = root.value?.parentElement
  const current = root.value?.querySelector('[aria-current="true"]')
  if (!list || !current) return
  const bounds = list.getBoundingClientRect()
  const rect = current.getBoundingClientRect()
  const inset = root.value.querySelector('.cg-directory-home')?.offsetHeight || 0
  if (row.id === 'overview') list.scrollTop = 0
  else if (rect.top < bounds.top + inset) list.scrollTop += rect.top - bounds.top - inset
  else if (rect.bottom > bounds.bottom) list.scrollTop += rect.bottom - bounds.bottom
}
onMounted(revealCurrent)
watch(() => props.activeId, revealCurrent)
watch(() => props.query, query => {
  if (!query) revealCurrent()
  else if (root.value) root.value.parentElement.scrollTop = 0
})
</script>

<template>
  <div ref="root" class="cg-directory">
    <div v-if="groups.home.length" class="cg-directory-home">
      <CatalogList v-bind="listProps" :rows="groups.home" />
    </div>
    <div v-if="!rows.length" class="ake-ui-state" data-state="empty" data-density="compact">{{ emptyMessage }}</div>
    <section v-for="group in groups.visible" :key="group.key" class="cg-directory-group">
      <h3>
        <button type="button" :aria-expanded="!!query || !folded.has(group.key)"
          :disabled="!!query" @click="toggle(group.key)">
          <img v-if="group.icon" :src="group.icon" alt="" />
          <span>{{ group.title }}</span>
          <small>{{ group.rows.length }}</small>
          <span v-if="!query" class="ake-ui-filter__chevron" aria-hidden="true"></span>
        </button>
      </h3>
      <div v-if="query || !folded.has(group.key)" class="cg-directory-items">
        <CatalogList v-bind="listProps" :rows="group.rows" />
      </div>
    </section>
  </div>
</template>
