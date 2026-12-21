<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
import AkeIcon from '../AkeIcon.vue'
import { onMounted } from 'vue'
import initAsset from '../runtime/asset.js'

onMounted(() => {
  initAsset()
})
</script>

<template>
<div class="ake-ui-directory" id="akeAssetModule" data-ake-module="asset">
    <DirectoryDrawer title-key="modules.asset.directory.title" button-key="modules.asset.mobile.open" id="akeAssetSidebar" data-i18n-aria-label="modules.asset.directory.title" aria-label="资产目录">
        <header class="ake-ui-directory__sidebar-header">
            <div class="asset-sidebar-heading">
                <h1 data-i18n="modules.asset.title">资产</h1>
                <div class="asset-directory-actions">
                    <button class="ake-ui-icon-button asset-directory-home" id="akeAssetHome" type="button" data-i18n-aria-label="modules.asset.root" data-i18n-title="modules.asset.root" aria-label="根目录" title="根目录">
                        <AkeIcon name="home" />
                    </button>
                    <button class="ake-ui-icon-button asset-directory-up" id="akeAssetUp" type="button" data-i18n-aria-label="modules.asset.parent" data-i18n-title="modules.asset.parent" aria-label="返回上级" title="返回上级">
                        <AkeIcon name="chevron-left" />
                    </button>
                </div>
            </div>
        </header>
        <label class="ake-ui-directory__search asset-directory-search" for="akeAssetSearch">
            <span class="ake-ui-directory__search-icon" aria-hidden="true"></span>
            <input id="akeAssetSearch" type="search" autocomplete="off" spellcheck="false" data-i18n-placeholder="modules.asset.search" data-i18n-aria-label="modules.asset.search" placeholder="搜索文件名或完整路径" aria-label="搜索文件名或完整路径">
        </label>
        <details class="asset-advanced-search">
            <summary data-i18n="modules.asset.advanced.title">高级检索</summary>
            <div id="akeAssetAdvancedSearch" class="asset-advanced-search__fields">
                <div>
                    <span id="akeAssetNameLabel" data-i18n="modules.asset.advanced.name">文件名包含</span>
                    <p id="akeAssetNameHint" data-i18n="modules.asset.advanced.nameHint">文件名必须包含每一项。</p>
                    <div id="akeAssetNameTerms" class="ake-ui-scroll-y">
                        <div class="asset-advanced-search__term">
                            <input class="ake-ui-control" type="search" autocomplete="off" spellcheck="false"
                                aria-labelledby="akeAssetNameLabel" aria-describedby="akeAssetNameHint">
                        </div>
                    </div>
                    <button class="ake-ui-button ake-ui-button--secondary" id="akeAssetAddNameTerm" type="button"
                        data-i18n="modules.asset.advanced.addName">添加文件名条件</button>
                </div>
                <label for="akeAssetPathFilter">
                    <span data-i18n="modules.asset.advanced.path">文件路径包含</span>
                    <input class="ake-ui-control" id="akeAssetPathFilter" type="search" autocomplete="off" spellcheck="false">
                </label>
                <label for="akeAssetTypeFilter">
                    <span data-i18n="modules.asset.advanced.type">文件类型</span>
                    <select class="ake-ui-control" id="akeAssetTypeFilter">
                        <option value="*" data-i18n="modules.asset.advanced.allTypes">全部类型</option>
                    </select>
                </label>
            </div>
        </details>
        <div class="asset-sidebar-controls">
            <button class="ake-ui-filter__button" id="akeAssetNewOnly" type="button" data-i18n="modules.asset.filters.newOnly" aria-pressed="false">仅看新增</button>
            <span class="ake-ui-popover-anchor asset-index-info">
                <button class="ake-ui-button ake-ui-button--secondary ake-ui-popover__trigger asset-index-info__trigger" type="button" data-ake-popover-trigger data-ake-popover-pin aria-expanded="false" aria-describedby="akeAssetSidebarMeta">
                    <svg class="ake-ui-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></svg>
                    <span data-i18n="modules.asset.indexInfo">索引信息</span>
                </button>
                <span class="ake-ui-popover ake-ui-popover__panel asset-index-info__panel" id="akeAssetSidebarMeta" data-placement="bottom" data-ake-popover-pinnable role="tooltip" aria-live="polite" data-i18n="modules.asset.loading.index">正在读取统一索引</span>
            </span>
        </div>
        <nav class="ake-ui-tree asset-directory-tree" id="akeAssetDirectory" data-i18n-aria-label="modules.asset.directory.title" aria-label="资产目录"></nav>
    </DirectoryDrawer>
    <main class="ake-ui-directory__content" id="akeAssetContent" tabindex="-1">
        <div class="ake-ui-state" data-state="loading" data-layout="page" role="status">
            <div><h2 data-i18n="modules.asset.title">资产</h2><p data-i18n="modules.asset.loading.index">正在读取统一索引</p></div>
        </div>
    </main>
    <dialog id="akeAssetBulkDownload" class="asset-bulk-download" aria-labelledby="akeAssetBulkTitle">
        <header class="ake-ui-section__header">
            <h2 class="ake-ui-section__title" id="akeAssetBulkTitle" data-bulk-title>批量下载</h2>
        </header>
        <p data-bulk-scope></p>
        <p data-bulk-recursive data-i18n="modules.asset.bulk.recursive" hidden>包含当前目录及所有层级子文件夹中的文件。</p>
        <p data-bulk-estimate aria-live="polite"></p>
        <p data-bulk-warning></p>
        <div data-bulk-limit-help hidden>
            <p data-i18n="modules.asset.bulk.limitHelp">如有大批量资产下载请求，请通过以下方式向管理员提交数据合作请求</p>
            <p data-i18n="modules.asset.bulk.contactGroup">QQ群：1091817282</p>
            <p><span data-i18n="modules.asset.bulk.contactEmail">邮箱：</span><a href="mailto:contact@akedata.wiki">contact@akedata.wiki</a></p>
        </div>
        <progress data-bulk-progress aria-describedby="akeAssetBulkStatus" hidden></progress>
        <p id="akeAssetBulkStatus" data-bulk-status role="status"></p>
        <div class="ake-ui-card__actions">
            <button class="ake-ui-button ake-ui-button--secondary" type="button" data-bulk-cancel
                data-i18n="modules.asset.bulk.cancel" autofocus>取消</button>
            <button class="ake-ui-button ake-ui-button--primary" type="button" data-bulk-confirm
                data-i18n="modules.asset.bulk.confirm">下载 ZIP</button>
        </div>
    </dialog>
    <dialog id="akeAssetPreview" class="asset-preview" aria-labelledby="akeAssetPreviewTitle">
        <div class="asset-preview__layout">
            <header class="ake-ui-section__header asset-preview__header">
                <h2 class="ake-ui-section__title" id="akeAssetPreviewTitle"></h2>
                <form method="dialog">
                    <button class="ake-ui-icon-button" type="submit" data-variant="quiet"
                        data-i18n-aria-label="modules.asset.preview.close" aria-label="关闭预览" autofocus>
                        <AkeIcon name="close" />
                    </button>
                </form>
            </header>
            <div class="asset-preview__body">
                <p class="asset-preview__path" id="akeAssetPreviewPath"></p>
                <p class="asset-preview__meta" id="akeAssetPreviewMeta"></p>
                <div class="asset-preview__content" id="akeAssetPreviewContent"></div>
            </div>
            <footer class="ake-ui-card__actions asset-preview__actions" id="akeAssetPreviewActions"></footer>
        </div>
    </dialog>
</div>
</template>
