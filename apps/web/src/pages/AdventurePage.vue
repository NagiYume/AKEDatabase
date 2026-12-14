<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
import { onMounted } from 'vue'
import initAkeCatalog from '../runtime/ake-catalog.js'
import initAdventure from '../runtime/adventure.js'

onMounted(() => {
  initAkeCatalog()
  initAdventure()
})
</script>

<template>
<div class="ake-ui-directory" data-ake-module="adventure">
    <DirectoryDrawer title-key="modules.adventure.title">
        <div class="ake-ui-section__header"><h2 class="ake-ui-section__title" data-catalog-title></h2></div>
        <label class="ake-ui-directory__search">
            <input class="ake-ui-input" type="search" data-catalog-search data-i18n-placeholder="modules.catalog.search" data-i18n-aria-label="modules.catalog.search">
        </label>
        <label><span data-i18n="modules.catalog.groupFilter"></span><select class="ake-ui-control ake-ui-control--select" data-catalog-filter><option value="" data-i18n="modules.catalog.all"></option></select></label>
        <p class="ake-ui-section__description" data-catalog-count aria-live="polite"></p>
        <div class="ake-ui-directory__list" id="adventureList" data-catalog-list></div>
    </DirectoryDrawer>
    <main class="ake-ui-directory__content" id="adventureDetail" data-catalog-detail>
        <div class="ake-ui-state" data-state="loading" data-i18n="modules.catalog.loading"></div>
    </main>
</div>
</template>
