<script setup>
import { onMounted } from 'vue'
import initModuleOverview from '../runtime/module-overview.js'
import initActivity from '../runtime/activity.js'

onMounted(() => {
  initModuleOverview()
  initActivity()
})
</script>

<template>
<div class="ake-ui-directory" data-ake-v3-module="activity" data-ake-module="activity">
  <aside class="ake-ui-directory__sidebar">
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
  </aside>
  <main class="ake-ui-directory__content" id="activityDetail">
    <div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.activity.loading">modules.activity.loading</div>
  </main>
  <button class="ake-ui-directory__mobile-button" id="activityMobileListBtn" type="button" data-i18n="common.list">common.list</button>
  <div id="activityMobileListOverlay" class="ake-ui-directory__mobile-overlay" aria-hidden="true">
    <section class="ake-ui-directory__mobile-panel">
      <header class="ake-ui-directory__mobile-header" data-i18n="modules.activity.select">modules.activity.select</header>
      <div class="ake-ui-directory__mobile-list" id="activityMobileListContent">
      </div>
    </section>
  </div>
</div>
</template>
