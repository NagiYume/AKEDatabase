<script setup>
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
    <aside class="ake-ui-directory__sidebar">
        <label class="ake-ui-directory__search">
            <input class="ake-ui-input" type="search" data-catalog-search data-i18n-placeholder="modules.catalog.search" data-i18n-aria-label="modules.catalog.search">
        </label>
        <div class="ake-ui-directory__list" id="innList" data-catalog-list></div>
    </aside>
    <main class="ake-ui-directory__content" id="innDetail" data-catalog-detail>
        <div class="ake-ui-state" data-state="loading" data-i18n="modules.catalog.loading"></div>
    </main>
    <button class="ake-ui-directory__mobile-button" type="button" data-catalog-open data-i18n="common.list"></button>
    <div class="ake-ui-directory__mobile-overlay" data-catalog-overlay aria-hidden="true">
        <section class="ake-ui-directory__mobile-panel" role="dialog" aria-modal="true" data-i18n-aria-label="modules.inn.title">
            <header class="ake-ui-directory__mobile-header"><span data-i18n="modules.inn.title"></span><button class="ake-ui-button" type="button" data-catalog-close data-i18n="modules.catalog.close"></button></header>
            <div class="ake-ui-directory__mobile-list" data-catalog-mobile-list></div>
        </section>
    </div>
</div>
</template>
