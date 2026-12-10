<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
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
    <DirectoryDrawer title-key="modules.spaceship.title">
        <label class="ake-ui-directory__search">
            <input class="ake-ui-input" type="search" data-catalog-search data-i18n-placeholder="modules.catalog.search" data-i18n-aria-label="modules.catalog.search">
        </label>
        <div class="ake-ui-directory__list" id="spaceshipList" data-catalog-list></div>
    </DirectoryDrawer>
    <main class="ake-ui-directory__content" id="spaceshipDetail" data-catalog-detail>
        <div class="ake-ui-state" data-state="loading" data-i18n="modules.catalog.loading"></div>
    </main>
</div>
</template>
