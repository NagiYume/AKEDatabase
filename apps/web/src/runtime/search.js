import { gameTextHtml } from './game-text.js';
import { cnTimestamp } from './game-time.js';
import { cashShopExpired } from './shop-sale-periods.js';

export default function initialize() {
    'use strict';
    const root = document.getElementById('searchModule');
    if (!root) return;
    window.__akeSearchController?.destroy();
    const listeners = new AbortController();
    const listen = (node, type, handler, options) => node.addEventListener(type, handler, { ...options, signal: listeners.signal });
    const t = (key, params) => window.akeI18n.t(`modules.search.${key}`, params);
    const h = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const queryInput = root.querySelector('#globalSearchQuery');
    const filterControl = root.querySelector('#searchFilterControl');
    const moduleFilter = root.querySelector('#searchModuleFilter');
    const resultsElement = root.querySelector('#searchResults');
    const summary = root.querySelector('#searchSummary');
    const diagnostics = root.querySelector('#searchDiagnostics');
    const resultNavigation = root.querySelector('#searchNavigation');
    const pagination = root.querySelector('#searchPagination');
    const scrollRoot = root.closest('.main-content');
    const pageSize = 30;
    const previewMatchCount = 2;
    const storageKey = 'akedata-search-session-v5';
    let generation = 0, request = null, timer = null, destroyed = false, inputTimer = null, composing = false;
    const idleState = { query: '', results: [], diagnostics: null, phase: 'idle', page: 0, context: '', moduleFilter: '', expandedMatches: [] };
    let state = { ...idleState };
    let grouped = null;
    let saleTimer = null;
    const extraMatches = new Map();
    const disclosureIcon = window.AKEUI.icon('disclosure').outerHTML;
    const hidden = () => window.akeData.getConfig().showHidden === true;
    const modules = () => window.akeData.getModules().filter(module => !module.special && !module.disabled);
    const available = module => (!module.hidden || hidden()) && window.akeData.isTokenUnlocked(module.token);
    const moduleName = module => window.akeI18n.t(module.title, null, module.title);
    const priority = module => module.priority === undefined ? 999 : Number(module.priority);
    const accessKey = () => JSON.stringify([window.AKESearchData.contextKey(), modules().filter(available).map(module => module.id)]);
    const stateHtml = (key, kind = 'empty', retry = false) => `<div class="ake-ui-state" data-state="${kind}">
        <p>${h(t(key))}</p>${retry ? `<button class="ake-ui-button" type="button" data-search-retry>${h(t('retry'))}</button>` : ''}
    </div>`;
    function save() {
        if (!root.isConnected || !state.query || state.phase !== 'ready') return;
        try {
            const saved = { state,
                scroll: scrollRoot?.scrollTop || 0, savedAt: Date.now() };
            let json = JSON.stringify(saved);
            if (json.length > 1000000) {
                saved.state = { ...state, results: [], diagnostics: null, phase: 'idle' };
                saved.repeat = true; json = JSON.stringify(saved);
            }
            sessionStorage.setItem(storageKey, json);
        } catch { /* Storage limits must not prevent searching or opening an entry. */ }
    }

    function highlighted(text, excerpt = false) {
        const container = document.createElement('div');
        container.innerHTML = gameTextHtml(text);
        const needle = state.query.toLocaleLowerCase();
        const value = container.textContent;
        const lower = value.toLocaleLowerCase();
        const first = needle ? lower.indexOf(needle) : -1;
        const start = excerpt && first > 100 ? first - 100 : 0;
        const end = excerpt ? Math.min(value.length, start + 340) : value.length;
        const matches = [];
        if (needle) {
            for (let index = lower.indexOf(needle, start); index >= 0 && index < end; index = lower.indexOf(needle, index + needle.length)) {
                matches.push([index, Math.min(index + needle.length, end)]);
            }
        }

        const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
        const nodes = [];
        let offset = 0;
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            nodes.push({ node, start: offset, end: offset + node.length });
            offset += node.length;
        }
        if (start || end < value.length) {
            const firstNode = nodes.find(entry => entry.end > start);
            const lastNode = nodes.find(entry => entry.end >= end);
            const range = document.createRange();
            range.setStartBefore(container.firstChild);
            range.setEndAfter(container.lastChild);
            if (start) range.setStart(firstNode.node, start - firstNode.start);
            if (end < value.length) range.setEnd(lastNode.node, end - lastNode.start);

            // Removing from the ends keeps the original text nodes for highlighting.
            const before = range.cloneRange();
            const after = range.cloneRange();
            before.setStartBefore(container.firstChild);
            before.collapse(true);
            before.setEnd(range.startContainer, range.startOffset);
            after.collapse(false);
            after.setEndAfter(container.lastChild);
            after.deleteContents();
            before.deleteContents();
        }
        for (const entry of nodes) {
            if (!container.contains(entry.node)) continue;
            const localStart = Math.max(start, entry.start);
            const localEnd = Math.min(end, entry.end);
            const parts = document.createDocumentFragment();
            let cursor = localStart;
            for (const [matchStart, matchEnd] of matches) {
                const from = Math.max(localStart, matchStart);
                const to = Math.min(localEnd, matchEnd);
                if (from >= to) continue;
                parts.append(value.slice(cursor, from));
                const mark = document.createElement('mark');
                mark.textContent = value.slice(from, to);
                parts.append(mark);
                cursor = to;
            }
            parts.append(value.slice(cursor, localEnd));
            entry.node.replaceWith(parts);
        }
        return (start ? '…' : '') + container.innerHTML + (end < value.length ? '…' : '');
    }

    function groupedResults() {
        const registered = modules();
        const ordered = registered.filter(available).sort((a, b) => priority(a) - priority(b));
        const entriesByModule = new Map(ordered.map(module => [module.id, new Map()]));
        const visibleTables = new Set();
        const restrictedTables = new Set();
        for (const module of registered) {
            const tables = entriesByModule.has(module.id) ? visibleTables : restrictedTables;
            for (const table of window.AKESearchIndex[module.id]?.tables || []) tables.add(table);
        }
        const unassigned = [];
        let restricted = 0, nextClose = Infinity;
        const now = Date.now(), showHidden = hidden();
        for (const result of state.results) {
            if (restrictedTables.has(result.Table) && !visibleTables.has(result.Table)) { restricted++; continue; }
            const goods = result.cashGoods;
            if (goods && !showHidden) {
                if (goods.hidden || cashShopExpired(goods.period, now)) { restricted++; continue; }
                const close = cnTimestamp(goods.period?.close);
                if (close > now) nextClose = Math.min(nextClose, close);
            }
            const targets = result.targets.filter(target => entriesByModule.has(target.module));
            if (!targets.length) {
                const candidates = ordered.filter(module => result.candidates.includes(module.id));
                unassigned.push({ name: result.name, matches: [result], candidates });
            }
            for (const target of targets) {
                const entries = entriesByModule.get(target.module);
                if (!entries.has(target.id)) entries.set(target.id, { target, name: target.title || result.name, matches: [] });
                entries.get(target.id).matches.push(result);
            }
        }
        const groups = ordered.filter(module => entriesByModule.get(module.id).size).map(module => ({
            id: module.id, title: moduleName(module), entries: [...entriesByModule.get(module.id).values()]
        }));
        if (unassigned.length) groups.push({ id: null, title: t('uncategorized'), entries: unassigned });
        return { groups, restricted, nextClose };
    }

    function renderMatch(result, showTechnical) {
        const key = `fields.${result.field}`;
        const field = t(key);
        const label = field === `modules.search.${key}` ? t('fields.other') : field;
        const technical = showTechnical ? `<details class="ake-ui-details ake-search__source">
            <summary><span>${h(t('source'))}</span>${disclosureIcon}</summary>
            <div class="ake-ui-details__body"><pre>${h(JSON.stringify({ Table: result.Table, Path: result.Path, Id: result.Id }, null, 2))}</pre></div>
        </details>` : '';
        return `<li class="ake-search__match">
            <div class="ake-search__match-labels"><span class="ake-ui-badge">${h(label)}</span>
                ${result.status !== 'resolved' ? `<span class="ake-ui-badge">${h(t(result.status))}</span>` : ''}
            </div>
            <p class="ake-search__excerpt">${result.text ? highlighted(result.text, true) : h(t('textUnavailable'))}</p>
            ${technical}
        </li>`;
    }

    function renderEntry(entry, opened, showTechnical) {
        const name = entry.name || t('unnamed');
        const title = highlighted(name);
        const heading = entry.target ? window.AKEUI.entryLinkHtml({ plugin: entry.target.module, id: entry.target.id, label: name, contentHtml: title }) : title;
        const affiliation = entry.candidates?.length ? `<p class="ake-search__affiliation">${h(t('candidateModules', { modules: entry.candidates.map(moduleName).join(' / ') }))}</p>` : '';
        const remaining = entry.matches.length - previewMatchCount;
        let disclosure = '';
        if (remaining > 0 && entry.target) {
            const key = JSON.stringify([entry.target.module, entry.target.id]);
            extraMatches.set(key, entry.matches);
            const open = opened.has(key);
            const content = open ? entry.matches.slice(previewMatchCount).map(result => renderMatch(result, showTechnical)).join('') : '';
            disclosure = `<details class="ake-ui-details" data-search-matches="${h(key)}"${open ? ' open' : ''}>
                <summary><span>${h(t('moreMatches', { count: remaining }))}</span>${disclosureIcon}</summary>
                <div class="ake-ui-details__body"><ul class="ake-search__matches">${content}</ul></div>
            </details>`;
        }
        return `<article class="ake-ui-card" data-card-kind="search-result" data-density="regular">
            <div class="ake-ui-card__content">
                <h3 class="ake-ui-card__title">${heading}</h3>
                ${affiliation}
                <ul class="ake-search__matches">${entry.matches.slice(0, previewMatchCount).map(result => renderMatch(result, showTechnical)).join('')}</ul>
                ${disclosure}
            </div>
        </article>`;
    }

    function render() {
        if (destroyed) return;
        clearTimeout(saleTimer);
        resultsElement.setAttribute('aria-busy', String(state.phase === 'loading'));
        pagination.hidden = true;
        filterControl.hidden = true;
        diagnostics.hidden = true;
        diagnostics.replaceChildren();
        resultNavigation.hidden = state.phase !== 'loading' && state.phase !== 'ready';
        grouped = null;
        extraMatches.clear();
        if (state.phase === 'idle') { summary.textContent = ''; resultsElement.innerHTML = stateHtml('start'); return; }
        if (state.phase === 'loading') { resultsElement.innerHTML = stateHtml('loading', 'loading'); return; }
        if (['error', 'cancelled', 'timeout'].includes(state.phase)) {
            summary.textContent = '';
            resultsElement.innerHTML = stateHtml(state.phase, state.phase === 'error' ? 'error' : 'empty', true);
            return;
        }
        grouped = groupedResults();
        if (Number.isFinite(grouped.nextClose)) {
            saleTimer = setTimeout(render, Math.min(2147483647, Math.max(0, grouped.nextClose - Date.now())));
        }
        const matchedModules = grouped.groups.filter(group => group.id !== null);
        if (!matchedModules.some(group => group.id === state.moduleFilter)) state.moduleFilter = '';
        if (matchedModules.length) {
            filterControl.hidden = false;
            moduleFilter.replaceChildren(new Option(t('allModules'), ''), ...matchedModules.map(group => new Option(group.title, group.id)));
            moduleFilter.value = state.moduleFilter;
            window.AKEUI.refreshSelect(moduleFilter);
        }
        renderResults();
    }

    function renderResults() {
        if (!grouped) return;
        const { groups, restricted } = grouped;
        const selected = groups.find(group => group.id === state.moduleFilter);
        const shownGroups = selected ? [selected] : groups;
        const entryCount = shownGroups.reduce((count, group) => count + group.entries.length, 0);
        const pages = Math.max(1, Math.ceil(entryCount / pageSize));
        state.page = Math.max(0, Math.min(state.page, pages - 1));
        const start = state.page * pageSize;
        const end = Math.min(start + pageSize, entryCount);
        summary.textContent = entryCount ? t('resultRange', { start: start + 1, end, total: entryCount }) : '';
        resultNavigation.hidden = !entryCount;
        const notes = [];
        if (!selected && state.results.length) {
            const unresolved = state.results.filter(result => !result.targets.length).length;
            notes.push(t('textHits', { count: state.results.length }));
            if (unresolved) notes.push(t('unlinkedHits', { count: unresolved }));
            if (restricted) notes.push(t('restrictedHits', { count: restricted }));
        }
        if (state.diagnostics?.invalid) notes.push(t('invalid', { count: state.diagnostics.invalid }));
        diagnostics.textContent = notes.join(' · ');
        if (state.results.some(result => result.status === 'loadFailed')) {
            const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'ake-ui-button';
            retry.dataset.searchRetry = ''; retry.textContent = t('retry'); diagnostics.append(retry);
        }
        diagnostics.hidden = !diagnostics.textContent;
        extraMatches.clear();
        const opened = new Set(state.expandedMatches);
        const showTechnical = hidden();
        let offset = 0;
        resultsElement.innerHTML = shownGroups.map(group => {
            const entries = group.entries.slice(Math.max(0, start - offset), Math.max(0, end - offset));
            offset += group.entries.length;
            if (!entries.length) return '';
            return `<section class="ake-ui-section">
                <header class="ake-ui-section__header">
                    <h2 class="ake-ui-section__title">${h(group.title)}</h2>
                    <span class="ake-ui-section__meta">${h(t('entryCount', { count: group.entries.length }))}</span>
                </header>
                <div class="ake-ui-section__body ake-ui-card-grid" data-size="full">${entries.map(entry => renderEntry(entry, opened, showTechnical)).join('')}</div>
            </section>`;
        }).join('') || stateHtml(state.results.length ? 'noFilteredResults' : 'noResults');
        pagination.hidden = pages <= 1;
        root.querySelector('#searchPrevious').disabled = state.page === 0;
        root.querySelector('#searchNext').disabled = state.page >= pages - 1;
        root.querySelector('#searchPage').textContent = t('page', { current: state.page + 1, total: pages });
    }

    function stop() {
        generation++;
        request?.abort(); request = null;
        clearTimeout(timer); timer = null;
        clearTimeout(inputTimer); inputTimer = null;
    }

    function clearSearch() {
        stop();
        state = { ...idleState };
        try { sessionStorage.removeItem(storageKey); } catch { /* Optional session state. */ }
        render();
    }

    function scheduleSearch() {
        stop();
        const query = queryInput.value.trim();
        if (!query) { clearSearch(); return; }
        state = { ...idleState, query, phase: 'loading', context: accessKey(), moduleFilter: state.query === query ? state.moduleFilter : '' };
        summary.textContent = t('loading'); render();
        if (!composing) inputTimer = setTimeout(() => { inputTimer = null; submit(); }, 300);
    }

    function restoreScroll(top) {
        const token = generation;
        requestAnimationFrame(() => {
            if (token === generation && root.isConnected) scrollRoot?.scrollTo(0, top);
        });
    }

    async function submit(refresh = false, savedScroll = null) {
        const query = queryInput.value.trim();
        if (!query) { clearSearch(); return; }
        stop();
        const token = generation;
        request = new AbortController();
        const signal = request.signal;
        let timedOut = false;
        timer = setTimeout(() => { timedOut = true; request?.abort(); }, 90000);
        const sameQuery = state.query === query;
        state = { ...idleState, query, phase: 'loading', context: accessKey(), moduleFilter: sameQuery ? state.moduleFilter : '',
            page: sameQuery && savedScroll !== null ? state.page : 0,
            expandedMatches: sameQuery && savedScroll !== null ? state.expandedMatches : [] };
        summary.textContent = t('loading'); render();
        try {
            const response = await window.AKESearchData.search(query, {
                signal, refresh,
                onProgress(completed, total) { if (token === generation && !destroyed) summary.textContent = t('progress', { completed, total }); }
            });
            if (token !== generation || destroyed) return;
            state.results = response.results; state.diagnostics = response.diagnostics; state.phase = 'ready';
        } catch (error) {
            if (token !== generation || destroyed) return;
            state.phase = timedOut ? 'timeout' : signal.aborted ? 'cancelled' : 'error';
            state.diagnostics = { error: error.message };
        } finally {
            if (token === generation && !destroyed) {
                clearTimeout(timer); timer = null; request = null; render();
                if (savedScroll !== null && state.phase === 'ready') restoreScroll(savedScroll);
            }
        }
    }
    listen(root.querySelector('#searchForm'), 'submit', event => { event.preventDefault(); if (!composing) submit(); });
    listen(queryInput, 'compositionstart', () => { composing = true; stop(); });
    listen(queryInput, 'compositionend', () => { composing = false; scheduleSearch(); });
    listen(queryInput, 'input', scheduleSearch);
    listen(root, 'click', event => { if (event.target.closest('[data-search-retry]')) submit(true); });
    listen(resultsElement, 'toggle', event => {
        const disclosure = event.target;
        const key = disclosure.dataset?.searchMatches;
        if (!key || !extraMatches.has(key)) return;
        const opened = new Set(state.expandedMatches);
        if (disclosure.open) {
            opened.add(key);
            const list = disclosure.querySelector('.ake-search__matches');
            if (!list.childElementCount) {
                const showTechnical = hidden();
                list.innerHTML = extraMatches.get(key).slice(previewMatchCount).map(result => renderMatch(result, showTechnical)).join('');
            }
        } else opened.delete(key);
        state.expandedMatches = [...opened];
    }, { capture: true });
    listen(moduleFilter, 'change', () => {
        if (!grouped) return;
        state.moduleFilter = moduleFilter.value;
        state.page = 0;
        renderResults();
        scrollRoot?.scrollTo(0, 0);
    });
    const movePage = offset => {
        state.page += offset;
        renderResults();
        scrollRoot?.scrollTo(0, 0);
    };
    listen(root.querySelector('#searchPrevious'), 'click', () => movePage(-1));
    listen(root.querySelector('#searchNext'), 'click', () => movePage(1));
    listen(window, 'pagehide', save);
    function configChanged() {
        if (state.query && state.context !== accessKey()) {
            submit();
            return;
        }
        render();
    }
    listen(window, 'globalConfigChanged', configChanged);
    listen(window, 'ake:module-deactivate', event => {
        if (event.detail?.moduleId !== 'search') return;
        if (state.phase === 'loading') { stop(); state.phase = 'cancelled'; render(); }
        else save();
    });
    listen(window, 'ake:module-activate', event => { if (event.detail?.moduleId === 'search') configChanged(); });
    window.__akeSearchController = {
        destroy() { destroyed = true; stop(); clearTimeout(saleTimer); listeners.abort(); },
        search(query) {
            if (destroyed || !root.isConnected) return;
            if (query === state.query && state.context === accessKey() && (state.phase === 'ready' || request)) return;
            composing = false;
            queryInput.value = String(query ?? '');
            submit();
            queryInput.focus({ preventScroll: true });
            scrollRoot?.scrollTo(0, 0);
        },
        getDiagnostics() { return structuredClone(state.diagnostics); }
    };
    window.__deepLinkId = null;
    let saved;
    try { saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null'); } catch { /* Optional session state. */ }
    const pendingQuery = window.__akePendingSearchQuery;
    if ((typeof pendingQuery !== 'string' || pendingQuery === saved?.state?.query) && saved?.state?.context === accessKey() && Array.isArray(saved.state.results)) {
        state = { ...idleState, ...saved.state };
        queryInput.value = state.query;
        if (saved.repeat || Date.now() - saved.savedAt >= 120000) {
            void submit(false, saved.scroll || 0);
            return;
        }
        restoreScroll(saved.scroll || 0);
    }
    render();
}
