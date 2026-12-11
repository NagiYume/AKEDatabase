<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
import AkeDetails from '../AkeDetails.vue'
import { onMounted, onUnmounted, ref } from 'vue'
import initModuleOverview from '../runtime/module-overview.js'
import initResearch from '../runtime/research.js'

const root = ref(null)
let disposeResearch
onMounted(() => {
  initModuleOverview(root.value)
  disposeResearch = initResearch(root.value)
})
onUnmounted(() => disposeResearch?.())
</script>

<template>
<div ref="root" class="ake-ui-directory" data-ake-module="research">
    <DirectoryDrawer title-key="modules.research.select" data-i18n-aria-label="modules.research.select">
        <div class="ake-ui-directory__search ake-module-search-row">
            <button id="researchHome" class="ake-ui-icon-button ake-module-home" type="button"
                data-i18n-aria-label="nav.home" data-i18n-title="nav.home"><span class="ake-module-home__icon" aria-hidden="true">⌂</span></button>
            <input id="researchSearchInput" type="search" autocomplete="off" spellcheck="false"
                data-i18n-placeholder="modules.research.search" data-i18n-aria-label="modules.research.search">
        </div>
        <nav id="researchList" class="ake-ui-directory__list" data-i18n-aria-label="modules.research.select"></nav>
    </DirectoryDrawer>
    <div class="research-reading-layout">
        <AkeDetails id="researchToc" class="ake-ui-toc" title="Contents" title-key="modules.research.toc.title" hidden>
            <h2 class="ake-ui-toc__title" data-i18n="modules.research.toc.title">Contents</h2>
            <nav class="ake-ui-toc__nav" aria-label="Contents" data-i18n-aria-label="modules.research.toc.title"></nav>
        </AkeDetails>
        <main class="ake-ui-directory__content" id="researchDetail" tabindex="-1">
            <div class="ake-ui-state" data-state="loading" data-layout="page" role="status" data-i18n="modules.research.loading">Loading research documents…</div>
        </main>
    </div>
</div>
</template>
