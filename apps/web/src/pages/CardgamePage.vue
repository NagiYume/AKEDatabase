<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
import AkeIcon from '../AkeIcon.vue'
import { onMounted } from 'vue'
import initAkeCatalog from '../runtime/ake-catalog.js'
import initCardgame from '../runtime/cardgame.js'

onMounted(() => {
  initAkeCatalog()
  initCardgame()
})
</script>

<template>
<div class="ake-ui-directory" data-ake-module="cardgame">
    <DirectoryDrawer title-key="modules.cardgame.title">
        <label class="ake-ui-directory__search">
            <AkeIcon name="search" />
            <input class="ake-ui-input" type="search" data-catalog-search data-i18n-placeholder="modules.catalog.search" data-i18n-aria-label="modules.catalog.search">
        </label>
        <p class="ake-ui-section__description cg-result-count" data-catalog-count role="status"></p>
        <div class="ake-ui-directory__list" id="cardgameList" data-catalog-list></div>
    </DirectoryDrawer>
    <main class="ake-ui-directory__content" id="cardgameDetail" data-catalog-detail>
        <div class="ake-ui-state" data-state="loading" data-i18n="modules.catalog.loading"></div>
    </main>
</div>
</template>
