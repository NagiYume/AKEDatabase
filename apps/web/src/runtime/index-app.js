import { nextTick, watch } from 'vue'
import { gameImageTagPattern, normalizeGameText } from './game-text.js'
import { defaultEntryMode, entryOpenModes, navigation } from '../navigation.js'
import { currentTheme, themes } from '../themes.js'
import { stopPreload } from '../primary-preload.js'
import { importPageModule, loadPageModule, showPage } from '../pages.js'
import { createModuleController } from './module-controller.js'
import { createModuleMenuPreferences } from './module-menu-preferences.js'
import { createModuleEntryShortcuts } from './module-entry-shortcuts.js'
import { showToast } from './toast.js'
import { createOnboarding } from './onboarding.js'
import { loadLibrary } from '../libraries.js'
import initModuleSearch from './ake-module-search.js'
import { recordVisit } from './home-data.js'
import { createVisitorAnalytics } from './visitor-analytics.js'
import NotFound from '../NotFound.vue'
import PageStatus from '../PageStatus.vue'
import bilingualLight from '../../brand/B-Vector/Light/bilingual.svg'
import bilingualDark from '../../brand/B-Vector/Dark/bilingual.svg'

export default function initialize() {
    const storage = window.akeStorage || {
        get(key, fallback = null) {
            try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
        },
        set(key, value) {
            try { localStorage.setItem(key, String(value)); return true; } catch { return false; }
        },
        remove(key) {
            try { localStorage.removeItem(key); return true; } catch { return false; }
        }
    };
    const analytics = createVisitorAnalytics(storage, navigation, watch);
    const visitedPages = new Map();
    const entrySelectors = new Map();
    const menuPreferences = createModuleMenuPreferences(storage);
    const categoryIcons = {
        combat: 'v3_skill', industry: 'factory', play: 'v3_achievement',
        archive: 'v3_archive', tools: 'asset', more: 'about'
    };
    const expandedKey = 'akedata-expandedCategory';
    navigation.expandedCategory = storage.get(expandedKey) || '';
    navigation.expandCategory = id => {
        navigation.expandedCategory = id;
        if (id) storage.set(expandedKey, id);
        else storage.remove(expandedKey);
    };

    function revealModule(id) {
        const group = navigation.categories.find(group => group.modules.some(item => item.id === id));
        if (group) navigation.expandCategory(group.id);
    }
    const entryShortcuts = createModuleEntryShortcuts(storage);
    const bootstrapVersion = window.__akeBootstrapVersion || {};

    let html2canvasPromise = null;
    let moduleSearchPromise = null;
    initModuleSearch();
    function prepareModuleSearch() {
        if (!moduleSearchPromise) {
            if (window.pinyinPro?.match) return;
            moduleSearchPromise = loadLibrary('/plugin/js/vendor/pinyin-pro-3.29.0/pinyin-pro.js')
                .then(() => window.AKEModuleSearch.pinyinReady())
                .catch(error => {
                    moduleSearchPromise = null;
                    console.warn('拼音搜索资源加载失败，保留文字搜索；下次打开模块时重试。', error);
                });
        }
        return moduleSearchPromise;
    }
    window.akeLoadHtml2Canvas = function () {
        if (typeof window.html2canvas === 'function') return Promise.resolve(window.html2canvas);
        if (!html2canvasPromise) {
            html2canvasPromise = new Promise((resolve, reject) => {
                const script = document.createElement('script');
                const finish = error => {
                    clearTimeout(timeout);
                    script.onload = script.onerror = null;
                    if (error) {
                        script.remove();
                        reject(error);
                    } else resolve(window.html2canvas);
                };
                const timeout = setTimeout(() => finish(new Error('PNG export library request timed out')), 15000);
                script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
                script.onload = () => finish(typeof window.html2canvas === 'function' ? null : new Error('PNG export library is unavailable'));
                script.onerror = () => finish(new Error('PNG export library could not be loaded'));
                document.head.appendChild(script);
            }).catch(error => {
                html2canvasPromise = null;
                throw error;
            });
        }
        return html2canvasPromise;
    };

    function drawExportWatermark(canvas, image, scale) {
        const ctx = canvas.getContext('2d');
        const width = canvas.width / scale;
        const height = canvas.height / scale;
        const stepX = width / Math.max(1, Math.round(width / 800));
        const stepY = height / Math.max(1, Math.round(height / 600));
        const logoWidth = Math.min(280, stepX * 0.8, stepY);
        const logoHeight = logoWidth * image.naturalHeight / image.naturalWidth;

        ctx.save();
        // 清除截图时的页面偏移，按页面尺寸在每格中心绘制。
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.globalAlpha = 0.1;
        for (let y = stepY / 2; y < height; y += stepY) {
            for (let x = stepX / 2; x < width; x += stepX) {
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(-0.5);
                ctx.drawImage(image, -logoWidth / 2, -logoHeight / 2, logoWidth, logoHeight);
                ctx.restore();
            }
        }
        ctx.restore();
    }

    const EXPORT_COLOR_FUNCTION_PATTERN = /\bcolor\([^()]*\)/gi;

    function normalizeExportColorFunctions(clonedDocument, exportRoot) {
        const view = clonedDocument?.defaultView;
        const documentRoot = clonedDocument?.documentElement;
        if (!view || !documentRoot || !exportRoot) return;

        const sampleCanvas = clonedDocument.createElement('canvas');
        sampleCanvas.width = 1;
        sampleCanvas.height = 1;
        const sampleContext = sampleCanvas.getContext('2d', { willReadFrequently: true });
        if (!sampleContext) return;

        const toLegacyColor = colorValue => {
            sampleContext.clearRect(0, 0, 1, 1);
            sampleContext.fillStyle = '#000';
            sampleContext.fillStyle = colorValue;
            sampleContext.fillRect(0, 0, 1, 1);
            const [red, green, blue, alphaByte] = sampleContext.getImageData(0, 0, 1, 1).data;
            if (alphaByte === 255) return `rgb(${red}, ${green}, ${blue})`;
            const alpha = Number((alphaByte / 255).toFixed(4));
            return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
        };

        const elements = new Set([documentRoot, clonedDocument.body, exportRoot]);
        exportRoot.querySelectorAll('*').forEach(element => elements.add(element));
        elements.forEach(element => {
            if (!element) return;
            let computedStyle;
            try {
                computedStyle = view.getComputedStyle(element);
            } catch {
                return;
            }
            for (let index = 0; index < computedStyle.length; index++) {
                const property = computedStyle[index];
                const value = computedStyle.getPropertyValue(property);
                if (!value || !value.toLowerCase().includes('color(')) continue;
                const normalized = value.replace(EXPORT_COLOR_FUNCTION_PATTERN, toLegacyColor);
                if (normalized !== value) {
                    element.style.setProperty(property, normalized, 'important');
                }
            }
        });
    }

    let mountedModuleId = null;
    let moduleLoadGeneration = 0;
    let requestedModule = null;
    let activeController = null;
    let controllerReady = false;
    let stopWatchingModule = null;
    let settingsSnapshot = '';
    let tipCheckStarted = false;
    let countdownTimer = null;
    let startupRouteResolved = false;
    let tutorialShowsExport = false;
    let tutorialEnabled = bootstrapVersion.tutorial !== false;
    const tutorialReplayKey = 'akedata-replay-tutorial';
    const tutorialSettingsAction = document.getElementById('tutorialSettingsAction');

    async function showHomePage({ replayTutorial = false, homeModule } = {}) {
        onboarding.interrupt();
        closeMobileMenu();
        const generation = ++moduleLoadGeneration;
        if (!navigation.homeActions) analytics.show(null);
        stashMountedModule();
        requestedModule = null;
        activateModuleScope(null);
        navigation.active = null;
        if (contentArea.firstElementChild && !navigation.homeActions) {
            showPage(contentArea, PageStatus, { state: 'loading', layout: 'page', title: tr('common.loadingData') });
        }
        try {
            const { default: Home } = await (homeModule || import('../Home.vue'));
            if (generation !== moduleLoadGeneration) return;
            showPage(contentArea, Home);
            analytics.show('home', '首页');
        } catch (error) {
            if (generation !== moduleLoadGeneration) return;
            showPage(contentArea, PageStatus, {
                state: 'error', layout: 'page', message: tr('errors.moduleLoad', { message: error.message })
            });
            return;
        }
        window.akeDataSource?.rewriteDomAssets?.(contentArea);
        window.akeI18n?.translateDOM(contentArea);
        renderVersionInfo();

        currentTitleRoute = { plugin: '', id: '' };
        scheduleDocumentTitleRefresh();
        window.__akeRouter.clearUrl();
        if (startupRouteResolved) offerHomeTutorial(replayTutorial);
    }

    function isHomeShown() {
        return startupRouteResolved && !requestedModule && contentArea.firstElementChild?.classList.contains('welcome-home');
    }

    function offerHomeTutorial(replay = false) {
        if (!isHomeShown() || navigation.announcementOpen || navigation.settingsOpen || onboarding.active) return;
        if (!tutorialEnabled) {
            void showUpdatedTip();
            return;
        }
        if (!onboarding.start(replay)) void showUpdatedTip();
    }

    function show404Page(isHidden) {
        analytics.show(null);
        stashMountedModule();
        moduleLoadGeneration++;
        requestedModule = null;
        activateModuleScope(null);
        showPage(contentArea, NotFound, { isHidden, onHome: showHomePage });
        window.akeI18n?.translateDOM(contentArea);

        navigation.active = null;
        currentTitleRoute = { plugin: '', id: '' };
        document.title = '404 · AKEData';
    }

    const DEFAULT_ENEMY_ATTR_TYPES = Object.freeze([0, 1, 2, 3, 20, 21, 27, 12, 8, 9, 10, 11, 94, 95, 96, 97, 98, 99]);

    function normalizeEnemyAttrTypes(value) {
        if (!Array.isArray(value)) return [...DEFAULT_ENEMY_ATTR_TYPES];
        const seen = new Set();
        const result = [];
        value.forEach(raw => {
            const type = Number(raw);
            if (!Number.isInteger(type) || type < 0 || seen.has(type)) return;
            seen.add(type);
            result.push(type);
        });
        return result.sort((a, b) => a - b);
    }

    function loadEnemyAttrSettingsFromStorage() {
        try {
            const raw = storage.get('akedata-enemyAttrSettings');
            if (raw !== null && raw !== undefined && raw !== '') {
                const parsed = JSON.parse(raw);
                return {
                    enabled: parsed?.enabled === true,
                    types: normalizeEnemyAttrTypes(parsed?.types)
                };
            }
        } catch {
            // Fall through to defaults.
        }
        return { enabled: false, types: [...DEFAULT_ENEMY_ATTR_TYPES] };
    }

    // The old switch persisted implicit defaults, so use a separate key for the three modes.
    const desktopLayout = window.matchMedia('(min-width: 1000px)');
    const entryTabKey = () => desktopLayout.matches ? 'akedata-entryOpenMode' : 'akedata-entryOpenMode-mobile';
    function readEntryTabPreference() {
        const stored = storage.get(entryTabKey());
        return Object.hasOwn(entryOpenModes, stored) ? stored : defaultEntryMode;
    }
    navigation.entryOpenMode = readEntryTabPreference();

    function setEntryOpenMode(mode, key = entryTabKey()) {
        if (!Object.hasOwn(entryOpenModes, mode)) return;
        storage.set(key, mode);
        if (key === entryTabKey()) navigation.entryOpenMode = mode;
    }

    const homeMascotKey = 'akedata-showHomeMascot';
    navigation.showHomeMascot = storage.get(homeMascotKey) !== 'false';
    watch(() => navigation.showHomeMascot, visible => storage.set(homeMascotKey, visible), { flush: 'sync' });

    let config = {
        language: window.akeI18n?.getLanguage?.() || 'CH',
        get theme() { return currentTheme.value; },
        showHidden: false,
        showExportButton: true,
        showConfigurationChanges: storage.get('akedata-showConfigurationChanges', 'false') === 'true',
        showVersionChanges: storage.get('akedata-showVersionChanges', 'false') === 'true',
        newTagScope: window.akeDataSource?.getNewTagScope?.() || 'major',
        levelSettings: {
            enabled: true,
            characterLevels: '1,20,40,60,80,90',
            weaponLevels: '1,20,40,60,80,90',
            enemyLevels: '1,20,40,60,80,90',
            skillLevels: [true, false, false, false, false, false, false, false, true, true, true, true]
        },
        enemyAttrSettings: loadEnemyAttrSettingsFromStorage(),
        keepUrlSync: true,
        unlockedTokens: []
    };

    let allModules = [];
    function trackExternal(event) {
        if (event.defaultPrevented || (event.type === 'auxclick' && event.button !== 1)) return;
        const href = event.target.closest?.('a[href]')?.href;
        if (!href) return;
        const module = allModules.find(item => item.externalUrl === href && !item.token);
        if (module) analytics.external(module.id, moduleTitle(module.id));
    }
    document.addEventListener('click', trackExternal);
    document.addEventListener('auxclick', trackExternal);
    let modulesReady = false;
    let currentTitleRoute = { plugin: '', id: '' };
    let titleRefreshFrame = 0;

    const contentArea = document.getElementById('contentArea');
    const moduleViewState = window.AKEModuleViewState?.create({ contentArea });
    window.AKESidebarResize?.initMain();
    const brandHome = document.getElementById('brandHome');
    const themeLink = document.getElementById('theme-style');
    const settingsButton = document.getElementById('settingsButton');
    const modalThemeSelect = document.getElementById('modalThemeSelect');
    const modalLanguageSelect = document.getElementById('modalLanguageSelect');
    const modalShowHiddenCheck = document.getElementById('modalShowHiddenCheck');
    const modalShowConfigurationChanges = document.getElementById('modalShowConfigurationChanges');
    const configurationChangesField = document.getElementById('configurationChangesField');
    const modalShowVersionChanges = document.getElementById('modalShowVersionChanges');
    const modalComparisonBaseline = document.getElementById('modalComparisonBaseline');
    const modalNewTagScope = document.getElementById('modalNewTagScope');
    const modalOpenEntriesInNewTab = document.getElementById('modalOpenEntriesInNewTab');
    const modalDataVersionSelect = document.getElementById('modalDataVersionSelect');
    const modalDataBaseUrl = document.getElementById('modalDataBaseUrl');
    const dataSourceStatus = document.getElementById('dataSourceStatus');
    const modalLevelsEnabled = document.getElementById('modalLevelsEnabled');
    const modalCharacterLevels = document.getElementById('modalCharacterLevels');
    const modalWeaponLevels = document.getElementById('modalWeaponLevels');
    const modalEnemyLevels = document.getElementById('modalEnemyLevels');
    const tooltip1 = document.getElementById('hyperlink-tooltip-1');
    const tooltip2 = document.getElementById('hyperlink-tooltip-2');
    const tipModalBody = document.getElementById('tipModalBody');

    function moduleTitle(moduleId) {
        const module = allModules.find(item => item.id === moduleId);
        return module ? translateModuleField(module, 'title') : '';
    }

    function entryTitleFromView(id) {
        const escapedId = CSS.escape(String(id || ''));
        const explicit = contentArea.querySelector(`[data-ake-entry-id="${escapedId}"]`);
        const explicitLabel = explicit?.dataset.akeEntryLabel?.trim();
        if (explicitLabel) return explicitLabel;
        const selectors = ['char', 'weapon', 'enemy', 'suit', 'item', 'series', 'cat', 'activity', 'game', 'group', 'mission', 'buff', 'skill', 'region', 'season']
            .map(key => `[data-${key}-id="${escapedId}"]`).join(',');
        const selected = contentArea.querySelector(selectors)
            || contentArea.querySelector(`[data-baker-chat="${escapedId}"]`);
        const selectedTitle = selected?.querySelector?.('.ake-ui-directory__item-title, .ake-ui-card__title, strong')?.textContent?.trim();
        if (selectedTitle) return selectedTitle;
        return contentArea.querySelector('.ake-ui-detail-title')?.textContent?.trim() || '';
    }

    // Detail HTML may arrive after the route, or already exist in a restored page.
    // The title observer runs after either change, before the next paint.
    function revealHomeTarget(route) {
        const { kind, selector } = route.target;
        const detail = contentArea.querySelector(`[data-${kind}-detail-id="${CSS.escape(route.id)}"]`);
        if (!detail) return;
        delete route.target;
        const target = detail.querySelector(selector);
        if (!target) return;
        moduleViewState?.cancelRestore();
        const scroller = detail.closest('.ake-ui-directory__content') || detail.parentElement;
        const offset = (scroller.querySelector('.ake-version-diff')?.offsetHeight || 0)
            + (detail.querySelector('.character-detail-nav, .ake-ui-detail-chapters')?.offsetHeight || 0);
        scroller.scrollTop += target.getBoundingClientRect().top - scroller.getBoundingClientRect().top - offset - 12;
    }

    function refreshDocumentTitle() {
        titleRefreshFrame = 0;
        const plugin = normalizeModuleRouteId(currentTitleRoute.plugin || navigation.active);
        if (!plugin) {
            document.title = tr('app.title', null, 'AKEData · 终末地数据库');
            return;
        }
        const label = currentTitleRoute.id ? entryTitleFromView(currentTitleRoute.id) : moduleTitle(plugin);
        let entryName = label;
        if (currentTitleRoute.target && navigation.active === plugin) revealHomeTarget(currentTitleRoute);
        if (currentTitleRoute.id && !currentTitleRoute.recorded && navigation.active === plugin) {
            const row = contentArea.querySelector(`[data-ake-shortcut-id="${CSS.escape(currentTitleRoute.id)}"]`);
            const name = row?.dataset.akeShortcutLabel || row?.querySelector('.ake-ui-directory__item-title, .ake-ui-tree__item-title')?.textContent.trim();
            entryName = name || label;
            if (name && navigation.configurable.some(item => item.id === plugin && !item.token)) {
                currentTitleRoute.recorded = true;
                recordVisit(plugin, currentTitleRoute.id, name, row.querySelector('img')?.getAttribute('src'));
            }
        }
        if (mountedModuleId === plugin && navigation.active === plugin && (!currentTitleRoute.id || entryName)) {
            analytics.entry(plugin, currentTitleRoute.id, entryName);
        }
        document.title = `${label || moduleTitle(plugin) || 'AKEData'} · AKEData`;
    }

    function scheduleDocumentTitleRefresh() {
        if (titleRefreshFrame) cancelAnimationFrame(titleRefreshFrame);
        titleRefreshFrame = requestAnimationFrame(refreshDocumentTitle);
    }

    // 移动端模块菜单
    function closeMobileMenu() {
        navigation.mobileMenuOpen = false;
    }

    // 移动端底部栏按钮
    const mobileSettingsBtn = document.getElementById('mobileSettingsBtn');
    const mobileExportBtn = document.getElementById('mobileExportBtn');

    if (mobileSettingsBtn) {
        mobileSettingsBtn.addEventListener('click', openSettings);
    }
    navigation.closeSettings = closeSettingsModal;
    if (mobileExportBtn) {
        mobileExportBtn.addEventListener('click', () => {
            document.getElementById('exportButton')?.click();
        });
    }

    // ---------- 工具函数 ----------
    function tr(key, params, fallback) {
        return window.akeI18n?.t(key, params, fallback) ?? fallback ?? key;
    }

    window.akeRenderMarkdown = async function (source, documentUrl, headingPrefix) {
        const url = new URL('/plugin/js/article-markdown.js', location.href);
        url.searchParams.set('v', bootstrapVersion.appversion);
        const { renderMarkdown } = await import(/* @vite-ignore */ url.href);
        return renderMarkdown(source, documentUrl, headingPrefix);
    };

    function hideTip() {
        navigation.announcementOpen = false;
        offerHomeTutorial();
    }

    function currentTip() {
        const directory = window.akeI18n?.getLanguageInfo?.().directory || 'CH';
        return {
            directory,
            hash: __AKE_TIP_HASHES__[directory],
            storageKey: 'akedata-tip-hash:' + directory
        };
    }

    async function showTip({ automatic = false } = {}) {
        if (!tipModalBody) return;
        const { directory, hash, storageKey } = currentTip();
        const url = new URL(`/public/${directory}/tip.md`, window.location.href);
        if (hash) url.searchParams.set('v', hash);
        try {
            const response = await fetch(url.href, {
                cache: 'force-cache',
                headers: { 'X-AKE-Page-Cache': '1' }
            });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const markdown = await response.text();
            const body = await window.akeRenderMarkdown(markdown, url.href, 'tip-heading-');
            if ((automatic && !isHomeShown()) || navigation.settingsOpen || navigation.announcementOpen || onboarding.active) return;
            tipModalBody.replaceChildren(body);
            closeMobileMenu();
            navigation.announcementOpen = true;
            await nextTick();
            tipModalBody.scrollTop = 0;
            if (hash) storage.set(storageKey, hash);
        } catch (error) {
            console.warn(`无法加载网站公告：${url.pathname}`, error);
        }
    }

    async function showUpdatedTip() {
        if (tipCheckStarted) return;
        const { hash, storageKey } = currentTip();
        if (!hash || storage.get(storageKey) === hash) return;
        tipCheckStarted = true;
        try {
            await showTip({ automatic: true });
        } finally {
            if (storage.get(storageKey) !== hash) tipCheckStarted = false;
        }
    }

    navigation.openAnnouncement = showTip;
    navigation.closeAnnouncement = hideTip;

    function firstLoadTextTableHint() {
        return tr('common.firstLoadTextTableHint', null, '首次加载需要加载文本映射表，可能速度较慢');
    }

    function translateModuleField(module, field) {
        const key = module?.[field];
        return key ? tr(key, null, key) : '';
    }

    function renderLanguageOptions(select = modalLanguageSelect) {
        if (!select || !window.akeI18n) return;
        const current = config.language || window.akeI18n.getLanguage();
        select.replaceChildren();
        window.akeI18n.getSupportedLanguages().forEach(code => {
            const option = document.createElement('option');
            option.value = code;
            option.textContent = window.akeI18n.getLanguageLabel(code);
            if (code === current) option.selected = true;
            select.appendChild(option);
        });
        window.AKEUI?.refreshSelect(select);
    }

    function updateConfigurationChangesVisibility() {
        configurationChangesField.hidden = !modalShowVersionChanges.checked || !modalShowHiddenCheck.checked;
    }

    function updateComparisonFields(preferred) {
        updateConfigurationChangesVisibility();
        const enabled = modalShowVersionChanges.checked;
        document.getElementById('newTagScopeField').hidden = enabled;
        document.getElementById('comparisonBaselineField').hidden = !enabled;
        if (!window.akeDataSource?.getState()) return;
        const { versions, baseline } = window.akeDataSource.comparisonOptions(modalDataVersionSelect.value, preferred);
        modalComparisonBaseline.replaceChildren(...versions.map(item => new Option(item.id, item.id)));
        if (!baseline) modalComparisonBaseline.add(new Option(tr('versionDiff.noEarlier'), ''));
        modalComparisonBaseline.disabled = !baseline;
        modalComparisonBaseline.value = baseline?.id || '';
        window.AKEUI?.refreshSelect(modalComparisonBaseline);
        window.AKEUI?.refreshSelect(modalNewTagScope);
    }
    modalShowVersionChanges.addEventListener('change', () => updateComparisonFields(modalComparisonBaseline.value));
    modalDataVersionSelect.addEventListener('change', () => updateComparisonFields(''));

    function renderDataSourceSettings() {
        const dataState = window.akeDataSource?.getState?.();
        if (!modalDataVersionSelect || !modalDataBaseUrl) return;
        if (!dataState) {
            modalDataVersionSelect.disabled = true;
            modalDataBaseUrl.disabled = true;
            return;
        }
        modalDataBaseUrl.value = dataState.baseUrl;
        modalDataBaseUrl.disabled = Boolean(dataState.debugMode);
        modalDataVersionSelect.disabled = Boolean(dataState.debugMode);
        modalDataVersionSelect.replaceChildren();
        const latestVersion = dataState.manifest.versions.find(item => item.id === dataState.manifest.latest);
        const latestOption = document.createElement('option');
        latestOption.value = 'latest';
        latestOption.textContent = `${tr('settings.dataSource.latest')}\u00a0— ${latestVersion.gameVersion} / ${latestVersion.hotfixVersion}`;
        modalDataVersionSelect.appendChild(latestOption);
        const group = document.createElement('optgroup');
        group.label = tr('settings.dataSource.fixedVersions', null, '固定版本');
        dataState.manifest.versions.forEach(item => {
            const option = document.createElement('option');
            option.value = item.id;
            option.textContent = `${item.gameVersion} / ${item.hotfixVersion}`;
            group.appendChild(option);
        });
        modalDataVersionSelect.appendChild(group);
        modalDataVersionSelect.value = dataState.selection;
        window.AKEUI?.refreshSelect(modalDataVersionSelect);
        updateComparisonFields();
        if (dataSourceStatus) {
            const sourceText = dataState.debugLocal
                ? tr('settings.dataSource.debugLocal')
                : dataState.manifestSource === 'network'
                ? tr('settings.dataSource.online', null, '版本清单已从数据服务加载')
                : dataState.manifestSource === 'recent-cache'
                ? tr('settings.dataSource.cached', null, '正在使用最近获取的版本清单')
                : dataState.manifestSource === 'cache'
                ? tr('settings.dataSource.stale', null, '数据服务暂时不可用，正在使用上次的版本清单')
                : tr('settings.dataSource.fallback', null, '当前正在使用兼容版本配置');
            dataSourceStatus.textContent = `${sourceText} · ${dataState.baseUrl}`;
        }
    }

    function currentModuleRouteId(moduleId) {
        const rememberedRoute = moduleViewState?.getLastRoute(moduleId);
        if (rememberedRoute !== null && rememberedRoute !== undefined) return rememberedRoute;
        if (!config.keepUrlSync) return null;
        const params = new URLSearchParams(window.location.search);
        return params.get('plugin') === moduleId ? params.get('id') : null;
    }

    function dispatchModuleLifecycle(type, moduleId) {
        window.dispatchEvent(new CustomEvent(`ake:module-${type}`, {
            detail: { moduleId }
        }));
    }

    function stashMountedModule() {
        if (!mountedModuleId) return;
        const moduleId = mountedModuleId;
        const routeId = activeController ? activeController.context.routeId : currentModuleRouteId(moduleId);
        closeRawValueTip();
        moduleViewState?.deactivate(moduleId);
        dispatchModuleLifecycle('deactivate', moduleId);
        window.AKESidebarResize?.unmountModule();
        const visited = visitedPages.get(moduleId);
        if (visited) visited.routeId = routeId;
        if (visited?.cacheController && controllerReady) visited.controller = activeController;
        else activeController?.destroy();
        mountedModuleId = null;
        stopWatchingModule?.();
        stopWatchingModule = null;
        activeController = null;
        controllerReady = false;
    }

    function restoreStashedModule(moduleId) {
        const state = visitedPages.get(moduleId);
        if (!state) return null;
        mountedModuleId = moduleId;
        activeController = state.controller || null;
        controllerReady = Boolean(activeController);
        showPage(contentArea, state.component, { key: moduleId });
        window.AKESidebarResize?.mountModule(contentArea, moduleId);
        moduleViewState?.activate(moduleId, state.routeId);
        dispatchModuleLifecycle('activate', moduleId);
        return state;
    }

    function syncModuleNavigation(moduleId, loadResult, combatParams) {
        window.__akeRouter?.updateUrl(moduleId, loadResult.restored ? loadResult.routeId : null, { combatParams });
        if (loadResult.reused && !loadResult.restored && !activeController) {
            if (moduleId === 'v3_archive' && window.__akeArchiveController?.showOverview) {
                window.__akeArchiveController.showOverview();
            } else if (moduleId === 'v3_mission') {
                window.__akeMission?.showOverview();
            } else if (moduleId !== 'v3_archive') {
                window.AKEModuleOverview?.showRoot(moduleId);
            }
        }
    }

    function activateModuleScope(moduleId) {
        if (moduleId) {
            contentArea.dataset.akeModule = moduleId;
            document.body.dataset.akeModule = moduleId;
        } else {
            delete contentArea.dataset.akeModule;
            delete document.body.dataset.akeModule;
        }
    }

    function formatUpdatedAt(value) {
        const date = new Date(value);
        const locale = window.akeI18n.getLanguageInfo().htmlLang;
        return Number.isNaN(date.getTime()) ? value : date.toLocaleString(locale, { hour12: false });
    }

    function parseUpdateTime(value) {
        const raw = String(value || '').trim();
        if (!raw) return null;
        const normalized = raw.replace(' ', 'T');
        const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
        const date = new Date(hasTimezone ? normalized : `${normalized}+08:00`);
        return Number.isNaN(date.getTime()) ? null : date;
    }

    function formatCountdown(milliseconds) {
        let seconds = Math.max(0, Math.floor(milliseconds / 1000));
        const days = Math.floor(seconds / 86400);
        seconds %= 86400;
        const hours = Math.floor(seconds / 3600);
        seconds %= 3600;
        const minutes = Math.floor(seconds / 60);
        seconds %= 60;
        return [
            tr('common.time.days', { count: days }, `${days}d`),
            tr('common.time.hours', { count: hours }, `${hours}h`),
            tr('common.time.minutes', { count: minutes }, `${minutes}m`),
            tr('common.time.seconds', { count: seconds }, `${seconds}s`)
        ].join(' ');
    }

    function renderHomeCountdown() {
        const home = document.getElementById('homeUpdateCountdown');
        if (!home) return false;
        const version = window.akeVersion;
        const target = parseUpdateTime(version?.totime);
        if (!target) {
            home.textContent = tr('version.unavailable');
            return false;
        }
        home.replaceChildren();
        const remainingMs = target.getTime() - Date.now();
        if (remainingMs > 0) {
            const countdown = document.createElement('div');
            countdown.textContent = tr('version.countdown', { time: formatCountdown(remainingMs) });
            home.appendChild(countdown);
        }
        const description = String(version?.desc || '').trim();
        if (description) {
            const reason = document.createElement('div');
            reason.textContent = tr('version.updateReason', { desc: description }, `Update reason: ${description}`);
            home.appendChild(reason);
        } else if (remainingMs <= 0) {
            home.textContent = tr('version.unavailable');
        }
        return remainingMs > 0;
    }

    function startHomeCountdown() {
        if (!renderHomeCountdown()) {
            if (countdownTimer) clearInterval(countdownTimer);
            countdownTimer = null;
        } else if (!countdownTimer) {
            countdownTimer = setInterval(startHomeCountdown, 1000);
        }
    }

    function renderVersionInfo() {
        const version = window.akeVersion;
        const selectedDataVersion = window.akeDataSource?.getState?.()?.selected;
        const box = document.getElementById('appVersionInfo');
        if (!version) {
            if (box) box.textContent = tr('version.unavailable');
            renderHomeCountdown();
            return;
        }
        if (box) {
            box.replaceChildren();
            [
                tr('version.appLine', { version: version.appversion }),
                tr('version.gameLine', { version: selectedDataVersion?.gameVersion || '-' }),
                tr('version.hotfixLine', { version: selectedDataVersion?.hotfixVersion || '-' }),
                tr('version.updatedLine', { updatedAt: formatUpdatedAt(version.updatedAt), updatedBy: version.updatedBy ? ` (${version.updatedBy})` : '' })
            ].forEach(line => {
                const p = document.createElement('p');
                p.textContent = line;
                box.appendChild(p);
            });
        }
        startHomeCountdown();
    }

    function watchModuleUpdate(module, generation) {
        stopWatchingModule?.();
        stopWatchingModule = null;
        if (!menuPreferences.hasUnread(module)) return;
        const ready = () => {
            if (generation !== moduleLoadGeneration || mountedModuleId !== module.id) return;
            // Some adapters render an empty fallback after a required data request fails.
            if (window.akeMissingData?.hasMissing()) return;
            const pending = [...contentArea.querySelectorAll(':is(.ake-ui-state, [role="status"])[data-state="loading"]')]
                .some(state => !state.closest('[hidden]'));
            if (pending) return;
            const failed = [...contentArea.querySelectorAll('[data-state="error"], .ake-ui-state[role="alert"]')]
                .some(state => !state.closest('[hidden]'));
            if (failed) return;
            stopWatchingModule?.();
            stopWatchingModule = null;
            if (canOpenModule(module) && menuPreferences.markRead(module)) {
                renderModuleMenus();
            }
        };
        const observer = new MutationObserver(ready);
        observer.observe(contentArea, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'data-state', 'class'] });
        stopWatchingModule = () => observer.disconnect();
        ready();
    }

    function canOpenModule(module, directEntry) {
        return module && !module.disabled && isModuleUnlocked(module)
            && (!module.hidden || config.showHidden || Boolean(directEntry));
    }

    async function loadModuleContent(module, directEntry = null, combatParams) {
        const generation = ++moduleLoadGeneration;
        requestedModule = { module, directEntry };
        if (!canOpenModule(module, directEntry)) {
            show404Page(false);
            return false;
        }
        const visited = visitedPages.get(module.id);
        if (mountedModuleId === module.id && (!activeController || controllerReady)) {
            return { generation, reused: true, restored: Boolean(activeController), routeId: currentModuleRouteId(module.id) };
        }

        analytics.show(null);
        stashMountedModule();
        navigation.active = null;
        if (visited?.component && (!visited.createController || visited.controller)) {
            activateModuleScope(module.id);
            restoreStashedModule(module.id);
            return { generation, reused: true, restored: true, routeId: visited.routeId };
        }

        activateModuleScope(null);
        if (contentArea.firstElementChild) {
            showPage(contentArea, PageStatus, {
                state: 'loading',
                layout: 'page',
                title: tr('common.loadingModule'),
                message: firstLoadTextTableHint()
            });
        }
        try {
            window.configLoaded ??= loadRichTextConfig();
            const page = visited || loadPageModule(module.page);
            if (module.id !== 'search') void prepareModuleSearch();
            // The page and data snapshot can load independently. Mount only the current route.
            const [loaded] = await Promise.all([page, window.akeDataSource?.ready]);
            const component = visited?.component || loaded.default;
            const createController = loaded.createController;
            const cacheController = loaded.cacheController === true;
            if (generation !== moduleLoadGeneration) return false;

            const entryId = directEntry || visited?.routeId || null;
            activateModuleScope(module.id);
            dispatchModuleLifecycle('loading', module.id);
            visitedPages.set(module.id, { component, createController, cacheController, routeId: entryId });
            mountedModuleId = module.id;
            if (!createController && directEntry) {
                window.__deepLinkId = directEntry;
                if (combatParams) window.__deepLinkParams = combatParams;
            }
            showPage(contentArea, component, { key: module.id }, { cache: !createController || cacheController });
            if (generation !== moduleLoadGeneration) return false;
            window.akeDataSource?.rewriteDomAssets?.(contentArea);

            if (createController) {
                const controller = createModuleController(createController, module, entryId, contentArea, id => {
                    // Controllers may select a default while mounting. Publish the route on success.
                    if (mountedModuleId === module.id && controllerReady) window.__akeRouter.updateUrl(module.id, id);
                });
                activeController = controller;
                const success = await controller.mount();
                if (generation !== moduleLoadGeneration) return false;
                controllerReady = success;
                window.akeI18n?.translateDOM(contentArea);
                if (!success) {
                    navigation.active = module.id;
                    revealModule(module.id);
                    window.__akeRouter.updateUrl(module.id, entryId);
                    return false;
                }
                visitedPages.get(module.id).routeId = controller.context.routeId;
            }

            const routeId = visitedPages.get(module.id).routeId;
            window.AKESidebarResize?.mountModule(contentArea, module.id);
            moduleViewState?.activate(module.id, routeId);
            dispatchModuleLifecycle('activate', module.id);
            return { generation, restored: Boolean(visited || createController || directEntry), routeId };
        } catch (error) {
            if (generation !== moduleLoadGeneration) return false;
            stashMountedModule();
            activateModuleScope(null);
            showPage(contentArea, PageStatus, {
                state: 'error',
                layout: 'page',
                message: tr('errors.moduleLoad', { message: error.message })
            });
            return false;
        }
    }

    function sortModulesByPriority(modules) {
        return modules.sort((a, b) => a.priority - b.priority);
    }

    function filterModules(modules) {
        return modules.filter(module => !module.special && canOpenModule(module));
    }

    function renderModuleMenus() {
        if (!modulesReady) return;
        const describe = module => {
            const pinned = menuPreferences.isPinned(module);
            const unread = menuPreferences.hasUnread(module);
            return {
                ...module,
                label: translateModuleField(module, 'title'),
                summary: translateModuleField(module, 'description'),
                pinned,
                unread
            };
        };
        const visible = sortModulesByPriority(filterModules(allModules)).map(describe);
        navigation.configurable = visible;
        const byId = new Map(visible.map(module => [module.id, module]));
        const shortcuts = entryShortcuts.list().flatMap(entry => {
            const module = byId.get(entry.moduleId);
            if (!module?.page || module.externalUrl) return [];
            return [{
                id: entry.href,
                shortcut: entry.href,
                moduleId: entry.moduleId,
                entryId: entry.entryId,
                label: tr('nav.shortcutLabel', { module: module.label, entry: entry.entryLabel }),
                navIcon: module.navIcon,
                navIconScale: module.navIconScale,
                icon: module.icon
            }];
        });
        navigation.primary = menuPreferences.sort('primary', [...visible.filter(module => module.pinned), ...shortcuts]);
        const others = menuPreferences.sort('secondary', visible.filter(module => !module.pinned));
        navigation.categories = Object.entries(categoryIcons).map(([id, iconId]) => {
            const modules = others.filter(module => module.category === id);
            return {
                id, label: tr('nav.categories.' + id), modules,
                icon: byId.get(iconId),
                unread: modules.filter(module => module.unread).length
            };
        }).filter(group => group.modules.length);
        navigation.top = sortModulesByPriority(allModules.filter(module => module.special === 'top' && canOpenModule(module))).map(describe);
        navigation.bottom = allModules.filter(module => module.special === 'bottom' && canOpenModule(module));
        navigation.updatesEnabled = menuPreferences.updatesEnabled;
        navigation.ready = true;
    }

    function applyFilterAndRender() {
        renderModuleMenus();
        if (requestedModule && !canOpenModule(requestedModule.module, requestedModule.directEntry)) showHomePage();
    }

    navigation.setPinned = (module, pinned) => {
        menuPreferences.setPinned(module.id, pinned);
        renderModuleMenus();
        if (!pinned) revealModule(module.id);
    };

    function menuOrderWithDrop(group, id, targetId, after) {
        const pin = group === 'primary';
        const destination = sortModulesByPriority(allModules.filter(entry => !entry.special
            && entry.id !== id && menuPreferences.isPinned(entry) === pin));
        if (pin) {
            for (const entry of entryShortcuts.list()) {
                if (entry.href !== id) destination.push({ id: entry.href });
            }
        }
        const order = menuPreferences.sort(group, destination).map(entry => entry.id);
        const target = order.indexOf(targetId);
        const insertion = target < 0 ? order.length : target + Number(after);
        order.splice(insertion, 0, id);
        return order;
    }

    navigation.moveModule = (moduleId, group, targetId, after) => {
        if (group !== 'primary' && group !== 'secondary') return;
        const module = navigation.configurable.find(entry => entry.id === moduleId);
        if (!module || moduleId === targetId) return;

        const tutorialPosition = onboarding.beforeModuleDrop(moduleId);
        menuPreferences.move(module, group, menuOrderWithDrop(group, moduleId, targetId, after));
        renderModuleMenus();
        if (group === 'secondary') revealModule(moduleId);
        onboarding.afterModuleDrop(tutorialPosition);
    };

    navigation.resetLayout = () => {
        menuPreferences.resetLayout();
        navigation.expandCategory('');
        renderModuleMenus();
        revealModule(navigation.active);
    };

    navigation.getEntryShortcutSource = (element) => {
        if (!(element instanceof Element) || !contentArea.contains(element)) return null;
        const row = element.closest('[data-ake-shortcut-id]');
        const link = entryRouteFromTarget(element);
        const anchor = element.closest('a[href]');
        // Keep canvas and calendar panning independent of shortcut dragging.
        if (anchor?.hasAttribute('data-ake-local-select') && !row && !link) return null;
        const control = element.closest('button, input, select, textarea, [contenteditable="true"]');
        if (row && control && control !== row && row.contains(control) && !link) return null;
        const href = anchor instanceof HTMLAnchorElement && URL.canParse(anchor.href) ? new URL(anchor.href) : null;
        const localLink = href?.origin === location.origin && href.pathname === location.pathname;
        const moduleId = normalizeModuleRouteId(link?.plugin || (localLink && href.searchParams.get('plugin'))
            || (row && mountedModuleId));
        const id = link?.id || (localLink && href.searchParams.get('id')) || row?.dataset.akeShortcutId;
        const label = (link?.label || row?.dataset.akeShortcutLabel
            || row?.querySelector('.ake-ui-directory__item-title, .ake-ui-tree__item-title')?.textContent
            || (localLink && anchor.textContent) || '').trim();
        const module = allModules.find(entry => entry.id === moduleId);
        return id && label && module?.page && !module.special && canOpenModule(module) ? { moduleId, id, label } : null;
    };

    navigation.addEntryShortcut = ({ moduleId, id, label }, targetId, after) => {
        const module = allModules.find(entry => entry.id === moduleId);
        if (!module?.page || module.special || !canOpenModule(module)) return;
        const href = entryShortcuts.add(moduleId, id, label);
        if (href) {
            menuPreferences.setPrimaryOrder(menuOrderWithDrop('primary', href, targetId, after));
            renderModuleMenus();
            showToast(tr('nav.shortcutAdded'), 'info');
        } else {
            showToast(tr('nav.shortcutExists'), 'info');
        }
    };

    navigation.moveEntryShortcut = (href, targetId, after) => {
        if (href === targetId || !navigation.primary.some(entry => entry.shortcut === href)) return;
        menuPreferences.setPrimaryOrder(menuOrderWithDrop('primary', href, targetId, after));
        renderModuleMenus();
    };

    navigation.removeEntryShortcut = href => {
        entryShortcuts.remove(href);
        menuPreferences.removeFromPrimaryOrder(href);
        renderModuleMenus();
        showToast(tr('nav.shortcutRemoved'), 'info');
    };

    navigation.setUpdatesEnabled = enabled => {
        if (!modulesReady) return;
        menuPreferences.setUpdatesEnabled(enabled, allModules);
        renderModuleMenus();
    };

    window.addEventListener('storage', event => {
        if (event.storageArea !== window.localStorage) return;
        if (!event.key || event.key === entryTabKey()) {
            navigation.entryOpenMode = readEntryTabPreference();
            if (!pendingEntryTabs.has(entryTabKey())) displayEntryMode(navigation.entryOpenMode);
        }
        const layoutChanged = menuPreferences.sync(event.key);
        const shortcutsChanged = entryShortcuts.sync(event.key);
        if (layoutChanged || shortcutsChanged) renderModuleMenus();
    });

    async function selectMountedEntry(moduleId, entryId, generation, combatParams) {
        const registered = entrySelectors.get(moduleId);
        if (registered) await registered.ready;
        if (generation !== moduleLoadGeneration || mountedModuleId !== moduleId) return false;
        if (!combatParams && currentModuleRouteId(moduleId) === entryId) return true;
        if (activeController?.canSelectEntry) return activeController.selectEntry(entryId);
        if (registered) return registered.select(entryId, combatParams);
        const item = contentArea.querySelector(`:is(button, a[href][data-ake-local-select])[data-ake-shortcut-id="${CSS.escape(entryId)}"]`);
        if (!item || item.disabled) return false;
        item.click();
        return true;
    }

    async function openModule(module, { mobile = false, directEntry = null, params, onOpen } = {}) {
        if (mobile) closeMobileMenu();
        if (directEntry) {
            const deepLinkGeneration = moduleLoadGeneration + 1;
            window.__akeRouter.onDeepLinkNotFound = (notFoundId, isHidden) => {
                if (moduleLoadGeneration === deepLinkGeneration && mountedModuleId === module.id && notFoundId === directEntry) {
                    show404Page(isHidden);
                }
            };
        }
        // A link to the same skill or Buff may point to a different level or source.
        const combatParams = directEntry && ['v3_skill', 'v3_buff'].includes(module.id) ? params : undefined;
        const loaded = await loadModuleContent(module, directEntry, combatParams);
        if (!loaded || loaded.generation !== moduleLoadGeneration) return false;
        navigation.active = module.id;
        revealModule(module.id);
        if (directEntry && loaded.reused) {
            if (combatParams || loaded.routeId !== directEntry) {
                try {
                    const beforeSelection = currentTitleRoute;
                    const selected = await selectMountedEntry(module.id, directEntry, loaded.generation, combatParams);
                    if (loaded.generation !== moduleLoadGeneration) return false;
                    // The user may have picked another directory entry while the detail was loading.
                    if (currentTitleRoute !== beforeSelection && currentTitleRoute.id !== directEntry) return false;
                    if (selected === false) {
                        show404Page(false);
                        return false;
                    }
                } catch (error) {
                    if (loaded.generation === moduleLoadGeneration) showToast(tr('errors.moduleLoad', { message: error.message }), 'error');
                    return false;
                }
            }
            window.__akeRouter.updateUrl(module.id, directEntry, { combatParams });
        } else {
            syncModuleNavigation(module.id, loaded, combatParams);
        }
        if (!module.token && loaded.generation === moduleLoadGeneration && mountedModuleId === module.id) {
            analytics.show(module.id, moduleTitle(module.id));
            scheduleDocumentTitleRefresh();
        }
        onOpen?.();
        watchModuleUpdate(module, loaded.generation);
        return true;
    }

    navigation.open = (module, mobile = false) => openModule(module, { mobile });
    navigation.openEntryShortcut = async (entry, mobile = false) => {
        const module = allModules.find(item => item.id === entry.moduleId);
        if (!canOpenModule(module)) return false;
        const opened = await openModule(module, { mobile, directEntry: entry.entryId });
        if (opened && currentTitleRoute.id === entry.entryId && (entry.section || entry.kind === 'equip')) {
            const selector = entry.kind === 'equip'
                ? `[data-equip-piece="${CSS.escape(entry.id)}"]`
                : `#${CSS.escape(entry.kind)}-${CSS.escape(entry.section)}`;
            currentTitleRoute.target = { kind: entry.kind, selector };
            scheduleDocumentTitleRefresh();
        }
        return opened;
    };

    navigation.search = async (module, query, mobile = false) => {
        if (!query) {
            await navigation.open(module, mobile);
            return;
        }
        window.__akePendingSearchQuery = query;
        try {
            if (await navigation.open(module, mobile)) window.__akeSearchController?.search(query);
        } finally {
            if (window.__akePendingSearchQuery === query) delete window.__akePendingSearchQuery;
        }
    };

    function setTheme(themeName) {
        const requestedTheme = String(themeName || '').toLowerCase();
        const lowerTheme = themes.includes(requestedTheme) ? requestedTheme : 'light';
        currentTheme.value = lowerTheme;
        document.documentElement.dataset.akeTheme = lowerTheme;
        if (lowerTheme === 'light' || lowerTheme === 'classic') {
            themeLink.removeAttribute('href');
            themeLink.disabled = true;
        } else {
            const themeUrl = new URL(`/theme/${lowerTheme}.css`, window.location.href);
            themeUrl.searchParams.set('v', bootstrapVersion.appversion);
            themeLink.disabled = false;
            if (themeLink.href !== themeUrl.href) themeLink.href = themeUrl.href;
        }
        storage.set('akedata-theme', lowerTheme);
        if (modalThemeSelect) modalThemeSelect.value = lowerTheme;
        window.AKEUI?.refreshSelect(modalThemeSelect);
        refreshRenderedRichTextStyles();
    }

    function initTheme() {
        const savedTheme = storage.get('akedata-theme', 'light');
        setTheme(savedTheme);
    }

    // 等级输入校验
    function validateLevelInput(input, defaultValue, maxLevel = 90) {
        if (!input || input.trim() === '') return defaultValue;
        const parts = input.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n) && n >= 1 && n <= maxLevel);
        if (parts.length === 0) return defaultValue;
        const uniqueSorted = [...new Set(parts)].sort((a,b) => a-b);
        return uniqueSorted.join(',');
    }

    let enemyAttrSettingsSection = null;

    function updateLevelSettingsVisibility() {
        const section = document.getElementById('modalLevelsEnabled')?.closest('.app-section');
        const enabled = document.getElementById('modalLevelsEnabled');
        if (!section || !enabled) return;
        section.classList.toggle('is-disabled', !enabled.checked);
    }

    function resetLevelSettings() {
        modalLevelsEnabled.checked = true;
        modalCharacterLevels.value = '1,20,40,60,80,90';
        modalWeaponLevels.value = '1,20,40,60,80,90';
        modalEnemyLevels.value = '1,20,40,60,80,90';
        document.getElementById('modalSkillLevels').value = '1,9,10,11,12';
        updateLevelSettingsVisibility();
    }

    function ensureLevelSettingsResetButton() {
        const section = document.getElementById('modalLevelsEnabled')?.closest('.app-section');
        if (!section) return;
        section.classList.add('app-level-settings');
        const enabled = document.getElementById('modalLevelsEnabled');
        if (enabled && !enabled.dataset.akeLevelToggleBound) {
            enabled.dataset.akeLevelToggleBound = 'true';
            enabled.addEventListener('change', updateLevelSettingsVisibility);
        }
        if (!section.querySelector('#resetLevelSettingsBtn')) {
            const actions = document.createElement('div');
            actions.className = 'app-actions';
            const button = document.createElement('button');
            button.type = 'button';
            button.id = 'resetLevelSettingsBtn';
            button.className = 'ake-ui-button ake-ui-button--secondary';
            button.textContent = tr('settings.levels.reset');
            actions.append(button);
            section.append(actions);
            button.addEventListener('click', resetLevelSettings);
        }
        updateLevelSettingsVisibility();
    }

    function setEnemyAttrBodyVisible(visible) {
        const body = document.getElementById('modalEnemyAttrBody');
        if (!body) return;
        body.hidden = !visible;
        if (visible) void loadEnemyAttrOptions(body.querySelector('#modalEnemyAttrGrid'));
    }

    function ensureEnemyAttrSettingsSection() {
        if (enemyAttrSettingsSection?.isConnected) return enemyAttrSettingsSection;
        const levelsSection = document.getElementById('modalLevelsEnabled')?.closest('.app-section');
        if (!levelsSection) return null;
        const section = document.createElement('section');
        section.className = 'app-section';
        section.innerHTML = `
            <h4 class="app-section-title">
                <svg class="app-section-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16M8 4v4M16 10v4M11 16v4"/></svg>
                <span data-i18n="settings.enemyAttrs.title">默认显示怪物属性设置</span>
            </h4>
            <div class="app-field app-field--toggle">
                <label class="app-field-label" for="modalEnemyAttrEnabled" data-i18n="settings.enemyAttrs.enabled">激活设置：</label>
                <input class="ake-ui-switch" type="checkbox" id="modalEnemyAttrEnabled">
            </div>
            <div class="app-attr-body" id="modalEnemyAttrBody" hidden>
                <p class="app-help app-attr-settings__hint" data-i18n="settings.enemyAttrs.hint">部分属性已被弃用或尚未被启用，在勾选未默认选择的参数后请谨慎甄别</p>
                <div class="app-attr-grid" id="modalEnemyAttrGrid"><span class="app-attr-status" data-i18n="settings.enemyAttrs.loading">正在加载属性列表...</span></div>
                <div class="app-actions">
                    <button class="ake-ui-button ake-ui-button--secondary" id="resetEnemyAttrSettingsBtn" type="button" data-i18n="settings.enemyAttrs.reset">恢复怪物属性默认设置</button>
                </div>
            </div>`;
        levelsSection.insertAdjacentElement('afterend', section);
        window.akeI18n?.translateDOM(section);
        section.querySelector('#modalEnemyAttrEnabled')?.addEventListener('change', event => {
            setEnemyAttrBodyVisible(event.target.checked);
        });
        section.querySelector('#resetEnemyAttrSettingsBtn').addEventListener('click', resetEnemyAttrSettings);
        enemyAttrSettingsSection = section;
        return section;
    }

    function resetEnemyAttrSettings() {
        // A pending map request also reads this selection when it finishes.
        config.enemyAttrSettings = { enabled: false, types: [...DEFAULT_ENEMY_ATTR_TYPES] };
        renderEnemyAttrSettings();
    }

    function setEnemyAttrCheckboxes(types) {
        const grid = document.getElementById('modalEnemyAttrGrid');
        if (grid?.dataset.loaded !== 'true') return;
        const selected = new Set((Array.isArray(types) ? types : []).map(Number));
        grid.querySelectorAll('input[data-attr-type]').forEach(input => {
            input.checked = selected.has(Number(input.dataset.attrType));
        });
    }

    function renderEnemyAttrSettings() {
        const section = ensureEnemyAttrSettingsSection();
        if (!section) return;
        const { enabled, types } = config.enemyAttrSettings;
        section.querySelector('#modalEnemyAttrEnabled').checked = enabled;
        setEnemyAttrBodyVisible(enabled);
        setEnemyAttrCheckboxes(types);
    }

    async function loadEnemyAttrOptions(grid) {
        if (!grid || grid.dataset.loaded) return;
        grid.dataset.loaded = 'pending';
        try {
            const { ATTR_MAP: names = {}, ATTR_MAP_EN: enums = {} } = await window.akeLoadMaps();
            if (!grid.isConnected) return;
            const types = normalizeEnemyAttrTypes([...Object.keys(names), ...Object.keys(enums)]);
            if (!types.length) throw new Error('Missing attribute mappings');
            grid.replaceChildren();
            types.forEach(type => {
                const label = document.createElement('label');
                label.className = 'app-attr-option';
                const input = document.createElement('input');
                input.type = 'checkbox';
                input.dataset.attrType = String(type);
                const name = document.createElement('span');
                name.className = 'app-attr-option__name';
                name.textContent = `${type}. ${names[type] || enums[type]}`;
                label.append(input, name);
                if (enums[type] && names[type] && enums[type] !== names[type]) {
                    const id = document.createElement('span');
                    id.className = 'app-attr-option__id';
                    // Keep the exact identifier when copied, but allow wrapping between words.
                    enums[type].split(/(?=[A-Z])/).forEach((word, index) => {
                        if (index) id.append(document.createElement('wbr'));
                        id.append(word);
                    });
                    label.append(id);
                }
                grid.append(label);
            });
            grid.dataset.loaded = 'true';
            setEnemyAttrCheckboxes(config.enemyAttrSettings.types);
        } catch (error) {
            delete grid.dataset.loaded;
            if (!grid.isConnected) return;
            grid.replaceChildren();
            const status = document.createElement('span');
            status.className = 'app-attr-status';
            status.textContent = tr('settings.enemyAttrs.loadFailed');
            grid.append(status);
            console.warn('无法加载怪物属性列表。', error);
        }
    }

    function updateTokenStatus() {
        const statusEl = document.getElementById('tokenStatus');
        if (!statusEl) return;
        const tokenCount = config.unlockedTokens.length;
        if (tokenCount === 0) {
            statusEl.textContent = tr('settings.tokens.empty');
        } else {
            statusEl.textContent = tr('settings.tokens.count', { count: tokenCount });
        }
    }

    // The settings drawer can stay open while rotating the device or resizing the window.
    const pendingEntryTabs = new Map();
    function displayEntryMode(mode) {
        modalOpenEntriesInNewTab.value = mode;
        window.AKEUI?.refreshSelect(modalOpenEntriesInNewTab);
    }
    modalOpenEntriesInNewTab.addEventListener('change', () => {
        pendingEntryTabs.set(entryTabKey(), modalOpenEntriesInNewTab.value);
    });
    desktopLayout.addEventListener('change', () => {
        navigation.entryOpenMode = readEntryTabPreference();
        displayEntryMode(pendingEntryTabs.get(entryTabKey()) ?? navigation.entryOpenMode);
    });

    function openSettings() {
        if (navigation.settingsOpen || navigation.announcementOpen) return;
        settingsSnapshot = JSON.stringify(config);
        renderLanguageOptions();
        renderDataSourceSettings();
        if (modalLanguageSelect) modalLanguageSelect.value = config.language;
        modalThemeSelect.value = config.theme;
        window.AKEUI?.refreshSelect(modalLanguageSelect);
        window.AKEUI?.refreshSelect(modalThemeSelect);
        modalShowHiddenCheck.checked = config.showHidden;
        const modalShowExportCheck = document.getElementById('modalShowExportCheck');
        if (modalShowExportCheck) modalShowExportCheck.checked = config.showExportButton;
        modalShowConfigurationChanges.checked = config.showConfigurationChanges;
        if (modalShowVersionChanges) modalShowVersionChanges.checked = config.showVersionChanges;
        updateComparisonFields();
        if (modalNewTagScope) {
            modalNewTagScope.value = config.newTagScope;
            window.AKEUI?.refreshSelect(modalNewTagScope);
        }
        displayEntryMode(navigation.entryOpenMode);
        const modalKeepUrlSync = document.getElementById('modalKeepUrlSync');
        if (modalKeepUrlSync) modalKeepUrlSync.checked = config.keepUrlSync;
        modalLevelsEnabled.checked = config.levelSettings.enabled;
        modalCharacterLevels.value = config.levelSettings.characterLevels;
        modalWeaponLevels.value = config.levelSettings.weaponLevels;
        modalEnemyLevels.value = config.levelSettings.enemyLevels;

        const modalSkillLevels = document.getElementById('modalSkillLevels');
        if (modalSkillLevels) {
            const arr = config.levelSettings.skillLevels;
            const levels = [];
            if (Array.isArray(arr)) {
                arr.forEach((checked, idx) => { if (checked) levels.push(idx + 1); });
            }
            modalSkillLevels.value = levels.join(',');
        }

        const modalTokenInput = document.getElementById('modalTokenInput');
        if (modalTokenInput) {
            modalTokenInput.value = '';
        }
        updateTokenStatus();

        ensureLevelSettingsResetButton();
        renderEnemyAttrSettings();
        navigation.settingsOpen = true;
    }

    async function closeSettingsModal({ replayTutorial = false } = {}) {
        const reload = () => {
            if (!replayTutorial) {
                location.reload();
                return;
            }
            try {
                sessionStorage.setItem(tutorialReplayKey, 'true');
            } catch {
                showHomePage({ replayTutorial: true });
                return;
            }
            window.__akeRouter.stripUrl();
            location.reload();
        };
        let requiresReload = false;
        const current = window.akeDataSource?.getState();
        if (current && modalDataVersionSelect && modalDataBaseUrl) {
            const baseUrl = modalDataBaseUrl.value.trim() || current.defaultBaseUrl;
            const selection = modalDataVersionSelect.value || 'latest';
            if (baseUrl !== current.baseUrl || selection !== current.selection) {
                const warnInvalidUrl = () => {
                    showToast(tr('settings.dataSource.invalidUrl'), 'warning');
                    modalDataBaseUrl.focus();
                };
                if (modalDataBaseUrl.validity.typeMismatch) return warnInvalidUrl();
                try {
                    requiresReload = await window.akeDataSource.configure({ baseUrl, selection });
                } catch {
                    return warnInvalidUrl();
                }
            }
        }
        const enabled = modalLevelsEnabled.checked;
        let charLevels = modalCharacterLevels.value;
        let weaponLevels = modalWeaponLevels.value;
        let enemyLevels = modalEnemyLevels.value;

        // 校验
        charLevels = validateLevelInput(charLevels, '1,20,40,60,80,90', 90);
        weaponLevels = validateLevelInput(weaponLevels, '1,20,40,60,80,90', 90);
        enemyLevels = validateLevelInput(enemyLevels, '1,20,40,60,80,90', 100); // 敌人最大等级假设100

        config.levelSettings.enabled = enabled;
        config.levelSettings.characterLevels = charLevels;
        config.levelSettings.weaponLevels = weaponLevels;
        config.levelSettings.enemyLevels = enemyLevels;

        const modalSkillLevels = document.getElementById('modalSkillLevels');
        let skillLevelsStr = modalSkillLevels ? modalSkillLevels.value : '1,9,10,11,12';
        skillLevelsStr = validateLevelInput(skillLevelsStr, '1,9,10,11,12', 12);
        const skillLevelNums = skillLevelsStr.split(',').map(s => parseInt(s.trim(), 10));
        config.levelSettings.skillLevels = Array.from({ length: 12 }, (_, i) => skillLevelNums.includes(i + 1));

        storage.set('akedata-levelSettings', JSON.stringify(config.levelSettings));

        const enemyAttrEnabled = document.getElementById('modalEnemyAttrEnabled');
        if (enemyAttrEnabled) config.enemyAttrSettings.enabled = enemyAttrEnabled.checked;
        const enemyAttrGrid = document.getElementById('modalEnemyAttrGrid');
        if (enemyAttrGrid?.dataset.loaded === 'true') {
            config.enemyAttrSettings.types = [...enemyAttrGrid.querySelectorAll('input[data-attr-type]:checked')]
                .map(input => Number(input.dataset.attrType))
                .filter(Number.isInteger)
                .sort((a, b) => a - b);
        }
        if (enemyAttrEnabled || enemyAttrGrid) {
            storage.set('akedata-enemyAttrSettings', JSON.stringify(config.enemyAttrSettings));
        }

        const modalShowExportCheck = document.getElementById('modalShowExportCheck');
        if (modalShowExportCheck) {
            config.showExportButton = modalShowExportCheck.checked;
            storage.set('akedata-showExportButtonStable', config.showExportButton);
        }

        if (modalNewTagScope) {
            const nextScope = modalNewTagScope.value;
            requiresReload ||= nextScope !== config.newTagScope;
            config.newTagScope = nextScope;
            storage.set('akedata-newTagScope', nextScope);
        }
        if (modalShowVersionChanges) {
            const nextConfiguration = modalShowConfigurationChanges.checked;
            requiresReload ||= config.showVersionChanges && config.showConfigurationChanges !== nextConfiguration;
            config.showConfigurationChanges = nextConfiguration;
            storage.set('akedata-showConfigurationChanges', nextConfiguration);
            const wasShowingVersionChanges = config.showVersionChanges;
            config.showVersionChanges = modalShowVersionChanges.checked;
            storage.set('akedata-showVersionChanges', config.showVersionChanges);
            requiresReload = requiresReload || wasShowingVersionChanges !== config.showVersionChanges;
            if (config.showVersionChanges && modalComparisonBaseline.value) {
                const baseline = modalComparisonBaseline.value;
                requiresReload ||= baseline !== window.akeDataSource.getState()?.comparison?.baseline.id;
                window.akeDataSource.saveBaseline(baseline, modalDataVersionSelect.value);
            }
            if (settingsSnapshot && config.showVersionChanges && JSON.parse(settingsSnapshot).showHidden !== modalShowHiddenCheck.checked) {
                requiresReload = true;
            }
        }

        pendingEntryTabs.set(entryTabKey(), modalOpenEntriesInNewTab.value);
        for (const [key, mode] of pendingEntryTabs) setEntryOpenMode(mode, key);
        pendingEntryTabs.clear();

        const modalKeepUrlSync = document.getElementById('modalKeepUrlSync');
        if (modalKeepUrlSync) {
            const wasSync = config.keepUrlSync;
            config.keepUrlSync = modalKeepUrlSync.checked;
            storage.set('akedata-keepUrlSync', config.keepUrlSync);
            requiresReload = requiresReload || wasSync !== config.keepUrlSync;
        }

        // 主题
        const theme = modalThemeSelect.value;
        if (theme !== config.theme) {
            setTheme(theme);
        }

        // 隐藏模块
        const showHidden = modalShowHiddenCheck.checked;
        if (showHidden !== config.showHidden) {
            config.showHidden = showHidden;
            document.documentElement.classList.toggle('ake-show-hidden', showHidden);
            applyFilterAndRender();
            storage.set('akedata-showHidden', showHidden);
        }

        if (settingsSnapshot !== JSON.stringify(config)) {
            window.dispatchEvent(new CustomEvent('globalConfigChanged', { detail: { config } }));
        }
        navigation.settingsOpen = false;
        if (requiresReload) reload();
        else if (replayTutorial) showHomePage({ replayTutorial: true });
    }

    async function loadModulesFromManifest() {
        try {
            const path = 'plugin/manifest.json?v=' + encodeURIComponent(bootstrapVersion.appversion || '');
            const response = import.meta.env.DEV
                ? await fetch(path, { cache: 'no-store' })
                : await (window.akeFetch || fetch)(path);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const manifest = await response.json();
            if (!Array.isArray(manifest)) throw new Error('Invalid module manifest');
            return manifest
                .filter(m => m?.id && m.title)
                .map(m => ({
                    ...m,
                    category: Object.hasOwn(categoryIcons, m.category) ? m.category : 'more',
                    externalUrl: typeof m.externalUrl === 'string' && m.externalUrl.startsWith('https://')
                        ? m.externalUrl
                        : null,
                    priority: Number.isFinite(Number(m.priority)) ? Number(m.priority) : 999,
                    updateMarker: typeof m.updateMarker === 'string' ? m.updateMarker.trim() : '',
                    hidden: m.hidden === true,
                    disabled: m.disabled === true,
                    token: m.token || null
                }))
                .filter(m => !m.disabled && (m.page || m.externalUrl));
        } catch (err) {
            await window.akeI18n?.ready;
            navigation.error = tr('errors.moduleManifestRead').replace(/<br\s*\/?>/gi, '\n');
            return null;
        }
    }

    function isModuleUnlocked(module) {
        if (!module.token) return true;
        return config.unlockedTokens.includes(module.token);
    }

    window.hyperlinkConfig = {};
    window.textstyleConfig = {};

    const RAW_IMAGE_ROOT = '/public/images/assets/beyond/dynamicassets/gameplay/ui/';
    const IMAGE_PATH_PREFIXES = [
        ['weapon/full/', 'sprites/gachaweapon/'],
        ['weapon/iconbig/', 'sprites/itemiconbig/'],
        ['weapon/icon/', 'sprites/itemiconbig/'],
        ['item/itemiconbig/', 'sprites/itemiconbig/'],
        ['item/itemicon/', 'sprites/itemiconbig/'],
        ['item/itemtips/', 'sprites/itemtips/'],
        ['equip/iconbig/', 'sprites/itemiconbig/'],
        ['equip/icon/', 'sprites/itemiconbig/'],
        ['character/charremoteicon/', 'sprites/charremoteicon/'],
        ['character/charpic/', 'sprites/charpic/'],
        ['character/skillicon/', 'sprites/skillicon/'],
        ['character/spaceshipskillicon/', 'sprites/spaceshipskillicon/'],
        ['character/businesscardbg/', 'sprites/businesscardbg/'],
        ['character/charprofessionicon/', 'sprites/charprofessionicon/'],
        ['character/elementicon/', 'sprites/elementicon/'],
        ['character/imagepoaster/', 'textures/spaceship/imageposter/'],
        ['enemy/monstericonbig/', 'sprites/monstericonbig/'],
        ['enemy/monstericon/', 'sprites/monstericonbig/'],
        ['achievement/medaliconbig/', 'sprites/medaliconbig/'],
        ['activity/', 'sprites/activity/'],
        ['BuffIcon/', 'sprites/bufficon/'],
        ['bufficon/', 'sprites/bufficon/'],
        ['Common/', 'sprites/common/'],
        ['common/', 'sprites/common/'],
        ['dungeon/', 'sprites/dungeon/'],
        ['TermIcon/', 'sprites/termicon/'],
        ['Inn/Type/', 'sprites/inn/type/'],
        ['inn/type/', 'sprites/inn/type/'],
        ['contingencycontract/', 'sprites/contingencycontract/']
    ];

    window.resolveImagePath = function(path) {
        const source = String(path || '').replace(/\\/g, '/');
        if (!source || /^(?:data:|blob:|https?:\/\/)/i.test(source)) return source;
        const absolute = source.startsWith('/') ? source : `/${source}`;
        if (absolute.startsWith(RAW_IMAGE_ROOT)) return absolute;
        if (!absolute.startsWith('/public/images/')) return absolute;
        const relative = absolute.slice('/public/images/'.length);
        for (const [legacy, current] of IMAGE_PATH_PREFIXES) {
            if (relative.startsWith(legacy)) {
                return `${RAW_IMAGE_ROOT}${current}${relative.slice(legacy.length)}`;
            }
        }
        return absolute;
    };

    function resolveRichTextImageUrl(path) {
        const migrated = window.resolveImagePath(path);
        return window.akeDataSource?.resolveImageUrl(migrated) || migrated;
    }

    function normalizeTableImagePath(path) {
        if (!path) return '';
        const value = String(path).replace(/^\/?public\/images\//, '');
        return window.resolveImagePath(`/public/images/${value}${value.includes('.') ? '' : '.png'}`);
    }

    function normalizeHyperlinkTable(table) {
        return Object.fromEntries(Object.entries(table || {}).map(([id, row]) => [id, {
            name: row.name?.text || '',
            desc: row.desc?.text || '',
            iconPath: normalizeTableImagePath(row.iconPath),
            styleid: row.richTextId || ''
        }]));
    }

    function normalizeRichTextStyleTable(table) {
        const result = {};
        Object.entries(table || {}).forEach(([id, row]) => {
            const style = { color: [], image: [], scale: [], mark: [] };
            (row.preDef || []).slice(0, 2).forEach((definition, index) => {
                const color = String(definition).match(/<color=([^>]+)>/);
                const image = String(definition).match(/<image="([^"]+)"\s+scale=([0-9.]+)>/);
                const mark = String(definition).match(/<mark=([^>]+)>/);
                if (color) style.color[index] = color[1];
                if (mark) style.mark[index] = mark[1];
                if (image) {
                    style.image[index] = normalizeTableImagePath(image[1]);
                    style.scale[index] = Number(image[2]);
                }
            });
            if (style.color.length || style.image.length || style.scale.length || style.mark.length) result[id] = style;
        });
        return result;
    }

    // RichTextStyleTable slots map to the browser themes used by the data site.
    function richTextStyleSlot() {
        return config.theme === 'dark' ? 1 : 0;
    }

    function richTextStyleValue(styleDef, field) {
        const values = styleDef?.[field];
        return Array.isArray(values) ? values[richTextStyleSlot()] ?? null : null;
    }

    function escapeRichTextAttribute(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    function refreshRenderedRichTextStyles() {
        const textstyleCfg = window.textstyleConfig || {};
        document.querySelectorAll('[data-ake-rich-style-id]').forEach(element => {
            const styleDef = textstyleCfg[element.dataset.akeRichStyleId];
            if (!styleDef) return;
            const color = richTextStyleValue(styleDef, 'color');
            const mark = richTextStyleValue(styleDef, 'mark');
            if (color) element.style.color = color;
            else element.style.removeProperty('color');
            if (mark) element.style.backgroundColor = mark;
            else element.style.removeProperty('background-color');
        });
    }

    const ENTRY_MODULE_ALIASES = Object.freeze({
        archive: 'v3_archive', shop: 'v3_shop', mission: 'v3_mission',
        region: 'region', baker: 'baker',
        'season-tower': 'season_tower'
    });
    function entryUrl(plugin, id) {
        const url = new URL(window.location.href);
        url.search = '';
        url.hash = '';
        url.searchParams.set('plugin', normalizeModuleRouteId(plugin));
        if (id != null && id !== '') url.searchParams.set('id', String(id));
        return url.href;
    }

    function entryAttributes(plugin, id, label) {
        const attributes = {
            href: entryUrl(plugin, id),
            'data-ake-entry-plugin': normalizeModuleRouteId(plugin),
            'data-ake-entry-id': String(id ?? '')
        };
        if (label) attributes['data-ake-entry-label'] = String(label);
        return attributes;
    }

    // A real link with a module-owned left-click action, e.g. selecting a directory row.
    function selectionAttributes(plugin, id) {
        return { href: entryUrl(plugin, id), 'data-ake-local-select': 'true' };
    }

    function entryRouteFromTarget(target) {
        if (!(target instanceof Element)) return null;
        const explicit = target.closest('[data-ake-entry-plugin][data-ake-entry-id]');
        if (!explicit) return null;
        const nestedControl = target.closest([
            'a[href]', 'button', 'input', 'select', 'textarea', 'summary', 'audio', 'video',
            '[role="button"]', '[contenteditable="true"]', '[data-action]',
            '[data-ake-popover-trigger]', '[data-ake-popover-pinnable]', '.ake-ui-popover', '.tag-hyperlink'
        ].join(','));
        if (nestedControl && nestedControl !== explicit && explicit.contains(nestedControl)) return null;
        return {
            plugin: normalizeModuleRouteId(explicit.dataset.akeEntryPlugin),
            id: explicit.dataset.akeEntryId,
            label: explicit.dataset.akeEntryLabel || explicit.textContent
        };
    }

    window.__akeRouter = {
        updateUrl(plugin, id, options) {
            const normalizedPlugin = normalizeModuleRouteId(plugin);
            if (mountedModuleId !== normalizedPlugin) return;
            // A document directory can already be showing its default or cached page.
            if (!id) {
                id = contentArea.querySelector('[data-ake-current-page]')?.dataset.akeCurrentPage;
            }
            const nextId = id ? String(id) : '';
            if (currentTitleRoute.plugin !== normalizedPlugin || currentTitleRoute.id !== nextId) {
                currentTitleRoute = { plugin: normalizedPlugin, id: nextId };
            }
            scheduleDocumentTitleRefresh();
            moduleViewState?.route(normalizedPlugin, id, options);
            if (!config.keepUrlSync) return;
            const params = new URLSearchParams();
            if (normalizedPlugin) params.set('plugin', normalizedPlugin);
            if (id) params.set('id', id);
            // Re-syncing the mounted entry must keep its level or exact Buff
            // application, without leaking the context into another entry.
            if (id && !options?.resetCombatContext && ['v3_skill', 'v3_buff'].includes(normalizedPlugin)) {
                const current = options?.combatParams ?? new URLSearchParams(window.location.search);
                if (current.get('plugin') === normalizedPlugin && current.get('id') === String(id)) {
                    const keys = normalizedPlugin === 'v3_skill' ? ['level']
                        : ['fromSkill', 'fromLevel', 'fromPath', 'fromIndex'];
                    for (const key of keys) if (current.has(key)) params.set(key, current.get(key));
                }
            }
            const qs = params.toString();
            const newUrl = window.location.pathname + (qs ? '?' + qs : '');
            const currentState = history.state && typeof history.state === 'object' ? history.state : {};
            history.replaceState({ ...currentState, akeModuleSession: true }, '', newUrl);
        },
        clearUrl() {
            if (!config.keepUrlSync) return;
            history.replaceState(null, '', window.location.pathname);
        },
        stripUrl() {
            history.replaceState(null, '', window.location.pathname);
        },
        normalizeModuleId: normalizeModuleRouteId,
        registerEntrySelector(plugin, select, ready) {
            entrySelectors.set(normalizeModuleRouteId(plugin), { select, ready });
        },
        registerDirectoryEntrySelector(plugin, find, select, ready) {
            this.registerEntrySelector(plugin, id => {
                const entry = find(id);
                if (!entry || (entry.hidden && !config.showHidden)) return false;
                const selector = `[data-ake-shortcut-id="${CSS.escape(id)}"]`;
                for (const list of contentArea.querySelectorAll('.ake-ui-directory__list')) {
                    window.AKEUI.setDirectoryItemActive(list, list.querySelector(selector));
                }
                select(entry);
                return true;
            }, ready);
        },
        async openItem(id, viewerTop) {
            const module = allModules.find(row => row.id === 'v3_item');
            if (!module) return;
            await openModule(module, {
                onOpen: () => contentArea.querySelector('[data-ake-v3-module="item"]')?.dispatchEvent(
                    new CustomEvent('ake-select-item', { detail: { id, viewerTop } })
                )
            });
        },
        entryUrl,
        entryAttributes,
        selectionAttributes
    };

    const MODULE_ROUTE_ALIASES = Object.freeze({
        farming: 'inn',
        weapon: 'v3_weapon',
        v2_weapon: 'v3_weapon',
        character: 'v3_character',
        v2_character: 'v3_character',
        enemy: 'v3_enemy',
        v2_enemy: 'v3_enemy',
        equip: 'v3_equip',
        v2_equip: 'v3_equip',
        item: 'v3_item',
        v2_item: 'v3_item',
        achievement: 'v3_achievement',
        dungeon: 'v3_dungeon',
        v2_dungeon: 'v3_dungeon',
        activity: 'v3_activity',
        cc: 'v3_cc',
        v2_cc: 'v3_cc',
        skill: 'v3_skill',
        skill_v2: 'v3_skill',
        buff: 'v3_buff'
    });

    function normalizeModuleRouteId(moduleId) {
        const normalized = String(moduleId || '');
        if (Object.hasOwn(MODULE_ROUTE_ALIASES, normalized)) return MODULE_ROUTE_ALIASES[normalized];
        if (Object.hasOwn(ENTRY_MODULE_ALIASES, normalized)) return ENTRY_MODULE_ALIASES[normalized];
        return normalized;
    }

    // Remember the link during capture. A module may still handle it locally
    // (e.g. focus a recipe node) and cancel navigation before the bubble phase.
    const entryClicks = new WeakMap();
    function linkedEntry(target, anchor, local) {
        const entry = entryRouteFromTarget(target);
        if (!anchor) return entry;
        if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute('download')
            || (anchor.target && anchor.target !== '_self') || !URL.canParse(anchor.href)) return null;
        if (!entry && (local || !contentArea.contains(anchor) || !anchor.getAttribute('href').includes('?')
            || anchor.matches('.ake-ui-directory__item, [data-ake-entry-plugin]'))) return null;
        const url = new URL(anchor.href);
        if (url.origin !== location.origin || (url.pathname !== location.pathname && url.pathname !== '/') || url.hash) return null;
        const params = url.searchParams;
        const plugin = normalizeModuleRouteId(params.get('plugin'));
        const id = params.get('id');
        if (!plugin || (!entry && !id)) return null;
        if (entry && (plugin !== entry.plugin || (id || '') !== entry.id)) return null;
        params.set('plugin', plugin);
        return { plugin, id, params, href: url.href };
    }

    document.addEventListener('click', event => {
        const anchor = event.target.closest?.('a[href]');
        const local = anchor?.hasAttribute('data-ake-local-select');
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
            // Let the browser handle the link without also selecting it in this tab.
            if (local) event.stopPropagation();
            return;
        }
        if (event.defaultPrevented) return;
        if (local) event.preventDefault();
        const route = linkedEntry(event.target, anchor, local);
        if (!route?.plugin) return;
        const newTab = navigation.entryOpenMode === 'always'
            || (navigation.entryOpenMode === 'cross-module' && route.plugin !== mountedModuleId);
        if (!event.isTrusted || !newTab || event.target.closest?.('[data-ake-entry-target="self"]')
            || onboarding.isTutorialEntry(route.plugin, route.id)) {
            if (anchor && !local) entryClicks.set(event, route);
            return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        const opened = window.open(route.href || entryUrl(route.plugin, route.id), '_blank', 'noopener');
        if (opened) opened.opener = null;
    }, true);

    document.addEventListener('click', event => {
        if (event.defaultPrevented) return;
        const route = entryClicks.get(event);
        if (!route) return;
        const module = allModules.find(item => item.id === route.plugin);
        if (!module?.page || module.externalUrl) return;
        event.preventDefault();
        void openModule(module, { directEntry: route.id, params: route.params });
    });

    new MutationObserver(scheduleDocumentTitleRefresh).observe(contentArea, {
        childList: true,
        subtree: true,
        characterData: true
    });

    function replaceRouteQuery(urlParams) {
        const query = urlParams.toString();
        const currentState = history.state && typeof history.state === 'object' ? history.state : null;
        history.replaceState(currentState, '', window.location.pathname + (query ? `?${query}` : ''));
    }

    function loadRichTextConfig() {
        return Promise.all([
            window.AKEV3.table('HyperlinkTextTable').then(normalizeHyperlinkTable).then(cfg => window.hyperlinkConfig = cfg).catch(() => {}),
            window.AKEV3.table('RichTextStyleTable', undefined, { hydrate: false }).then(normalizeRichTextStyleTable).then(cfg => {
                window.textstyleConfig = cfg;
                refreshRenderedRichTextStyles();
                return cfg;
            }).catch(() => {})
        ]);
    }

    window.renderRawValueTip = function(displayValue, rawValue, variableName) {
        const details = rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue)
            ? rawValue
            : { rawValue, value: rawValue, name: variableName, changed: false };
        if (details.rawValue === undefined || details.rawValue === null || details.rawValue === '') return String(displayValue);
        const escape = (s) => String(s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/\r\n?|\n/g, '&#10;');
        const displayNumber = value => {
            if (!Number.isFinite(value)) return String(value);
            if (Object.is(value, -0)) return '0';
            return Number.isInteger(value) ? String(value) : String(Number(value.toPrecision(15)));
        };
        const displayRawValue = value => {
            if (value === null || value === undefined) return '';
            if (typeof value === 'number') return displayNumber(value);
            if (typeof value !== 'object') return String(value);
            for (const key of ['value', 'valueFloat', 'valueDouble', 'valueInt', 'floatValue', 'paramValue', 'attrValue', 'text']) {
                if (value[key] !== undefined && value[key] !== value) return displayRawValue(value[key]);
            }
            try { return JSON.stringify(value); } catch { return ''; }
        };
        const displayFormula = value => String(value).replace(
            /(^|[^\w.])(-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(?=$|[^\w.])/gi,
            (match, prefix, number) => `${prefix}${displayNumber(Number(number))}`
        );
        const rawText = displayRawValue(details.changed && details.expression ? details.expression : details.rawValue);
        let title;
        if (details.changed) {
            const formulaFallbacks = config.language === 'CH'
                ? { formula: '公式：{value}', expression: '表达式：{value}', bindings: '代入：{value}', result: '结果：{value}' }
                : config.language === 'TC'
                    ? { formula: '公式：{value}', expression: '表達式：{value}', bindings: '代入：{value}', result: '結果：{value}' }
                    : { formula: 'Formula: {value}', expression: 'Expression: {value}', bindings: 'Values: {value}', result: 'Result: {value}' };
            const lines = [];
            if (details.name) lines.push(String(details.name));
            lines.push(tr('common.rawValue', { value: rawText }));
            if (details.formula) {
                const formula = displayFormula(details.formula);
                lines.push(tr('common.formula', { value: formula }, formulaFallbacks.formula.replace('{value}', formula)));
            }
            else if (details.expression) lines.push(tr('common.expression', { value: details.expression }, formulaFallbacks.expression.replace('{value}', details.expression)));
            if (details.bindings && Object.keys(details.bindings).length) {
                const bindings = Object.entries(details.bindings).map(([key, value]) => `${key}=${displayRawValue(value)}`).join(', ');
                lines.push(tr('common.bindings', { value: bindings }, formulaFallbacks.bindings.replace('{value}', bindings)));
            }
            const resultText = displayRawValue(details.value ?? details.rawValue);
            lines.push(tr('common.resultValue', { value: resultText }, formulaFallbacks.result.replace('{value}', resultText)));
            title = lines.join('\n');
        } else {
            title = details.name
                ? tr('common.rawValueWithName', { name: details.name, value: rawText })
                : tr('common.rawValue', { value: rawText });
        }
        return `<span class="raw-value-tip" role="button" tabindex="0" aria-expanded="false" data-raw-value-tip="${escape(title)}">${displayValue}</span>`;
    };

    const rawValueTooltip = document.createElement('div');
    rawValueTooltip.className = 'raw-value-popover ake-ui-popover';
    rawValueTooltip.dataset.position = 'manual';
    rawValueTooltip.dataset.placement = 'bottom';
    rawValueTooltip.setAttribute('role', 'tooltip');
    rawValueTooltip.setAttribute('aria-hidden', 'true');
    document.body.appendChild(rawValueTooltip);
    let rawValueAnchor = null;

    function closeRawValueTip() {
        if (rawValueAnchor) rawValueAnchor.setAttribute('aria-expanded', 'false');
        rawValueAnchor = null;
        rawValueTooltip.classList.remove('visible');
        rawValueTooltip.setAttribute('aria-hidden', 'true');
    }

    function positionRawValueTip() {
        if (!rawValueAnchor?.isConnected) {
            closeRawValueTip();
            return;
        }
        const anchorRect = rawValueAnchor.getBoundingClientRect();
        const tooltipRect = rawValueTooltip.getBoundingClientRect();
        const gap = 10;
        const margin = 10;
        let left = anchorRect.left + anchorRect.width / 2 - tooltipRect.width / 2;
        left = Math.max(margin, Math.min(left, window.innerWidth - tooltipRect.width - margin));
        let top = anchorRect.bottom + gap;
        let placement = 'bottom';
        if (top + tooltipRect.height > window.innerHeight - margin && anchorRect.top >= tooltipRect.height + gap + margin) {
            top = anchorRect.top - tooltipRect.height - gap;
            placement = 'top';
        }
        rawValueTooltip.style.left = `${Math.round(left)}px`;
        rawValueTooltip.style.top = `${Math.max(margin, Math.round(top))}px`;
        rawValueTooltip.dataset.placement = placement;
        window.AKEUI?.positionPopoverArrow(rawValueTooltip, rawValueAnchor);
    }

    function openRawValueTip(anchor) {
        if (rawValueAnchor && rawValueAnchor !== anchor) rawValueAnchor.setAttribute('aria-expanded', 'false');
        rawValueAnchor = anchor;
        rawValueAnchor.setAttribute('aria-expanded', 'true');
        rawValueTooltip.textContent = anchor.dataset.rawValueTip || '';
        rawValueTooltip.classList.add('visible');
        rawValueTooltip.setAttribute('aria-hidden', 'false');
        positionRawValueTip();
    }

    document.addEventListener('click', event => {
        const anchor = event.target.closest('.raw-value-tip');
        if (anchor) {
            event.stopPropagation();
            openRawValueTip(anchor);
            return;
        }
        if (!event.target.closest('.raw-value-popover')) closeRawValueTip();
    }, true);

    document.addEventListener('keydown', event => {
        const anchor = event.target.closest?.('.raw-value-tip');
        if (anchor && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            openRawValueTip(anchor);
        } else if (event.key === 'Escape') {
            closeRawValueTip();
        }
    });

    window.addEventListener('resize', positionRawValueTip);
    window.addEventListener('scroll', positionRawValueTip, true);

    window.parseText = function(text, baseImagePath = '/public/images/', depth = 0) {
        if (!text) return '';
        text = (depth === 0 ? normalizeGameText(text) : String(text)).replace(/\\r\\n|\\n|\\r/g, '\n').replace(/\r\n?/g, '\n');
        let result = '';
        let i = 0;
        const len = text.length;
        const hyperlinkCfg = window.hyperlinkConfig || {};
        const textstyleCfg = window.textstyleConfig || {};

        while (i < len) {
            if (text[i] === '\n') {
                result += '<br>';
                i++;
            } else if (text[i] === '<') {
                if (text.slice(i, i + 6).toLowerCase() === '<image') {
                    const endIdx = text.indexOf('>', i);
                    if (endIdx === -1) { result += text[i]; i++; continue; }
                    const image = gameImageTagPattern.exec(text.slice(i, endIdx + 1))?.groups;
                    if (image) {
                        const path = image.path.includes('.') ? image.path : image.path + '.png';
                        const source = resolveRichTextImageUrl(`${baseImagePath}${path}`);
                        const sizing = image.scale
                            ? `style="transform: scale(${image.scale});"`
                            : `width="${image.width}" height="${image.height}"`;
                        result += `<img src="${escapeRichTextAttribute(source)}" ${sizing} class="inline-icon" alt="">`;
                    }
                    i = endIdx + 1;
                    continue;
                }
                else if (text[i+1] === '@' || text[i+1] === '#') {
                    const prefix = text[i+1];
                    const tagNameEnd = text.indexOf('>', i);
                    if (tagNameEnd === -1) { result += text[i]; i++; continue; }
                    const tagName = text.substring(i+2, tagNameEnd);
                    let depthCounter = 1;
                    let pos = tagNameEnd + 1;
                    while (pos < len) {
                        if (text[pos] === '<') {
                            if (text.substr(pos, 3) === '</>') {
                                depthCounter--;
                                if (depthCounter === 0) {
                                    const innerContent = text.substring(tagNameEnd + 1, pos);
                                    const renderedInner = window.parseText(innerContent, baseImagePath, depth + 1);
                                    let tagResult = '';
                                    if (prefix === '@') {
                                        const styleDef = textstyleCfg?.[tagName];
                                        if (!styleDef) {
                                            tagResult = tagName.includes('info') ? `<span style="color: #999999;">${renderedInner}</span>` : renderedInner;
                                        } else {
                                            const color = richTextStyleValue(styleDef, 'color');
                                            const image = richTextStyleValue(styleDef, 'image');
                                            const scale = richTextStyleValue(styleDef, 'scale') ?? 1;
                                            const mark = richTextStyleValue(styleDef, 'mark');
                                            const textStyle = `${color ? `color: ${color};` : ''}${mark ? `background-color: ${mark};` : ''}`;
                                            const styleIdAttribute = ` data-ake-rich-style-id="${escapeRichTextAttribute(tagName)}"`;
                                            if (image) {
                                                tagResult = `<span class="textstyle-icon-text"><img src="${escapeRichTextAttribute(resolveRichTextImageUrl(image))}" style="transform: scale(${scale});" alt=""><span${styleIdAttribute} style="${escapeRichTextAttribute(textStyle)}">${renderedInner}</span></span>`;
                                            } else {
                                                tagResult = textStyle ? `<span${styleIdAttribute} style="${escapeRichTextAttribute(textStyle)}">${renderedInner}</span>` : renderedInner;
                                            }
                                        }
                                    } else {
                                        if (depth >= 2) {
                                            tagResult = renderedInner;
                                        } else {
                                            const hyperDef = hyperlinkCfg?.[tagName];
                                            if (hyperDef) {
                                                const styleid = hyperDef.styleid;
                                                const styleDef = styleid ? textstyleCfg?.[styleid] : null;
                                                const color = richTextStyleValue(styleDef, 'color');
                                                const styleImage = richTextStyleValue(styleDef, 'image');
                                                const styleScale = richTextStyleValue(styleDef, 'scale') ?? 1;
                                                const mark = richTextStyleValue(styleDef, 'mark');
                                                const textStyle = `${color ? `color: ${color};` : ''}${mark ? `background-color: ${mark};` : ''}`;
                                                const image = hyperDef.iconPath || styleImage;
                                                const scale = hyperDef.iconPath ? 1.25 : styleScale;
                                                const iconHtml = image
                                                    ? `<img src="${escapeRichTextAttribute(resolveRichTextImageUrl(image))}" style="transform: scale(${scale}); width: auto; height: 1em; display: inline-block; vertical-align: middle; margin-right: 0.15em;" alt="">`
                                                    : '';
                                                const styleIdAttribute = styleid ? ` data-ake-rich-style-id="${escapeRichTextAttribute(styleid)}"` : '';
                                                const linkHtml = `<span class="tag-hyperlink" data-tag-id="${escapeRichTextAttribute(tagName)}"${styleIdAttribute}${textStyle ? ` style="${escapeRichTextAttribute(textStyle)}"` : ''}>${renderedInner}</span>`;
                                                tagResult = iconHtml
                                                    ? `<span class="textstyle-icon-text">${iconHtml}${linkHtml}</span>`
                                                    : linkHtml;
                                            } else {
                                                tagResult = renderedInner;
                                            }
                                        }
                                    }
                                    result += tagResult;
                                    i = pos + 3;
                                    break;
                                }
                                pos += 3;
                            } else if (text[pos+1] === '@' || text[pos+1] === '#') {
                                depthCounter++;
                                pos++;
                            } else {
                                pos++;
                            }
                        } else {
                            pos++;
                        }
                    }
                    if (pos >= len) {
                        i = tagNameEnd + 1;
                    }
                    continue;
                } else {
                    result += text[i];
                    i++;
                }
            } else {
                result += text[i];
                i++;
            }
        }
        return result;
    };

    // 富文本词条浮窗链
    let activeTooltipLevel = 0;
    let hyperlinkTooltipPinned = false;
    let hyperlinkTooltipCloseTimer = 0;
    let hyperlinkTooltipPositionFrame = 0;
    const hyperlinkTooltipStack = [tooltip1, tooltip2].map(element => ({
        element,
        anchor: null
    }));

    function cancelHyperlinkTooltipClose() {
        if (!hyperlinkTooltipCloseTimer) return;
        clearTimeout(hyperlinkTooltipCloseTimer);
        hyperlinkTooltipCloseTimer = 0;
    }

    function scheduleHyperlinkTooltipClose() {
        cancelHyperlinkTooltipClose();
        hyperlinkTooltipCloseTimer = window.setTimeout(() => {
            hyperlinkTooltipCloseTimer = 0;
            if (hyperlinkTooltipPinned) return;
            if (hyperlinkTooltipStack.some(({ element }) => element.matches(':hover'))
                || document.querySelector('.tag-hyperlink:hover')) return;
            closeAllTooltips();
        }, 220);
    }

    function isInHyperlinkTooltip(node) {
        return node instanceof Node
            && hyperlinkTooltipStack.some(({ element }) => element.contains(node));
    }

    function getHyperlinkTooltipLevel(node) {
        if (!node) return 0;
        const index = hyperlinkTooltipStack.findIndex(({ element }) => element.contains(node));
        return index + 1;
    }

    function bindHyperlinkTooltip(element) {
        if (element.dataset.hyperlinkTooltipBound === 'true') return;
        element.dataset.hyperlinkTooltipBound = 'true';
        element.addEventListener('pointerenter', cancelHyperlinkTooltipClose);
        element.addEventListener('pointerleave', event => {
            const relatedTarget = event.relatedTarget;
            if (isInHyperlinkTooltip(relatedTarget)
                || relatedTarget?.closest?.('.tag-hyperlink')) return;
            scheduleHyperlinkTooltipClose();
        });
    }

    function ensureHyperlinkTooltip(level) {
        while (hyperlinkTooltipStack.length < level) {
            const nextLevel = hyperlinkTooltipStack.length + 1;
            const element = document.createElement('div');
            element.id = `hyperlink-tooltip-${nextLevel}`;
            element.className = 'hyperlink-tooltip ake-ui-popover';
            element.dataset.position = 'manual';
            element.dataset.placement = 'bottom';
            document.body.appendChild(element);
            hyperlinkTooltipStack.push({ element, anchor: null });
            bindHyperlinkTooltip(element);
        }
        return hyperlinkTooltipStack[level - 1];
    }

    function closeTooltipsFrom(level) {
        const startIndex = Math.max(0, level - 1);
        for (let index = startIndex; index < hyperlinkTooltipStack.length; index++) {
            const entry = hyperlinkTooltipStack[index];
            entry.element.style.display = 'none';
            entry.anchor = null;
        }

        const retainedLength = Math.max(2, startIndex);
        if (hyperlinkTooltipStack.length > retainedLength) {
            hyperlinkTooltipStack.splice(retainedLength).forEach(({ element }) => element.remove());
        }
        activeTooltipLevel = Math.min(activeTooltipLevel, startIndex);
    }

    function closeAllTooltips() {
        cancelHyperlinkTooltipClose();
        closeTooltipsFrom(1);
    }

    function positionHyperlinkTooltip(level, avoidDetailNav = false) {
        const entry = hyperlinkTooltipStack[level - 1];
        if (!entry) return;
        const { element: tooltip, anchor: anchorElement } = entry;
        if (!anchorElement?.isConnected || tooltip.style.display === 'none') {
            if (anchorElement && !anchorElement.isConnected) closeTooltipsFrom(level);
            return;
        }
        const rect = anchorElement.getBoundingClientRect();
        const scrollX = window.scrollX || window.pageXOffset;
        const scrollY = window.scrollY || window.pageYOffset;
        const tooltipRect = tooltip.getBoundingClientRect();
        const viewportMargin = 10;
        const gap = 10;
        let left = rect.left + scrollX + rect.width / 2 - tooltipRect.width / 2;
        left = Math.max(scrollX + viewportMargin, Math.min(left, scrollX + window.innerWidth - tooltipRect.width - viewportMargin));
        let top = rect.bottom + gap;
        let placement = 'bottom';
        const detailNavRect = document.querySelector('.character-detail-nav')?.getBoundingClientRect();
        const overlapsDetailNav = avoidDetailNav
            && detailNavRect
            && detailNavRect.bottom > 0
            && detailNavRect.top < window.innerHeight
            && top < detailNavRect.bottom
            && top + tooltipRect.height > detailNavRect.top;
        const hasRoomAbove = rect.top - tooltipRect.height - gap >= viewportMargin;
        if ((overlapsDetailNav || top + tooltipRect.height > window.innerHeight - viewportMargin) && hasRoomAbove) {
            top = rect.top - tooltipRect.height - gap;
            placement = 'top';
        } else if (overlapsDetailNav) {
            top = detailNavRect.bottom + gap;
        }
        tooltip.style.left = `${Math.round(left)}px`;
        tooltip.style.top = `${Math.round(top + scrollY)}px`;
        tooltip.dataset.placement = placement;
        window.AKEUI?.positionPopoverArrow(tooltip, anchorElement);
    }

    function scheduleHyperlinkTooltipPosition() {
        if (hyperlinkTooltipPositionFrame) return;
        hyperlinkTooltipPositionFrame = requestAnimationFrame(() => {
            hyperlinkTooltipPositionFrame = 0;
            for (let level = 1; level <= activeTooltipLevel; level++) {
                positionHyperlinkTooltip(level);
            }
        });
    }

    function showTooltip(level, anchorElement, hyperDef) {
        if (!hyperDef) return;
        const name = hyperDef.name || '';
        let desc = hyperDef.desc || '';
        desc = window.parseText(desc, '/public/images/');
        let iconHtml = '';
        if (hyperDef.iconPath) {
            const iconFullPath = hyperDef.iconPath.includes('.') ? hyperDef.iconPath : hyperDef.iconPath + '.png';
            iconHtml = `<img src="${resolveRichTextImageUrl(iconFullPath)}" style="width: 1.2em; height: 1.2em; vertical-align: middle; margin-right: 4px;">`;
        }
        const content = `
            <div class="tooltip-name">${iconHtml}${name}</div>
            <div class="tooltip-desc">${desc}</div>
        `;
        closeTooltipsFrom(level);
        const entry = ensureHyperlinkTooltip(level);
        const tooltip = entry.element;
        tooltip.innerHTML = content;
        tooltip.style.display = 'block';
        entry.anchor = anchorElement;
        activeTooltipLevel = level;
        positionHyperlinkTooltip(level, true);
    }

    function openHyperlinkTooltip(hyperlink, pinned = false) {
        const tagId = hyperlink.dataset.tagId;
        if (!tagId) return false;
        const hyperDef = window.hyperlinkConfig?.[tagId];
        if (!hyperDef) return false;
        const parentLevel = getHyperlinkTooltipLevel(hyperlink);

        cancelHyperlinkTooltipClose();
        if (parentLevel > 0) {
            showTooltip(parentLevel + 1, hyperlink, hyperDef);
        } else {
            if (!pinned && hyperlinkTooltipPinned) return false;
            showTooltip(1, hyperlink, hyperDef);
        }
        if (pinned) hyperlinkTooltipPinned = true;
        return true;
    }

    document.addEventListener('pointerover', event => {
        const hyperlink = event.target.closest?.('.tag-hyperlink');
        if (!hyperlink || hyperlink.contains(event.relatedTarget)) return;
        openHyperlinkTooltip(hyperlink);
    });

    document.addEventListener('pointerout', event => {
        const hyperlink = event.target.closest?.('.tag-hyperlink');
        if (!hyperlink || hyperlink.contains(event.relatedTarget)) return;
        if (isInHyperlinkTooltip(event.relatedTarget)) return;
        scheduleHyperlinkTooltipClose();
    });

    hyperlinkTooltipStack.forEach(({ element }) => bindHyperlinkTooltip(element));
    window.addEventListener('scroll', scheduleHyperlinkTooltipPosition, true);
    window.addEventListener('resize', scheduleHyperlinkTooltipPosition);

    document.addEventListener('click', (e) => {
        const target = e.target;
        const hyperlink = target.closest('.tag-hyperlink');
        if (hyperlink) {
            e.preventDefault();
            openHyperlinkTooltip(hyperlink, true);
            return;
        }
        if (isInHyperlinkTooltip(target)) return;
        hyperlinkTooltipPinned = false;
        closeAllTooltips();
    });

    function updateExportButtonVisibility() {
        const exportBtn = document.getElementById('exportButton');
        const mobileExportBtn = document.getElementById('mobileExportBtn');
        const display = config.showExportButton || tutorialShowsExport ? 'flex' : 'none';
        if (exportBtn) exportBtn.style.display = display;
        if (mobileExportBtn) mobileExportBtn.hidden = display === 'none';
    }

    const onboarding = createOnboarding({
        storage, tr, populateLanguages: renderLanguageOptions, getTheme: () => config.theme, setTheme,
        enabled: () => tutorialEnabled,
        closeMobileMenu, closeRawValueTip,
        async setLanguage(language) {
            config.language = await window.akeI18n.setHomeLanguage(language);
            renderLanguageOptions();
            renderModuleMenus();
            renderDataSourceSettings();
            renderVersionInfo();
            scheduleDocumentTitleRefresh();
        },
        showExport(visible) {
            tutorialShowsExport = visible;
            updateExportButtonVisibility();
        },
        onEnd() {
            if (isHomeShown()) void showUpdatedTip();
        }
    });

    async function initApp() {
        const urlParams = new URLSearchParams(window.location.search);
        const requestedPlugin = urlParams.get('plugin');
        const deepPlugin = normalizeModuleRouteId(requestedPlugin);
        const deepId = urlParams.get('id');
        if (requestedPlugin && deepPlugin !== requestedPlugin) {
            urlParams.set('plugin', deepPlugin);
        }
        if (urlParams.has('t') || (requestedPlugin && deepPlugin !== requestedPlugin)) {
            urlParams.delete('t');
            replaceRouteQuery(urlParams);
        }

        const manifestRequest = loadModulesFromManifest();
        const savedTokens = storage.get('akedata-unlockedTokens');
        if (savedTokens) {
            try {
                const parsed = JSON.parse(savedTokens);
                if (Array.isArray(parsed)) config.unlockedTokens = parsed;
            } catch {}
        }
        config.showHidden = storage.get('akedata-showHidden') === 'true';
        document.documentElement.classList.toggle('ake-show-hidden', config.showHidden);

        const homeModule = deepPlugin ? null : import('../Home.vue');
        // Ignore an abandoned preload. showHomePage reports errors for the active route.
        homeModule?.catch(() => {});
        // Speculate only on the code. Preparation and mounting still run through openModule.
        if (deepPlugin) {
            void manifestRequest.then(modules => {
                const target = modules?.find(module => module.id === deepPlugin);
                if (target?.page && !target.externalUrl && canOpenModule(target, deepId)) {
                    void importPageModule(target.page).catch(() => {});
                }
            });
        }
        await window.akeI18n?.ready;
        void window.akeDataSource?.ready.then(() => {
            renderDataSourceSettings();
            renderVersionInfo();
        }).catch(error => {
            if (dataSourceStatus) dataSourceStatus.textContent = tr('errors.startup', { message: error.message });
            console.warn('游戏数据源初始化失败，导航仍可使用。', error);
        });
        void window.akeServiceWorkerReady?.catch(error => {
            console.warn('Service Worker 后台启动失败，页面继续使用普通数据请求。', error);
        });
        config.language = window.akeI18n?.getLanguage?.() || 'CH';
        // The head has already requested the saved theme. Sync translated settings controls now.
        initTheme();
        renderLanguageOptions();
        renderDataSourceSettings();
        renderVersionInfo();
        void window.akeVersionReady.then(renderVersionInfo);

        const savedLevelSettings = storage.get('akedata-levelSettings');
        if (savedLevelSettings) {
            try {
                const parsed = JSON.parse(savedLevelSettings);
                config.levelSettings = parsed;
                if (!config.levelSettings.skillLevels || config.levelSettings.skillLevels.length !== 12) {
                    config.levelSettings.skillLevels = Array(12).fill(true);
                }
            } catch (e) {}
        }

        const loadedModules = await manifestRequest;
        allModules = loadedModules || [];
        modulesReady = Boolean(loadedModules);
        applyFilterAndRender();

        const savedKeepUrlSync = storage.get('akedata-keepUrlSync');
        if (savedKeepUrlSync !== null) {
            config.keepUrlSync = savedKeepUrlSync === 'true';
        }

        if (!config.keepUrlSync && (deepPlugin || deepId)) {
            window.__akeRouter.stripUrl();
        }

        if (deepPlugin && !modulesReady) {
            showPage(contentArea, PageStatus, {
                state: 'error',
                layout: 'page',
                message: tr('errors.moduleManifestRead')
            });
        } else if (deepPlugin) {
            const module = allModules.find(m => m.id === deepPlugin);
            if (module) {
                const hiddenOverviewBlocked = module.hidden && !config.showHidden && !deepId;
                if (hiddenOverviewBlocked || (module.token && !isModuleUnlocked(module))) {
                    show404Page(false);
                } else if (module.externalUrl) {
                    if (!module.token) analytics.external(module.id, moduleTitle(module.id));
                    window.location.replace(module.externalUrl);
                    return;
                } else {
                    // Open the target category before the first sidebar paint.
                    revealModule(module.id);
                    void openModule(module, { directEntry: deepId, params: urlParams });
                }
            } else {
                show404Page(false);
            }
        }

        navigation.openSettings = openSettings;
        settingsButton.addEventListener('click', openSettings);
        document.getElementById('replayTutorialBtn').addEventListener('click', () => closeSettingsModal({ replayTutorial: true }));

        // 重置按钮
        const resetBtn = document.getElementById('resetSettingsBtn');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                window.AKESidebarResize?.resetAll();
                resetLevelSettings();
                resetEnemyAttrSettings();
                document.getElementById('modalThemeSelect').value = 'light';
                navigation.showHomeMascot = true;
                document.getElementById('modalShowHiddenCheck').checked = false;
                document.getElementById('modalShowExportCheck').checked = true;
                modalShowConfigurationChanges.checked = false;
                document.getElementById('modalShowVersionChanges').checked = false;
                document.getElementById('modalNewTagScope').value = 'major';
                displayEntryMode(defaultEntryMode);
                pendingEntryTabs.set(entryTabKey(), defaultEntryMode);
                document.getElementById('modalKeepUrlSync').checked = true;
                const currentDataSource = window.akeDataSource?.getState?.();
                if (modalDataBaseUrl && currentDataSource) modalDataBaseUrl.value = currentDataSource.defaultBaseUrl;
                if (modalDataVersionSelect) modalDataVersionSelect.value = 'latest';
                window.akeDataSource.saveBaseline('');
                updateComparisonFields();
                const resetTokenInput = document.getElementById('modalTokenInput');
                if (resetTokenInput) resetTokenInput.value = '';
                config.unlockedTokens = [];
                storage.remove('akedata-unlockedTokens');
                updateTokenStatus();
                closeSettingsModal(); // 立即应用
            });
        }

        const forceRefreshCacheBtn = document.getElementById('forceRefreshCacheBtn');
        if (forceRefreshCacheBtn) {
            forceRefreshCacheBtn.addEventListener('click', async () => {
                stopPreload();
                forceRefreshCacheBtn.disabled = true;
                forceRefreshCacheBtn.textContent = tr('settings.cache.refreshing', null, '正在清理缓存...');
                await window.akeDataCache?.forceRefresh?.();
            });
        }

        const resetDataSourceBtn = document.getElementById('resetDataSourceBtn');
        if (resetDataSourceBtn) {
            resetDataSourceBtn.addEventListener('click', () => {
                const current = window.akeDataSource?.getState?.();
                if (modalDataBaseUrl && current) modalDataBaseUrl.value = current.defaultBaseUrl;
                if (modalDataVersionSelect) {
                    modalDataVersionSelect.value = 'latest';
                    window.AKEUI?.refreshSelect(modalDataVersionSelect);
                    updateComparisonFields('');
                }
            });
        }

        // 令牌提交按钮
        const tokenSubmitBtn = document.getElementById('tokenSubmitBtn');
        if (tokenSubmitBtn) {
            tokenSubmitBtn.addEventListener('click', () => {
                const input = document.getElementById('modalTokenInput');
                if (!input) return;
                const raw = input.value.trim();
                if (!raw) {
                    showToast(tr('settings.tokens.enterPrompt'), 'warning');
                    return;
                }
                const newTokens = raw.split(',').map(s => s.trim()).filter(s => s.length > 0);
                const uniqueNew = [...new Set(newTokens)];
                const existingSet = new Set(config.unlockedTokens);
                let addedCount = 0;
                uniqueNew.forEach(t => {
                    if (!existingSet.has(t)) {
                        config.unlockedTokens.push(t);
                        existingSet.add(t);
                        addedCount++;
                    }
                });
                if (addedCount > 0) {
                    storage.set('akedata-unlockedTokens', JSON.stringify(config.unlockedTokens));
                    applyFilterAndRender();
                    window.dispatchEvent(new CustomEvent('globalConfigChanged', { detail: { config } }));
                    showToast(tr('settings.tokens.added', { count: addedCount }), 'info');
                } else {
                    showToast(tr('settings.tokens.duplicate'), 'warning');
                }
                input.value = '';
                updateTokenStatus();
            });
        }

        // 令牌清除按钮
        const tokenClearAllBtn = document.getElementById('tokenClearAllBtn');
        if (tokenClearAllBtn) {
            tokenClearAllBtn.addEventListener('click', () => {
                if (config.unlockedTokens.length === 0) {
                    showToast(tr('settings.tokens.noneSaved'), 'warning');
                    return;
                }
                const count = config.unlockedTokens.length;
                config.unlockedTokens = [];
                storage.remove('akedata-unlockedTokens');
                applyFilterAndRender();
                window.dispatchEvent(new CustomEvent('globalConfigChanged', { detail: { config } }));
                showToast(tr('settings.tokens.cleared', { count }), 'info');
                updateTokenStatus();
            });
        }

        modalThemeSelect.addEventListener('change', (e) => setTheme(e.target.value));
        modalLanguageSelect?.addEventListener('change', (e) => {
            window.akeI18n?.setLanguage(e.target.value);
        });
        modalShowHiddenCheck.addEventListener('change', (e) => {
            config.showHidden = e.target.checked;
            updateConfigurationChangesVisibility();
            document.documentElement.classList.toggle('ake-show-hidden', config.showHidden);
            applyFilterAndRender();
            storage.set('akedata-showHidden', config.showHidden);
            window.dispatchEvent(new CustomEvent('globalConfigChanged', { detail: { showHidden: config.showHidden } }));
        });

        document.getElementById('exportButton').addEventListener('click', async (event) => {
            const contentArea = document.getElementById('contentArea');
            if (!contentArea) return;
            const exportControl = event.currentTarget;
            exportControl.dataset.exportStatus = 'rendering';
            exportControl.setAttribute('aria-busy', 'true');

            // 获取文件名（优先使用详情标题）
            let title = tr('home.exportFallback');
            const possibleSelectors = [
                '.ake-ui-detail-title', '.ake-ui-page__header h2', '.ake-ui-card__title',
                '.ake-ui-section__title', '.article-content h1', '.article-content h2'
            ];
            for (const sel of possibleSelectors) {
                const el = contentArea.querySelector(sel);
                if (el && el.textContent.trim()) {
                    title = el.textContent.trim();
                    break;
                }
            }
            if (title === tr('home.exportFallback') && navigation.active) {
                const mod = allModules.find(m => m.id === navigation.active);
                 if (mod?.title) title = translateModuleField(mod, 'title');
            }
            title = title.replace(/[/?<>\\:*|"]/g, '_');
            exportControl.dataset.exportFilename = title + '.png';

            try {
                const watermark = new Image();
                watermark.src = config.theme === 'dark' ? bilingualDark : bilingualLight;
                const [html2canvas] = await Promise.all([window.akeLoadHtml2Canvas(), watermark.decode()]);
                const exportArea = Math.max(contentArea.scrollWidth, contentArea.clientWidth) * Math.max(contentArea.scrollHeight, contentArea.clientHeight);
                const scale = exportArea > 8_000_000 ? 1 : 2;
                const canvas = await html2canvas(contentArea, {
                    scale,
                    useCORS: true,
                    logging: false,
                    allowTaint: false,
                    imageTimeout: 8000,
                    scrollY: 0,
                    onclone: (clonedDoc, element) => {
                        clonedDoc.querySelectorAll('.ake-sidebar-resize-handle').forEach(handle => handle.remove());
                        // 移除左侧栏和内部列
                        const globalSidebar = clonedDoc.querySelector('.sidebar');
                        if (globalSidebar) globalSidebar.remove();
                        const leftColumns = clonedDoc.querySelectorAll('.ake-ui-directory__sidebar, .left-column, .weapon-list');
                        leftColumns.forEach(col => col.remove());
                        const mobileBtns = clonedDoc.querySelectorAll('.ake-ui-mobile-drawer__backdrop, .mobile-module-drawer, .research-reading-layout > .ake-ui-toc, .mobile-list-btn, [class*="-mobile-btn"], [class*="-mobile-list-button"]');
                        mobileBtns.forEach(btn => btn.remove());
                    
                        // 调整布局
                        const app = clonedDoc.querySelector('.app');
                        if (app) {
                            app.style.display = 'block';
                            app.style.height = 'auto';
                            app.style.overflow = 'visible';
                        }
                        const mainContent = clonedDoc.querySelector('.main-content');
                        if (mainContent) {
                            mainContent.style.height = 'auto';
                            mainContent.style.overflow = 'visible';
                            mainContent.style.padding = '0';
                        }
                        const moduleViews = clonedDoc.querySelectorAll('.ake-ui-directory, .character-module, .weapon-module, .dungeon-module');
                        moduleViews.forEach(m => {
                            m.style.display = 'block';
                            m.style.height = 'auto';
                            m.style.minHeight = '0';
                            m.style.overflow = 'visible';
                        });

                        const detailAreas = clonedDoc.querySelectorAll('.ake-ui-directory__content, .weapon-detail, .character-detail');
                        detailAreas.forEach(detail => {
                            detail.style.width = '100%';
                            detail.style.maxWidth = 'none';
                            detail.style.height = 'auto';
                            detail.style.maxHeight = 'none';
                            detail.style.overflow = 'visible';
                        });
                    
                        element.style.margin = '0';
                        element.style.padding = '0';
                        element.style.overflow = 'visible';
                        element.style.height = 'auto';
                    
                        clonedDoc.body.style.margin = '0';
                        clonedDoc.body.style.padding = '0';
                        normalizeExportColorFunctions(clonedDoc, element);
                    }
                });
            
                drawExportWatermark(canvas, watermark, scale);
            
                const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
                if (!blob) throw new Error('无法生成 PNG 文件');
                const objectUrl = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.download = title + '.png';
                link.href = objectUrl;
                link.style.display = 'none';
                document.body.appendChild(link);
                link.click();
                link.remove();
                setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
                exportControl.dataset.exportStatus = 'complete';
            } catch (err) {
                exportControl.dataset.exportStatus = 'error';
                alert(tr('errors.exportFailed', { message: err.message }));
            } finally {
                exportControl.removeAttribute('aria-busy');
            }
        });

        const savedShowExport = storage.get('akedata-showExportButtonStable');
        if (savedShowExport !== null) {
            config.showExportButton = savedShowExport === 'true';
        }
        updateExportButtonVisibility();

        window.addEventListener('globalConfigChanged', (e) => {
            updateExportButtonVisibility();
        });

        const initialHome = !deepPlugin && !moduleLoadGeneration ? showHomePage({ homeModule }) : null;
        await Promise.all([initialHome, window.akeVersionReady?.catch(() => {})]);
        tutorialEnabled = typeof window.akeVersion?.tutorial === 'boolean'
            ? window.akeVersion.tutorial
            : bootstrapVersion.tutorial !== false;
        if (tutorialSettingsAction) tutorialSettingsAction.hidden = !tutorialEnabled;
        startupRouteResolved = true;
        if (isHomeShown()) {
            let replayTutorial = false;
            try {
                replayTutorial = sessionStorage.getItem(tutorialReplayKey) === 'true';
                sessionStorage.removeItem(tutorialReplayKey);
            } catch {}
            offerHomeTutorial(replayTutorial);
        }

    }

    window.akeData = {
        setTheme,
        setEntryOpenMode: mode => setEntryOpenMode(mode),
        getLanguage: () => config.language,
        setLanguage: language => window.akeI18n?.setLanguage(language) || false,
        t: (key, params, fallback) => window.akeI18n?.t(key, params, fallback) ?? fallback ?? key,
        translateDOM: root => window.akeI18n?.translateDOM(root),
        async changeComparison(selection, preferred) {
            const source = window.akeDataSource;
            const current = source.getState();
            const { baseline } = source.comparisonOptions(selection, preferred);
            if (!baseline || current.debugMode) return;
            await source.configure({ baseUrl: current.baseUrl, selection });
            source.saveBaseline(baseline.id, selection);
            storage.set('akedata-showVersionChanges', true);
            location.reload();
        },
        toggleShowHidden: (val) => {
            config.showHidden = val;
            document.documentElement.classList.toggle('ake-show-hidden', val);
            applyFilterAndRender();
            storage.set('akedata-showHidden', val);
            if (modalShowHiddenCheck) modalShowHiddenCheck.checked = val;
            updateConfigurationChangesVisibility();
            window.dispatchEvent(new CustomEvent('globalConfigChanged', { detail: { showHidden: val } }));
            if (config.showVersionChanges) location.reload();
        },
        getConfig: () => ({ ...config, entryOpenMode: navigation.entryOpenMode }),
        getModules: () => allModules.map(module => ({ ...module })),
        getLevelSettings: () => ({ ...config.levelSettings }),
        getEnemyAttrSettings: () => ({
            enabled: config.enemyAttrSettings.enabled === true,
            types: [...config.enemyAttrSettings.types]
        }),
        showHomePage,
        isTokenUnlocked: (token) => {
            if (!token) return true;
            return config.unlockedTokens.includes(token);
        },
        getUnlockedTokens: () => [...config.unlockedTokens]
    };
    navigation.home = () => showHomePage();
    brandHome.addEventListener('click', navigation.home);
    initApp().catch(error => {
        navigation.error = tr('errors.startup', { message: error.message }, `Startup failed: ${error.message}`);
        showPage(contentArea, PageStatus, {
            state: 'error',
            layout: 'page',
            message: navigation.error
        });
        console.error('应用初始化失败。', error);
    });

    window._hmt ||= [];
    const hm = document.createElement("script");
    hm.src = "https://hm.baidu.com/hm.js?d4e7ab5e1c4546176ca165a6dd69fada";
    document.head.appendChild(hm);
}
