<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
import { onMounted } from 'vue'
import initAkeCatalog from '../runtime/ake-catalog.js'
import initLifeCatalog from '../runtime/life-catalog.js'
import initInn from '../runtime/inn.js'

onMounted(() => {
  initAkeCatalog()
  initLifeCatalog()
  initInn()
})
</script>

<template>
<div class="ake-ui-directory" data-ake-module="inn">
    <DirectoryDrawer title-key="modules.inn.title">
        <label class="ake-ui-directory__search">
            <input class="ake-ui-input" type="search" data-catalog-search data-i18n-placeholder="modules.inn.search" data-i18n-aria-label="modules.inn.search">
        </label>
        <div class="ake-ui-directory__list" id="innList" data-catalog-list></div>
    </DirectoryDrawer>
    <main class="ake-ui-directory__content" id="innDetail" data-catalog-detail>
        <div class="ake-ui-state" data-state="loading" data-i18n="modules.catalog.loading"></div>
    </main>
</div>
</template>
