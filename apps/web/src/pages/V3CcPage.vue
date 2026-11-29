<script setup>
import { onMounted } from 'vue'
import initModuleOverview from '../runtime/module-overview.js'
import initAkeStats from '../runtime/ake-stats.js'
import initAkeCombatData from '../runtime/ake-combat-data.js'
import initAkeEnemyRenderer from '../runtime/ake-enemy-renderer.js'
import initV2Cc from '../runtime/v2-cc.js'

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
  <aside class="ake-ui-directory__sidebar">
    <label class="ake-ui-directory__search">
      <input id="v2ccSearchInput" class="ake-ui-input" data-i18n-placeholder="modules.cc.search">
    </label>
    <div id="v2ccList" class="ake-ui-directory__list">
    </div>
  </aside>
  <main id="v2ccDetail" class="ake-ui-directory__content">
    <div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.cc.loading">modules.cc.loading</div>
  </main>
  <button class="ake-ui-directory__mobile-button" id="v2ccMobileListBtn" type="button" data-i18n="common.list">common.list</button>
  <div id="v2ccMobileListOverlay" class="ake-ui-directory__mobile-overlay" aria-hidden="true">
    <section class="ake-ui-directory__mobile-panel">
      <header class="ake-ui-directory__mobile-header" data-i18n="modules.cc.select">modules.cc.select</header>
      <div class="ake-ui-directory__mobile-list" id="v2ccMobileListContent">
      </div>
    </section>
  </div>
</div>
</template>
