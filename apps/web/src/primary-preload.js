import { sectionModules } from './runtime/version-changes.js'
import { computed, reactive, watch } from 'vue'
import { navigation } from './navigation.js'
import { importPageModule } from './pages.js'

const PRELOAD_CONCURRENCY = 8

// Use the same permission-filtered menu as the sidebar, including entry shortcuts.
const primary = computed(() => {
  const ids = new Set(navigation.primary.map(entry => entry.moduleId || entry.id))
  return navigation.configurable.filter(module => ids.has(module.id) && module.page && !module.externalUrl)
})

export const preload = reactive({phase: 'idle', done: 0, total: 0, failed: 0, pages: 0, tables: 0})
let current = null

export function stopPreload() {
  if (!current) return
  current.abort()
  current = null
  preload.phase = 'stopped'
}

watch(() => JSON.stringify(primary.value.map(module => module.id).sort()), () => {
  if (current) stopPreload()
  else preload.phase = 'idle'
})

export async function preloadPrimary() {
  if (current) return
  const modules = primary.value
  const controller = new AbortController()
  current = controller
  const {signal} = controller
  Object.assign(preload, {phase: 'preparing', done: 0, total: 0, failed: 0, pages: 0, tables: 0})
  try {
    if (!modules.length) {
      preload.phase = 'empty'
      return
    }
    const [{default: initIndex}, state] = await Promise.all([import('./runtime/search-index.js'), window.akeDataSource.ready])
    if (signal.aborted) return
    initIndex()
    const pages = new Set()
    const tables = new Set()
    const baseline = state.comparison?.baseline
    const comparisonTables = new Set()
    for (const module of modules) {
      pages.add(module.page)
      const definition = window.AKESearchIndex[module.id]
      const names = definition?.tables
      if (!Array.isArray(names)) {
        preload.failed++
        console.warn('Missing TableCfg dependencies:', module.id)
        continue
      }
      for (const name of names) tables.add(name)
      if (baseline && (!sectionModules.includes(module.id) || window.akeData.getConfig().showVersionChanges)) {
        const previous = definition.baselineTables === true ? names : definition.baselineTables || []
        for (const name of previous) comparisonTables.add(name)
      }
    }
    const options = {signal, priority: 'prefetch', strict: true, reportMissing: false, akeProgress: false}
    const pageTasks = [...pages].map(page => () => importPageModule(page))
    const tableTasks = []
    for (const [names, version] of [[tables, undefined], [comparisonTables, baseline]]) {
      for (const name of names) tableTasks.push(async () => {
        const data = await window.AKEV3.table(name, version, options)
        if (data.__akeIncompleteText) throw new Error(name)
      })
    }
    const tasks = []
    for (let i = 0; i < Math.max(pageTasks.length, tableTasks.length); i++) {
      if (pageTasks[i]) tasks.push(pageTasks[i])
      if (tableTasks[i]) tasks.push(tableTasks[i])
    }
    Object.assign(preload, {total: tasks.length, pages: pages.size, tables: tables.size + comparisonTables.size})
    preload.phase = 'running'
    const maps = tableTasks.length ? window.akeDataLoader.preloadI18n(options) : null
    let cursor = 0
    async function worker() {
      while (!signal.aborted && cursor < tasks.length) {
        const load = tasks[cursor++]
        try {
          await load()
        } catch (error) {
          if (signal.aborted) return
          preload.failed++
          console.warn('Primary module preload failed:', error)
        }
        if (!signal.aborted) preload.done++
      }
    }
    const [textMaps] = await Promise.allSettled([
      maps,
      ...Array.from({length: Math.min(PRELOAD_CONCURRENCY, tasks.length)}, worker)
    ])
    if (textMaps.status === 'rejected') throw textMaps.reason
    if (textMaps.value?.incomplete) throw new Error('Incomplete TableCfg text maps')
    if (!signal.aborted) preload.phase = preload.failed ? 'partial' : 'complete'
  } catch (error) {
    if (signal.aborted) return
    preload.phase = 'error'
    console.warn('Unable to prepare primary modules:', error)
  } finally {
    if (current === controller) current = null
  }
}
