<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
import { onMounted } from 'vue'
import initRegion from '../runtime/region.js'

onMounted(() => {
  initRegion()
})
</script>

<template>
<div class="ake-ui-directory" data-ake-module="region">
    <DirectoryDrawer title-key="modules.region.select">
        <label class="ake-ui-directory__search"><input id="regionSearchInput" class="ake-ui-input" data-i18n-placeholder="modules.region.search"></label>
        <div class="ake-ui-directory__list" id="regionList"></div>
    </DirectoryDrawer>
    <main class="ake-ui-directory__content" id="regionDetail">
        <div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.region.loading">modules.region.loading</div>
    </main>
</div>
</template>
