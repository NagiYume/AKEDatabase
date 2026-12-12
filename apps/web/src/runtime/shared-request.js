// Cancelling a subscriber must not abort a request used by other subscribers.
export function waitForShared(promise, signal) {
    if (!signal) return promise;
    return new Promise((resolve, reject) => {
        const abort = () => reject(new DOMException('The operation was aborted.', 'AbortError'));
        if (signal.aborted) abort();
        else signal.addEventListener('abort', abort, { once: true });
        promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
    });
}

export function sharedLoad(cache, key, load, signal, incomplete) {
    if (signal?.aborted) return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
    if (!cache.has(key)) {
        const promise = Promise.resolve().then(load);
        cache.set(key, promise);
        const forget = () => {
            if (cache.get(key) === promise) cache.delete(key);
        };
        promise.then(value => { if (incomplete?.(value)) forget(); }, forget);
    }
    return waitForShared(cache.get(key), signal);
}
