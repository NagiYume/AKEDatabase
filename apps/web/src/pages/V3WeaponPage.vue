<script setup>
import { onMounted } from 'vue'
import initModuleOverview from '../runtime/module-overview.js'
import initAkeAdvancedLinks from '../runtime/ake-advanced-links.js'
import initV2Weapon from '../runtime/v2-weapon.js'

onMounted(() => {
  initModuleOverview()
  initAkeAdvancedLinks()
  initV2Weapon()
})
</script>

<template>
<div class="ake-ui-directory" data-ake-v3-module="weapon" data-ake-module="weapon">
  <aside class="ake-ui-directory__sidebar" id="v2wpnList">
    <label class="ake-ui-directory__search">
      <input id="v2wpnSearchInput" class="ake-ui-input" data-i18n-placeholder="modules.weapon.search">
    </label>
    <div class="ake-ui-filter">
      <div class="ake-ui-filter__group">
        <span class="ake-ui-filter__label" data-i18n="common.rarity">common.rarity</span>
        <div class="ake-ui-filter__options" id="v2wpnRarityFilter">
        </div>
      </div>
      <div class="ake-ui-filter__group">
        <span class="ake-ui-filter__label" data-i18n="common.type">common.type</span>
        <div class="ake-ui-filter__options" id="v2wpnTypeFilter">
        </div>
      </div>
      <div class="ake-ui-filter__group">
        <span class="ake-ui-filter__label" data-i18n="modules.weapon.tagDimensions.0">词条维度 1</span>
        <div class="ake-ui-filter__options" id="v2wpnTagFilter0">
        </div>
      </div>
      <div class="ake-ui-filter__group">
        <span class="ake-ui-filter__label" data-i18n="modules.weapon.tagDimensions.1">词条维度 2</span>
        <div class="ake-ui-filter__options" id="v2wpnTagFilter1">
        </div>
      </div>
      <div class="ake-ui-filter__group">
        <span class="ake-ui-filter__label" data-i18n="modules.weapon.tagDimensions.2">词条维度 3</span>
        <div class="ake-ui-filter__options" id="v2wpnTagFilter2">
        </div>
      </div>
    </div>
    <div class="ake-ui-directory__list" id="v2wpnListItems">
    </div>
  </aside>
  <main class="ake-ui-directory__content" id="v2wpnDetail">
    <div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.weapon.loading">modules.weapon.loading</div>
  </main>
  <button id="v2wpnMobileListBtn" class="ake-ui-directory__mobile-button" type="button" data-i18n="common.list">common.list</button>
  <div id="v2wpnMobileListOverlay" class="ake-ui-directory__mobile-overlay" aria-hidden="true">
    <section class="ake-ui-directory__mobile-panel">
      <header class="ake-ui-directory__mobile-header" data-i18n="modules.weapon.select">modules.weapon.select</header>
      <div id="v2wpnMobileListContent" class="ake-ui-directory__mobile-list">
      </div>
    </section>
  </div>
</div>
</template>
