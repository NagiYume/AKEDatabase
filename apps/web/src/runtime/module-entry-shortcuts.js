export function createModuleEntryShortcuts(storage) {
    const storageKey = 'akedata-moduleEntryShortcuts';

    function read() {
        try {
            const urls = JSON.parse(storage.get(storageKey));
            return Array.isArray(urls) ? urls.filter(url => typeof url === 'string') : [];
        } catch {
            return [];
        }
    }

    let urls = read();
    function parse(value) {
        const url = new URL(value, location.href);
        if (url.origin !== location.origin || url.pathname !== location.pathname) return null;
        const moduleId = url.searchParams.get('plugin');
        const entryId = url.searchParams.get('id');
        const entryLabel = new URLSearchParams(url.hash.slice(1)).get('label');
        if (!moduleId || !entryId || !entryLabel) return null;
        const href = '?' + new URLSearchParams({ plugin: moduleId, id: entryId });
        return { href, moduleId, entryId, entryLabel };
    }

    function list() {
        const entries = new Map();
        for (const url of urls) {
            try {
                const entry = parse(url);
                if (entry) entries.set(entry.href, entry);
            } catch {
                // Ignore an invalid saved link.
            }
        }
        return [...entries.values()];
    }

    return {
        list,
        add(moduleId, entryId, entryLabel) {
            const query = new URLSearchParams({ plugin: moduleId, id: entryId });
            const href = '?' + query;
            if (list().some(entry => entry.href === href)) return false;
            urls.push(href + '#' + new URLSearchParams({ label: entryLabel }));
            storage.set(storageKey, JSON.stringify(urls));
            return href;
        },
        remove(href) {
            urls = list().filter(entry => entry.href !== href).map(entry =>
                entry.href + '#' + new URLSearchParams({ label: entry.entryLabel }));
            storage.set(storageKey, JSON.stringify(urls));
        },
        sync(key) {
            if (key !== null && key !== storageKey) return false;
            urls = read();
            return true;
        }
    };
}
