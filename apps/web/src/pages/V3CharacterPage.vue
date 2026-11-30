<script setup>
import { onMounted } from 'vue'
import initModuleOverview from '../runtime/module-overview.js'
import initAkeVoicePlayer from '../runtime/ake-voice-player.js'
import initAkeModelViewer from '../runtime/ake-model-viewer.js'
import initAkeCharacterModelViewer from '../runtime/ake-character-model-viewer.js'
import initAkeAdvancedLinks from '../runtime/ake-advanced-links.js'
import initV2Character from '../runtime/v2-character.js'

onMounted(() => {
  initModuleOverview()
  initAkeVoicePlayer()
  initAkeModelViewer()
  initAkeCharacterModelViewer()
  initAkeAdvancedLinks()
  initV2Character()
})
</script>

<template>
<div class="ake-ui-directory" data-ake-v3-module="character" data-ake-module="character">
  <aside class="ake-ui-directory__sidebar">
    <label class="ake-ui-directory__search">
      <input type="text" id="v2charSearchInput" data-i18n-placeholder="modules.character.search" class="ake-ui-input">
    </label>
    <div class="ake-ui-filter" id="v2charFilterBar">
      <div class="ake-ui-filter__group">
        <span class="ake-ui-filter__label" data-i18n="common.rarity">common.rarity</span>
        <div class="ake-ui-filter__options" id="v2charRarityFilter">
        </div>
      </div>
      <div class="ake-ui-filter__group">
        <span class="ake-ui-filter__label" data-i18n="modules.character.element">modules.character.element</span>
        <div class="ake-ui-filter__options" id="v2charTypeFilter">
        </div>
      </div>
      <div class="ake-ui-filter__group">
        <span class="ake-ui-filter__label" data-i18n="modules.character.profession">modules.character.profession</span>
        <div class="ake-ui-filter__options" id="v2charProfessionFilter">
        </div>
      </div>
      <div class="ake-ui-filter__group">
        <span class="ake-ui-filter__label" data-i18n="modules.character.weapon">modules.character.weapon</span>
        <div class="ake-ui-filter__options" id="v2charWeaponFilter">
        </div>
      </div>
      <div class="ake-ui-filter__group">
        <span class="ake-ui-filter__label" data-i18n="modules.character.logisticsSkills">modules.character.logisticsSkills</span>
        <div class="ake-ui-filter__options" id="v2charLogisticsRoomFilter">
        </div>
      </div>
    </div>
    <div class="ake-ui-directory__list" id="v2characterList">
    </div>
  </aside>
  <main class="ake-ui-directory__content" id="v2characterDetail">
    <div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.character.loading">modules.character.loading</div>
  </main>
  <button class="ake-ui-directory__mobile-button" id="v2charMobileListBtn" type="button" data-i18n="common.list">common.list</button>
  <div id="v2charMobileListOverlay" class="ake-ui-directory__mobile-overlay" aria-hidden="true">
    <section class="ake-ui-directory__mobile-panel">
      <header class="ake-ui-directory__mobile-header" data-i18n="modules.character.select">modules.character.select</header>
      <div class="ake-ui-directory__mobile-list" id="v2charMobileListContent">
      </div>
    </section>
  </div>
</div>
</template>
