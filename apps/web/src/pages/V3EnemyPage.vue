<script setup>
import { onMounted } from 'vue'
import initModuleOverview from '../runtime/module-overview.js'
import initAkeStats from '../runtime/ake-stats.js'
import initAkeAdvancedLinks from '../runtime/ake-advanced-links.js'
import initV2Enemy from '../runtime/v2-enemy.js'

onMounted(() => {
  initModuleOverview()
  initAkeStats()
  initAkeAdvancedLinks()
  initV2Enemy()
})
</script>

<template>
<div class="ake-ui-directory" data-ake-v3-module="enemy" data-ake-module="enemy">
  <aside class="ake-ui-directory__sidebar">
    <label class="ake-ui-directory__search">
      <input id="v2enemySearchInput" class="ake-ui-input" data-i18n-placeholder="modules.enemy.search">
    </label>
    <div id="v2enemyList" class="ake-ui-directory__list">
    </div>
  </aside>
  <main id="v2enemyDetail" class="ake-ui-directory__content">
    <div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.enemy.loading">modules.enemy.loading</div>
  </main>
  <button class="ake-ui-directory__mobile-button" id="v2enemyMobileListBtn" type="button" data-i18n="common.list">common.list</button>
  <div id="v2enemyMobileListOverlay" class="ake-ui-directory__mobile-overlay" aria-hidden="true">
    <section class="ake-ui-directory__mobile-panel">
      <header class="ake-ui-directory__mobile-header" data-i18n="modules.enemy.select">modules.enemy.select</header>
      <div class="ake-ui-directory__mobile-list" id="v2enemyMobileListContent">
      </div>
    </section>
  </div>
</div>
</template>
