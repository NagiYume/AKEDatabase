<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import initAkeCatalog from '../runtime/ake-catalog.js'
import initAkeCombatData from '../runtime/ake-combat-data.js'
import initAkeStats from '../runtime/ake-stats.js'
import initAkeEnemyRenderer from '../runtime/ake-enemy-renderer.js'
import mountEnergyPoints from '../runtime/energy-point.js'

const root = ref(null)
let controller
onMounted(() => {
  initAkeCatalog()
  initAkeCombatData()
  initAkeStats()
  initAkeEnemyRenderer()
  controller = mountEnergyPoints(root.value)
})
onUnmounted(() => controller?.destroy())
</script>

<template>
  <div ref="root" class="ake-ui-directory" data-ake-module="energy_point">
    <aside class="ake-ui-directory__sidebar">
      <label class="ake-ui-directory__search">
        <input class="ake-ui-input" type="search" data-catalog-search
          data-i18n-placeholder="modules.catalog.search" data-i18n-aria-label="modules.catalog.search">
      </label>
      <button class="ake-ui-button energy-point-overview-button" type="button" data-catalog-overview
        data-i18n="modules.energy_point.overview"></button>
      <div class="ake-ui-directory__list" data-catalog-list></div>
    </aside>
    <main class="ake-ui-directory__content" data-catalog-detail>
      <div class="ake-ui-state" data-state="loading" data-i18n="modules.catalog.loading"></div>
    </main>
    <button class="ake-ui-directory__mobile-button" type="button" data-catalog-open data-i18n="common.list"></button>
    <div class="ake-ui-directory__mobile-overlay" data-catalog-overlay aria-hidden="true">
      <section class="ake-ui-directory__mobile-panel" role="dialog" aria-modal="true" data-i18n-aria-label="modules.energy_point.title">
        <header class="ake-ui-directory__mobile-header">
          <span data-i18n="modules.energy_point.title"></span>
          <button class="ake-ui-button" type="button" data-catalog-close data-i18n="modules.catalog.close"></button>
        </header>
        <button class="ake-ui-button energy-point-overview-button" type="button" data-catalog-overview
          data-i18n="modules.energy_point.overview"></button>
        <div class="ake-ui-directory__mobile-list" data-catalog-mobile-list></div>
      </section>
    </div>
  </div>
</template>
