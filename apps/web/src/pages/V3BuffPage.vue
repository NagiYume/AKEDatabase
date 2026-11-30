<script setup>
import { onMounted } from 'vue'
import initV3BuffData from '../runtime/v3-buff-data.js'
import initModuleOverview from '../runtime/module-overview.js'
import initV3Buff from '../runtime/v3-buff.js'

onMounted(() => {
  initV3BuffData()
  initModuleOverview()
  initV3Buff()
})
</script>

<template>
<div class="ake-ui-directory" id="buffv3Module" data-ake-module="buff">
    <aside class="ake-ui-directory__sidebar" aria-label="Buff 目录" data-i18n-aria-label="modules.buff.v3.list.sidebarAria">
        <header class="ake-ui-directory__sidebar-header">
            <h1 data-i18n="modules.buff.title">Buff</h1>
            <div class="ake-ui-directory__meta" id="buffv3ListMeta" aria-live="polite" data-i18n="modules.buff.v3.common.loading">正在读取数据</div>
        </header>

        <label class="ake-ui-directory__search" for="buffv3SearchInput">
            <span class="ake-ui-directory__search-icon" aria-hidden="true"></span>
            <input
                id="buffv3SearchInput"
                type="search"
                autocomplete="off"
                spellcheck="false"
                placeholder="Buff ID 或归属对象"
                aria-label="搜索 Buff ID 或归属对象"
                data-i18n-placeholder="modules.buff.v3.list.searchPlaceholder"
                data-i18n-aria-label="modules.buff.v3.list.searchAria"
            >
        </label>

        <nav
            class="ake-ui-tree"
            id="buffv3Directory"
            aria-label="Buff 归属目录"
            data-i18n-aria-label="modules.buff.v3.list.directoryAria"
        ></nav>
    </aside>

    <main class="ake-ui-directory__content" id="buffv3Detail" tabindex="-1">
        <div class="ake-ui-state" data-state="loading" data-layout="page" role="status">
            <div>
                <h2 data-i18n="modules.buff.title">Buff</h2>
                <p data-i18n="modules.buff.v3.common.loading">正在读取数据</p>
            </div>
        </div>
    </main>

    <button
        class="ake-ui-directory__mobile-button"
        id="buffv3MobileListButton"
        type="button"
        aria-controls="buffv3MobileOverlay"
        aria-expanded="false"
        data-i18n="modules.buff.v3.buttons.openList"
    >Buff 目录</button>

    <div class="ake-ui-directory__mobile-overlay" id="buffv3MobileOverlay" aria-hidden="true">
        <section
            class="ake-ui-directory__mobile-panel"
            id="buffv3MobilePanel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="buffv3MobileTitle"
        >
            <header class="ake-ui-directory__mobile-header">
                <strong id="buffv3MobileTitle" data-i18n="modules.buff.v3.buttons.selectBuff">选择 Buff</strong>
                <button
                    class="ake-ui-icon-button"
                    id="buffv3MobileClose"
                    type="button"
                    aria-label="关闭 Buff 目录"
                    title="关闭"
                    data-i18n-aria-label="modules.buff.v3.buttons.close"
                    data-i18n-title="modules.buff.v3.buttons.close"
                >×</button>
            </header>
            <label class="ake-ui-directory__search ake-ui-directory__search--mobile" for="buffv3MobileSearchInput">
                <span class="ake-ui-directory__search-icon" aria-hidden="true"></span>
                <input
                    id="buffv3MobileSearchInput"
                    type="search"
                    autocomplete="off"
                    spellcheck="false"
                    placeholder="Buff ID 或归属对象"
                    aria-label="搜索 Buff ID 或归属对象"
                    data-i18n-placeholder="modules.buff.v3.list.searchPlaceholder"
                    data-i18n-aria-label="modules.buff.v3.list.searchAria"
                >
            </label>
            <nav
                class="ake-ui-tree ake-ui-directory__mobile-list"
                id="buffv3MobileDirectory"
                aria-label="移动端 Buff 归属目录"
                data-i18n-aria-label="modules.buff.v3.list.mobileDirectoryAria"
            ></nav>
        </section>
    </div>
</div>
</template>
