import { sharedLoad } from './shared-request.js';

export function safeSegmentPath(value) {
    const parts = String(value ?? '').replace(/\\/g, '/').split('/');
    if (!parts.length || parts.some(part => !part || part === '.' || part === '..' || /[\r\n]/.test(part))) {
        throw new Error(`资产索引路径无效：${value}`);
    }
    return parts;
}

// File groups can appear in datasets or alongside other index metadata.
export function* assetFileGroups(section) {
    if (!section || typeof section !== 'object') return;
    const isGroup = Object.hasOwn(section, 'root') && Object.hasOwn(section, 'files');
    if (isGroup) yield section;
    for (const [key, child] of Object.entries(section)) {
        if (isGroup && key === 'files') continue;
        if (child && typeof child === 'object') yield* assetFileGroups(child);
    }
}

export default function initialize(metadataTimestamp) {
    if (window.akeAssetIndex) return;

    const bootstrap = window.__akeBootstrapVersion || {};
    const productionBase = String(bootstrap.dataBaseUrl || 'https://data.akedata.wiki').replace(/\/+$/, '');
    const sharedPromises = new Map();
    const directories = new WeakMap();
    const byPath = new Intl.Collator('en').compare;

    function normalizeBaseUrl(value) {
        const url = new URL(String(value || ''), window.location.href);
        if (!/^https?:$/.test(url.protocol)) throw new Error('资产索引数据源仅支持 HTTP 或 HTTPS');
        return url.href.replace(/\/+$/, '');
    }

    async function validateIndex(index) {
        if (!index || index.schemaVersion !== 2 || !String(index.revision || '') || !index.datasets || typeof index.datasets !== 'object') {
            throw new Error('远端资产索引格式无效');
        }
        for (const [name, group] of Object.entries(index.datasets)) {
            if (!group || typeof group !== 'object' || !Object.hasOwn(group, 'root') || !Object.hasOwn(group, 'files')) {
                throw new Error(`资产索引数据集无效：${name}`);
            }
        }
        const folders = new Map();
        let validated = 0;
        for (const group of assetFileGroups(index)) {
            if (typeof group.root !== 'string' || !group.files || typeof group.files !== 'object' || Array.isArray(group.files)) {
                throw new Error('资产索引文件组格式无效');
            }
            if (group.root) safeSegmentPath(group.root);
            for (const relative in group.files) {
                if (!Object.hasOwn(group.files, relative)) continue;
                const record = group.files[relative];
                const parts = safeSegmentPath(relative);
                if (!Number.isInteger(record?.size) || record.size < 0 || !/^[0-9a-f]{32}$/.test(record.md5 || '') ||
                    (record.version !== undefined && !/^[^@\s]+@[^@\s]+$/.test(record.version))) {
                    throw new Error(`资产索引记录无效：${group.root}/${relative}`);
                }
                if (group === index.datasets.json) {
                    parts.pop();
                    const parent = parts.join('/');
                    if (!folders.has(parent)) folders.set(parent, { paths: [], sorted: false });
                    folders.get(parent).paths.push(relative);
                }
                if (++validated % 4096 === 0) await new Promise(resolve => window.setTimeout(resolve, 0));
            }
        }
        directories.set(index, folders);
        return index;
    }

    function folderName(prefix) {
        const base = String(prefix || '').replace(/^\/+|\/+$/g, '');
        return base ? safeSegmentPath(base).join('/') : '';
    }

    function toEntry(path, record, index) {
        const parts = safeSegmentPath(path);
        const filename = parts[parts.length - 1];
        const id = filename.endsWith('.json') ? filename.slice(0, -5) : filename;
        const name = id.startsWith('buff_') ? id.slice(5) : id;
        const contentFile = `/public/Json/${parts.map(encodeURIComponent).join('/')}`;
        const entry = { id, name, path, contentFile, hidden: false, priority: 10 + index, size: record.size, md5: record.md5, version: record.version || '' };
        if (record.meta && typeof record.meta === 'object') {
            return { ...entry, meta: structuredClone(record.meta), ...structuredClone(record.meta) };
        }
        return entry;
    }

    async function load(options = {}) {
        const requestedBase = options?.baseUrl ? normalizeBaseUrl(options.baseUrl) : '';
        const state = await window.akeDataSource.ready;
        const base = requestedBase || (state.debugMode ? productionBase : state.baseUrl);
        const cacheKey = JSON.stringify([base, state.manifest?.sharedRevision]);
        if (options?.refresh) sharedPromises.delete(cacheKey);
        const pending = sharedLoad(sharedPromises, cacheKey, async () => {
            const url = new URL(`${base}/asset-sync-index.json`);
            const timestamp = options?.refresh ? Date.now() : metadataTimestamp;
            if (timestamp) url.searchParams.set('t', timestamp);
            const response = await fetch(url.href, { cache: timestamp ? 'no-store' : 'no-cache' });
            if (!response.ok) throw new Error(`无法加载远端资产索引 (HTTP ${response.status})`);
            return Object.freeze(await validateIndex(await response.json()));
        });
        const index = await pending;
        if (sharedPromises.get(cacheKey) === pending && base === window.akeDataSource.getState().baseUrl) {
            window.akeDataSource.setAssetRevision(index.revision);
        }
        return index;
    }

    // Keep archive membership and global-search routes on the same source relations.
    function readingReferences(index, popups = {}) {
        const byContentId = new Map();
        const byUniqId = new Map();
        const diagnostics = [];
        for (const [path, record] of Object.entries(index.datasets.json?.files || {})) {
            if (!/^(LevelData|LevelScriptData)\/.+\.json$/i.test(path)) continue;
            const meta = record.meta || {};
            if (meta.narrativeMetadataVersion !== 1) diagnostics.push({ reason: 'outdated-narrative-metadata', path });
            const refs = meta.narrativeReadingReferences || (meta.narrativeReadingContentIds || []).map(typeId => ({ typeId }));
            for (const ref of refs) {
                const contentId = popups[ref.typeId]?.contentId || ref.typeId;
                if (!contentId) { diagnostics.push({ reason: 'missing-content-id', path, reference: ref }); continue; }
                if (!byContentId.has(contentId)) byContentId.set(contentId, []);
                byContentId.get(contentId).push({ path, ...ref, contentId });
            }
            for (const id of meta.narrativeReadingUniqIds || []) {
                if (!byUniqId.has(id)) byUniqId.set(id, []);
                byUniqId.get(id).push(path);
            }
        }
        return { byContentId, byUniqId, diagnostics };
    }

    window.akeAssetIndex = {
        readingReferences,
        get ready() { return load(); },
        load,
        clear() { sharedPromises.clear(); },
        async listJsonFiles(prefix, options) {
            const index = await load();
            const folder = directories.get(index).get(folderName(prefix));
            if (!folder) return [];
            if (!folder.sorted) {
                folder.paths.sort(byPath);
                folder.sorted = true;
            }
            const files = index.datasets.json.files;
            return folder.paths.map((path, i) => toEntry(path, files[path], i))
                .filter(item => options?.hidden === true || !item.hidden);
        },
        async listJsonDirectories(prefix = '') {
            const index = await load();
            const base = folderName(prefix);
            const start = base ? base + '/' : '';
            const folders = directories.get(index);
            // This API also returns files directly under the requested prefix.
            const found = new Set(folders.get(base)?.paths.map(path => path.replace(/\\/g, '/')));
            for (const parent of folders.keys()) {
                if (!parent.startsWith(start) || !parent) continue;
                const end = parent.indexOf('/', start.length);
                found.add(end < 0 ? parent : parent.slice(0, end));
            }
            return [...found].sort(byPath);
        },
        async getJsonFile(path) {
            const index = await load();
            const normalized = safeSegmentPath(path).join('/');
            const files = index.datasets.json?.files;
            return files && Object.hasOwn(files, normalized) ? toEntry(normalized, files[normalized], 0) : null;
        }
    };
}
