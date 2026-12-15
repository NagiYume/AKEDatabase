import initAkeImageFallback from './runtime/ake-image-fallback.js'
import initAkeDataSource from './runtime/ake-data-source.js'
import initIndexParseFallback from './runtime/index-parse-fallback.js'
import initI18n from './runtime/i18n.js'
import initAkeUi from './runtime/ake-ui.js'
import initToast from './runtime/toast.js'
import initAkeCache from './runtime/ake-cache.js'
import initAkeDataWorker from './runtime/ake-data-worker.js'
import initAkeDataLoader from './runtime/ake-data-loader.js'
import initAkeAssetIndex from './runtime/ake-asset-index.js'
import initSidebarResize from './runtime/sidebar-resize.js'
import initModuleViewState from './runtime/module-view-state.js'
import initV3TableData from './runtime/table-data.js'
import initIndexApp from './runtime/index-app.js'
import { createApp } from 'vue'
import App from './App.vue'
import markLight from '../brand/B-Vector/Light/mark.svg?raw'
import markDark from '../brand/B-Vector/Dark/mark.svg?raw'

createApp(App).mount(document.body)
bootstrap()

function bootstrap() {
    let styleGateTimer = null;
    const releaseStyleGate = () => {
        document.documentElement.classList.remove('ake-styles-pending');
        if (styleGateTimer) {
            clearTimeout(styleGateTimer);
            styleGateTimer = null;
        }
    };
    styleGateTimer = setTimeout(releaseStyleGate, 3000);

    let shellRevealPromise = null;
    let shellRevealTimer = null;
    let shellObserver = null;
    const revealNavigationShell = (options = {}) => {
        if (shellRevealPromise) return shellRevealPromise;
        if (shellRevealTimer) {
            clearTimeout(shellRevealTimer);
            shellRevealTimer = null;
        }
        shellObserver?.disconnect();
        const parts = Array.from(document.querySelectorAll('[data-ake-shell-part]'));
        shellRevealPromise = (async () => {
            if (options.waitForImages !== false) {
                const images = parts.flatMap(part => Array.from(part.querySelectorAll('img')));
                const pendingImages = images.filter(image => !image.complete).map(image => new Promise(resolve => {
                    image.addEventListener('load', resolve, { once: true });
                    image.addEventListener('error', resolve, { once: true });
                }));
                if (pendingImages.length) {
                    await Promise.race([
                        Promise.all(pendingImages),
                        new Promise(resolve => setTimeout(resolve, 450))
                    ]);
                }
            }
            parts.forEach(part => {
                part.hidden = false;
                part.classList.add('ake-shell-enter');
                const finishEntry = () => part.classList.remove('ake-shell-enter');
                part.addEventListener('animationend', finishEntry, { once: true });
                setTimeout(finishEntry, 240);
            });
        })();
        return shellRevealPromise;
    };
    window.__akeRevealNavigationShell = revealNavigationShell;

    const moduleList = document.getElementById('moduleListContainer');
    const navigationIsReady = () => Boolean(moduleList?.querySelector(
        '.module-favorites, .ake-ui-state[data-state="error"]'
    ));
    shellObserver = new MutationObserver(() => {
        if (navigationIsReady()) void revealNavigationShell();
    });
    if (moduleList) shellObserver.observe(moduleList, { childList: true, subtree: true });
    if (navigationIsReady()) void revealNavigationShell();
    shellRevealTimer = setTimeout(() => void revealNavigationShell({ waitForImages: false }), 5000);

    const requestedRefresh = new URLSearchParams(location.search).get('t');
    const version = Object.freeze(__AKE_SITE_VERSION__);
    window.__akeBootstrapVersion = version;
    window.akeVersion = version;
    window.akeVersionReady = (async () => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
            const url = new URL('/version.json', location.href);
            if (requestedRefresh) url.searchParams.set('t', requestedRefresh);
            const response = await fetch(url.href, {
                cache: requestedRefresh ? 'no-store' : 'default',
                signal: controller.signal
            });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const metadata = await response.json();
            if (metadata?.appversion === version.appversion) {
                const { updatedAt, updatedBy, totime, desc } = metadata;
                window.akeVersion = Object.freeze({
                    ...version,
                    tutorial: typeof metadata.tutorial === 'boolean' ? metadata.tutorial : version.tutorial,
                    updatedAt: updatedAt ?? version.updatedAt,
                    updatedBy: updatedBy ?? version.updatedBy,
                    totime: totime ?? version.totime,
                    desc: desc ?? version.desc
                });
            }
        } catch (error) {
            console.warn('无法读取 version.json，将使用构建时的网站信息。', error);
        } finally {
            clearTimeout(timeout);
        }
        return window.akeVersion;
    })();
    const isPreRelease = version.appversion.toLowerCase().includes('pre');
    document.documentElement.classList.toggle('ake-pre-release', isPreRelease);
    const brandBadge = document.querySelector('#brandHome .brand-badge');
    if (brandBadge && isPreRelease) brandBadge.textContent = 'beta';
    if (isPreRelease) {
        const svgNamespace = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNamespace, 'svg');
        svg.setAttribute('width', '340');
        svg.setAttribute('height', '180');
        svg.setAttribute('viewBox', '0 0 340 180');

        const group = document.createElementNS(svgNamespace, 'g');
        group.setAttribute('transform', 'rotate(-24 170 90)');
        group.setAttribute('opacity', '0.1');
        const fontFamily = 'Segoe UI, Microsoft YaHei, sans-serif';
        const addWatermarkLine = (content, x, y, fontSize, fontWeight) => {
            const text = document.createElementNS(svgNamespace, 'text');
            text.textContent = content;
            text.setAttribute('x', String(x));
            text.setAttribute('y', String(y));
            text.setAttribute('fill', '#969696');
            text.setAttribute('font-family', fontFamily);
            text.setAttribute('font-size', String(fontSize));
            text.setAttribute('font-weight', String(fontWeight));
            text.setAttribute('text-anchor', 'middle');
            group.appendChild(text);
            return text;
        };
        const hostname = location.hostname || 'localhost';
        const measure = document.createElement('canvas').getContext('2d');
        if (measure) measure.font = `600 16px ${fontFamily}`;
        const markSize = 20;
        const markSpace = markSize + 4;
        const hostWidth = Math.min(measure?.measureText(hostname).width ?? hostname.length * 9, 280 - markSpace);
        const host = addWatermarkLine(hostname, 170 + markSpace / 2, 82, 16, 600);
        host.setAttribute('textLength', String(hostWidth));
        host.setAttribute('lengthAdjust', 'spacingAndGlyphs');
        addWatermarkLine('测试版本，仅供参考', 170, 108, 14, 500);
        svg.appendChild(group);

        // 背景 SVG 内嵌站标，避免依赖外部图片加载。
        const background = source => {
            const mark = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
            mark.setAttribute('width', String(markSize));
            mark.setAttribute('height', String(markSize));
            mark.setAttribute('x', String(170 - (hostWidth + markSpace) / 2));
            mark.setAttribute('y', String(76 - markSize / 2));
            group.prepend(mark);
            const svgSource = new XMLSerializer().serializeToString(svg);
            mark.remove();
            return `url("data:image/svg+xml,${encodeURIComponent(svgSource)}")`;
        };
        const watermark = document.createElement('div');
        watermark.className = 'pre-release-watermark';
        watermark.setAttribute('aria-hidden', 'true');
        watermark.style.setProperty('--ake-watermark-light', background(markLight));
        watermark.style.setProperty('--ake-watermark-dark', background(markDark));
        document.body.appendChild(watermark);
    }
    const refreshTimestamp = version.debugmode === true ? String(Date.now()) : requestedRefresh;
    window.__akeForceRefreshTimestamp = refreshTimestamp || '';
    const resourceUrl = src => {
        const url = new URL(src, location.href);
        url.searchParams.set('v', version.appversion);
        if (refreshTimestamp) url.searchParams.set('t', refreshTimestamp);
        return url.href;
    };
    const baseLink = document.getElementById('base-style');
    if (baseLink) {
        baseLink.addEventListener('load', releaseStyleGate, { once: true });
        baseLink.addEventListener('error', releaseStyleGate, { once: true });
        baseLink.href = resourceUrl('/theme/light.css');
    } else {
        releaseStyleGate();
    }
    const themeLink = document.getElementById('theme-style');
    if (themeLink) themeLink.removeAttribute('href');
    const assetLink = document.getElementById('asset-style');
    if (assetLink) assetLink.href = resourceUrl('/theme/asset.css');
    const modelViewerStyleLink = document.getElementById('model-viewer-style');
    if (modelViewerStyleLink) modelViewerStyleLink.href = resourceUrl('/theme/model-viewer.css');
    try {
        initAkeImageFallback();
        initAkeDataSource();
        initIndexParseFallback();
        initI18n();
        initAkeUi();
        initToast();
        initAkeCache();
        initAkeDataWorker();
        initAkeDataLoader();
        initAkeAssetIndex();
        initSidebarResize();
        initModuleViewState();
        initV3TableData();
        initIndexApp();

    } catch (error) {
        releaseStyleGate();
        void revealNavigationShell({ waitForImages: false });
        const content = document.getElementById('contentArea');
        if (content) {
            const state = document.createElement('div');
            state.className = 'ake-ui-state';
            state.dataset.state = 'error';
            state.dataset.layout = 'page';
            state.setAttribute('role', 'alert');
            const message = document.createElement('p');
            message.className = 'ake-ui-state__message';
            message.textContent = window.akeI18n?.t('errors.startup', { message: error.message }, `Startup failed: ${error.message}`) || error.message;
            state.appendChild(message);
            content.replaceChildren(state);
        }
    }
}
