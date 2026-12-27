<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import CatalogList from './CatalogList.vue'

const props = defineProps({
  plugin: String, rows: Array, activeId: String, showIds: Boolean, emptyMessage: String, query: String
})
const t = window.akeI18n.scope('modules.combact.directory')
const root = ref(null)
const sections = computed(() => {
  if (!props.rows.length) return []
  const groups = new Map([
    ['character', { title: t('operators'), rows: [] }],
    ['enemy', { title: t('monsters'), rows: [] }]
  ])
  for (const row of props.rows) {
    const kind = row.entityKind
    if (!groups.has(kind)) groups.set(kind, { title: kind, rows: [] })
    groups.get(kind).rows.push({
      ...row,
      directoryAccent: row.rarity > 0 ? { type: 'rarity', value: row.rarity } : undefined
    })
  }
  // Reserve the monster section without creating searchable or selectable entries.
  return [...groups].filter(([kind, group]) => group.rows.length || (kind === 'enemy' && !props.query))
})

function revealSelection() {
  const list = root.value?.parentElement
  const selected = root.value?.querySelector('[aria-current="true"]')
  if (!list || !selected) return
  const bounds = list.getBoundingClientRect()
  const item = selected.getBoundingClientRect()
  if (item.top < bounds.top) list.scrollTop += item.top - bounds.top
  else if (item.bottom > bounds.bottom) list.scrollTop += item.bottom - bounds.bottom
}
onMounted(revealSelection)
watch(() => props.activeId, revealSelection, { flush: 'post' })
watch(() => props.query, query => {
  if (!query) revealSelection()
  else if (root.value) root.value.parentElement.scrollTop = 0
}, { flush: 'post' })
</script>

<template>
  <div ref="root">
    <div v-if="!rows.length" class="ake-ui-state" data-state="empty" data-density="compact">{{ emptyMessage }}</div>
    <template v-for="[kind, group] in sections" :key="kind">
      <div class="ake-ui-tree__section-header" :data-entity-kind="kind">
        <span>{{ group.title }}</span>
        <span>{{ group.rows.length || t('unavailable') }}</span>
      </div>
      <CatalogList v-if="group.rows.length" :plugin="plugin" :rows="group.rows" :active-id="activeId"
        :show-ids="showIds" :empty-message="emptyMessage" />
    </template>
  </div>
</template>
