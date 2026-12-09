<script setup>
import { onMounted } from 'vue'
import initModuleOverview from '../runtime/module-overview.js'
import initResearch from '../runtime/research.js'

onMounted(() => {
  initModuleOverview()
  initResearch()
})
</script>

<template>
<div id="akeResearchModule" class="ake-ui-directory" data-ake-module="research">
    <aside class="ake-ui-directory__sidebar" data-i18n-aria-label="modules.research.select">
        <div class="ake-ui-directory__search ake-module-search-row">
            <button id="researchHome" class="ake-ui-icon-button ake-module-home" type="button"
                data-i18n-aria-label="nav.home" data-i18n-title="nav.home"><span class="ake-module-home__icon" aria-hidden="true">⌂</span></button>
            <input id="researchSearchInput" type="search" autocomplete="off" spellcheck="false"
                data-i18n-placeholder="modules.research.search" data-i18n-aria-label="modules.research.search">
        </div>
        <nav id="researchList" class="ake-ui-directory__list" data-i18n-aria-label="modules.research.select"></nav>
    </aside>
    <div class="research-reading-layout">
        <main class="ake-ui-directory__content" id="researchDetail" tabindex="-1">
            <div class="ake-ui-state" data-state="loading" data-layout="page" role="status" data-i18n="modules.research.loading">Loading research documents…</div>
        </main>
        <aside class="ake-ui-toc" id="researchToc" aria-labelledby="researchTocTitle" hidden>
            <h2 class="ake-ui-toc__title" id="researchTocTitle" data-i18n="modules.research.toc.title">Contents</h2>
            <nav class="ake-ui-toc__nav" aria-labelledby="researchTocTitle"></nav>
        </aside>
    </div>
    <button class="ake-ui-button ake-ui-button--secondary ake-ui-toc__toggle" id="researchTocToggle" type="button"
        aria-controls="researchToc" aria-expanded="false" data-i18n="modules.research.toc.title" hidden>Contents</button>
    <button class="ake-ui-directory__mobile-button" id="researchMobileListBtn" type="button"
        aria-controls="researchMobileListOverlay" aria-expanded="false" data-i18n="common.mobileList">Directory</button>
    <div id="researchMobileListOverlay" class="ake-ui-directory__mobile-overlay" aria-hidden="true">
        <section class="ake-ui-directory__mobile-panel" role="dialog" aria-modal="true" aria-labelledby="researchMobileTitle">
            <header class="ake-ui-directory__mobile-header">
                <strong id="researchMobileTitle" data-i18n="modules.research.select">Select document</strong>
                <button id="researchMobileListClose" class="ake-ui-icon-button" type="button"
                    data-i18n-aria-label="modules.research.closeDirectory">&times;</button>
            </header>
            <label class="ake-ui-directory__search ake-ui-directory__search--mobile" for="researchMobileSearch">
                <span class="ake-ui-directory__search-icon" aria-hidden="true"></span>
                <input id="researchMobileSearch" type="search" autocomplete="off" spellcheck="false"
                    data-i18n-placeholder="modules.research.search" data-i18n-aria-label="modules.research.search">
            </label>
            <nav class="ake-ui-directory__mobile-list" id="researchMobileListContent" aria-labelledby="researchMobileTitle"></nav>
        </section>
    </div>
    <div id="researchImagePreview" class="img-lightbox" role="dialog" aria-modal="true"
        aria-hidden="true" data-i18n-aria-label="modules.research.document.imagePreview">
        <button class="img-lightbox-close" type="button" data-i18n-aria-label="modules.research.document.closeImage">&times;</button>
        <img class="img-lightbox-img" alt="">
    </div>
</div>
</template>
