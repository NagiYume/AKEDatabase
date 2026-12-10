<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
import { onMounted } from 'vue'
import initModuleOverview from '../runtime/module-overview.js'
import initAkeVoicePlayer from '../runtime/ake-voice-player.js'
import initV3Archive from '../runtime/v3-archive.js'

onMounted(() => {
  initModuleOverview()
  initAkeVoicePlayer()
  initV3Archive()
})
</script>

<template>
<div class="ake-ui-directory" id="akeArchiveModule" data-ake-module="archive">
    <DirectoryDrawer title-key="modules.archive.directory.title" button-key="modules.archive.buttons.openDirectory" id="akeArchiveSidebar" data-i18n-aria-label="modules.archive.directory.title" aria-label="档案目录">

        <label class="ake-ui-directory__search" for="akeArchiveSearch">
            <span class="ake-ui-directory__search-icon" aria-hidden="true"></span>
            <input
                id="akeArchiveSearch"
                type="search"
                autocomplete="off"
                spellcheck="false"
                placeholder="搜索档案名称或正文"
                aria-label="搜索档案名称或正文"
                data-i18n-placeholder="modules.archive.search.placeholder"
                data-i18n-aria-label="modules.archive.search.label"
            >
        </label>

        <div class="ake-ui-filter" id="akeArchiveFilterBar">
            <div class="ake-ui-filter__group">
                <span class="ake-ui-filter__label">地区</span>
                <div class="ake-ui-filter__options" id="akeArchiveRegionFilter" aria-label="地区筛选"></div>
            </div>
            <div class="ake-ui-filter__group">
                <span class="ake-ui-filter__label">档案类型</span>
                <div class="ake-ui-filter__options" id="akeArchiveTypeFilter" aria-label="档案类型筛选"></div>
            </div>
        </div>

        <nav
            class="ake-ui-directory__list"
            id="akeArchiveDirectory"
            aria-label="档案目录"
            data-i18n-aria-label="modules.archive.directory.title"
        ></nav>
    </DirectoryDrawer>

    <main class="ake-ui-directory__content" id="akeArchiveContent" tabindex="-1">
        <div class="ake-ui-state" data-state="loading" data-layout="page" role="status">
            <div>
                <h2 data-i18n="modules.archive.title">档案库</h2>
                <p data-i18n="modules.archive.loading.archive">正在读取档案数据</p>
            </div>
        </div>
    </main>

</div>
</template>
