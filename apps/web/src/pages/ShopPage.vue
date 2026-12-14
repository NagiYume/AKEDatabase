<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
import { onMounted } from 'vue'
import initModuleOverview from '../runtime/module-overview.js'
import initV3Shop from '../runtime/shop.js'

onMounted(() => {
  initModuleOverview()
  initV3Shop()
})
</script>

<template>
<div class="ake-ui-directory" id="akeShopModule" data-ake-module="shop">
    <DirectoryDrawer title-key="modules.shop.selectGroup">
        <label class="ake-ui-directory__search">
            <span class="ake-ui-directory__search-icon" aria-hidden="true"></span>
            <input id="akeShopSearch" class="ake-ui-input" type="search" data-i18n-placeholder="modules.shop.search"
                data-i18n-aria-label="modules.shop.search" placeholder="搜索商店或商品" aria-label="搜索商店或商品">
        </label>
        <nav class="ake-ui-directory__list" id="akeShopGroupList" data-i18n-aria-label="modules.shop.groupList" aria-label="商店组列表"></nav>
    </DirectoryDrawer>
    <main class="ake-ui-directory__content" id="akeShopContent">
        <div class="ake-ui-state" data-state="loading" data-layout="page"><b data-i18n="modules.shop.loading">正在读取商店数据</b></div>
    </main>
</div>
</template>
