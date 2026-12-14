export function createModuleMenuPreferences(storage) {
    const layoutKey = 'akedata-moduleMenuLayout';
    const baselineKey = 'akedata-moduleUpdateBaseline';
    const readPrefix = 'akedata-moduleUpdateRead:';
    const defaultOrder = () => ({ primary: [], secondary: [] });

    function readLayout() {
        try {
            const saved = JSON.parse(storage.get(layoutKey));
            const primary = Array.isArray(saved?.order?.primary) ? saved.order.primary : [];
            const secondary = Array.isArray(saved?.order?.secondary) ? saved.order.secondary : [];
            // Older primary lists also ranked modules that now live in categories.
            const categoryOrder = saved?.categories === true ? secondary
                : [...new Set([...secondary, ...primary.filter(id => typeof id === 'string' && !id.startsWith('?'))])];
            return {
                pinned: new Map(Array.isArray(saved) ? saved : saved?.pinned),
                order: { primary, secondary: categoryOrder }
            };
        } catch {
            return { pinned: new Map(), order: defaultOrder() };
        }
    }

    function readBaseline() {
        try {
            const entries = JSON.parse(storage.get(baselineKey));
            return Array.isArray(entries) ? new Map(entries) : null;
        } catch {
            return null;
        }
    }

    let layout = readLayout();
    let baseline = readBaseline();
    const sessionReads = new Set();

    function saveLayout() {
        storage.set(layoutKey, JSON.stringify({
            categories: true,
            pinned: [...layout.pinned],
            order: layout.order
        }));
    }

    function updateKey(module) {
        return JSON.stringify([module.id, module.updateMarker]);
    }

    function hasUnread(module) {
        return baseline !== null && Boolean(module.updateMarker) && Boolean(module.page)
            && !module.special && !module.externalUrl && baseline.get(module.id) !== module.updateMarker
            && !sessionReads.has(updateKey(module)) && storage.get(readPrefix + updateKey(module)) !== 'true';
    }

    return {
        isPinned: module => layout.pinned.get(module.id) ?? Number.isFinite(module.favoriteOrder),
        sort(group, modules) {
            const ranks = new Map(layout.order[group].map((id, index) => [id, index]));
            return [...modules].sort((a, b) => {
                const rank = (ranks.get(a.id) ?? ranks.size) - (ranks.get(b.id) ?? ranks.size);
                if (rank || group !== 'primary') return rank;
                return (a.favoriteOrder ?? Number.MAX_SAFE_INTEGER) - (b.favoriteOrder ?? Number.MAX_SAFE_INTEGER);
            });
        },
        setPinned(moduleId, value) {
            layout.pinned.set(moduleId, value);
            saveLayout();
        },
        move(module, group, order) {
            layout.order[group] = order;
            layout.pinned.set(module.id, group === 'primary');
            saveLayout();
        },
        setPrimaryOrder(order) {
            layout.order.primary = order;
            saveLayout();
        },
        removeFromPrimaryOrder(id) {
            const order = layout.order.primary;
            if (!order.includes(id)) return;
            layout.order.primary = order.filter(entry => entry !== id);
            saveLayout();
        },
        resetLayout() {
            layout.pinned.clear();
            layout.order = defaultOrder();
            storage.remove(layoutKey);
        },
        get updatesEnabled() { return baseline !== null; },
        setUpdatesEnabled(enabled, modules) {
            if (enabled) {
                baseline = new Map(modules.filter(module => module.updateMarker && module.page
                    && !module.special && !module.externalUrl).map(module => [module.id, module.updateMarker]));
                storage.set(baselineKey, JSON.stringify([...baseline]));
            } else {
                baseline = null;
                storage.remove(baselineKey);
            }
        },
        hasUnread,
        markRead(module) {
            if (!hasUnread(module)) return false;
            const key = updateKey(module);
            if (!storage.set(readPrefix + key, 'true')) sessionReads.add(key);
            return true;
        },
        sync(key) {
            if (key === null || key === layoutKey) layout = readLayout();
            if (key === null || key === baselineKey) baseline = readBaseline();
            return key === null || key === layoutKey || key === baselineKey || key.startsWith(readPrefix);
        }
    };
}
