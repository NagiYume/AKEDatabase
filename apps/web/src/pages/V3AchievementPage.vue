<script setup>
import { onMounted } from 'vue'
import initModuleOverview from '../runtime/module-overview.js'
import initAchievement from '../runtime/achievement.js'

onMounted(() => {
  initModuleOverview()
  initAchievement()
})
</script>

<template>
<div class="ake-ui-directory" data-ake-v3-module="achievement" data-ake-module="achievement">
  <aside class="ake-ui-directory__sidebar">
    <label class="ake-ui-directory__search">
      <input id="achievementSearchInput" class="ake-ui-input" data-i18n-placeholder="modules.achievement.search">
    </label>
    <div id="categoryList" class="ake-ui-directory__list">
    </div>
  </aside>
  <main id="achievementDetail" class="ake-ui-directory__content">
    <div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.achievement.loading">modules.achievement.loading</div>
  </main>
  <button id="achievementMobileListBtn" class="ake-ui-directory__mobile-button" type="button" data-i18n="common.list">common.list</button>
  <div id="achievementMobileListOverlay" class="ake-ui-directory__mobile-overlay" aria-hidden="true">
    <section class="ake-ui-directory__mobile-panel">
      <header class="ake-ui-directory__mobile-header" data-i18n="modules.achievement.select">modules.achievement.select</header>
      <div id="achievementMobileListContent" class="ake-ui-directory__mobile-list">
      </div>
    </section>
  </div>
</div>
</template>
