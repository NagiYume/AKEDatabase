<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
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
  <DirectoryDrawer title-key="modules.achievement.select">
    <label class="ake-ui-directory__search">
      <input id="achievementSearchInput" class="ake-ui-input" data-i18n-placeholder="modules.achievement.search">
    </label>
    <div id="categoryList" class="ake-ui-directory__list">
    </div>
  </DirectoryDrawer>
  <main id="achievementDetail" class="ake-ui-directory__content">
    <div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.achievement.loading">modules.achievement.loading</div>
  </main>
</div>
</template>
