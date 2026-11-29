<script setup>
import { onMounted } from 'vue'
import initRegion from '../runtime/region.js'

onMounted(() => {
  initRegion()
})
</script>

<template>
<div class="ake-ui-directory" data-ake-module="region">
    <aside class="ake-ui-directory__sidebar">
        <label class="ake-ui-directory__search"><input id="regionSearchInput" class="ake-ui-input" data-i18n-placeholder="modules.region.search"></label>
        <div class="ake-ui-directory__list" id="regionList"></div>
    </aside>
    <main class="ake-ui-directory__content" id="regionDetail">
        <div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.region.loading">modules.region.loading</div>
    </main>
    <button class="ake-ui-directory__mobile-button" id="regionMobileListBtn" type="button" data-i18n="common.list">common.list</button>
    <div id="regionMobileListOverlay" class="ake-ui-directory__mobile-overlay" aria-hidden="true"><section class="ake-ui-directory__mobile-panel"><header class="ake-ui-directory__mobile-header" data-i18n="modules.region.select">modules.region.select</header><div class="ake-ui-directory__mobile-list" id="regionMobileListContent"></div></section></div>
</div>
</template>
