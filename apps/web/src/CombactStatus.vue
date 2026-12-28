<script setup>
import { computed, ref } from 'vue'
import AkeDetails from './AkeDetails.vue'
import { t } from './runtime/combact-model.js'
import { buffUrl, combatUrl } from './runtime/combat-sources.js'
import { conditioned, prose } from './runtime/combat-prose.js'

const props = defineProps({
  entry: Object, hidden: Boolean, context: String, expanded: Boolean,
  pool: Array, trail: { type: Array, default: () => [] }
})
const open = ref(!!props.expanded)
const reading = key => window.akeI18n.t('modules.buff.v3.reading.' + key)
const children = computed(() => props.entry.links.map(link => {
  if (!link.number || props.entry.n === link.number || props.trail.includes(link.number) || props.trail.length >= 3) return null
  return props.pool?.[link.number - 1]?.variants[link.variant]
}))
const summary = computed(() => {
  const { entry } = props
  const title = entry.failed ? t('missingBuff') : entry.title
  const time = entry.timing?.[0]
  return [props.context, title || t('buff', { n: entry.n }), time && time.length < 44 ? time : ''].filter(Boolean).join(' · ')
})
const href = computed(() => {
  const { id, origin } = props.entry
  return origin ? buffUrl(id, origin.skill, origin.level, origin.path, origin.index) : combatUrl('v3_buff', id)
})
</script>

<template>
  <AkeDetails class="combact-status" :title="summary" :open="expanded" @toggle="open = $event.target.open">
    <template v-if="open">
      <div class="combact-action-head">
        <small>{{ t('buff', { n: entry.n }) }}</small>
        <code v-if="hidden">{{ entry.id }}</code>
        <a v-if="!entry.failed" :href="href">{{ reading('read') }}</a>
      </div>
      <p v-if="entry.example" class="combact-aside">{{ entry.example }}</p>
      <p v-if="entry.timing?.length">{{ entry.timing.join(prose('sentenceSpace')) }}</p>
      <dl class="combact-facts" v-if="entry.effects?.length">
        <div v-for="([name, lines], index) in entry.effects" :key="index">
          <dt>{{ name }}</dt>
          <dd><div v-for="(line, i) in lines" :key="i">{{ line }}</div></dd>
        </div>
      </dl>
      <div class="combact-related" v-for="(link, index) in entry.links" :key="index">
        <span v-if="!link.inline">{{ conditioned([link.trigger, ...link.conditions], link.target || '') }}</span>
        <CombactStatus v-if="children[index]" :entry="children[index]" :context="link.label" :pool="pool"
          :hidden="hidden" :trail="[...trail, entry.n]" />
        <strong v-else>{{ link.label }} · {{ link.number ? t('buff', { n: link.number }) : t('partialLink') }} {{ link.title }}</strong>
        <code v-if="hidden">{{ link.id }} · {{ link.path }}</code>
      </div>
      <AkeDetails v-if="entry.metrics?.length" :title="reading('parameters')">
        <dl class="combact-facts">
          <div v-for="([name, lines], index) in entry.metrics" :key="index"><dt>{{ name }}</dt><dd>{{ lines.join(' / ') }}</dd></div>
        </dl>
      </AkeDetails>
      <AkeDetails v-if="pool?.[entry.n - 1]?.variants.length > 1" :title="reading('sourceOf')">
        <p v-for="use in entry.uses" :key="use">{{ use }}</p>
      </AkeDetails>
      <p class="combact-note" v-if="entry.partial || entry.failed">{{ t('partial') }}</p>
      <AkeDetails v-if="entry.unclassified.length" :title="t('unknown')">
        {{ entry.unclassified.join(' / ') }}
      </AkeDetails>
    </template>
  </AkeDetails>
</template>
