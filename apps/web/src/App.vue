<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import AkeIcon from './AkeIcon.vue'
import BrandArtwork from './BrandArtwork.vue'
import MobileDrawer from './MobileDrawer.vue'
import PrimaryPreload from './PrimaryPreload.vue'
import ModuleMenu from "./ModuleMenu.vue"
import ModuleSearch from "./ModuleSearch.vue"
import { createModuleMenuDrag } from "./module-menu-drag.js"
import { defaultEntryMode, entryOpenModes, navigation } from "./navigation.js"
import { themes } from './themes.js'

const tr = key => window.akeI18n?.t(key) ?? key
const searchModule = computed(() => navigation.top.find(item => item.id === 'search'))
const searchButton = ref(null)
const mobileSearch = ref(null)
const shellPending = computed(() => !navigation.ready && !navigation.error)
const starting = ref(true)
const content = ref(null)
let startupObserver
let startupTimer

function finishStartup() {
    startupObserver?.disconnect()
    clearTimeout(startupTimer)
    starting.value = false
}

// Keep a single progress host while the route replaces its initial placeholders.
onMounted(() => {
    const host = content.value
    startupObserver = new MutationObserver(() => {
        if (!host.firstElementChild) return
        // A slow module can take over with its own progress and retry controls.
        const directory = host.querySelector(':scope > .ake-ui-directory > .ake-ui-directory__content')
        const panel = directory?.querySelector(':scope > [data-ake-overview-host]') || directory || host
        if (panel.firstElementChild?.matches('.ake-ui-state[data-state="loading"]:only-child:not([hidden])')) {
            if (!startupTimer) startupTimer = setTimeout(finishStartup, 8000)
            return
        }
        finishStartup()
    })
    startupObserver.observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-state', 'hidden'] })
})
onUnmounted(finishStartup)

async function openSearch() {
    if (navigation.homeActions) return navigation.homeActions.search()
    if (!searchModule.value) return
    if (navigation.active !== 'search') {
        const opened = await navigation.open(searchModule.value)
        if (!opened) return
    }
    const input = document.getElementById('globalSearchQuery')
    input?.focus()
    input?.select()
}

function searchShortcut(event) {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey ||
        !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return
    if (!searchModule.value || navigation.settingsOpen || navigation.announcementOpen ||
        document.querySelector('.ake-tutorial')) return
    if (navigation.mobileMenuOpen) {
        event.preventDefault()
        mobileSearch.value?.focus()
    } else if (navigation.homeActions || searchButton.value?.getClientRects().length) {
        event.preventDefault()
        if (!event.repeat) openSearch()
    }
}

onMounted(() => window.addEventListener('keydown', searchShortcut))
onUnmounted(() => window.removeEventListener('keydown', searchShortcut))

async function visitHome(section) {
    if (!navigation.homeActions) await navigation.home?.()
    await nextTick()
    navigation.homeActions?.[section]()
}

const moduleDrag = createModuleMenuDrag({
    moveModule: (...args) => navigation.moveModule(...args),
    getEntry: element => navigation.getEntryShortcutSource?.(element),
    addShortcut: (...args) => navigation.addEntryShortcut(...args),
    moveShortcut: (...args) => navigation.moveEntryShortcut(...args),
    removeShortcut: href => navigation.removeEntryShortcut(href)
})
const { preview: dragPreview } = moduleDrag
const contentDropHint = computed(() => {
    const drag = dragPreview.value
    if (drag?.kind === 'shortcut') return 'nav.shortcutRemoveHint'
    if (drag?.kind === 'module') {
        return drag.oppositeLevel === 'primary' ? 'nav.dropToPrimary' : 'nav.dropToSecondary'
    }
    return null
})
</script>

<template>
<div class="app" :class="{ 'is-home': navigation.homeActions }" :inert="navigation.settingsOpen || navigation.announcementOpen || undefined"
    @pointerdown="moduleDrag.start" @pointermove="moduleDrag.move"
    @pointerup="moduleDrag.finish" @pointercancel="moduleDrag.cancel"
    @lostpointercapture="moduleDrag.cancel" @dragstart="moduleDrag.preventNativeDrag" @click.capture="moduleDrag.click">
        <div class="sidebar">
            <div class="brand" id="brandHome" :class="{ 'ake-shell-pending': shellPending }"
                title="返回起始页" data-i18n-title="nav.home">
                <BrandArtwork class="brand-mark" variant="mark" />
                <span class="brand-copy">
                    <BrandArtwork class="brand-name" variant="wordmark" />
                    <span class="brand-badge">Wiki</span>
                </span>
            </div>
            <div class="module-menu-viewport" id="moduleListContainer" :class="{ 'ake-shell-pending': shellPending }">
                <div class="module-list">
                    <nav class="sidebar-navigation" aria-label="模块列表" data-i18n-aria-label="nav.moduleList">
                        <div class="home-nav">
                            <button type="button" :aria-current="navigation.homeActions ? 'page' : undefined" @click="visitHome('top')">
                                <AkeIcon name="home" />{{ tr('dashboard.home') }}
                            </button>
                            <button v-if="searchModule" ref="searchButton" type="button" aria-keyshortcuts="Control+k Meta+k"
                                :aria-current="navigation.active === 'search' ? 'page' : undefined" @click="openSearch">
                                <AkeIcon name="search" />{{ tr('dashboard.globalSearch') }}<kbd>Ctrl K</kbd>
                            </button>
                            <button type="button" @click="visitHome('history')"><AkeIcon name="history" />{{ tr('dashboard.recent') }}</button>
                        </div>
                        <ModuleMenu />
                    </nav>
                </div>
            </div>
            <div class="sidebar-footer" :class="{ 'ake-shell-pending': shellPending }">
                <button id="homeTipButton" class="settings-button" type="button" aria-haspopup="dialog" aria-controls="tipModal"
                    :aria-expanded="navigation.announcementOpen" title="网站公告" data-i18n-title="home.announcement"
                    aria-label="网站公告" data-i18n-aria-label="home.announcement"
                    @click="navigation.openAnnouncement?.()">
                    <AkeIcon name="list" /><span class="sidebar-tool-label" data-i18n="dashboard.notice">公告</span>
                </button>
                <button class="settings-button" id="settingsButton" type="button" title="全局设置" data-i18n-title="settings.title"
                    aria-haspopup="dialog" aria-controls="settingsModal" :aria-expanded="navigation.settingsOpen" aria-label="全局设置" data-i18n-aria-label="settings.title">
                    <img class="sidebar-tool-icon" data-database-src="/public/images/assets/beyond/arts/ui/sprites/watch/watchnew/ui_main_menu_option_btn.png" alt="" aria-hidden="true" data-no-image-fallback>
                    <span class="sidebar-tool-label" data-i18n="dashboard.settings">设置</span>
                </button>
                <button type="button" class="export-button" id="exportButton" title="导出长图" data-i18n-title="nav.export"
                    aria-label="导出长图" data-i18n-aria-label="nav.export">
                    <img class="sidebar-tool-icon" data-optical-scale="large" data-database-src="/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/interactoptionicon/btn_snapshot_icon.png" alt="" aria-hidden="true" data-no-image-fallback>
                    <span class="sidebar-tool-label" data-i18n="dashboard.export">导出</span>
                </button>
            </div>
        </div>

        <div class="mobile-bottom-bar" :class="{ 'ake-shell-pending': shellPending }">
            <button type="button" class="ake-ui-button mobile-bottom-bar__action" id="mobileMenuBtn"
                aria-controls="mobileModuleDialog" :aria-expanded="navigation.mobileMenuOpen" aria-haspopup="dialog"
                @click="navigation.mobileMenuOpen = true">
                <AkeIcon name="menu" />
                <span data-i18n="nav.moduleList">模块列表</span>
            </button>
            <div id="mobileDirectorySlot"></div>
            <button type="button" class="ake-ui-button mobile-bottom-bar__action" id="mobileSettingsBtn"
                aria-haspopup="dialog" aria-controls="settingsModal" :aria-expanded="navigation.settingsOpen">
                <img class="mobile-tool-icon" data-database-src="/public/images/assets/beyond/arts/ui/sprites/watch/watchnew/ui_main_menu_option_btn.png" alt="" aria-hidden="true" data-no-image-fallback>
                <span data-i18n="settings.title">全局设置</span>
            </button>
            <button type="button" class="ake-ui-button mobile-bottom-bar__action" id="mobileExportBtn">
                <img class="mobile-tool-icon" data-optical-scale="large" data-database-src="/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/interactoptionicon/btn_snapshot_icon.png" alt="" aria-hidden="true" data-no-image-fallback>
                <span data-i18n="nav.export">导出长图</span>
            </button>
        </div>

        <div class="main-content" data-menu-content-drop
            :data-menu-drop-active="dragPreview?.overContent ? dragPreview.kind : undefined">
            <div v-if="starting" id="startupStatus" class="ake-ui-state" role="status"
                data-state="loading" data-layout="page" data-indicator="none">
                <div class="startup-skeleton" aria-hidden="true"><span></span><span></span><span></span></div>
                <strong class="ake-ui-state__title" data-i18n="common.loadingData">正在加载数据...</strong>
            </div>
            <div ref="content" class="content-area" id="contentArea"></div>
        </div>
        <div v-if="contentDropHint" class="menu-content-drop-hint" :data-drag-kind="dragPreview.kind"
            :class="{ 'is-target': dragPreview.overContent }" role="status">
            {{ tr(contentDropHint) }}
        </div>
        <span v-if="dragPreview" class="module-drag-preview" aria-hidden="true"
            :style="{ transform: 'translate(' + (dragPreview.x + 12) + 'px, ' + (dragPreview.y + 12) + 'px)' }">
            {{ dragPreview.label }}
        </span>
    </div>

    <MobileDrawer id="settingsModal" desktop-modal title-key="settings.title"
        trigger-id="mobileSettingsBtn" desktop-trigger-id="settingsButton"
        :model-value="navigation.settingsOpen" @update:model-value="navigation.closeSettings?.()">
            <div class="app-dialog-body">
                <div class="app-section">
                    <h4 class="app-section-title">
                        <svg class="app-section-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4A2 2 0 0 0 4 9.9l.2.1a2 2 0 0 1 1 1.7v.6a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.6a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2Z"/><circle cx="12" cy="12" r="3"/></svg>
                        <span data-i18n="modules.settings.basicTitle">基础设置</span>
                    </h4>
                    <div class="app-field">
                        <label class="app-field-label" id="modalLanguageLabel" for="modalLanguageSelect" data-i18n="settings.language">语言/Language：</label>
                        <select class="ake-ui-control ake-ui-control--select" id="modalLanguageSelect" aria-labelledby="modalLanguageLabel"></select>
                    </div>
                    <div class="app-field">
                        <label class="app-field-label" id="modalThemeLabel" for="modalThemeSelect" data-i18n="settings.theme">页面样式：</label>
                        <select class="ake-ui-control ake-ui-control--select" id="modalThemeSelect" aria-labelledby="modalThemeLabel">
                            <option v-for="theme in themes" :key="theme" :value="theme" :data-i18n="'settings.themes.' + theme">
                                {{ tr('settings.themes.' + theme) }}
                            </option>
                        </select>
                    </div>
                    <div class="app-field">
                        <label class="app-field-label" id="modalEntryOpenModeLabel" for="modalOpenEntriesInNewTab" data-i18n="settings.entryOpenMode">新条目的打开方式：</label>
                        <select class="ake-ui-control ake-ui-control--select" id="modalOpenEntriesInNewTab" aria-labelledby="modalEntryOpenModeLabel">
                            <option v-for="(key, mode) in entryOpenModes" :key="mode" :value="mode" :selected="mode === defaultEntryMode" :data-i18n="key">{{ tr(key) }}</option>
                        </select>
                    </div>
                    <div class="app-field app-field--toggle">
                        <label class="app-field-label" for="modalShowHomeMascot" data-i18n="settings.showHomeMascot">显示首页小人：</label>
                        <input class="ake-ui-switch" type="checkbox" id="modalShowHomeMascot" v-model="navigation.showHomeMascot">
                    </div>
                    <div class="app-field app-field--toggle">
                        <label class="app-field-label" for="modalVisitorAnalytics" data-i18n="settings.visitorAnalytics">允许匿名访问统计：</label>
                        <input class="ake-ui-switch" type="checkbox" id="modalVisitorAnalytics" :disabled="navigation.analyticsLocked" v-model="navigation.visitorAnalytics">
                    </div>
                    <div class="app-field app-field--toggle">
                        <label class="app-field-label" for="modalShowHiddenCheck" data-i18n="settings.showHidden">显示隐藏模块：</label>
                        <input class="ake-ui-switch" type="checkbox" id="modalShowHiddenCheck">
                    </div>
                    <div class="app-field app-field--toggle">
                        <label class="app-field-label" for="modalShowExportCheck" data-i18n="settings.showExport">显示导出按钮：</label>
                        <input class="ake-ui-switch" type="checkbox" id="modalShowExportCheck">
                    </div>
                    <div class="app-field app-field--toggle">
                        <label class="app-field-label" for="modalKeepUrlSync" data-i18n="settings.keepUrlSync">保持 URL 完整（地址栏随导航更新）：</label>
                        <input class="ake-ui-switch" type="checkbox" id="modalKeepUrlSync">
                    </div>
                </div>

                <div class="app-section">
                    <h4 class="app-section-title">
                        <svg class="app-section-icon" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7"/></svg>
                        <span data-i18n="settings.dataSource.title">游戏数据</span>
                    </h4>
                    <div class="app-field">
                        <label class="app-field-label" id="modalDataVersionLabel" for="modalDataVersionSelect" data-i18n="settings.dataSource.version">数据版本：</label>
                        <select class="ake-ui-control ake-ui-control--select" id="modalDataVersionSelect" aria-labelledby="modalDataVersionLabel"></select>
                    </div>
                    <div class="app-field app-field--toggle">
                        <label class="app-field-label" for="modalShowVersionChanges" data-i18n="settings.showVersionChanges">显示版本间数据改动：</label>
                        <input class="ake-ui-switch" type="checkbox" id="modalShowVersionChanges">
                    </div>
                    <div class="app-field app-field--toggle" id="configurationChangesField" hidden>
                        <label class="app-field-label" for="modalShowConfigurationChanges" data-i18n="settings.showConfigurationChanges">显示配置文件改动：</label>
                        <input class="ake-ui-switch" type="checkbox" id="modalShowConfigurationChanges">
                    </div>
                    <div class="app-field" id="comparisonBaselineField" hidden>
                        <label class="app-field-label" id="modalComparisonBaselineLabel" for="modalComparisonBaseline" data-i18n="settings.comparisonBaseline">用于比较的基准版本</label>
                        <select class="ake-ui-control ake-ui-control--select" id="modalComparisonBaseline" aria-labelledby="modalComparisonBaselineLabel"></select>
                    </div>
                    <div class="app-field" id="newTagScopeField">
                        <label class="app-field-label" id="modalNewTagScopeLabel" for="modalNewTagScope" data-i18n="settings.newTagScope.title">新增标签数据范围</label>
                        <select class="ake-ui-control ake-ui-control--select" id="modalNewTagScope" aria-labelledby="modalNewTagScopeLabel">
                            <option value="major" data-i18n="settings.newTagScope.major">基于大版本号</option>
                            <option value="hotfix" data-i18n="settings.newTagScope.hotfix">基于热更新版本号</option>
                            <option value="none" data-i18n="settings.newTagScope.none">不显示新增标签</option>
                        </select>
                    </div>
                    <div class="app-field app-field--action">
                        <label class="app-field-label" for="modalDataBaseUrl" data-i18n="settings.dataSource.baseUrl">请求域名：</label>
                        <input class="ake-ui-control" type="url" id="modalDataBaseUrl" placeholder="https://data.akedata.wiki">
                        <button class="ake-ui-button ake-ui-button--secondary ake-ui-button--icon" id="resetDataSourceBtn" type="button"
                            title="恢复生产数据源" data-i18n-title="settings.dataSource.reset" aria-label="恢复生产数据源" data-i18n-aria-label="settings.dataSource.reset">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
                        </button>
                    </div>
                    <p class="app-status" id="dataSourceStatus"></p>
                </div>

                <!-- 等级设置区域 -->
                <div class="app-section">
                    <h4 class="app-section-title">
                        <svg class="app-section-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V10h4v10M10 20V4h4v16M15 20v-7h4v7M3 20h18"/></svg>
                        <span data-i18n="settings.levels.title">默认显示等级设置</span>
                    </h4>
                    <div class="app-field app-field--toggle">
                        <label class="app-field-label" for="modalLevelsEnabled" data-i18n="settings.levels.enabled">激活设置：</label>
                        <input class="ake-ui-switch" type="checkbox" id="modalLevelsEnabled">
                    </div>
                    <div class="app-field app-field--hint">
                        <p data-i18n="settings.levels.hint">等级筛选：可以将需要显示的等级键入，使用英文逗号分隔</p>
                    </div>
                    <div class="app-field">
                        <label class="app-field-label" for="modalCharacterLevels" data-i18n="settings.levels.character">干员等级：</label>
                        <input class="ake-ui-control" type="text" id="modalCharacterLevels" data-i18n-placeholder="settings.levels.levelPlaceholder">
                    </div>
                    <div class="app-field">
                        <label class="app-field-label" for="modalWeaponLevels" data-i18n="settings.levels.weapon">武器等级：</label>
                        <input class="ake-ui-control" type="text" id="modalWeaponLevels" data-i18n-placeholder="settings.levels.levelPlaceholder">
                    </div>
                    <div class="app-field">
                        <label class="app-field-label" for="modalEnemyLevels" data-i18n="settings.levels.enemy">敌人等级：</label>
                        <input class="ake-ui-control" type="text" id="modalEnemyLevels" data-i18n-placeholder="settings.levels.levelPlaceholder">
                    </div>
                    <div class="app-field">
                        <label class="app-field-label" for="modalSkillLevels" data-i18n="settings.levels.skill">干员技能等级：</label>
                        <input class="ake-ui-control" type="text" id="modalSkillLevels" data-i18n-placeholder="settings.levels.skillPlaceholder">
                    </div>
                </div>

                <div class="app-section" v-if="navigation.ready">
                    <h4 class="app-section-title" data-i18n="settings.moduleMenu.title">模块导航</h4>
                    <div class="app-field app-field--toggle">
                        <label class="app-field-label" for="modalModuleUpdates" data-i18n="settings.moduleMenu.updates">接收模块更新提醒</label>
                        <input id="modalModuleUpdates" class="ake-ui-switch" type="checkbox" :checked="navigation.updatesEnabled"
                            @change="navigation.setUpdatesEnabled($event.target.checked)">
                    </div>
                    <fieldset class="app-module-menu">
                        <legend class="app-field-label" data-i18n="settings.moduleMenu.pin">固定到常用</legend>
                        <label v-for="m in navigation.configurable" :key="m.id" class="app-module-menu-option">
                            <span>{{ m.label }}</span>
                            <input class="ake-ui-switch" type="checkbox" :checked="m.pinned"
                                :aria-label="m.label + ' · ' + tr('settings.moduleMenu.pin')" @change="navigation.setPinned(m, $event.target.checked)">
                        </label>
                    </fieldset>
                    <button class="ake-ui-button ake-ui-button--secondary" type="button" data-i18n="settings.moduleMenu.reset"
                        @click="navigation.resetLayout()">恢复默认布局</button>
                </div>

                <!-- 恢复默认按钮 -->
                <div class="app-actions app-actions--section-break">
                    <button class="ake-ui-button ake-ui-button--secondary" id="resetSettingsBtn" type="button" data-i18n="settings.reset">恢复全部默认设置</button>
                </div>

                <!-- 访问令牌区域 -->
                <div class="app-section">
                    <h4 class="app-section-title">
                        <svg class="app-section-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l3 3M14 9l2 2"/></svg>
                        <span data-i18n="settings.tokens.title">访问令牌</span>
                    </h4>
                    <div class="app-field app-field--hint">
                        <p data-i18n="settings.tokens.hint">输入令牌以解锁受保护的模块及内容，多个令牌使用英文逗号分隔</p>
                    </div>
                    <div class="app-field app-field--action">
                        <label class="app-field-label" for="modalTokenInput" data-i18n="settings.tokens.label">令牌：</label>
                        <input class="ake-ui-control" type="text" id="modalTokenInput" data-i18n-placeholder="settings.tokens.placeholder">
                        <button class="ake-ui-button ake-ui-button--primary" id="tokenSubmitBtn" type="button" data-i18n="settings.tokens.submit">提交</button>
                    </div>
                    <div class="app-actions">
                        <button class="ake-ui-button ake-ui-button--secondary" id="tokenClearAllBtn" type="button" data-i18n="settings.tokens.clear">清除所有令牌</button>
                    </div>
                    <div class="app-status" id="tokenStatus"></div>
                </div>

                <PrimaryPreload />
                <div class="app-section app-section--standalone-action">
                    <button class="ake-ui-button ake-ui-button--primary" id="forceRefreshCacheBtn" type="button" data-i18n="settings.cache.forceRefresh">强制刷新网页缓存</button>
                    <p class="app-help" data-i18n="settings.cache.description">清除本站的网页缓存并重新加载当前页面。设置和浏览记录会保留。</p>
                </div>

                <div class="app-meta" id="appVersionInfo">
                    <p data-i18n="version.loading">version.loading</p>
                </div>
                <div class="app-actions" id="tutorialSettingsAction" hidden>
                    <button class="ake-ui-button ake-ui-button--secondary" id="replayTutorialBtn" type="button" data-i18n="tutorial.replay">重读新手教程</button>
                </div>
            </div>
    </MobileDrawer>

    <MobileDrawer id="tipModal" desktop-modal title-key="home.announcement" trigger-id="homeMobileTipButton" desktop-trigger-id="homeTipButton"
        :model-value="navigation.announcementOpen" @update:model-value="navigation.closeAnnouncement?.()">
        <div class="app-dialog-body tip-modal-body" id="tipModalBody"></div>
    </MobileDrawer>

    <div id="hyperlink-tooltip-1" class="hyperlink-tooltip ake-ui-popover" data-position="manual" data-placement="bottom"></div>
    <div id="hyperlink-tooltip-2" class="hyperlink-tooltip ake-ui-popover" data-position="manual" data-placement="bottom"></div>

    <MobileDrawer v-model="navigation.mobileMenuOpen" id="mobileModuleDialog" class="mobile-module-drawer"
        title-key="nav.selectModule" trigger-id="mobileMenuBtn">
        <ModuleSearch ref="mobileSearch" mobile />
        <div class="ake-ui-directory__list mobile-module-list" id="mobileMenuList">
            <ModuleMenu mobile />
        </div>
        <div v-if="navigation.active" class="mobile-module-footer">
            <button type="button" class="ake-ui-button ake-ui-button--secondary mobile-module-home" @click="navigation.home?.()">
                <AkeIcon name="home" /><span data-i18n="nav.home">返回起始页</span>
            </button>
        </div>
    </MobileDrawer>

    <div id="toast-container"></div>
</template>
