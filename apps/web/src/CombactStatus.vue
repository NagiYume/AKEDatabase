<script setup>
import { computed, ref } from 'vue'
import AkeDetails from './AkeDetails.vue'
import { t } from './runtime/combact-model.js'

const props = defineProps({
  entry: Object, hidden: Boolean, context: String, expanded: Boolean,
  pool: Array, trail: { type: Array, default: () => [] }
})
const open = ref(props.expanded)
const children = computed(() => props.entry.links.map(link => {
  if (!link.number || props.entry.n === link.number || props.trail.includes(link.number) || props.trail.length >= 3) return null
  return props.pool?.[link.number - 1]?.variants[link.variant]
}))
const summary = computed(() => {
  const { entry } = props
  const first = entry.rows[0]
  const preview = first && first[1]?.[0]
  return [props.context, t('buff', { n: entry.n }), entry.title,
    entry.failed ? t('missingBuff') : preview ? first[0] + ' · ' + preview : ''].filter(Boolean).join(' · ')
})
</script>

<template>
  <AkeDetails class="combact-status" :title="summary" :open="expanded" @toggle="open = $event.target.open">
    <template v-if="open">
      <code v-if="hidden">{{ entry.id }}</code>
      <div v-if="pool?.[entry.n - 1]?.variants.length > 1" class="combact-tags">
        <span v-for="use in entry.uses" :key="use">{{ use }}</span>
      </div>
      <dl class="combact-facts" v-if="entry.rows.length">
        <div v-for="([name, lines], index) in entry.rows" :key="index">
          <dt>{{ name }}</dt>
          <dd><div v-for="(line, i) in lines" :key="i">{{ line }}</div></dd>
        </div>
      </dl>
      <div class="combact-related" v-for="(link, index) in entry.links" :key="index">
        <span>{{ [link.trigger, ...link.conditions, link.target].filter(Boolean).join(' · ') }}</span>
        <CombactStatus v-if="children[index]" :entry="children[index]" :context="link.label" :pool="pool"
          :hidden="hidden" :trail="[...trail, entry.n]" />
        <strong v-else>{{ link.label }} → {{ link.number ? t('buff', { n: link.number }) : t('partialLink') }} {{ link.title }}</strong>
        <code v-if="hidden">{{ link.id }} · {{ link.path }}</code>
      </div>
      <p class="combact-note" v-if="entry.partial || entry.failed">{{ t('partial') }}</p>
      <p v-if="entry.unclassified.length">{{ t('unknown') }} · {{ entry.unclassified.join(' / ') }}</p>
    </template>
  </AkeDetails>
</template>
