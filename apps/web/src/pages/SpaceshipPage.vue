<script setup>
import { onMounted } from 'vue'
import initAkeCatalog from '../runtime/ake-catalog.js'
import initSpaceshipSkills from '../runtime/spaceship-skills.js'
import initSpaceship from '../runtime/spaceship.js'

onMounted(() => {
  initAkeCatalog()
  initSpaceshipSkills()
  initSpaceship()
})
</script>

<template>
<div class="ake-ui-directory" data-ake-module="spaceship">
    <aside class="ake-ui-directory__sidebar">
        <label class="ake-ui-directory__search">
            <input class="ake-ui-input" type="search" data-catalog-search data-i18n-placeholder="modules.catalog.search" data-i18n-aria-label="modules.catalog.search">
        </label>
        <div class="ake-ui-directory__list" id="spaceshipList" data-catalog-list></div>
    </aside>
    <main class="ake-ui-directory__content" id="spaceshipDetail" data-catalog-detail>
        <div class="ake-ui-state" data-state="loading" data-i18n="modules.catalog.loading"></div>
    </main>
    <button class="ake-ui-directory__mobile-button" type="button" data-catalog-open data-i18n="common.list"></button>
    <div class="ake-ui-directory__mobile-overlay" data-catalog-overlay aria-hidden="true">
        <section class="ake-ui-directory__mobile-panel" role="dialog" aria-modal="true" data-i18n-aria-label="modules.spaceship.title">
            <header class="ake-ui-directory__mobile-header"><span data-i18n="modules.spaceship.title"></span><button class="ake-ui-button" type="button" data-catalog-close data-i18n="modules.catalog.close"></button></header>
            <div class="ake-ui-directory__mobile-list" data-catalog-mobile-list></div>
        </section>
    </div>
</div>
</template>
