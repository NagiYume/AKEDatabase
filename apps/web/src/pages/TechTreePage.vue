<script setup>
import AkeIcon from '../AkeIcon.vue'
import { onMounted } from 'vue'
import initAkeCatalog from '../runtime/ake-catalog.js'
import initTechTreeView from '../runtime/tech-tree-view.js'
import initTechTree from '../runtime/tech-tree.js'

onMounted(() => {
  initAkeCatalog()
  initTechTreeView()
  initTechTree()
})
</script>

<template>
<div class="ake-ui-directory ake-ui-tech-tree" data-ake-module="tech_tree">
    <header class="ake-ui-section__header">
        <h2 class="ake-ui-section__title" data-catalog-title></h2>
    </header>
    <div class="ake-ui-toolbar ake-ui-tech-tree__toolbar">
        <div class="ake-ui-tech-tree__plan" role="group" data-i18n-aria-label="modules.catalog.plan">
            <select class="ake-ui-control ake-ui-control--select" data-tech-plan data-i18n-aria-label="modules.catalog.plan" disabled></select>
            <a class="ake-ui-button ake-ui-button--secondary" data-ake-local-select data-tech-action="plan"
                data-i18n="modules.tech_tree.planDetails" aria-controls="tech_treeDrawer" aria-expanded="false" aria-disabled="true"></a>
        </div>
        <form class="ake-ui-tech-tree__search" data-tech-search-form role="search">
            <input class="ake-ui-control" type="search" autocomplete="off" spellcheck="false" data-tech-search
                data-i18n-placeholder="modules.tech_tree.search" data-i18n-aria-label="modules.tech_tree.search" disabled>
            <button class="ake-ui-button ake-ui-button--secondary" type="submit" data-tech-locate data-i18n="modules.tech_tree.locate" disabled></button>
        </form>
        <div class="ake-ui-tech-tree__controls" role="group" data-i18n-aria-label="modules.tech_tree.viewControls">
            <button class="ake-ui-button ake-ui-button--icon" type="button" data-tech-action="out" data-i18n-aria-label="modules.tech_tree.zoomOut"
                data-i18n-title="modules.tech_tree.zoomOut" disabled></button>
            <output data-tech-zoom>–</output>
            <button class="ake-ui-button ake-ui-button--icon" type="button" data-tech-action="in" data-i18n-aria-label="modules.tech_tree.zoomIn"
                data-i18n-title="modules.tech_tree.zoomIn" disabled></button>
            <button class="ake-ui-button ake-ui-button--secondary" type="button" data-tech-action="fit" data-i18n="modules.tech_tree.fit" disabled></button>
        </div>
    </div>
    <div class="ake-ui-tech-tree__meta">
        <p class="ake-ui-tech-tree__status" data-tech-status role="status" aria-live="polite" aria-atomic="true"></p>
        <span class="ake-ui-popover-anchor">
            <button class="ake-ui-button ake-ui-button--secondary ake-ui-popover__trigger" type="button" data-ake-popover-trigger
                data-ake-popover-pin aria-expanded="false" aria-describedby="tech_treeHelp" data-i18n="modules.tech_tree.controlsHelp"></button>
            <span class="ake-ui-popover ake-ui-popover__panel ake-ui-tech-tree__help" id="tech_treeHelp" role="tooltip"
                data-placement="bottom" data-ake-popover-pinnable data-i18n="modules.tech_tree.help"></span>
        </span>
    </div>
    <div class="ake-ui-tech-tree__workspace">
        <div class="ake-ui-tech-tree__viewport" id="tech_treeList" tabindex="0" data-tech-viewport data-i18n-aria-label="modules.tech_tree.graph">
            <svg class="ake-ui-tech-tree__svg" data-tech-svg role="group" data-i18n-aria-label="modules.tech_tree.graph"></svg>
        </div>
        <aside class="ake-ui-tech-tree__drawer" id="tech_treeDrawer" data-tech-drawer hidden aria-labelledby="tech_treeDrawerTitle">
            <header class="ake-ui-tech-tree__drawer-header">
                <h3 id="tech_treeDrawerTitle" data-i18n="modules.tech_tree.details"></h3>
                <button class="ake-ui-icon-button" type="button" data-variant="quiet" data-tech-action="close"
                    data-i18n-aria-label="modules.catalog.close" data-i18n-title="modules.catalog.close">
                    <AkeIcon name="close" />
                </button>
            </header>
            <main id="tech_treeDetail" data-catalog-detail></main>
        </aside>
    </div>
</div>
</template>
