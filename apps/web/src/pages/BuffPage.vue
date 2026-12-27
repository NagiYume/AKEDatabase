<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
import { h, onMounted, render } from 'vue'
import CombactScale from '../CombactScale.vue'
import initV3BuffData from '../runtime/buff-data.js'
import initV3SkillData from '../runtime/skill-data.js'
import initModuleOverview from '../runtime/module-overview.js'
import initV3Buff from '../runtime/buff.js'

function mountScale(host, scale) {
  render(h('div', { class: 'combact combact-guide' }, h(CombactScale, { scale })), host)
  return () => render(null, host)
}

onMounted(() => {
  if (!window.AKEV3SkillData) initV3SkillData()
  initV3BuffData()
  initModuleOverview()
  initV3Buff(mountScale)
})
</script>

<template>
<div class="ake-ui-directory" id="buffv3Module" data-ake-module="buff">
    <DirectoryDrawer title-key="modules.buff.v3.buttons.selectBuff" aria-label="Buff 目录" data-i18n-aria-label="modules.buff.v3.list.sidebarAria">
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
    </DirectoryDrawer>

    <main class="ake-ui-directory__content" id="buffv3Detail" tabindex="-1">
        <div class="ake-ui-state" data-state="loading" data-layout="page" role="status">
            <div>
                <h2 data-i18n="modules.buff.title">Buff</h2>
                <p data-i18n="modules.buff.v3.common.loading">正在读取数据</p>
            </div>
        </div>
    </main>

</div>
</template>
