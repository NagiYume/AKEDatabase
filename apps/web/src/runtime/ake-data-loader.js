import { sharedLoad } from './shared-request.js';

export default function initialize() {
    if (window.akeDataLoader) return;

    const queues = { foreground: [], dependency: [], prefetch: [], background: [] };
    const ordered = Object.values(queues);
    const shared = new Map();
    const stats = { queued: 0, active: 0, completed: 0, failed: 0, bytes: 0 };
    const concurrency = 8;
    let tableLoader = null;
    let i18nLoader = null;

    // Keep missing files scoped to the mounted module, including cached views.
    const missingByModule = new Map();
    let activeModule = '';
    let activeEntry = '';
    let missingToast = null;
    let dismissed = false;

    function renderMissing() {
        const files = new Set([...(missingByModule.get(`${activeModule}::`)?.values() || []), ...(activeEntry ? missingByModule.get(`${activeModule}::${activeEntry}`)?.values() || [] : [])]);
        if (!activeModule || !files.size || dismissed) return;
        const container = document.getElementById('toast-container');
        if (!container) return;
        if (!missingToast?.isConnected) {
            missingToast = document.createElement('section');
            missingToast.className = 'toast toast-error';
            missingToast.setAttribute('role', 'alert');
            container.appendChild(missingToast);
        }
        missingToast.replaceChildren();
        const translate = (key, fallback) => window.akeI18n?.t?.(`missingData.${key}`, null, fallback) || fallback;
        for (const [key, fallback] of [
            ['title', '当前页面数据缺失，显示数值可能不准确'],
            ['reason', '这可能是由于网络问题或数据尚未更新完毕导致的'],
            ['help', '请稍后刷新页面重试或前往群：1091817282提交反馈'],
            ['files', '当前缺失以下数据：']
        ]) {
            const p = document.createElement('p');
            p.textContent = translate(key, fallback);
            missingToast.appendChild(p);
        }
        const list = document.createElement('ul');
        [...files].sort().forEach(name => {
            const li = document.createElement('li');
            li.textContent = name;
            list.appendChild(li);
        });
        missingToast.appendChild(list);
        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'ake-ui-button ake-ui-button--secondary';
        close.textContent = translate('close', '关闭');
        close.addEventListener('click', () => { dismissed = true; missingToast?.remove(); });
        missingToast.appendChild(close);
    }

    window.akeMissingData = {
        scope() { return activeModule ? `${activeModule}::${activeEntry}` : ''; },
        hasMissing() { return Boolean(missingByModule.get(`${activeModule}::`)?.size || missingByModule.get(this.scope())?.size); },
        isRequestFailure(error) {
            if (error?.name === 'AbortError') return false;
            if (Number.isInteger(error?.status)) {
                return /\/public\/(?:Json|Prefab|Dump)\//i.test(error.url || '') ? error.status >= 400
                    : error.status === 404 || error.status === 408 || error.status >= 500;
            }
            return error?.name === 'TypeError' || error?.name === 'TimeoutError';
        },
        report(url, scope = this.scope()) {
            if (!scope) return;
            let name, path;
            try { path = new URL(url, location.href).pathname; name = decodeURIComponent(path.split('/').pop()); }
            catch { path = String(url); name = path.split('/').pop(); }
            if (!name) return;
            if (!missingByModule.has(scope)) missingByModule.set(scope, new Map());
            if (missingByModule.get(scope).has(path)) return;
            missingByModule.get(scope).set(path, name);
            if (scope === this.scope() || scope === `${activeModule}::`) renderMissing();
        },
        resolved(url, scope = this.scope()) {
            const files = missingByModule.get(scope);
            if (!files?.size) return;
            let path;
            try { path = new URL(url, location.href).pathname; }
            catch { return; }
            if (!files.delete(path)) return;
            if (!files.size) missingByModule.delete(scope);
            if (scope === this.scope() || scope === `${activeModule}::`) {
                missingToast?.remove();
                renderMissing();
            }
        }
    };
    function activateMissingScope(event) {
        if (activeModule !== (event.detail?.moduleId || '')) activeEntry = '';
        activeModule = event.detail?.moduleId || '';
        dismissed = false;
        missingToast?.remove();
        renderMissing();
    }
    window.addEventListener('ake:module-loading', activateMissingScope);
    window.addEventListener('ake:module-activate', activateMissingScope);
    window.addEventListener('ake:module-deactivate', event => {
        if (event.detail?.moduleId === activeModule) {
            activeModule = '';
            activeEntry = '';
            missingToast?.remove();
        }
    });
    document.addEventListener('click', event => {
        if (missingToast?.contains(event.target)) return;
        const item = event.target.closest?.('.ake-ui-directory__item, [data-catalog-id], [data-ake-entry-id], [data-combatv3-action="select-skill"], [data-buffv3-action="select-buff"], .group-item[data-group-id], .mobile-group-item[data-group-id]');
        if (item) {
            activeEntry = item.dataset.catalogId || item.dataset.akeEntryId || item.dataset.gameId || item.dataset.missionId || item.dataset.seasonId || item.dataset.skillId || item.dataset.buffId || item.dataset.groupId || item.dataset.id || item.textContent.trim();
            dismissed = false;
            missingToast?.remove();
            renderMissing();
        }
    }, true);

    function pump() {
        while (stats.active < concurrency) {
            const queue = ordered.find(queue => queue.length);
            if (!queue) return;
            const task = queue.shift();
            stats.queued = Math.max(0, stats.queued - 1);
            stats.active++;
            Promise.resolve().then(task.run).then(value => {
                stats.completed++;
                task.resolve(value);
            }, error => {
                stats.failed++;
                task.reject(error);
            }).finally(() => {
                stats.active--;
                pump();
            });
        }
    }

    function enqueue(run, priority) {
        return new Promise((resolve, reject) => {
            const queue = Object.hasOwn(queues, priority) ? queues[priority] : queues.dependency;
            queue.push({ run, resolve, reject });
            stats.queued++;
            pump();
        });
    }

    function loadJson(url, options = {}) {
        const key = JSON.stringify(['json', String(url), options.cacheKey, options.hydrate !== false, options.revalidate === true, options.cache]);
        const scope = window.akeMissingData.scope();
        const request = sharedLoad(shared, key, () => enqueue(async () => {
            const response = await (window.akeFetch || fetch)(url, {
                akeProgress: options.akeProgress !== false,
                cache: options.cache,
                akeRevalidate: options.revalidate,
                akeMissingDataTracked: true
            });
            if (!response.ok) throw Object.assign(new Error(`无法加载 ${url} (HTTP ${response.status})`), { status: response.status, url });
            const text = await response.text();
            stats.bytes += text.length;
            if (text.length >= 128 * 1024 && window.akeDataWorker?.parse) return window.akeDataWorker.parse(text);
            return JSON.parse(text.replace(/("id"\s*:\s*)(-?\d{16,})(?=\s*[,}])/g, '$1"$2"'));
        }, options.priority), options.signal);
        const tracked = options.reportMissing !== false && /\/public\/(?:[^/]+\/)*?(?:TableCfg|Json|Prefab|Dump)\//i.test(String(url));
        return request.then(value => {
            if (tracked) window.akeMissingData.resolved(url, scope);
            return value;
        }, error => {
            if (tracked && !(options.optional404 && error?.status === 404) && window.akeMissingData.isRequestFailure(error)) window.akeMissingData.report(url, scope);
            throw error;
        });
    }

    function loadTable(name, version, options = {}) {
        if (!tableLoader) return Promise.reject(new Error('Table 加载器尚未注册'));
        const language = window.akeI18n?.getLanguageInfo?.().table || 'CN';
        const key = JSON.stringify(['table', version?.id, version?.tableCfgPath, language, name, options.hydrate !== false, options.optional === true]);
        const scope = options.reportMissing === false ? '' : window.akeMissingData.scope();
        const request = sharedLoad(shared, key, () => tableLoader({ name, version, options, cacheKey: key, language }),
            options.signal, value => value?.__akeIncompleteText);
        return request.then(value => {
            // A historical response cannot repair the current version's missing table.
            if (!version) window.akeMissingData.resolved(`/public/TableCfg/${name}.json`, scope);
            return value;
        }).catch(error => {
            if (version || !scope || !window.akeMissingData.isRequestFailure(error)) throw error;
            window.akeMissingData.report(error?.url || `/public/TableCfg/${name}.json`, scope);
            if (options.strict) throw error;
            return {};
        });
    }

    window.akeDataLoader = {
        loadJson,
        loadTable,
        loadImage(url, { signal } = {}) {
            return sharedLoad(shared, `image:${url}`, () => enqueue(async () => {
                const response = await window.akeFetch(url, {
                    akeRequestImage: true, akeRevalidate: true, akeProgress: false
                });
                if (response.status === 404) return null;
                if (!response.ok) throw new Error(`无法加载 ${url} (HTTP ${response.status})`);
                return response.blob();
            }, 'dependency'), signal);
        },
        loadTables(entries, options = {}) {
            return Promise.all((entries || []).map(entry => loadTable(entry.name, entry.version, { ...options, ...entry })));
        },
        preloadI18n(options = {}) {
            if (!i18nLoader) return Promise.resolve(null);
            const language = options.language || window.akeI18n?.getLanguageInfo?.().table || 'CN';
            return sharedLoad(shared, JSON.stringify(['i18n', language, options.version?.id, options.version?.tableCfgPath]), () => i18nLoader(language, options), options.signal, maps => maps.incomplete);
        },
        registerTableLoader(loader) { tableLoader = loader; },
        registerI18nLoader(loader) { i18nLoader = loader; },
        getStats() { return { ...stats, concurrency }; },
        clear() { shared.clear(); }
    };
}
