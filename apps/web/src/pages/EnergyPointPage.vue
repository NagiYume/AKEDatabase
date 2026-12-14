<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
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
    <DirectoryDrawer title-key="modules.energy_point.title">
      <label class="ake-ui-directory__search">
        <span class="ake-ui-directory__search-icon" aria-hidden="true"></span>
        <input class="ake-ui-input" type="search" data-catalog-search
          data-i18n-placeholder="modules.catalog.search" data-i18n-aria-label="modules.catalog.search">
      </label>
      <button class="ake-ui-button ake-ui-button--secondary energy-point-overview-button" type="button" data-catalog-overview
        data-i18n="modules.energy_point.overview"></button>
      <div class="ake-ui-directory__list" data-catalog-list></div>
    </DirectoryDrawer>
    <main class="ake-ui-directory__content" data-catalog-detail>
      <div class="ake-ui-state" data-state="loading" data-i18n="modules.catalog.loading"></div>
    </main>
  </div>
</template>
