<script setup>
import { computed, onActivated, onBeforeUnmount, onDeactivated, ref, shallowRef, watch } from 'vue'
import { gamePlainText } from '../runtime/game-text.js'
import { changeModules, changeRoute, changeLabel as t } from '../runtime/version-changes.js'

const comparison = window.akeDataSource.getState()?.comparison
const config = window.akeData.getConfig()
const catalog = window.akeData.getModules()
const modules = changeModules.filter(key => {
  const item = catalog.find(m => m.id === changeRoute(key))
  return item && !item.disabled && (!item.hidden || config.showHidden) && window.akeData.isTokenUnlocked(item.token)
})
const title = key => {
  const name = catalog.find(item => item.id === changeRoute(key))?.title
  return window.akeI18n.t(name, null, name)
}
const query = ref('')
const selected = ref('')
const kind = ref('')
const results = shallowRef([])
const loading = ref('')
const failed = ref([])
const started = ref(false)
const limit = ref(80)
const kinds = ['added','modified','removed','number','effect','text','time','reward','relation','other']
let disposed = false
let inactive = false
let resume
onActivated(() => { inactive = false; resume?.() })
onDeactivated(() => { inactive = true })
onBeforeUnmount(() => { disposed = true; resume?.() })
watch([query, selected, kind], () => { limit.value = 80 })

async function compare() {
  if (loading.value || !comparison) return
  const pending = started.value ? failed.value : modules
  started.value = true
  failed.value = []
  for (const key of pending) {
    if (inactive) await new Promise(resolve => { resume = resolve })
    resume = undefined
    if (disposed) return
    loading.value = key
    try {
      const entries = await window.AKEV3.changes(key)
      if (disposed) return
      const rows = entries.filter(row => !row.hidden || config.showHidden).map(row => {
        const name = row.name && (config.showHidden || row.name !== row.id) ? gamePlainText(row.name) : t('unnamed')
        return { ...row, key, name, link: row.kinds.includes('removed') ? null : window.__akeRouter.entryAttributes(changeRoute(key), row.id, name) }
      })
      results.value = results.value.concat(rows)
    } catch (error) {
      console.warn('Comparison unavailable', key, error)
      failed.value.push(key)
    }
    await new Promise(resolve => setTimeout(resolve, 0))
  }
  loading.value = ''
}
const matches = computed(() => {
  const q = query.value.trim().toLowerCase()
  return results.value.filter(row => (!selected.value || row.key === selected.value)
    && (!kind.value || (kind.value === 'modified' ? row.count > 0 : row.kinds.includes(kind.value)))
    && (!q || row.name.toLowerCase().includes(q)))
})
const count = n => window.akeI18n.t('versionDiff.entries', { count: n })
</script>

<template>
  <section class="ake-ui-page" data-ake-module="version_changes" aria-labelledby="versionChangesTitle">
    <header class="ake-ui-page__header">
      <div>
        <h2 id="versionChangesTitle">{{ t('title') }}</h2>
        <p class="ake-ui-page__summary" v-if="comparison">{{ comparison.baseline.id }} → {{ comparison.current.id }}</p>
      </div>
    </header>
    <p v-if="!comparison" class="ake-ui-state">{{ t('unavailable') }}</p>
    <template v-else>
      <p class="ake-ui-page__summary">{{ t('scope') }} {{ !config.showVersionChanges ? t('enable') : '' }}</p>
      <div class="ake-ui-toolbar version-controls">
        <input class="ake-ui-control" type="search" v-model="query" :placeholder="t('search')" :aria-label="t('search')">
        <select class="ake-ui-control ake-ui-control--select" v-model="selected" :aria-label="t('modules')">
          <option value="">{{ t('modules') }}</option>
          <option v-for="key in modules" :key="key" :value="key">{{ title(key) }}</option>
        </select>
        <select class="ake-ui-control ake-ui-control--select" v-model="kind" :aria-label="t('kinds')">
          <option value="">{{ t('kinds') }}</option>
          <option v-for="value in kinds" :key="value" :value="value">{{ t(value) }}</option>
        </select>
        <button v-if="!started || failed.length" class="ake-ui-button ake-ui-button--primary" :disabled="!!loading" @click="compare">
          {{ started ? t('retry') : t('run') }}
        </button>
      </div>
      <div role="status" v-if="started">
        <span v-if="loading">{{ t('loading') }} {{ title(loading) }} · </span>{{ count(matches.length) }}
        <p v-if="failed.length">{{ t('failed') }} {{ failed.map(title).join(' / ') }}</p>
      </div>
      <p v-if="started && !loading && !matches.length && !failed.length" class="ake-ui-state">{{ results.length ? t('noMatch') : t('empty') }}</p>
      <section v-if="matches.length" class="ake-ui-section">
        <component v-for="row in matches.slice(0, limit)" :is="row.link ? 'a' : 'div'" :key="row.key + ':' + row.id"
          v-bind="row.link || {}" class="version-entry">
          <small>{{ title(row.key) }}</small>
          <strong>{{ row.name }}</strong>
          <span class="version-tags">
            <span v-for="tag in row.kinds" :key="tag" class="ake-ui-badge" :data-tone="tag">{{ t(tag) }}</span>
          </span>
        </component>
      </section>
      <button v-if="matches.length > limit" class="ake-ui-button ake-ui-button--secondary" @click="limit += 80">{{ t('more') }}</button>
    </template>
  </section>
</template>
