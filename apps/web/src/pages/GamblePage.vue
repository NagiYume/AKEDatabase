<script>
import { onMounted } from 'vue'
import initAkeCatalog from '../runtime/ake-catalog.js'
import initLifeCatalog from '../runtime/life-catalog.js'
export { default as createController } from '../runtime/gamble.js'
export const cacheController = true
export default {name: 'GamblePage', setup() {
  onMounted(() => {
    initAkeCatalog()
    initLifeCatalog()

  })
}}
</script>

<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
</script>

<template>
<div class="ake-ui-directory" data-ake-module="gamble">
    <DirectoryDrawer title-key="modules.gamble.title">
        <div class="ake-ui-directory__list" id="gambleList" data-catalog-list></div>
    </DirectoryDrawer>
    <main class="ake-ui-directory__content" id="gambleDetail" data-catalog-detail>
        <div class="ake-ui-state" data-state="loading" data-i18n="modules.catalog.loading"></div>
    </main>
</div>
</template>
