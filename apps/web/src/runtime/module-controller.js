import { gameTextHtml } from './game-text.js';
function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
}

function createScope(module, entryId, host, navigate) {
    const abortController = new AbortController();
    const cleanups = new Set();
    const timeouts = new Set();
    const intervals = new Set();
    let disposed = false;

    const addCleanup = cleanup => {
        if (typeof cleanup !== 'function') return cleanup;
        if (disposed) cleanup();
        else cleanups.add(cleanup);
        return cleanup;
    };
    const context = {
        id: module.id,
        module,
        root: null,
        host,
        routeId: entryId,
        signal: abortController.signal,
        addCleanup,
        table: (name, version, options) => window.AKEV3.table(name, version, { ...options, signal: abortController.signal }),
        text: (value, fallback) => window.AKEV3?.text?.(value, fallback) ?? value?.text ?? fallback ?? '',
        navigate(nextEntryId) {
            if (disposed) return false;
            const normalized = nextEntryId === undefined || nextEntryId === null || String(nextEntryId) === '' ? null : String(nextEntryId);
            context.routeId = normalized;
            navigate(normalized);
            return true;
        },
        on(target, type, listener, options) {
            if (!target?.addEventListener || typeof listener !== 'function') return () => {};
                const scoped = event => {
                    if (context.root?.isConnected) listener.call(target, event);
                };
                target.addEventListener(type, scoped, options);
                const cleanup = () => target.removeEventListener(type, scoped, options);
            addCleanup(cleanup);
            return cleanup;
        },
        setTimeout(callback, delay, ...args) {
            if (disposed) return null;
            const id = window.setTimeout(() => {
                timeouts.delete(id);
                if (!disposed) callback(...args);
            }, delay);
            timeouts.add(id);
            return id;
        },
        clearTimeout(id) {
            window.clearTimeout(id);
            timeouts.delete(id);
        },
        setInterval(callback, delay, ...args) {
            if (disposed) return null;
            const id = window.setInterval(() => { if (!disposed) callback(...args); }, delay);
            intervals.add(id);
            return id;
        },
        clearInterval(id) {
            window.clearInterval(id);
            intervals.delete(id);
        },
        escapeHtml,
        parseText: gameTextHtml
    };

    return {
        context,
        dispose() {
            if (disposed) return;
            disposed = true;
            abortController.abort();
            cleanups.forEach(cleanup => { try { cleanup(); } catch {} });
            cleanups.clear();
            timeouts.forEach(id => window.clearTimeout(id));
            intervals.forEach(id => window.clearInterval(id));
            timeouts.clear();
            intervals.clear();
        }
    };
}

export function createModuleController(createController, module, entryId, host, navigate) {
    const { context, dispose } = createScope(module, entryId, host, navigate);
    context.root = host.firstElementChild || host;
    let controller;

    function destroy(instance) {
        try {
            const cleanup = typeof instance === 'function'
                ? instance()
                : (instance?.destroy || instance?.unmount)?.call(instance);
            Promise.resolve(cleanup).catch(reportCleanupError);
        } catch (error) {
            reportCleanupError(error);
        }
    }

    function reportCleanupError(error) {
        console.warn('Module controller cleanup failed:', module.id, error);
    }

    return {
        context,
        get canSelectEntry() { return typeof (controller?.onRoute || controller?.select) === 'function'; },
        async selectEntry(id) {
            const select = controller?.onRoute || controller?.select;
            if (!select) return false;
            const previous = context.routeId;
            const result = await select.call(controller, id);
            if (context.signal.aborted || result === false) return false;
            if (context.routeId === previous) context.routeId = id;
            return true;
        },
        async mount() {
            const instance = await createController(context);
            if (context.signal.aborted) {
                destroy(instance);
                return false;
            }
            controller = instance;
            const mounted = await controller?.mount?.(context.root, context);
            if (context.signal.aborted || mounted === false) return false;
            const ready = await controller?.ready;
            if (context.signal.aborted || ready === false || controller?.diagnostics?.().state === 'error') return false;
            await controller?.activate?.();
            return !context.signal.aborted;
        },
        destroy() {
            dispose();
            const instance = controller;
            controller = null;
            try {
                Promise.resolve(instance?.deactivate?.()).catch(reportCleanupError);
            } catch (error) {
                reportCleanupError(error);
            }
            destroy(instance);
        }
    };
}
