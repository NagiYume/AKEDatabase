<script setup>
import { onMounted } from 'vue'
import DirectoryDrawer from '../DirectoryDrawer.vue'
import initAkeCatalog from '../runtime/ake-catalog.js'
import initFactory from '../runtime/factory.js'

onMounted(() => {
  initAkeCatalog()
  initFactory()
})
</script>

<template>
<div class="ake-ui-directory" data-ake-module="factory">
    <DirectoryDrawer title-key="modules.factory.title">
        <label class="ake-ui-directory__search">
            <span class="ake-ui-directory__search-icon" aria-hidden="true"></span>
            <input class="ake-ui-input" type="search" data-catalog-search data-i18n-placeholder="modules.catalog.search" data-i18n-aria-label="modules.catalog.search">
        </label>
        <div class="ake-ui-directory__meta">
            <label class="factory-directory-filter">
                <span id="factoryGroupFilterLabel" data-i18n="modules.catalog.groupFilter"></span>
                <select class="ake-ui-control ake-ui-control--select" id="factoryGroupFilter" data-catalog-filter aria-labelledby="factoryGroupFilterLabel">
                    <option value="" data-i18n="modules.catalog.all"></option>
                </select>
            </label>
            <small class="factory-directory-count" data-catalog-count aria-live="polite"></small>
        </div>
        <div class="ake-ui-directory__list" id="factoryList" data-catalog-list></div>
    </DirectoryDrawer>
    <main class="ake-ui-directory__content" id="factoryDetail" data-catalog-detail>
        <div class="ake-ui-state" data-state="loading" data-i18n="modules.catalog.loading"></div>
    </main>
</div>
</template>
