<script setup>
import { onMounted } from 'vue'
import initModuleOverview from '../runtime/module-overview.js'
import initAkeStats from '../runtime/ake-stats.js'
import initAkeCombatData from '../runtime/ake-combat-data.js'
import initAkeEnemyRenderer from '../runtime/ake-enemy-renderer.js'
import initV2Dungeon from '../runtime/v2-dungeon.js'

onMounted(() => {
  initModuleOverview()
  initAkeStats()
  initAkeCombatData()
  initAkeEnemyRenderer()
  initV2Dungeon()
})
</script>

<template>
<div class="ake-ui-directory" data-ake-v3-module="monument" data-ake-module="monument">
  <aside class="ake-ui-directory__sidebar">
    <label class="ake-ui-directory__search">
      <input id="v2dungeonSearchInput" class="ake-ui-input" data-i18n-placeholder="modules.dungeon.search">
    </label>
    <div id="v2dungeonList" class="ake-ui-directory__list">
    </div>
  </aside>
  <main id="v2dungeonDetail" class="ake-ui-directory__content">
    <div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.dungeon.loading">modules.dungeon.loading</div>
  </main>
  <button class="ake-ui-directory__mobile-button" id="v2dungeonMobileListBtn" type="button" data-i18n="common.list">common.list</button>
  <div id="v2dungeonMobileListOverlay" class="ake-ui-directory__mobile-overlay" aria-hidden="true">
    <section class="ake-ui-directory__mobile-panel">
      <header class="ake-ui-directory__mobile-header" data-i18n="modules.monument.title">modules.monument.title</header>
      <div class="ake-ui-directory__mobile-list" id="v2dungeonMobileListContent">
      </div>
    </section>
  </div>
</div>
</template>
