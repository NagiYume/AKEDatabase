import { changeAttributes, compareRowChanges, pageChanges, paint, showChanges } from './section-changes.js';
import { gameTextHtml, gamePlainText } from './game-text.js';
import { h as vnode, render } from 'vue'
import CatalogList from '../CatalogList.vue'
import { closeDirectoryDrawer } from './directory-drawer.js'

const SPRITE_ROOT = '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/';

export function catalogImagePath(directory, resource) {
    const name = String(resource || '').trim().replace(/\\/g, '/').replace(/\.png$/i, '');
    if (!/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/i.test(name)) return '';
    return `${SPRITE_ROOT}${directory ? directory + '/' : ''}${name}.png`;
}

export default function initialize() {
    'use strict';
    if (window.AKECatalog) return;
    const controllers = new Map();
    const h = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const t = (key, params) => window.akeI18n.t(`modules.catalog.${key}`, params);
    const hidden = () => window.akeData?.getConfig?.().showHidden === true;
    const text = value => window.AKEV3.text(value);
    const name = (value, id) => text(value) || (hidden() && id !== undefined && id !== null && id !== '' ? String(id) : t('unnamed'));
    const rich = value => {
        const content = text(value);
        return content ? (gameTextHtml(content)) : '';
    };
    const values = table => Object.values(table || {});
    const entries = table => Object.entries(table || {});
    const list = value => Array.isArray(value) ? value : values(value);
    const number = value => value === undefined || value === null ? '—' : window.renderRawValueTip?.(h(value), value) || h(value);
    const state = message => `<div class="ake-ui-state" data-state="empty" data-density="compact">${h(message || t('empty'))}</div>`;
    const section = (title, content, open = false) => `<details class="ake-ui-details"${open ? ' open' : ''}>
        <summary><span>${gameTextHtml(title)}</span>${window.AKEUI.icon('disclosure').outerHTML}</summary>
        <div class="ake-ui-details__body">${content || state()}</div>
    </details>`;
    const table = (headings, rows) => rows.length ? `<div class="ake-ui-table-shell"><table class="ake-ui-table"><thead><tr>${headings.map(label => `<th scope="col">${h(label)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${cell ?? '—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : state();
    const link = (plugin, id, label) => id === undefined || id === null || id === '' ? h(label || t('unavailable')) : window.AKEUI.entryLinkHtml({ plugin, id: String(id), label, contentHtml: gameTextHtml(label), className: 'ake-ui-badge' });
    const raw = row => hidden() ? section(t('source'), `<pre>${h(JSON.stringify(row, null, 2))}</pre>`) : '';
    const iconTile = (image, background) => {
        const tile = document.createElement('span');
        tile.className = 'ake-ui-icon-tile';
        tile.style.setProperty('--ake-ui-icon-tile-bg', background);
        tile.appendChild(image);
        return tile;
    };

    function context(tables, diagnostics, spec) {
        const issues = new Set();
        const issue = (kind, source, id, detail) => {
            const key = JSON.stringify([kind, source, id, detail]);
            if (!issues.has(key)) { issues.add(key); diagnostics.issues.push({ kind, source, id, detail }); }
        };
        const item = (id, count) => {
            if (!id) return '—';
            const row = tables.ItemTable?.[id];
            if (!row) issue('missing-reference', 'ItemTable', id);
            if (spec.itemIcons) {
                const label = name(row?.name, id);
                const content = window.AKEUI.materialItem({
                    variant: 'compact',
                    rarity: row?.rarity,
                    name: label,
                    icon: row ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${row.iconId || id}.png` : undefined,
                    count
                });
                return window.AKEUI.entryLinkHtml({ plugin: 'v3_item', id: String(id), label, content });
            }
            return link('v3_item', id, name(row?.name, id)) + (count === undefined || count === null ? '' : ` × ${number(count)}`);
        };
        const items = (rows, { layout } = {}) => {
            const entries = list(rows).map(row => item(row.id ?? row.itemId ?? row.costItemId, row.count ?? row.itemCount ?? row.costItemCount));
            if (!entries.length) return '—';
            if (layout === 'wrap') {
                return `<div class="ake-ui-material__items">${entries.map(entry => `<span class="ake-ui-badge">${entry}</span>`).join('')}</div>`;
            }
            return entries.join('<br>');
        };
        const reward = id => {
            if (!id) return '—';
            const row = tables.RewardTable?.[id];
            if (!row) { issue('missing-reference', 'RewardTable', id); return h(t('unavailable')); }
            const parts = [];
            if (row.itemBundles?.length) parts.push(items(row.itemBundles));
            if (row.probItemBundles?.length) parts.push(`${h(t('possibleRewards'))}<br>${items(row.probItemBundles)}`);
            return parts.join('<br>') || '—';
        };
        const conditions = rows => list(rows).map(row => {
            const description = text(row.desc || row.conditionDesc || row.taskDesc);
            if (!description) issue('untranslated-condition', 'conditions', row.conditionId, row.conditionType);
            return `${description ? rich(description) : h(t('conditionType', { value: row.conditionType ?? '?' }))}${row.progressToCompare == null ? '' : ` · ${h(t('target'))}: ${number(row.progressToCompare)}`}${raw(row)}`;
        }).join('<br>') || h(t('none'));
        const domain = id => name(tables.DomainDataTable?.[id]?.domainName, id);
        const dungeon = id => {
            const row = tables.DungeonTable?.[id];
            if (!row) { issue('missing-reference', 'DungeonTable', id); return h(name(null, id)); }
            // The dungeon module routes by series, not individual dungeon ID.
            return link('v3_dungeon', row.dungeonSeriesId, name(row.dungeonName, id));
        };
        const fields = (row, keys) => table([t('property'), t('value')], keys.filter(key => row[key] !== undefined && row[key] !== null).map(key => {
            const value = row[key];
            return [h(t(`fields.${key}`)), typeof value === 'boolean' ? h(t(value ? 'yes' : 'no')) : number(value)];
        }));
        return { tables, issue, item, items, reward, conditions, domain, dungeon, fields, h, t, hidden, text, name, rich, values, entries, list, number, state, section, table, link, raw };
    }

    function mount(spec) {
        controllers.get(spec.id)?.destroy();
        const root = spec.root || document.querySelector(`.ake-ui-directory[data-ake-module="${spec.id}"]`);
        if (!root) return;
        const abort = new AbortController();
        const listen = (node, type, handler) => node?.addEventListener(type, handler, { signal: abort.signal });
        const search = root.querySelector('[data-catalog-search]');
        const filter = root.querySelector('[data-catalog-filter]');
        if (filter && !filter.id) filter.id = spec.id + '-catalog-group-filter';
        const directory = root.querySelector('[data-catalog-list]');
        const detail = root.querySelector('[data-catalog-detail]');
        if (!spec.createView) {
            directory?.replaceChildren();
        }
        const count = root.querySelector('[data-catalog-count]');
        let rows = [], ctx = null, activeId = null, generation = 0, destroyed = false, loading = false;
        let pendingNotFound = null, lastHidden = hidden();
        let disposeDetail = null;
        let diagnostics = { state: 'loading', sources: {}, issues: [], coverage: {} };
        let deepId = Object.prototype.hasOwnProperty.call(spec, 'deepId') ? spec.deepId : window.__deepLinkId;
        if (!Object.prototype.hasOwnProperty.call(spec, 'deepId')) window.__deepLinkId = null;
        const title = () => window.akeI18n.t(`modules.${spec.id}.title`);
        const overviewButtons = root.querySelectorAll('[data-catalog-overview]');
        const entryIcon = row => {
            if (!row.icon) return undefined;
            const image = document.createElement('img');
            image.className = 'ake-ui-directory__item-icon';
            image.src = row.icon;
            image.alt = '';
            image.loading = 'lazy';
            image.decoding = 'async';
            if (!row.iconBackground) return image;
            const tile = iconTile(image, row.iconBackground);
            if (row.iconOriginalColors) tile.style.setProperty('--ake-spaceship-icon-filter', 'none');
            return tile;
        };
        // Optional presentation adapter; loading, details, links and diagnostics stay shared.
        let changes = new Map();
        const view = spec.createView?.({ root, select, reload: load });
        function renderDetail() {
            disposeDetail?.();
            disposeDetail = null;
            if (!ctx) return;
            const row = rows.find(entry => entry.id === activeId);
            if (!row) {
                detail.innerHTML = spec.renderOverview?.(rows, ctx) || state();
                disposeDetail = spec.mountOverview?.(detail, rows, ctx) || null;
                return;
            }
            const headerOptions = spec.detailHeaderOptions?.(row, ctx) || {};
            const groupBadge = !view && filter && row.group && !Object.hasOwn(headerOptions, 'subtitle')
                ? window.AKEUI.filterBadge(filter.id, row.group, { label: row.group }) : null;
            const header = window.AKEUI.detailHeader({ title: row.diff?.fields.has('name') ? window.AKEUI.fragment(paint(row.diff, 'name', gameTextHtml(row.name))) : row.name, subtitle: groupBadge ? undefined : row.group,
                badges: groupBadge ? [groupBadge] : undefined, icon: entryIcon(row), id: hidden() ? row.id : undefined,
                ...headerOptions,
                attributes: {
                    'data-ake-shortcut-id': row.id,
                    'data-ake-shortcut-label': gamePlainText(row.name),
                    style: row.iconBackground ? `--ake-ui-detail-accent: ${row.iconBackground}` : undefined
                } });
            detail.innerHTML = `<article class="ake-ui-detail">${header.outerHTML}${spec.render(row, ctx)}${spec.showRaw === false ? '' : raw(row.raw)}</article>`;
            disposeDetail = spec.mountDetail?.(row, ctx, detail) || null;
            if (spec.snapshot) showChanges(detail, row.diff);
        }
        function select(id, update = true) {
            const overview = id === null && (view || spec.renderOverview);
            if (!overview && !rows.some(row => row.id === id)) return false;
            activeId = id;
            renderList(true); renderDetail(); closeDirectoryDrawer(root);
            if (update) {
                if (spec.navigate) spec.navigate(id);
                else window.__akeRouter?.updateUrl(spec.id, id);
            }
            return true;
        }
        function renderList(selecting = false) {
            for (const button of overviewButtons) button.setAttribute('aria-pressed', String(activeId === null));
            if (view) { view.update({ rows, ctx, activeId }); return; }
            let query = search.value.trim().toLocaleLowerCase();
            const directoryId = spec.directoryComponent ? rows.find(row => row.id === activeId)?.directoryParent || activeId : activeId;
            const entries = spec.directoryComponent ? rows.filter(row => !row.directoryParent) : rows;
            let filtered = entries.filter(row => (!filter?.value || row.group === filter.value) && (!query || window.AKEModuleSearch.matches(`${row.name} ${row.group} ${row.search || ''} ${hidden() ? row.id : ''}`, query)));
            if (selecting === true && spec.directoryComponent && query && !filtered.some(row => row.id === directoryId)) {
                search.value = query = '';
                filtered = entries;
            }
            if (count) count.textContent = t('count', { count: filtered.length, total: entries.length });
            if (directory) render(vnode(spec.directoryComponent || CatalogList, {
                ...(spec.directoryComponent ? { query } : {}),
                plugin: spec.id,
                rows: filtered,
                activeId: directoryId,
                showIds: hidden(),
                emptyMessage: t('noMatches')
            }), directory);
        }
        function rebuild(preferred) {
            rows = spec.build(ctx);
            if (spec.snapshot) for (const row of rows) {
                row.diff = changes.get(row.id);
                row.changeAttributes = changeAttributes(row.diff);
            }
            const ids = new Set();
            rows = rows.filter(row => {
                if (ids.has(row.id)) { ctx.issue('duplicate-entry', spec.id, row.id); return false; }
                ids.add(row.id); return true;
            });
            if (!view && filter) {
                const selectedGroup = filter.value;
                filter.replaceChildren(new Option(t('all'), ''));
                [...new Set(rows.map(row => row.group).filter(Boolean))].forEach(group => {
                    const option = new Option(gamePlainText(group), group);
                    option.dataset.akeGameText = group;
                    filter.add(option);
                });
                filter.value = [...filter.options].some(option => option.value === selectedGroup) ? selectedGroup : '';
                window.AKEUI.refreshSelect?.(filter);
            }
            if (changes.size) rows.sort(compareRowChanges);
            for (const source of spec.primary || []) {
                const included = new Set(rows.flatMap(row => (row.sources || []).filter(ref => ref.table === source).map(ref => String(ref.key))));
                const expected = Object.keys(ctx.tables[source] || {});
                diagnostics.coverage[source] = { sourceCount: expected.length, includedCount: included.size, missing: expected.filter(id => !included.has(id)) };
            }
            pendingNotFound = preferred && !rows.some(row => row.id === preferred) ? preferred : null;
            if (pendingNotFound && root.isConnected) {
                window.__akeRouter?.onDeepLinkNotFound?.(pendingNotFound, false);
                pendingNotFound = null;
            }
            activeId = rows.some(row => row.id === preferred) ? preferred : ((view || spec.renderOverview) ? null : rows[0]?.id || null);
            renderList(); renderDetail();
        }
        async function load() {
            disposeDetail?.();
            disposeDetail = null;
            const token = ++generation;
            loading = true;
            diagnostics = { state: 'loading', sources: {}, issues: [], coverage: {} };
            detail.innerHTML = `<div class="ake-ui-state" data-state="loading">${h(t('loading'))}</div>`;
            try {
                view?.status?.('loading');
                if (window.configLoaded) await window.configLoaded;
                const names = [...new Set(['ItemTable', 'RewardTable', ...(spec.tables || [])])];
                const loaded = await Promise.all(names.map(name => window.AKEV3.table(name, undefined, {
                    optional: (spec.optional || []).includes(name),
                    signal: abort.signal
                })));
                if (destroyed || token !== generation) return;
                const tables = Object.fromEntries(names.map((name, index) => [name, loaded[index]]));
                diagnostics.sources = Object.fromEntries(names.map(name => [name, Object.keys(tables[name]).length]));
                if (spec.snapshot) {
                    const next = await pageChanges(spec.id, tables);
                    if (destroyed || token !== generation) return;
                    changes = next;
                }
                ctx = context(tables, diagnostics, spec);
                diagnostics.state = 'ready';
                rebuild(activeId || deepId);
                if (spec.renderOverview) deepId = null;
            } catch (error) {
                if (destroyed || token !== generation) return;
                ctx = null;
                diagnostics.state = 'error'; diagnostics.error = error.message;
                view?.status?.('error');
                detail.innerHTML = `<div class="ake-ui-state" data-state="error"><p>${h(t('loadFailed'))}</p>${hidden() ? `<p>${h(error.message)}</p>` : ''}<button class="ake-ui-button" type="button" data-catalog-retry>${h(t('retry'))}</button></div>`;
            } finally { if (token === generation) loading = false; }
        }
        listen(search, 'input', renderList);
        listen(filter, 'change', renderList);
        const onListClick = event => { const button = event.target.closest('[data-catalog-id]'); if (button) select(button.dataset.catalogId); };
        listen(directory, 'click', onListClick);
        for (const button of overviewButtons) listen(button, 'click', () => select(null));
        listen(detail, 'click', event => {
            if (event.target.closest('[data-catalog-retry]')) { load(); return; }
            const anchor = event.target.closest('[data-ake-entry-plugin][data-ake-entry-id]');
            if (anchor?.dataset.akeEntryPlugin === spec.id && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0) {
                event.preventDefault(); select(anchor.dataset.akeEntryId);
            }
            const media = event.target.closest('[data-catalog-media]');
            if (media) showMedia(media, generation);
        });
        async function showMedia(button, token) {
            const path = button.dataset.catalogMedia;
            button.disabled = true;
            try {
                const blob = await window.akeDataLoader.loadImage(path, { signal: abort.signal });
                if (destroyed || token !== generation || !root.contains(button)) return;
                if (!blob) {
                    ctx.issue('missing-media', spec.id, path, 404);
                    button.textContent = t('mediaUnavailable');
                    return;
                }
                const frame = document.createElement('div'); frame.className = 'ake-ui-table-shell';
                const image = document.createElement('img'); image.alt = button.dataset.mediaTitle || '';
                // Scroll the original image using the shared overflow container; do not crop teaching diagrams.
                frame.appendChild(image);
                const url = URL.createObjectURL(blob);
                image.addEventListener('load', () => URL.revokeObjectURL(url), { once: true });
                image.addEventListener('error', () => {
                    URL.revokeObjectURL(url);
                    if (frame.parentNode) frame.replaceWith(button);
                    button.textContent = t('mediaUnavailable');
                }, { once: true });
                image.src = url;
                button.replaceWith(frame);
            } catch (error) {
                if (destroyed || token !== generation || !root.contains(button)) return;
                button.textContent = t('mediaRetry'); button.disabled = false;
                ctx.issue('media-load-failed', spec.id, path, error.message);
            }
        }
        listen(window, 'globalConfigChanged', () => {
            if (lastHidden === hidden()) return;
            lastHidden = hidden();
            if (ctx && !destroyed) rebuild(activeId);
        });
        listen(window, 'ake:module-activate', event => {
            if (event.detail?.moduleId !== spec.id || destroyed) return;
            if (pendingNotFound) {
                window.__akeRouter?.onDeepLinkNotFound?.(pendingNotFound, false);
                pendingNotFound = null;
            } else if (!ctx && !loading) load();
        });
        const controller = { select, ready: null, destroy() {
            destroyed = true;
            generation++;
            abort.abort();
            disposeDetail?.();
            view?.destroy?.();
            if (!view && directory) render(null, directory);
        }, diagnostics() { return structuredClone(diagnostics); } };
        controllers.set(spec.id, controller);
        const titleElement = root.querySelector('[data-catalog-title]');
        if (titleElement) titleElement.textContent = title();
        controller.ready = load();
        window.__akeRouter?.registerEntrySelector(spec.id, select, controller.ready);
        return controller;
    }
    window.AKECatalog = { mount, context, iconTile, getDiagnostics: id => id ? controllers.get(id)?.diagnostics() : Object.fromEntries([...controllers].map(([id, controller]) => [id, controller.diagnostics()])) };
}
