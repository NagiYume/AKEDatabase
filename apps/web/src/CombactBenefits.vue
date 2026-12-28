<script setup>
import { computed, ref, watch } from 'vue'
import CombactRoutes from './CombactRoutes.vue'
import { t } from './runtime/combact-model.js'

const props = defineProps({ rows: { type: Array, required: true }, withTitle: Boolean })
const g = (key, params) => t('guideText.' + key, params)
const limit = ref(5)
watch(() => props.rows, () => { limit.value = 5 })
const groups = computed(() => {
  const byRoute = new Map()
  for (const row of props.rows) {
    const key = JSON.stringify([row.n, row.trigger, row.lead, row.conditions, row.timing, row.example])
    if (!byRoute.has(key)) byRoute.set(key, { ...row, lines: [] })
    byRoute.get(key).lines.push(row.line)
  }
  return [...byRoute.values()]
})
</script>

<template>
  <div v-if="groups.length" class="combact-follow">
    <h4 v-if="withTitle">{{ g('statusGains') }}</h4>
    <dl class="combact-facts">
      <div v-for="(fact, i) in groups.slice(0, limit)" :key="i">
        <dt>{{ fact.trigger }}</dt>
        <dd>
          <CombactRoutes :route="fact">
            <div v-for="line in fact.lines" :key="line">{{ line }}</div>
            <div v-if="fact.timing">{{ fact.timing }}</div>
          </CombactRoutes>
        </dd>
      </div>
    </dl>
    <button v-if="groups.length > limit" type="button" class="ake-ui-button ake-ui-button--secondary"
      @click="limit += 10">{{ g('otherBenefits', { n: groups.length - limit }) }}</button>
  </div>
</template>
