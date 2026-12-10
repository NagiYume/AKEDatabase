export default function initialize() {
    const DB_NAME = 'akedata-data-cache';
    const DB_VERSION = 2;
    const RESPONSE_STORE = 'responses';
    const META_STORE = 'meta';
    const pendingRequests = new Map();
    const memoryResponses = new Map();
    const ASSET_TIMEOUT_MS = 60000;
    const progressRequests = new Map();
    const PROGRESS_SHOW_DELAY = 320;
    const PROGRESS_MIN_VISIBLE = 320;
    const PROGRESS_DETAILS_DELAY = 3000;
    let progressSequence = 0;
    let progressShowTimer = null;
    let progressHideTimer = null;
    let progressDetailsTimer = null;
    let progressShownAt = 0;
    let forceProgressDetails = false;
    let progressNotice = '';

    function formatBytes(bytes) {
        if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
        const units = ['B', 'KB', 'MB', 'GB'];
        const unit = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
        const value = bytes / Math.pow(1024, unit);
        return `${value >= 100 || unit === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`;
    }

    function translate(key, params, fallback) {
        return window.akeI18n?.t?.(key, params, fallback) || fallback;
    }

    const INLINE_PROGRESS_SELECTOR = '[data-ake-cache-progress]';

    function getForegroundLoadingState() {
        const states = Array.from(document.querySelectorAll(
            '#contentArea .ake-ui-state[data-state="loading"]:not([data-visibility="assistive"])'
        )).filter(state => state.getClientRects().length > 0);
        return states.reduce((best, state) => {
            const rect = state.getBoundingClientRect();
            const priority = (state.dataset.layout === 'page' ? 2e9 : 0)
                + (state.parentElement?.classList.contains('ake-ui-directory__content') ? 1e9 : 0)
                + Math.min(rect.width * rect.height, 1e8);
            return !best || priority > best.priority ? { state, priority } : best;
        }, null)?.state || null;
    }

    function getInlineProgressElements(host) {
        let root = host.querySelector(`:scope > ${INLINE_PROGRESS_SELECTOR}`);
        if (!root) {
            root = document.createElement('div');
            root.className = 'ake-ui-state__progress';
            root.dataset.akeCacheProgress = '';
            root.setAttribute('role', 'progressbar');
            root.setAttribute('aria-label', translate('common.dataLoadProgress', null, 'Data loading progress'));
            root.setAttribute('aria-valuemin', '0');
            root.setAttribute('aria-valuemax', '100');

            const track = document.createElement('div');
            track.className = 'data-load-progress-track';
            const bar = document.createElement('div');
            bar.className = 'data-load-progress-bar';
            track.appendChild(bar);

            const text = document.createElement('div');
            text.className = 'data-load-progress-text';
            const file = document.createElement('div');
            file.className = 'data-load-progress-file';
            root.append(track, text, file);
            host.appendChild(root);
        }
        return {
            root,
            bar: root.querySelector('.data-load-progress-bar'),
            text: root.querySelector('.data-load-progress-text'),
            file: root.querySelector('.data-load-progress-file')
        };
    }

    function clearInlineProgress(except = null) {
        document.querySelectorAll(INLINE_PROGRESS_SELECTOR).forEach(node => {
            if (node !== except) node.remove();
        });
    }

    function isProgressVisible() {
        return Boolean(document.querySelector(INLINE_PROGRESS_SELECTOR));
    }

    function renderProgressNow(forceVisible = false) {
        const requests = Array.from(progressRequests.values());
        const showDetails = window.akeData?.getConfig?.().showHidden === true || forceProgressDetails;
        const active = requests.filter(request => !request.done);
        const failed = requests.filter(request => request.error).length;
        const hasUnknown = active.some(request => !request.total);
        const totalBytes = requests.reduce((sum, request) => sum + (request.total || 0), 0);
        const loadedBytes = requests.reduce((sum, request) => sum + Math.min(request.loaded || 0, request.total || request.loaded || 0), 0);
        const percent = active.length === 0
            ? 100
            : (totalBytes > 0 && !hasUnknown ? Math.min(99, Math.round(loadedBytes / totalBytes * 100)) : 0);
        const current = active[active.length - 1] || requests[requests.length - 1];
        const sourceNames = { memory: 'Memory', indexeddb: 'IndexedDB', network: 'Network', cache: 'Cache' };
        const loadingText = progressNotice || translate('common.loadingData', null, 'Loading data...');

        const foregroundState = getForegroundLoadingState();
        const existingInline = foregroundState?.querySelector(`:scope > ${INLINE_PROGRESS_SELECTOR}`);
        if (!foregroundState) {
            clearInlineProgress();
            return;
        }
        if (!forceVisible && !progressShownAt && !existingInline) return;

        const elements = getInlineProgressElements(foregroundState);
        clearInlineProgress(elements.root);

        const { root, bar, text, file } = elements;
        root.setAttribute('aria-label', translate('common.dataLoadProgress', null, 'Data loading progress'));
        root.classList.toggle('compact', !showDetails);
        root.classList.toggle('indeterminate', active.length > 0 && (hasUnknown || totalBytes === 0));
        if (active.length > 0 && (hasUnknown || totalBytes === 0)) root.removeAttribute('aria-valuenow');
        else root.setAttribute('aria-valuenow', String(percent));
        bar.style.width = `${percent}%`;
        if (active.length === 0 && failed) {
            text.textContent = translate('errors.load', { message: `${failed} / ${requests.length}` }, `Load failed: ${failed} / ${requests.length}`);
        } else if (active.length === 0) {
            text.textContent = `100% · ${formatBytes(loadedBytes)}`;
        } else if (!hasUnknown && totalBytes > 0) {
            text.textContent = `${loadingText} · ${percent}% · ${formatBytes(loadedBytes)} / ${formatBytes(totalBytes)}`;
        } else {
            text.textContent = `${loadingText} · ${formatBytes(loadedBytes)}`;
        }
        if (current) {
            const size = current.loaded ? ` · ${formatBytes(current.loaded)}${current.total ? ` / ${formatBytes(current.total)}` : ''}` : '';
            file.textContent = `${sourceNames[current.source] || current.source} · ${current.url}${size}`;
            file.title = current.url;
        } else {
            file.textContent = '';
        }
        root.setAttribute('aria-valuetext', `${text.textContent}${file.textContent ? `，${file.textContent}` : ''}`);
    }

    let progressFrame = null;
    let progressFrameForce = false;
    function renderProgress(forceVisible = false) {
        progressFrameForce = progressFrameForce || forceVisible;
        if (progressFrame) return;
        const schedule = window.requestAnimationFrame || (callback => setTimeout(callback, 16));
        progressFrame = schedule(() => {
            progressFrame = null;
            const force = progressFrameForce;
            progressFrameForce = false;
            renderProgressNow(force);
        });
    }

    function beginProgress(url, source) {
        if (progressHideTimer) {
            clearTimeout(progressHideTimer);
            progressHideTimer = null;
        }
        const hasActiveRequest = Array.from(progressRequests.values()).some(request => !request.done);
        if (!hasActiveRequest) {
            const progressVisible = isProgressVisible();
            progressRequests.clear();
            forceProgressDetails = false;
            if (progressShowTimer) clearTimeout(progressShowTimer);
            if (!progressVisible) {
                progressShownAt = 0;
                progressShowTimer = setTimeout(() => {
                    progressShowTimer = null;
                    if (!Array.from(progressRequests.values()).some(request => !request.done)) return;
                    progressShownAt = performance.now();
                    renderProgress(true);
                }, PROGRESS_SHOW_DELAY);
            }
            if (progressDetailsTimer) clearTimeout(progressDetailsTimer);
            progressDetailsTimer = setTimeout(() => {
                progressDetailsTimer = null;
                if (!Array.from(progressRequests.values()).some(request => !request.done)) return;
                forceProgressDetails = true;
                renderProgress();
            }, PROGRESS_DETAILS_DELAY);
        }
        const id = ++progressSequence;
        progressRequests.set(id, { url, source, loaded: 0, total: 0, done: false });
        if (isProgressVisible()) renderProgress();
        return id;
    }

    function updateProgress(id, loaded, total) {
        const request = progressRequests.get(id);
        if (!request || request.done) return;
        request.loaded = loaded;
        request.total = total || 0;
        request.source = 'network';
        renderProgress();
    }

    function setProgressSource(id, source) {
        const request = progressRequests.get(id);
        if (!request || request.done) return;
        request.source = source;
        renderProgress();
    }

    function finishProgress(id, error) {
        const request = progressRequests.get(id);
        if (!request || request.done) return;
        request.done = true;
        request.error = Boolean(error);
        if (request.total) request.loaded = request.total;
        const hasError = Boolean(error) || Array.from(progressRequests.values()).some(item => item.error);
        if (isProgressVisible()) {
            renderProgress();
        } else if (hasError) {
            if (progressShowTimer) {
                clearTimeout(progressShowTimer);
                progressShowTimer = null;
            }
            progressShownAt = performance.now();
            renderProgress(true);
        }
        if (Array.from(progressRequests.values()).every(item => item.done)) {
            if (progressShowTimer) {
                clearTimeout(progressShowTimer);
                progressShowTimer = null;
            }
            if (progressDetailsTimer) {
                clearTimeout(progressDetailsTimer);
                progressDetailsTimer = null;
            }
            if (!isProgressVisible()) {
                progressRequests.clear();
                forceProgressDetails = false;
                progressShownAt = 0;
                return;
            }
            const visibleFor = progressShownAt ? performance.now() - progressShownAt : PROGRESS_MIN_VISIBLE;
            const baseDelay = hasError ? 1400 : 450;
            const hideDelay = Math.max(baseDelay, PROGRESS_MIN_VISIBLE - visibleFor);
            progressHideTimer = setTimeout(() => {
                clearInlineProgress();
                progressRequests.clear();
                forceProgressDetails = false;
                progressShownAt = 0;
                progressHideTimer = null;
            }, hideDelay);
        }
    }

    async function readResponseWithProgress(response, progressId) {
        const contentType = response.headers.get('Content-Type') || 'application/octet-stream';
        const total = Number(response.headers.get('Content-Length')) || 0;
        if (!response.body?.getReader) {
            const body = await response.blob();
            updateProgress(progressId, body.size, total || body.size);
            return body;
        }
        const reader = response.body.getReader();
        const chunks = [];
        let loaded = 0;
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
            loaded += value.byteLength;
            updateProgress(progressId, loaded, total);
        }
        const body = new Blob(chunks, { type: contentType });
        updateProgress(progressId, loaded, total || loaded);
        return body;
    }

    async function registerServiceWorker(version) {
        if (!('serviceWorker' in navigator) || !version) return;
        const dataSource = await window.akeDataSource?.ready;
        const workerUrl = new URL('/ake-sw.js', window.location.href);
        workerUrl.searchParams.set('v', version.appversion);
        workerUrl.searchParams.set('dataBaseUrl', dataSource?.baseUrl || '');
        workerUrl.searchParams.set('sharedRevision', dataSource?.manifest?.sharedRevision || '');
        if (window.__akeForceRefreshTimestamp) {
            workerUrl.searchParams.set('t', window.__akeForceRefreshTimestamp);
            workerUrl.searchParams.set('forceRefreshTimestamp', window.__akeForceRefreshTimestamp);
        }
        const notify = worker => worker?.postMessage({
            type: 'AKE_VERSION',
            dataBaseUrl: dataSource?.baseUrl || '',
            sharedRevision: dataSource?.manifest?.sharedRevision || '',
            forceRefreshTimestamp: window.__akeForceRefreshTimestamp || ''
        });
        try {
            const registration = await navigator.serviceWorker.register(workerUrl.href, { scope: '/' });
            notify(navigator.serviceWorker.controller);
            notify(registration.active);
            notify(registration.waiting);
            notify(registration.installing);
            const readyRegistration = await navigator.serviceWorker.ready;
            notify(readyRegistration.active);
            if (!navigator.serviceWorker.controller) {
                await Promise.race([
                    new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true })),
                    new Promise(resolve => setTimeout(resolve, 3000))
                ]);
            }
            return readyRegistration;
        } catch (error) {
            console.warn('Service Worker 注册失败，图片 URL 仍由页面数据路由改写。', error);
            return null;
        }
    }

    const storage = {
        get(key, fallback = null) {
            try {
                const value = localStorage.getItem(key);
                return value === null ? fallback : value;
            } catch {
                return fallback;
            }
        },
        set(key, value) {
            try {
                localStorage.setItem(key, String(value));
                return true;
            } catch {
                return false;
            }
        },
        remove(key) {
            try {
                localStorage.removeItem(key);
                return true;
            } catch {
                return false;
            }
        },
        getJSON(key, fallback = null) {
            try {
                const raw = localStorage.getItem(key);
                return raw === null ? fallback : JSON.parse(raw);
            } catch {
                return fallback;
            }
        }
    };

    window.akeStorage = storage;

    function openDatabase() {
        if (!('indexedDB' in window)) return Promise.resolve(null);
        return new Promise(resolve => {
            const timeout = setTimeout(() => resolve(null), 3000);
            let request;
            try {
                request = indexedDB.open(DB_NAME, DB_VERSION);
            } catch {
                resolve(null);
                return;
            }
            request.onupgradeneeded = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains(RESPONSE_STORE)) {
                    const store = db.createObjectStore(RESPONSE_STORE, { keyPath: 'key' });
                    store.createIndex('cacheVersion', 'cacheVersion', { unique: false });
                    store.createIndex('url', 'url', { unique: false });
                }
                if (!db.objectStoreNames.contains(META_STORE)) {
                    db.createObjectStore(META_STORE, { keyPath: 'key' });
                }
                if (request.oldVersion < 2 && db.objectStoreNames.contains(RESPONSE_STORE)) {
                    request.transaction.objectStore(RESPONSE_STORE).clear();
                }
            };
            request.onsuccess = () => { clearTimeout(timeout); resolve(request.result); };
            request.onerror = () => { clearTimeout(timeout); resolve(null); };
            request.onblocked = () => { clearTimeout(timeout); resolve(null); };
        });
    }

    function idbRequest(request) {
        return new Promise((resolve, reject) => {
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async function prepareDatabase(db, version) {
        if (!db || !version) return null;
        try {
            await new Promise((resolve, reject) => {
                const tx = db.transaction([RESPONSE_STORE, META_STORE], 'readwrite');
                if (version.debugmode === true) tx.objectStore(RESPONSE_STORE).clear();
                tx.objectStore(META_STORE).put({ key: 'activeAppVersion', value: version.appversion });
                tx.objectStore(META_STORE).put({ key: 'lastPreparedAt', value: Date.now() });
                tx.oncomplete = resolve;
                tx.onerror = () => reject(tx.error);
                tx.onabort = () => reject(tx.error);
            });
            return db;
        } catch (error) {
            console.warn('IndexedDB 缓存初始化失败，本次访问使用网络缓存。', error);
            return null;
        }
    }

    function normalizeUrl(resource) {
        const raw = typeof resource === 'string' ? resource : resource?.url;
        if (!raw) return null;
        const url = new URL(raw, window.location.href);
        url.searchParams.delete('t');
        url.searchParams.delete('v');
        return url;
    }

    function shouldPersist(resource, init) {
        const method = String(init?.method || (typeof resource !== 'string' ? resource?.method : '') || 'GET').toUpperCase();
        const url = normalizeUrl(resource);
        const headers = new Headers(init?.headers || (typeof resource !== 'string' ? resource?.headers : undefined));
        const type = window.akeDataSource?.classify(resource)?.type;
        return method === 'GET' && ['table', 'shared', 'site-public', 'model-bundle'].includes(type) &&
            !headers.has('Range') && !headers.has('Authorization');
    }

    function isApplicationResource(request) {
        if (request.method !== 'GET') return false;
        const url = normalizeUrl(request);
        return url?.origin === window.location.origin &&
            (url.pathname.startsWith('/plugin/') || url.pathname.startsWith('/theme/'));
    }

    function isPublicResource(request) {
        if (request.method !== 'GET') return false;
        return ['table', 'shared', 'site-public', 'model-bundle'].includes(window.akeDataSource?.classify(request)?.type);
    }

    function responseFromRecord(record) {
        return new Response(record.body, {
            status: record.status || 200,
            statusText: record.statusText || '',
            headers: record.headers || { 'Content-Type': record.contentType || 'application/octet-stream' }
        });
    }

    function safeResponseHeaders(response) {
        const headers = [];
        const contentType = response.headers.get('Content-Type');
        const cacheControl = response.headers.get('Cache-Control');
        if (contentType) headers.push(['Content-Type', contentType]);
        if (cacheControl) headers.push(['Cache-Control', cacheControl]);
        return headers;
    }

    function waitForShared(promise, signal) {
        if (!signal) return promise;
        if (signal.aborted) return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
        return new Promise((resolve, reject) => {
            const abort = () => reject(new DOMException('The operation was aborted.', 'AbortError'));
            signal.addEventListener('abort', abort, { once: true });
            promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
        });
    }

    const idbReadQueue = [];
    const idbWriteQueue = [];
    let idbReadFlush = null;
    let idbWriteFlush = null;

    function flushIdbReads() {
        idbReadFlush = null;
        const batch = idbReadQueue.splice(0);
        if (!batch.length) return;
        const db = batch[0].db;
        if (!db) {
            batch.forEach(item => item.resolve(null));
            return;
        }
        try {
            const tx = db.transaction(RESPONSE_STORE, 'readonly');
            const store = tx.objectStore(RESPONSE_STORE);
            const records = new Map();
            batch.forEach(item => {
                const request = store.get(item.key);
                request.onsuccess = () => { if (request.result) records.set(item.key, request.result); };
            });
            tx.oncomplete = () => batch.forEach(item => item.resolve(records.get(item.key) || null));
            tx.onerror = () => batch.forEach(item => item.resolve(null));
            tx.onabort = () => batch.forEach(item => item.resolve(null));
        } catch {
            batch.forEach(item => item.resolve(null));
        }
    }

    async function readRecord(db, key) {
        if (!db) return null;
        return new Promise(resolve => {
            idbReadQueue.push({ db, key, resolve });
            if (!idbReadFlush) idbReadFlush = setTimeout(flushIdbReads, 0);
        });
    }

    function flushIdbWrites() {
        idbWriteFlush = null;
        const batch = idbWriteQueue.splice(0);
        if (!batch.length) return;
        const db = batch[0].db;
        if (!db) return;
        try {
            const tx = db.transaction(RESPONSE_STORE, 'readwrite');
            const store = tx.objectStore(RESPONSE_STORE);
            batch.forEach(item => store.put(item.record));
            tx.onerror = () => console.warn(`无法批量缓存 ${batch.length} 个响应`, tx.error);
        } catch (error) {
            console.warn(`无法批量缓存 ${batch.length} 个响应`, error);
        }
    }

    function writeRecord(db, record) {
        if (!db) return;
        idbWriteQueue.push({ db, record });
        if (!idbWriteFlush) idbWriteFlush = setTimeout(flushIdbWrites, 0);
    }

    const version = window.__akeBootstrapVersion;
    const serviceWorkerPromise = registerServiceWorker(version);
    const databasePromise = openDatabase().then(async db => ({
        version,
        db: await Promise.race([
            prepareDatabase(db, version),
            new Promise(resolve => setTimeout(() => resolve(null), 5000))
        ])
    }));
    window.akeServiceWorkerReady = serviceWorkerPromise;
    window.akeCacheReady = databasePromise;

    window.akeFetch = async function (resource, init) {
        const trackProgress = init?.akeProgress !== false;
        const request = new Request(resource, init);
        const url = normalizeUrl(request);
        const resourceType = window.akeDataSource?.classify(request)?.type || 'other';
        if (['table', 'shared', 'model-bundle'].includes(resourceType)) {
            await window.akeDataSource?.ready;
        }
        const resolvedUrl = window.akeDataSource?.resolveUrl(request.url) || request.url;
        const forceRefreshTimestamp = window.__akeForceRefreshTimestamp || (version?.debugmode === true ? String(Date.now()) : '');
        const forceRefresh = Boolean(forceRefreshTimestamp);
        const cacheable = Boolean(version && shouldPersist(request));
        const revalidate = init?.akeRevalidate === true;
        if (!cacheable) {
            if (version && isApplicationResource(request)) {
                const appUrl = new URL(request.url);
                if (!appUrl.searchParams.get('v')) appUrl.searchParams.set('v', version.appversion);
                if (forceRefresh) appUrl.searchParams.set('t', forceRefreshTimestamp);
                return fetch(appUrl.href, {
                    method: request.method,
                    headers: request.headers,
                    credentials: request.credentials,
                    mode: request.mode,
                    redirect: request.redirect,
                    referrer: request.referrer,
                    referrerPolicy: request.referrerPolicy,
                    integrity: request.integrity,
                    signal: request.signal,
                    cache: forceRefresh ? 'no-store' : (request.cache === 'default' ? 'force-cache' : request.cache)
                });
            }
            // Data routing must survive a failed website version lookup.
            if (isPublicResource(request)) {
                const publicUrl = new URL(resolvedUrl);
                if (resourceType === 'site-public' && version) publicUrl.searchParams.set('v', version.appversion);
                if (forceRefresh) publicUrl.searchParams.set('t', forceRefreshTimestamp);
                return fetch(new Request(publicUrl.href, request), forceRefresh ? { cache: 'no-store' } : undefined);
            }
            return fetch(request);
        }

        const canonicalResolvedUrl = normalizeUrl(resolvedUrl);
        const canonicalUrl = canonicalResolvedUrl.origin + canonicalResolvedUrl.pathname + canonicalResolvedUrl.search;
        const cacheVersion = window.akeDataSource?.cacheNamespace(request, version.appversion) || `site|${version.appversion}`;
        const key = `${cacheVersion}|${canonicalUrl}`;
        const pendingKey = revalidate ? `revalidate|${key}` : key;

        if (!forceRefresh && !revalidate && memoryResponses.has(key)) {
            const progressId = trackProgress ? beginProgress(canonicalUrl, 'memory') : null;
            const record = memoryResponses.get(key);
            setProgressSource(progressId, 'memory');
            updateProgress(progressId, record.body.size, record.body.size);
            setProgressSource(progressId, 'memory');
            finishProgress(progressId, false);
            return responseFromRecord(record);
        }

        if (!forceRefresh && pendingRequests.has(pendingKey)) {
            const result = await waitForShared(pendingRequests.get(pendingKey), request.signal);
            return responseFromRecord(result.record);
        }

        const progressId = trackProgress ? beginProgress(canonicalUrl, 'cache') : null;
        if (!pendingRequests.has(pendingKey)) {
            const loadPromise = (async () => {
                const db = revalidate ? null : (await databasePromise).db;
                const cached = forceRefresh || revalidate ? null : await readRecord(db, key);
                if (cached) {
                    memoryResponses.set(key, cached);
                    updateProgress(progressId, cached.body.size, cached.body.size);
                    setProgressSource(progressId, 'indexeddb');
                    return { record: cached, source: 'indexeddb' };
                }

                setProgressSource(progressId, 'network');
                const requestUrl = new URL(resolvedUrl);
                if (resourceType === 'site-public') requestUrl.searchParams.set('v', version.appversion);
                if (forceRefresh) requestUrl.searchParams.set('t', forceRefreshTimestamp);
                const versionedResource = Boolean(requestUrl.searchParams.get('v')) ||
                    (resourceType === 'table' && /^\/public\/[^/]+\/[^/]+\/TableCfg\//.test(requestUrl.pathname));
                const headers = new Headers(request.headers);
                const response = await fetch(requestUrl.href, {
                    method: request.method,
                    headers,
                    credentials: request.credentials,
                    mode: request.mode,
                    redirect: request.redirect,
                    referrer: request.referrer,
                    referrerPolicy: request.referrerPolicy,
                    integrity: request.integrity,
                    signal: init?.akeAssetRequest ? AbortSignal.timeout?.(ASSET_TIMEOUT_MS) : undefined,
                    cache: forceRefresh ? 'no-store' : (request.cache === 'default'
                        ? (versionedResource ? 'default' : 'no-cache')
                        : request.cache)
                });
                if (!response.ok || response.status !== 200) {
                    const missingAsset = init?.akeAssetRequest && response.status === 404;
                    if (missingAsset) response.body?.cancel().catch(() => {});
                    const body = missingAsset ? null : await response.blob();
                    return {
                        record: {
                            body,
                            status: response.status,
                            statusText: response.statusText,
                            headers: safeResponseHeaders(response),
                            contentType: response.headers.get('Content-Type') || body?.type || 'application/octet-stream'
                        },
                        source: 'network',
                        cacheable: false
                    };
                }

                const body = await readResponseWithProgress(response, progressId);
                const record = {
                    key,
                    cacheVersion,
                    url: canonicalUrl,
                    body,
                    status: response.status,
                    statusText: response.statusText,
                    headers: safeResponseHeaders(response),
                    contentType: response.headers.get('Content-Type') || body.type || 'application/octet-stream',
                    storedAt: Date.now()
                };
                if (!revalidate) {
                    memoryResponses.set(key, record);
                    void writeRecord(db, record);
                }
                return { record, source: 'network' };
            })();
            pendingRequests.set(pendingKey, loadPromise);
            loadPromise.finally(() => pendingRequests.delete(pendingKey)).catch(() => {});
        }

        try {
            const result = await waitForShared(pendingRequests.get(pendingKey), request.signal);
            setProgressSource(progressId, result.source);
            finishProgress(progressId, result.record.status >= 400);
            return responseFromRecord(result.record);
        } catch (error) {
            finishProgress(progressId, true);
            throw error;
        }
    };

    const cachedAkeFetch = window.akeFetch;
    const missingAssetUrls = new Set();
    const retryDelays = [400, 800, 1600];

    function waitForRetry(delay, signal) {
        if (signal?.aborted) return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
        return new Promise((resolve, reject) => {
            const finish = () => {
                signal?.removeEventListener('abort', abort);
                resolve();
            };
            const abort = () => {
                clearTimeout(timer);
                signal?.removeEventListener('abort', abort);
                reject(new DOMException('The operation was aborted.', 'AbortError'));
            };
            const timer = setTimeout(finish, delay);
            signal?.addEventListener('abort', abort, { once: true });
        });
    }

    async function fetchDataAttempt(resource, init, originalSignal) {
        if (originalSignal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError');
        const controller = new AbortController();
        let timedOut = false;
        const abort = () => controller.abort(originalSignal?.reason);
        originalSignal?.addEventListener('abort', abort, { once: true });
        const timer = setTimeout(() => { timedOut = true; controller.abort(); }, ASSET_TIMEOUT_MS);
        try {
            return await cachedAkeFetch(resource, { ...init, signal: controller.signal });
        } catch (error) {
            if (timedOut) throw new DOMException('Data request timed out', 'TimeoutError');
            throw error;
        } finally {
            clearTimeout(timer);
            originalSignal?.removeEventListener('abort', abort);
        }
    }

    async function fetchDataWithRetry(resource, raw, init, originalSignal) {
        if (['table', 'shared'].includes(window.akeDataSource?.classify(raw)?.type)) await window.akeDataSource.ready;
        if (originalSignal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError');
        const resolved = window.akeDataSource?.resolveUrl(raw) || raw;
        const key = normalizeUrl(resolved).href;
        for (let attempt = 0; ; attempt += 1) {
            if (missingAssetUrls.has(key)) return new Response(null, { status: 404 });
            try {
                const response = await fetchDataAttempt(resource, {
                    ...init,
                    akeAssetRequest: true,
                    cache: init?.cache === 'no-store' ? 'no-store' : 'no-cache',
                    akeRevalidate: init?.akeRevalidate || attempt > 0
                }, originalSignal);
                if (response.status === 404) {
                    missingAssetUrls.add(key);
                    return response;
                }
                if (response.ok || attempt === retryDelays.length) return response;
                response.body?.cancel().catch(() => {});
            } catch (error) {
                if (originalSignal?.aborted || error?.name === 'AbortError') throw error;
                if (attempt === retryDelays.length) throw error;
            }

            await waitForRetry(retryDelays[attempt], originalSignal);
        }
    }

    window.akeFetch = async function (resource, init) {
        const raw = typeof resource === 'string' || resource instanceof URL ? String(resource) : resource?.url || '';
        const assetRequest = init?.akeMissingDataKind === 'json' ||
            /\/public\/(?:Json|Prefab|Dump)\/[^?#]+\.json(?:[?#]|$)/i.test(raw);
        const dataRequest = assetRequest || /\/public\/(?:[^/?]+\/)*?TableCfg\/[^?#]+\.json(?:[?#]|$)/i.test(raw);
        const method = init?.method || (resource instanceof Request ? resource.method : 'GET');
        const retryable = method.toUpperCase() === 'GET' && (assetRequest || init?.akeRequestImage);
        const tracked = !init?.akeMissingDataTracked && dataRequest;
        const scope = window.akeMissingData?.scope();
        const originalSignal = init?.signal || (resource instanceof Request ? resource.signal : null);
        try {
            if (!retryable && !dataRequest) return cachedAkeFetch(resource, init);
            const response = await (retryable
                ? fetchDataWithRetry(resource, raw, init, originalSignal)
                : fetchDataAttempt(resource, init, originalSignal));
            if (tracked && response.ok) window.akeMissingData?.resolved(raw, scope);
            else if (tracked && !(response.status === 404 && init?.akeMissingOptional404) &&
                (assetRequest ? response.status >= 400 : window.akeMissingData?.isRequestFailure({ status: response.status }))) {
                window.akeMissingData?.report(raw, scope);
            }
            return response;
        } catch (error) {
            if (tracked && window.akeMissingData?.isRequestFailure(error)) window.akeMissingData.report(raw, scope);
            throw error;
        }
    };

    window.akeLoadMaps = function () {
        const directory = window.akeI18n?.getLanguageInfo?.().directory || 'CH';
        if (!window.__akeMapsPromises) window.__akeMapsPromises = {};
        if (!window.__akeMapsPromises[directory]) {
            window.__akeMapsPromises[directory] = (window.akeDataLoader?.loadJson
                ? window.akeDataLoader.loadJson(`/public/${directory}/maps.json`, { priority: 'dependency' })
                : window.akeFetch(`/public/${directory}/maps.json`).then(response => {
                    if (!response.ok) throw new Error(`无法加载 maps.json (HTTP ${response.status})`);
                    return response.json();
                })).catch(error => {
                window.__akeMapsPromises[directory] = null;
                throw error;
            });
        }
        return window.__akeMapsPromises[directory];
    };

    window.addEventListener('globalConfigChanged', () => {
        if (progressRequests.size > 0) renderProgress();
    });

    window.akeDataCache = {
        ready: databasePromise,
        setProgressNotice(message) {
            progressNotice = String(message || '');
            if (progressRequests.size > 0) renderProgress();
        },
        async clear() {
            memoryResponses.clear();
            const { db } = await databasePromise;
            if (!db) return false;
            try {
                await new Promise((resolve, reject) => {
                    const tx = db.transaction(RESPONSE_STORE, 'readwrite');
                    tx.objectStore(RESPONSE_STORE).clear();
                    tx.oncomplete = resolve;
                    tx.onerror = () => reject(tx.error);
                });
                return true;
            } catch {
                return false;
            }
        },
        async forceRefresh() {
            const timestamp = String(Date.now());
            window.__akeForceRefreshTimestamp = timestamp;
            await this.clear();
            const url = new URL(window.location.href);
            url.searchParams.set('t', timestamp);
            window.location.replace(url.href);
        },
        estimate() {
            return navigator.storage?.estimate ? navigator.storage.estimate() : Promise.resolve({ usage: 0, quota: 0 });
        }
    };
}
