<script setup>
import { onBeforeUnmount, shallowRef, ref, watch } from 'vue'
import AkeDetails from './AkeDetails.vue'
import CombactRoutes from './CombactRoutes.vue'
import { actionSummary, groupType, loadIndexes, t } from './runtime/combact-model.js'
import { summaryText as s } from './runtime/combat-summary.js'

const props = defineProps({ row: Object, tables: Object, level: Number, issue: Function, hidden: Boolean, automatic: Boolean })
const emit = defineEmits(['select'])
const report = shallowRef(null)
const failed = ref(false)
const open = ref(props.automatic)
let request
async function load() {
  request?.abort()
  request = new AbortController()
  const { signal } = request
  report.value = null
  failed.value = false
  if (!open.value) return
  try {
    const assets = await loadIndexes(props.hidden)
    signal.throwIfAborted()
    const data = await actionSummary({ ...assets, row: props.row, tables: props.tables,
      signal, level: props.level, issue: props.issue })
    if (!signal.aborted) report.value = data
  } catch (error) {
    if (signal.aborted) return
    failed.value = true
    props.issue('summary-failed', 'CharGrowthTable', props.row.id, error.message)
  }
}
watch([open, () => props.level], load, { immediate: true })
onBeforeUnmount(() => request?.abort())
</script>

<template>
  <AkeDetails class="combact-summary" :open="open" @toggle="open = $event.target.open"
    :title="s(automatic ? 'headingEmpty' : 'heading')">
    <template v-if="open">
      <div v-if="failed || report?.retryable" class="combact-notice">
        <span>{{ t(failed ? 'failed' : 'partial') }}</span>
        <button type="button" class="ake-ui-button ake-ui-button--secondary" @click="load">{{ t('retry') }}</button>
      </div>
      <p v-else-if="!report" role="status" class="combact-note">{{ s('waits') }}</p>
      <template v-if="report">
        <p class="combact-note">{{ s(automatic ? 'noText' : 'note') }}</p>
        <section v-for="item in [...report.stacks, ...report.links]" :key="item.key || item.id" class="combact-result">
          <h4>{{ item.title }}</h4>
          <dl class="combact-facts">
            <div v-for="(fact, i) in [...item.sources, ...item.uses]" :key="i">
              <dt>{{ s(item.key ? i < item.sources.length ? 'setup' : 'followUp' : i < item.sources.length ? 'buildup' : 'purpose') }}<br>
                <button type="button" class="combact-focus" @click="emit('select', fact.group)">{{ fact.group.title }}</button>
              </dt>
              <dd>
                <CombactRoutes v-if="fact.route" :route="fact.route">{{ fact.line }}</CombactRoutes>
                <template v-else>{{ fact.line }}</template>
              </dd>
            </div>
          </dl>
          <code v-if="hidden">{{ item.id }}</code>
        </section>
        <article v-for="entry in report.items" :key="entry.group.key" class="combact-short">
          <div>
            <button type="button" class="combact-focus" @click="emit('select', entry.group)">
              <small>{{ groupType(entry.group) }}</small><strong>{{ entry.group.title }}</strong>
            </button>
          </div>
          <div>
            <p v-if="!entry.facts.length" class="combact-note">{{ s(entry.otherLevel ? 'wrongLevel' : 'missing') }}</p>
            <div class="combact-fact" v-for="fact in entry.facts" :key="fact.kind">
              <strong v-if="fact.label">{{ fact.label }}</strong>
              <CombactRoutes v-if="fact.route" :route="fact.route">
                <div>{{ fact.line }}</div>
                <div v-for="(detail, i) in fact.details" :key="i">{{ detail }}</div>
              </CombactRoutes>
              <template v-else>
                <div>{{ fact.line }}</div>
                <div v-for="(detail, i) in fact.details" :key="i">{{ detail }}</div>
              </template>
            </div>
          </div>
        </article>
        <p v-if="report.incomplete && !report.retryable" class="combact-note">{{ s('incomplete') }}</p>
      </template>
    </template>
  </AkeDetails>
</template>
