<script>
export { default as createController } from '../runtime/businesscard.js'
export const cacheController = true
</script>

<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
</script>

<template>
<div class="ake-ui-directory" data-ake-module="businesscard">
    <DirectoryDrawer title-key="modules.businesscard.title">
        <label class="ake-ui-directory__search">
            <span class="ake-ui-directory__search-icon" aria-hidden="true"></span>
            <input class="ake-ui-input" type="search" data-catalog-search data-i18n-placeholder="modules.catalog.search" data-i18n-aria-label="modules.catalog.search">
        </label>
        <p class="ake-ui-section__meta businesscard-theme-count" data-catalog-count aria-live="polite"></p>
        <div class="ake-ui-directory__list" data-catalog-list></div>
    </DirectoryDrawer>
    <main class="ake-ui-directory__content" data-catalog-detail>
        <div class="ake-ui-state" data-state="loading" data-i18n="modules.catalog.loading"></div>
    </main>
</div>
</template>
