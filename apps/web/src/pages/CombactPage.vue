<script setup>
import { onBeforeUnmount, onMounted } from 'vue'
import DirectoryDrawer from '../DirectoryDrawer.vue'
import initCatalog from '../runtime/ake-catalog.js'
import initSkillData from '../runtime/skill-data.js'
import initBuffData from '../runtime/buff-data.js'
import mountCombact from '../runtime/combact.js'

let controller
onMounted(() => {
  initCatalog()
  if (!window.AKEV3SkillData) initSkillData()
  if (!window.AKEV3BuffData) initBuffData()
  controller = mountCombact()
})
onBeforeUnmount(() => controller?.destroy())
</script>

<template>
  <div class="ake-ui-directory" data-ake-module="combact">
    <DirectoryDrawer title-key="modules.combact.title">
      <header class="ake-ui-directory__sidebar-header">
        <h1 data-catalog-title></h1>
        <div class="ake-ui-directory__meta" data-catalog-count aria-live="polite"></div>
      </header>
      <label class="ake-ui-directory__search">
        <input class="ake-ui-input" type="search" data-catalog-search autocomplete="off"
          data-i18n-placeholder="modules.combact.search" data-i18n-aria-label="modules.combact.search">
      </label>
      <div class="ake-ui-directory__list" id="combactList" data-catalog-list></div>
    </DirectoryDrawer>
    <main class="ake-ui-directory__content" id="combactDetail" tabindex="-1" data-catalog-detail></main>
  </div>
</template>
