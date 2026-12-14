<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
import { onMounted, onUnmounted } from 'vue'
import initModuleOverview from '../runtime/module-overview.js'
import initActivity from '../runtime/activity.js'

let disposeActivity
onMounted(() => {
  initModuleOverview()
  disposeActivity = initActivity()
})
onUnmounted(() => disposeActivity?.())
</script>

<template>
<div class="ake-ui-directory" data-ake-v3-module="activity" data-ake-module="activity">
  <DirectoryDrawer title-key="modules.activity.select">
    <label class="ake-ui-directory__search">
      <input type="text" id="activitySearchInput" data-i18n-placeholder="modules.activity.search" class="ake-ui-input">
    </label>
    <div class="ake-ui-filter" id="activityFilterBar">
      <div class="ake-ui-filter__group">
        <span class="ake-ui-filter__label" data-i18n="common.type">common.type</span>
        <div class="ake-ui-filter__options" id="activityTypeFilter">
        </div>
      </div>
      <div class="ake-ui-filter__group">
        <span class="ake-ui-filter__label" data-i18n="common.status">common.status</span>
        <div class="ake-ui-filter__options" id="activityStatusFilter">
        </div>
      </div>
    </div>
    <div class="ake-ui-directory__list" id="activityList">
    </div>
  </DirectoryDrawer>
  <main class="ake-ui-directory__content" id="activityDetail">
    <div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.activity.loading">modules.activity.loading</div>
  </main>
</div>
</template>
