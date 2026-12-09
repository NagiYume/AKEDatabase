<script>
export { default as createController } from '../runtime/businesscard.js'
export const cacheController = true
</script>

<template>
<div class="ake-ui-directory" data-ake-module="businesscard">
    <aside class="ake-ui-directory__sidebar">
        <label class="ake-ui-directory__search">
            <span class="ake-ui-directory__search-icon" aria-hidden="true"></span>
            <input class="ake-ui-input" type="search" data-catalog-search data-i18n-placeholder="modules.catalog.search" data-i18n-aria-label="modules.catalog.search">
        </label>
        <p class="ake-ui-section__meta businesscard-theme-count" data-catalog-count aria-live="polite"></p>
        <div class="ake-ui-directory__list" data-catalog-list></div>
    </aside>
    <main class="ake-ui-directory__content" data-catalog-detail>
        <div class="ake-ui-state" data-state="loading" data-i18n="modules.catalog.loading"></div>
    </main>
    <button class="ake-ui-directory__mobile-button" type="button" data-catalog-open data-i18n="common.list"></button>
    <div class="ake-ui-directory__mobile-overlay" data-catalog-overlay aria-hidden="true">
        <section class="ake-ui-directory__mobile-panel" role="dialog" aria-modal="true" data-i18n-aria-label="modules.businesscard.title" aria-label="名片预览">
            <header class="ake-ui-directory__mobile-header">
                <span data-i18n="modules.businesscard.title">名片预览</span>
                <button class="ake-ui-icon-button" type="button" data-catalog-close data-i18n-aria-label="modules.catalog.close" aria-label="关闭目录">&times;</button>
            </header>
            <div class="ake-ui-directory__mobile-list" data-catalog-mobile-list></div>
        </section>
    </div>
</div>
</template>
