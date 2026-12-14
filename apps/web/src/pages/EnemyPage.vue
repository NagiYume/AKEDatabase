<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
import { onMounted, onUnmounted } from 'vue'
import initModuleOverview from '../runtime/module-overview.js'
import initAkeStats from '../runtime/ake-stats.js'
import initAkeAdvancedLinks from '../runtime/ake-advanced-links.js'
import initV2Enemy from '../runtime/enemy.js'

let disposeEnemy
onMounted(() => {
  initModuleOverview()
  initAkeStats()
  initAkeAdvancedLinks()
  disposeEnemy = initV2Enemy()
})
onUnmounted(() => disposeEnemy?.())
</script>

<template>
<div class="ake-ui-directory" data-ake-v3-module="enemy" data-ake-module="enemy">
  <DirectoryDrawer title-key="modules.enemy.select">
    <label class="ake-ui-directory__search">
      <input id="v2enemySearchInput" class="ake-ui-input" data-i18n-placeholder="modules.enemy.search">
    </label>
    <div class="ake-ui-filter" id="v2enemyFilterBar" hidden>
      <div class="ake-ui-filter__group">
        <span class="ake-ui-filter__label" data-i18n="common.rarity">common.rarity</span>
        <div class="ake-ui-filter__options" id="v2enemyRarityFilter"></div>
      </div>
      <div class="ake-ui-filter__group" id="v2enemyFactionGroup">
        <span class="ake-ui-filter__label" data-i18n="modules.enemy.faction">modules.enemy.faction</span>
        <div class="ake-ui-filter__options" id="v2enemyFactionFilter"></div>
      </div>
    </div>
    <div id="v2enemyList" class="ake-ui-directory__list">
    </div>
  </DirectoryDrawer>
  <main id="v2enemyDetail" class="ake-ui-directory__content">
    <div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.enemy.loading">modules.enemy.loading</div>
  </main>
</div>
</template>
