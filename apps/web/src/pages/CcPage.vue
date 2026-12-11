<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
import { onMounted } from 'vue'
import initModuleOverview from '../runtime/module-overview.js'
import initAkeStats from '../runtime/ake-stats.js'
import initAkeCombatData from '../runtime/ake-combat-data.js'
import initAkeEnemyRenderer from '../runtime/ake-enemy-renderer.js'
import initV2Cc from '../runtime/cc.js'

onMounted(() => {
  initModuleOverview()
  initAkeStats()
  initAkeCombatData()
  initAkeEnemyRenderer()
  initV2Cc()
})
</script>

<template>
<div class="ake-ui-directory" data-ake-v3-module="cc" data-ake-module="cc">
  <DirectoryDrawer title-key="modules.cc.select">
    <label class="ake-ui-directory__search">
      <input id="v2ccSearchInput" class="ake-ui-input" type="search"
        data-i18n-placeholder="modules.cc.search" data-i18n-aria-label="modules.cc.search">
    </label>
    <div id="v2ccList" class="ake-ui-directory__list">
    </div>
  </DirectoryDrawer>
  <main id="v2ccDetail" class="ake-ui-directory__content">
    <div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.cc.loading">modules.cc.loading</div>
  </main>
</div>
</template>
