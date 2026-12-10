<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
import { onMounted } from 'vue'
import initModuleOverview from '../runtime/module-overview.js'
import initAkeAdvancedLinks from '../runtime/ake-advanced-links.js'
import initV2Equip from '../runtime/v2-equip.js'

onMounted(() => {
  initModuleOverview()
  initAkeAdvancedLinks()
  initV2Equip()
})
</script>

<template>
<div class="ake-ui-directory" data-ake-v3-module="equip" data-ake-module="equip">
  <DirectoryDrawer title-key="modules.equip.select">
    <label class="ake-ui-directory__search">
      <input id="v2equipSearchInput" class="ake-ui-input" data-i18n-placeholder="modules.equip.search">
    </label>
    <div class="ake-ui-filter" id="v2equipFilterBar">
      <div class="ake-ui-filter__group">
        <span class="ake-ui-filter__label" data-i18n="modules.equip.termDimensions.0">第一词条</span>
        <div class="ake-ui-filter__options" id="v2equipAttributeFilter0">
        </div>
      </div>
      <div class="ake-ui-filter__group">
        <span class="ake-ui-filter__label" data-i18n="modules.equip.termDimensions.1">第二词条</span>
        <div class="ake-ui-filter__options" id="v2equipAttributeFilter1">
        </div>
      </div>
      <div class="ake-ui-filter__group">
        <span class="ake-ui-filter__label" data-i18n="modules.equip.termDimensions.2">第三词条</span>
        <div class="ake-ui-filter__options" id="v2equipAttributeFilter2">
        </div>
      </div>
    </div>
    <div id="v2equipList" class="ake-ui-directory__list">
    </div>
  </DirectoryDrawer>
  <main id="v2equipDetail" class="ake-ui-directory__content">
    <div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.equip.loading">modules.equip.loading</div>
  </main>
</div>
</template>
