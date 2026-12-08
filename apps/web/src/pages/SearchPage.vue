<script setup>
import { onMounted } from 'vue'
import initLifeCatalog from '../runtime/life-catalog.js'
import initSearchIndex from '../runtime/search-index.js'
import initSearchData from '../runtime/search-data.js'
import initSearch from '../runtime/search.js'

onMounted(() => {
  initLifeCatalog()
  initSearchIndex()
  initSearchData()
  initSearch()
})
</script>

<template>
<section class="ake-ui-detail ake-search" id="searchModule" data-i18n-aria-label="modules.search.title" aria-label="搜索">
    <header class="ake-search__controls">
        <form class="ake-ui-toolbar" id="searchForm" role="search">
            <div class="ake-search__query">
                <input id="globalSearchQuery" class="ake-ui-control" type="search" autocomplete="off" required aria-label="关键词"
                    data-i18n-aria-label="modules.search.keyword" data-i18n-placeholder="modules.search.placeholder">
                <button class="ake-ui-button ake-ui-button--secondary" type="submit" data-i18n="modules.search.submit">搜索</button>
            </div>
            <div id="searchFilterControl" class="ake-search__filter" hidden>
                <label for="searchModuleFilter" data-i18n="modules.search.moduleFilter">匹配模块</label>
                <select id="searchModuleFilter" class="ake-ui-control ake-ui-control--select"
                    data-i18n-aria-label="modules.search.moduleFilter"></select>
            </div>
        </form>
        <div class="ake-search__navigation" id="searchNavigation" hidden>
            <p id="searchSummary" role="status" aria-live="polite"></p>
            <nav id="searchPagination" class="ake-search__pagination" data-i18n-aria-label="modules.search.pagination" hidden>
                <button class="ake-ui-button ake-ui-button--secondary" id="searchPrevious" type="button" data-i18n="modules.search.previous"></button>
                <span id="searchPage"></span>
                <button class="ake-ui-button ake-ui-button--secondary" id="searchNext" type="button" data-i18n="modules.search.next"></button>
            </nav>
        </div>
    </header>
    <p id="searchDiagnostics" class="ake-search__diagnostics" hidden></p>
    <div id="searchResults"></div>
</section>
</template>
