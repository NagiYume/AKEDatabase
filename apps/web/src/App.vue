<script setup>
import { computed, nextTick, ref } from 'vue'
import AkeIcon from './AkeIcon.vue'
import MobileDrawer from './MobileDrawer.vue'
import ModuleMenu from "./ModuleMenu.vue"
import { createModuleMenuDrag } from "./module-menu-drag.js"
import { navigation } from "./navigation.js"

const tr = key => window.akeI18n?.t(key) ?? key
const desktopMenu = ref('primary')
navigation.setDesktopMenu = level => { desktopMenu.value = level }
const moduleDrag = createModuleMenuDrag({
    getMenu: () => desktopMenu.value,
    setMenu: menu => { desktopMenu.value = menu },
    moveModule: (...args) => navigation.moveModule(...args),
    getEntry: element => navigation.getEntryShortcutSource?.(element),
    addShortcut: (...args) => navigation.addEntryShortcut(...args),
    moveShortcut: (...args) => navigation.moveEntryShortcut(...args),
    removeShortcut: href => navigation.removeEntryShortcut(href)
})
const { preview: dragPreview } = moduleDrag
const desktopMenuLabel = computed(() => {
    const movingModule = dragPreview.value?.kind === 'module'
    if (desktopMenu.value === 'secondary') return movingModule ? 'nav.moveToPrimary' : 'nav.backToPrimary'
    return movingModule ? 'nav.moveToSecondary' : 'nav.secondaryMenu'
})
const contentDropHint = computed(() => {
    const drag = dragPreview.value
    if (drag?.kind === 'shortcut') return 'nav.shortcutRemoveHint'
    if (drag?.kind === 'module') {
        return drag.oppositeLevel === 'primary' ? 'nav.dropToPrimary' : 'nav.dropToSecondary'
    }
    return null
})
const mobileSecondaryButton = ref(null)
const mobileSecondaryBack = ref(null)

function openMobileMenu() {
    navigation.mobileSecondaryOpen = false
    navigation.mobileMenuOpen = true
}

async function setMobileSecondary(open) {
    navigation.mobileSecondaryOpen = open
    await nextTick()
    const button = open ? mobileSecondaryBack : mobileSecondaryButton
    button.value?.focus({ preventScroll: true })
}
</script>

<template>
<div class="app" @pointerdown="moduleDrag.start" @pointermove="moduleDrag.move"
    @pointerup="moduleDrag.finish" @pointercancel="moduleDrag.cancel"
    @lostpointercapture="moduleDrag.cancel" @dragstart="moduleDrag.preventNativeDrag" @click.capture="moduleDrag.click">
        <div class="sidebar">
            <div class="brand" id="brandHome" title="返回起始页" data-i18n-title="nav.home" data-ake-shell-part hidden
                @click="desktopMenu = 'primary'">
                <img class="brand-mark" src="icon_AKEData_background.png" alt="" aria-hidden="true">
                <span class="brand-copy">
                    <strong class="brand-name">AKEData</strong>
                    <span class="brand-badge">Wiki</span>
                </span>
            </div>
            <nav id="specialModulesTop" aria-label="搜索" data-i18n-aria-label="modules.search.title" data-ake-shell-part hidden>
                <ModuleMenu position="top" @select="desktopMenu = 'primary'" />
            </nav>
            <div class="module-menu-viewport module-menu-viewport--desktop" id="moduleListContainer"
                :data-module-menu="desktopMenu" data-ake-shell-part hidden>
                <div class="module-menu-track" :class="{ 'is-secondary': desktopMenu === 'secondary' }">
                    <div v-for="level in ['primary', 'secondary']" :key="level" class="module-menu-slide"
                        :inert="desktopMenu !== level">
                        <div class="module-list" :data-module-menu-list="level">
                            <ModuleMenu position="desktop" :secondary="level === 'secondary'" />
                        </div>
                    </div>
                </div>
            </div>
            <div class="sidebar-module-footer" data-ake-shell-part hidden>
                <button type="button" class="module-item module-menu-toggle" data-module-menu-switch
                    :data-module-switch-active="dragPreview?.kind === 'module' ? '' : undefined"
                    aria-controls="moduleListContainer" :title="tr(desktopMenuLabel)" :aria-label="tr(desktopMenuLabel)"
                    :data-i18n-title="desktopMenuLabel" :data-i18n-aria-label="desktopMenuLabel"
                    @click="desktopMenu = desktopMenu === 'primary' ? 'secondary' : 'primary'">
                    <span class="module-title">
                        <img class="module-nav-icon" src="/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/mainhud/btn_contingency_contract_point.png" alt="" data-no-image-fallback>
                        <span class="module-name" :data-i18n="desktopMenuLabel">{{ tr(desktopMenuLabel) }}</span>
                    </span>
                </button>
            </div>
            <div class="sidebar-footer" data-ake-shell-part hidden>
                <div class="settings-button" id="settingsButton" title="全局设置" data-i18n-title="settings.title">
                    <img class="sidebar-tool-icon" data-database-src="/public/images/assets/beyond/arts/ui/sprites/watch/watchnew/ui_main_menu_option_btn.png" alt="" aria-hidden="true" data-no-image-fallback>
                    <span class="sidebar-tool-label" data-i18n="settings.title">全局设置</span>
                </div>
                <div class="export-button" id="exportButton" title="导出长图" data-i18n-title="nav.export">
                    <img class="sidebar-tool-icon" data-optical-scale="large" data-database-src="/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/interactoptionicon/btn_snapshot_icon.png" alt="" aria-hidden="true" data-no-image-fallback>
                    <span class="sidebar-tool-label" data-i18n="nav.export">导出长图</span>
                </div>
            </div>
        </div>

        <div class="mobile-bottom-bar" data-ake-shell-part hidden>
            <button type="button" class="ake-ui-button mobile-bottom-bar__action" id="mobileMenuBtn"
                aria-controls="mobileModuleDialog" :aria-expanded="navigation.mobileMenuOpen" aria-haspopup="dialog"
                @click="openMobileMenu">
                <AkeIcon name="menu" />
                <span data-i18n="nav.moduleList">模块列表</span>
            </button>
            <div id="mobileDirectorySlot"></div>
            <button type="button" class="ake-ui-button mobile-bottom-bar__action" id="mobileSettingsBtn" aria-haspopup="dialog">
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
            <div class="content-area" id="contentArea">
                <div class="ake-ui-state" data-state="loading" data-layout="page">
                    <strong class="ake-ui-state__title" data-i18n="common.loadingData">正在加载数据...</strong>
                </div>
            </div>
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

    <div class="app-modal" id="settingsModal" role="dialog" aria-modal="true" aria-labelledby="settingsDialogTitle" hidden>
        <div class="app-dialog">
            <div class="app-dialog-header">
                <h3 class="app-dialog-title" id="settingsDialogTitle" data-i18n="settings.title">全局设置</h3>
                <button class="ake-ui-icon-button" data-variant="quiet" id="closeSettings" type="button"
                    :aria-label="tr('modules.catalog.close')" data-i18n-aria-label="modules.catalog.close">
                    <AkeIcon name="close" />
                </button>
            </div>
            <div class="app-dialog-body">
                <div class="app-section">
                    <h4 class="app-section-title">
                        <svg class="app-section-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4A2 2 0 0 0 4 9.9l.2.1a2 2 0 0 1 1 1.7v.6a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.6a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2Z"/><circle cx="12" cy="12" r="3"/></svg>
                        <span data-i18n="modules.settings.basicTitle">Basic settings</span>
                    </h4>
                    <div class="app-field">
                        <label class="app-field-label" for="modalLanguageSelect" data-i18n="settings.language">settings.language</label>
                        <select class="ake-ui-control ake-ui-control--select" id="modalLanguageSelect"></select>
                    </div>
                    <div class="app-field">
                        <label class="app-field-label" for="modalThemeSelect" data-i18n="settings.theme">settings.theme</label>
                        <select class="ake-ui-control ake-ui-control--select" id="modalThemeSelect">
                            <option value="light" data-i18n="settings.themes.light">settings.themes.light</option>
                            <option value="yellow" data-i18n="settings.themes.yellow">settings.themes.yellow</option>
                            <option value="dark" data-i18n="settings.themes.dark">settings.themes.dark</option>
                        </select>
                    </div>
                    <div class="app-field app-field--toggle">
                        <label class="app-field-label" for="modalShowHiddenCheck" data-i18n="settings.showHidden">settings.showHidden</label>
                        <input class="ake-ui-switch" type="checkbox" id="modalShowHiddenCheck">
                    </div>
                    <div class="app-field app-field--toggle">
                        <label class="app-field-label" for="modalShowExportCheck" data-i18n="settings.showExport">settings.showExport</label>
                        <input class="ake-ui-switch" type="checkbox" id="modalShowExportCheck">
                    </div>
                    <div class="app-field app-field--toggle">
                        <label class="app-field-label" for="modalOpenEntriesInNewTab" data-i18n="settings.openEntriesInNewTab">settings.openEntriesInNewTab</label>
                        <input class="ake-ui-switch" type="checkbox" id="modalOpenEntriesInNewTab">
                    </div>
                    <div class="app-field app-field--toggle">
                        <label class="app-field-label" for="modalKeepUrlSync" data-i18n="settings.keepUrlSync">settings.keepUrlSync</label>
                        <input class="ake-ui-switch" type="checkbox" id="modalKeepUrlSync">
                    </div>
                </div>

                <div class="app-section">
                    <h4 class="app-section-title">
                        <svg class="app-section-icon" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7"/></svg>
                        <span data-i18n="settings.dataSource.title">Game data</span>
                    </h4>
                    <div class="app-field">
                        <label class="app-field-label" for="modalDataVersionSelect" data-i18n="settings.dataSource.version">Data version:</label>
                        <select class="ake-ui-control ake-ui-control--select" id="modalDataVersionSelect"></select>
                    </div>
                    <div class="app-field">
                        <label class="app-field-label" for="modalNewTagScope" data-i18n="settings.newTagScope.title">新增标签数据范围</label>
                        <select class="ake-ui-control ake-ui-control--select" id="modalNewTagScope">
                            <option value="major" data-i18n="settings.newTagScope.major">基于大版本号</option>
                            <option value="hotfix" data-i18n="settings.newTagScope.hotfix">基于热更新版本号</option>
                            <option value="none" data-i18n="settings.newTagScope.none">不显示新增标签</option>
                        </select>
                    </div>
                    <div class="app-field app-field--toggle">
                        <label class="app-field-label" for="modalShowVersionChanges" data-i18n="settings.showVersionChanges">settings.showVersionChanges</label>
                        <input class="ake-ui-switch" type="checkbox" id="modalShowVersionChanges">
                    </div>
                    <div class="app-field">
                        <label class="app-field-label" for="modalDataBaseUrl" data-i18n="settings.dataSource.baseUrl">Request origin:</label>
                        <input class="ake-ui-control" type="url" id="modalDataBaseUrl" placeholder="https://data.akedata.wiki">
                        <button class="ake-ui-button ake-ui-button--secondary ake-ui-button--icon" id="resetDataSourceBtn" type="button" title="Restore production data source" data-i18n-title="settings.dataSource.reset" aria-label="Restore production data source">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
                        </button>
                    </div>
                    <p class="app-status" id="dataSourceStatus"></p>
                </div>

                <!-- 等级设置区域 -->
                <div class="app-section">
                    <h4 class="app-section-title">
                        <svg class="app-section-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V10h4v10M10 20V4h4v16M15 20v-7h4v7M3 20h18"/></svg>
                        <span data-i18n="settings.levels.title">settings.levels.title</span>
                    </h4>
                    <div class="app-field app-field--toggle">
                        <label class="app-field-label" for="modalLevelsEnabled" data-i18n="settings.levels.enabled">settings.levels.enabled</label>
                        <input class="ake-ui-switch" type="checkbox" id="modalLevelsEnabled">
                    </div>
                    <div class="app-field app-field--hint">
                        <p data-i18n="settings.levels.hint">settings.levels.hint</p>
                    </div>
                    <div class="app-field">
                        <label class="app-field-label" for="modalCharacterLevels" data-i18n="settings.levels.character">settings.levels.character</label>
                        <input class="ake-ui-control" type="text" id="modalCharacterLevels" data-i18n-placeholder="settings.levels.levelPlaceholder">
                    </div>
                    <div class="app-field">
                        <label class="app-field-label" for="modalWeaponLevels" data-i18n="settings.levels.weapon">settings.levels.weapon</label>
                        <input class="ake-ui-control" type="text" id="modalWeaponLevels" data-i18n-placeholder="settings.levels.levelPlaceholder">
                    </div>
                    <div class="app-field">
                        <label class="app-field-label" for="modalEnemyLevels" data-i18n="settings.levels.enemy">settings.levels.enemy</label>
                        <input class="ake-ui-control" type="text" id="modalEnemyLevels" data-i18n-placeholder="settings.levels.levelPlaceholder">
                    </div>
                    <div class="app-field">
                        <label class="app-field-label" for="modalSkillLevels" data-i18n="settings.levels.skill">settings.levels.skill</label>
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
                        <legend class="app-field-label" data-i18n="settings.moduleMenu.pin">固定到一级</legend>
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
                    <button class="ake-ui-button ake-ui-button--secondary" id="resetSettingsBtn" type="button" data-i18n="settings.reset">settings.reset</button>
                </div>

                <!-- 访问令牌区域 -->
                <div class="app-section">
                    <h4 class="app-section-title">
                        <svg class="app-section-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l3 3M14 9l2 2"/></svg>
                        <span data-i18n="settings.tokens.title">settings.tokens.title</span>
                    </h4>
                    <div class="app-field app-field--hint">
                        <p data-i18n="settings.tokens.hint">settings.tokens.hint</p>
                    </div>
                    <div class="app-field app-field--action">
                        <label class="app-field-label" for="modalTokenInput" data-i18n="settings.tokens.label">settings.tokens.label</label>
                        <input class="ake-ui-control" type="text" id="modalTokenInput" data-i18n-placeholder="settings.tokens.placeholder">
                        <button class="ake-ui-button ake-ui-button--primary" id="tokenSubmitBtn" type="button" data-i18n="settings.tokens.submit">settings.tokens.submit</button>
                    </div>
                    <div class="app-actions">
                        <button class="ake-ui-button ake-ui-button--secondary" id="tokenClearAllBtn" type="button" data-i18n="settings.tokens.clear">settings.tokens.clear</button>
                    </div>
                    <div class="app-status" id="tokenStatus"></div>
                </div>

                <div class="app-section app-section--standalone-action">
                    <button class="ake-ui-button ake-ui-button--primary" id="forceRefreshCacheBtn" type="button" data-i18n="settings.cache.forceRefresh">强制刷新网页缓存</button>
                    <p class="app-help" data-i18n="settings.cache.description">由于服务器数据存在延迟，若您显示的页面中没有最新的数据，可以点击此按钮获取最新数据</p>
                </div>

                <div class="app-meta" id="appVersionInfo">
                    <p data-i18n="version.loading">version.loading</p>
                </div>
                <div class="app-actions" id="tutorialSettingsAction" hidden>
                    <button class="ake-ui-button ake-ui-button--secondary" id="replayTutorialBtn" type="button" data-i18n="tutorial.replay">Reread the tutorial</button>
                </div>
            </div>
        </div>
    </div>

    <div class="app-modal" id="tipModal" role="dialog" aria-modal="true" aria-labelledby="tipModalTitle" hidden>
        <div class="app-dialog app-dialog--announcement">
            <div class="app-dialog-header">
                <h3 class="app-dialog-title" id="tipModalTitle" data-i18n="home.announcement">网站公告</h3>
                <button class="ake-ui-icon-button" data-variant="quiet" id="closeTipModal" type="button"
                    :aria-label="tr('modules.catalog.close')" data-i18n-aria-label="modules.catalog.close">
                    <AkeIcon name="close" />
                </button>
            </div>
            <div class="app-dialog-body tip-modal-body" id="tipModalBody"></div>
        </div>
    </div>

    <div id="hyperlink-tooltip-1" class="hyperlink-tooltip ake-ui-popover" data-position="manual" data-placement="bottom"></div>
    <div id="hyperlink-tooltip-2" class="hyperlink-tooltip ake-ui-popover" data-position="manual" data-placement="bottom"></div>

    <MobileDrawer v-model="navigation.mobileMenuOpen" id="mobileModuleDialog" class="mobile-module-drawer"
        :title-key="navigation.mobileSecondaryOpen ? 'nav.secondaryMenu' : 'nav.selectModule'" trigger-id="mobileMenuBtn">
        <template #leading>
            <button v-if="navigation.mobileSecondaryOpen" ref="mobileSecondaryBack" class="ake-ui-icon-button" data-variant="quiet"
                type="button" data-mobile-menu-back :aria-label="tr('nav.backToModules')"
                data-i18n-aria-label="nav.backToModules" @click="setMobileSecondary(false)">
                <AkeIcon name="chevron-left" />
            </button>
        </template>
        <div class="module-menu-viewport">
            <div class="module-menu-track" :class="{ 'is-secondary': navigation.mobileSecondaryOpen }">
                <div class="module-menu-slide" :inert="navigation.mobileSecondaryOpen">
                    <div class="ake-ui-directory__list mobile-module-list" id="mobileMenuList"><ModuleMenu position="mobile" /></div>
                    <div class="mobile-module-footer">
                        <button v-if="navigation.active" type="button" class="ake-ui-button ake-ui-button--secondary mobile-module-home"
                            @click="navigation.home?.()">
                            <AkeIcon name="home" />
                            <span data-i18n="nav.home">返回起始页</span>
                        </button>
                        <button ref="mobileSecondaryButton" type="button" class="ake-ui-button ake-ui-button--secondary"
                            data-mobile-menu-forward
                            :aria-expanded="navigation.mobileSecondaryOpen" aria-controls="mobile-secondary-modules"
                            @click="setMobileSecondary(true)">
                            <span data-i18n="nav.secondaryMenu">二级菜单</span>
                            <AkeIcon name="chevron-right" />
                        </button>
                    </div>
                </div>
                <div class="module-menu-slide" :inert="!navigation.mobileSecondaryOpen">
                    <div class="ake-ui-directory__list mobile-module-list" id="mobile-secondary-modules">
                        <ModuleMenu position="mobile" secondary />
                    </div>
                </div>
            </div>
        </div>
    </MobileDrawer>

    <div id="toast-container"></div>
</template>
