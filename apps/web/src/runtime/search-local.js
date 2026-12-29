import { waitForShared as wait } from './shared-request.js';

let active;
let sequence = 0;
let generation = 0;

export function clearSearch(error = new DOMException('Aborted', 'AbortError')) {
    generation++;
    dispose(error);
}

function dispose(error = new DOMException('Aborted', 'AbortError')) {
    if (!active) return;
    const { controller, worker, pending } = active;
    active = null;
    controller.abort();
    worker.terminate();
    for (const task of pending.values()) task.reject(error);
    pending.clear();
}

function start(url, size, maps) {
    const worker = new Worker(new URL('./search-worker.js', import.meta.url), { type: 'module' });
    const controller = new AbortController();
    const pending = new Map();
    const session = { worker, controller, pending, url, maps };
    active = session;
    worker.onmessage = ({ data }) => {
        pending.get(data.id)?.resolve(data.matches);
        pending.delete(data.id);
    };
    worker.onerror = event => {
        if (active === session) clearSearch(event.error || new Error(event.message));
    };
    session.ready = (async () => {
        const response = await window.akeFetch(url, { signal: controller.signal, cache: 'no-store', akeProgress: false });
        if (!response.ok) throw new Error(`Search references HTTP ${response.status}`);
        const buffer = await response.arrayBuffer();
        if (buffer.byteLength !== size) throw new Error('Search reference size mismatch');
        if (active !== session) throw new DOMException('Aborted', 'AbortError');
        // The download is only usable after the worker has parsed the index.
        await new Promise((resolve, reject) => {
            pending.set(0, { resolve, reject });
            worker.postMessage({ id: 0, buffer, maps }, [buffer]);
        });
    })().catch(error => {
        if (active === session) clearSearch(error);
        throw error;
    });
    return session;
}

export async function prepareSearch(signal, refresh = false) {
    const current = generation;
    // Retry missing or stale metadata, but keep a healthy worker on business table retries.
    const [index, maps] = await wait(Promise.all([
        refresh && !active ? window.akeAssetIndex.load({ refresh: true }) : window.akeAssetIndex.ready,
        window.AKEV3.preloadTextTable()
    ]), signal);
    const group = index.searchData;
    const file = group?.files?.['references.json'];
    if (group?.root !== 'public/search' || !file || maps.incomplete) throw new Error('Search data unavailable');
    const state = window.akeDataSource.getState();
    const base = state.debugMode ? state.defaultBaseUrl : state.baseUrl;
    const url = new URL(`/${group.root}/references.json`, base);
    url.searchParams.set('v', file.md5);
    if (current !== generation || signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (active && (active.url !== url.href || active.maps !== maps)) dispose();
    const session = active || start(url.href, file.size, maps);
    await wait(session.ready, signal);
    if (active !== session || signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    return session;
}

export async function matchText(query, signal, refresh) {
    const session = await prepareSearch(signal, refresh);
    if (active !== session || signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const id = ++sequence;
    const task = new Promise((resolve, reject) => {
        session.pending.set(id, { resolve, reject });
        session.worker.postMessage({ id, query });
    });
    try {
        return { matches: await wait(task, signal), maps: session.maps };
    } finally {
        session.pending.delete(id);
    }
}
