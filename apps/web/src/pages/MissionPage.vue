<script setup>
import { onMounted, onBeforeUnmount } from 'vue'
import AkeIcon from '../AkeIcon.vue'
import DirectoryDrawer from '../DirectoryDrawer.vue'
import initAkeVoicePlayer from '../runtime/ake-voice-player.js'
import initMission from '../runtime/mission.js'

const t = window.akeI18n.scope('modules.missionStory')
let dispose
onMounted(() => {
  initAkeVoicePlayer()
  dispose = initMission()
})
onBeforeUnmount(() => dispose?.())
</script>

<template>
  <div class="ake-ui-directory" id="missionModule" data-ake-module="mission">
    <DirectoryDrawer title-key="modules.mission.title" id="missionSidebar" :aria-label="t('catalog')">
      <header class="ake-ui-directory__sidebar-header">
        <button class="ake-ui-icon-button" id="missionHomeButton" type="button" :title="t('catalog')" :aria-label="t('catalog')"><AkeIcon name="home" /></button>
        <label class="ake-ui-directory__search">
          <span class="ake-ui-directory__search-icon" aria-hidden="true"></span>
          <input id="missionSearchInput" type="search" autocomplete="off" :placeholder="t('search')" :aria-label="t('search')">
        </label>
      </header>
      <div class="mission-modes" role="group" :aria-label="t('read')">
        <button type="button" data-mission-mode="story" aria-pressed="true">{{ t('story') }}</button>
        <button type="button" data-mission-mode="all" aria-pressed="false">{{ t('all') }}</button>
      </div>
      <div class="ake-ui-filter" id="missionFilterBar">
        <div class="ake-ui-filter__group">
          <label class="ake-ui-filter__label" for="missionTypeFilter">{{ t('type') }}</label>
          <div class="ake-ui-filter__options">
            <select class="ake-ui-control ake-ui-control--select" id="missionTypeFilter" :aria-label="t('type')"></select>
          </div>
        </div>
        <div class="ake-ui-filter__group">
          <label class="ake-ui-filter__label" for="missionChapterFilter">{{ t('chapter') }}</label>
          <div class="ake-ui-filter__options">
            <select class="ake-ui-control ake-ui-control--select" id="missionChapterFilter" :aria-label="t('chapter')"></select>
          </div>
        </div>
        <div class="ake-ui-filter__group">
          <label class="ake-ui-toggle"><input id="missionHiddenToggle" type="checkbox"> {{ t('internal') }}</label>
        </div>
        <div class="ake-ui-filter__group">
          <label class="ake-ui-toggle"><input id="missionTechnicalToggle" type="checkbox"> {{ t('technicalIds') }}</label>
        </div>
      </div>
      <div class="ake-ui-directory__meta" id="missionListSummary" aria-live="polite">{{ t('loading') }}</div>
      <div class="ake-ui-directory__list" id="missionList"></div>
    </DirectoryDrawer>
    <main class="ake-ui-directory__content" id="missionDetail">
      <div class="ake-ui-state" data-state="loading" data-layout="page">{{ t('loading') }}</div>
    </main>
  </div>
</template>
