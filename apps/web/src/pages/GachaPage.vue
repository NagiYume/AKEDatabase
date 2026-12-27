<script setup>
import { nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, shallowRef } from 'vue'
import GachaCalendar from '../GachaCalendar.vue'
import { loadGachaRecords } from '../runtime/gacha-periods.js'

const t = window.akeI18n.scope('modules.gacha')
const records = shallowRef(null)
const calendar = ref(null)
const failure = ref('')
const showHidden = ref(false)
let requested = window.__deepLinkId
window.__deepLinkId = null
let generation = 0

function syncSettings() {
    showHidden.value = Boolean(window.akeData.getConfig().showHidden)
}
async function load() {
    const request = ++generation
    failure.value = ''
    try {
        const [rows] = await Promise.all([loadGachaRecords(window.AKEV3.tables), window.configLoaded])
        if (request !== generation) return
        syncSettings()
        records.value = rows
    } catch (error) {
        if (request === generation) failure.value = t('loadFailed', { message: error.message })
        return
    }
    await nextTick()
    if (request !== generation || !requested) return
    if (!calendar.value?.selectEntry(requested)) window.__akeRouter.onDeepLinkNotFound?.(requested, false)
    requested = null
}
function start() {
    window.__akeRouter.registerEntrySelector('v3_gacha', id => calendar.value?.selectEntry(id) ?? false, load())
}
onMounted(start)
onActivated(() => {
    syncSettings()
    window.addEventListener('globalConfigChanged', syncSettings)
})
onDeactivated(() => window.removeEventListener('globalConfigChanged', syncSettings))
onBeforeUnmount(() => {
    ++generation
    window.removeEventListener('globalConfigChanged', syncSettings)
})
</script>

<template>
  <section class="ake-ui-page" data-ake-module="v3_gacha" aria-labelledby="gachaTitle">
    <header class="ake-ui-section__header">
      <h2 id="gachaTitle" class="ake-ui-section__title">{{ t('title') }}</h2>
    </header>
    <div v-if="failure" class="ake-ui-state" role="alert" data-state="error">
      <p>{{ failure }}</p>
      <button type="button" class="ake-ui-button" @click="start">{{ t('retry') }}</button>
    </div>
    <div v-else-if="!records" class="ake-ui-state" data-state="loading" role="status">{{ t('loading') }}</div>
    <p v-else-if="!records.length" class="ake-ui-state" data-state="empty">{{ t('empty') }}</p>
    <GachaCalendar v-else ref="calendar" :records="records" :show-hidden="showHidden" />
  </section>
</template>
