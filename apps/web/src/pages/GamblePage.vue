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

<template>
<div class="ake-ui-directory" data-ake-module="gamble">
    <aside class="ake-ui-directory__sidebar">
        <div class="ake-ui-directory__list" id="gambleList" data-catalog-list></div>
    </aside>
    <main class="ake-ui-directory__content" id="gambleDetail" data-catalog-detail>
        <div class="ake-ui-state" data-state="loading" data-i18n="modules.catalog.loading"></div>
    </main>
    <button class="ake-ui-directory__mobile-button" type="button" data-catalog-open data-i18n="common.list"></button>
    <div class="ake-ui-directory__mobile-overlay" data-catalog-overlay aria-hidden="true">
        <section class="ake-ui-directory__mobile-panel" role="dialog" aria-modal="true" data-i18n-aria-label="modules.gamble.title">
            <header class="ake-ui-directory__mobile-header">
                <strong data-i18n="modules.gamble.title"></strong>
                <button class="ake-ui-icon-button" type="button" data-catalog-close data-i18n-aria-label="modules.catalog.close" aria-label="关闭目录">&times;</button>
            </header>
            <div class="ake-ui-directory__mobile-list" data-catalog-mobile-list></div>
        </section>
    </div>
</div>
</template>
