import { healingGuide } from './combact-scaling.js'
import { sharedLoad } from './shared-request.js'
import { conditioned, phraseList } from './combat-prose.js'
import { closeDirectoryDrawer } from './directory-drawer.js'
import { buffUrl, childSource, combatUrl, findBuffSources, getBuffSource, visibleCombatBuff, visibleCombatSkill } from './combat-sources.js'
import { getBuffTitle, prepareBuffAttributes, tagNames } from './buff-title.js'
import { conditionNames } from './combat-effects.js'
import {
    buffT, combatT, t, overview, EFFECT_GROUPS, isObject, collection, isPresent, splitIdentifier,
    enumKey, localizedEnum, unwrapped, numberValue, currentLocale, formatNumber, formatValue,
    formatCompactValue, formatFieldValue, resolvedUnit, showHidden, normalizeAnalysis, coreMetrics,
    fieldLabel, actionLabel, eventGroupTitle, overviewRows, buffTiming, buffExample, describeBuff, applicationPreview
} from './combact-buffs.js'
export default function initialize(mountScale) {
    'use strict';

    const MODULE_ID = 'v3_buff';
    const root = document.getElementById('buffv3Module');
    if (!root || !window.AKEV3) return;

    window.__akeV3BuffController?.destroy?.();

    const elements = {
        search: document.getElementById('buffv3SearchInput'),
        meta: document.getElementById('buffv3ListMeta'),
        directory: document.getElementById('buffv3Directory'),
        detail: document.getElementById('buffv3Detail'),
    };
    if (!elements.directory || !elements.detail) return;

    const pendingDeepId = String(window.__deepLinkId || '');
    const initialParams = new URLSearchParams(window.__deepLinkParams || window.location.search);
    window.__deepLinkParams = null;
    window.__deepLinkId = null;
    root.dataset.moduleId = MODULE_ID;
    root.dataset.moduleTitle = buffT('title', null, 'Buff');

    const state = {
        rawManifest: [],
        manifest: [],
        directory: [],
        buffIndex: new Map(),
        expandedOwners: new Set(),
        query: '',
        activeBuffId: '',
        activeOwner: null,
        currentItem: null,
        currentRaw: null,
        source: null,
        sourceParams: null,
        sourceError: false,
        sourceRequest: null,
        sourceOptions: [],
        sourceCharacter: '',
        sourceResults: null,
        analysis: emptyAnalysis(),
        activeTab: 'events',
        showPerformance: false,
        buffCache: new Map(),
        skillIds: null,
        detailToken: 0,
        disposed: false,
        pendingDeepId
    };
    let actionDisclosureSequence = 0;
    let previewObserver = null;
    let releaseScale;
    function clearScale() {
        releaseScale?.();
        releaseScale = undefined;
    }

    const CATEGORY_DEFINITIONS = Object.freeze({
        weapons: { order: 20, key: 'groups.weapons', fallback: '武器', icon: '·' },
        equipment: { order: 30, key: 'groups.equipment', fallback: '装备', icon: '·' },
        common: { order: 40, key: 'groups.common', fallback: '通用与系统', icon: '·' },
        modes: { order: 50, key: 'groups.modes', fallback: '玩法与关卡', icon: '·' },
        abilityEntities: { order: 60, key: 'groups.abilityEntities', fallback: '能力实体', icon: '·' },
        other: { order: 100, key: 'groups.other', fallback: '其他', icon: '·' }
    });

    const FIELD_PRIORITY = Object.freeze([
        'attributeType', 'attrType', 'formula', 'formulaType', 'modifierType', 'type', 'processorType',
        'value', 'parameterValue', 'multiplier', 'addition', 'rate', 'coefficient', 'scale', 'target',
        'targetType', 'damageType', 'healType', 'poiseType', 'condition', 'priority', 'maxStackCnt',
        'stackingKey', 'dispelledLevel', 'duration', 'triggerInterval', 'count', 'tag', 'buffId'
    ]);
    const FIELD_META_KEYS = new Set([
        'raw', 'rawType', '$type', 'path', 'index', 'eventIndex', 'parentEventIndex', 'relation', 'source',
        'eventKind', 'eventName', 'presentation', 'enabled', 'category', 'summaryFields', 'details',
        'actionIndices', 'actions', 'children', 'processors', 'conditions', 'rules', 'entries', 'stackEffects',
        'usesBlackboard', 'blackboardKey', 'fallbackValue', 'resolved', 'status'
    ]);

    function emptyAnalysis() {
        return {
            identity: {}, core: {}, stacking: {}, dispel: {},
            modifiers: { attributes: [], damage: [], heal: [], poise: [], global: [], shields: [] },
            tags: { apply: [], extendAfterTrigger: [] }, eventGroups: [], timelineGroups: [], events: [],
            links: [], blackboard: { entries: [], dependencies: [] }, warnings: []
        };
    }

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>'"]/g, char => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
        })[char]);
    }

    function gameText(value, fallback) {
        return window.AKEV3.text(value, fallback || '');
    }

    function iconPath(path) {
        const value = String(path || '');
        if (!value) return '';
        if (value.startsWith('/')) return value;
        const name = value.endsWith('.png') ? value : `${value}.png`;
        return `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/bufficon/${name}`;
    }

    function ownerAlias(value, kind) {
        const match = String(value || '').match(new RegExp(`^${kind}_(\\d+)_([^_]+)`, 'i'));
        return match ? `${Number(match[1])}:${match[2].toLowerCase()}` : '';
    }

    function inferredOwnerPrefix(id, kind) {
        const match = String(id || '').replace(/^buff_/, '').match(new RegExp(`^(${kind}_\\d+_[^_]+)`, 'i'));
        return match?.[1] || '';
    }

    function categoryFor(id) {
        const value = String(id || '').replace(/^buff_/, '');
        if (/^(?:wpn_|weapon_|weaponmodule_)/i.test(value)) return 'weapons';
        if (/^(?:equip_|equipment_|armor_)/i.test(value)) return 'equipment';
        if (/^(?:abilityentity_|int_|interactive_)/i.test(value)) return 'abilityEntities';
        if (/^(?:dungeon_|mode_|rpg_|rogue|raid_|activity_|level_|stage_)/i.test(value)) return 'modes';
        if (/^(?:common_|global_|shared_|system_|cc_|battle_)/i.test(value)) return 'common';
        return 'other';
    }

    function shortBuffName(item, owner) {
        const id = String(item.id || '');
        const prefixes = [owner?.sourcePrefix, owner?.id].filter(Boolean);
        for (const prefix of prefixes) {
            const marker = `buff_${prefix}_`;
            if (id.toLowerCase().startsWith(marker.toLowerCase())) return id.slice(marker.length);
        }
        return String(item.name || id.replace(/^buff_/, '') || id);
    }

    function buildDirectory(manifest, characters, growth, enemyDisplay, enemies) {
        const entities = new Map();
        const charAliases = new Map();
        const charNumbers = new Map();
        const characterOrder = new Map(Object.keys(characters || {}).map((id, index) => [id, index]));

        Object.entries(characters || {}).forEach(([charId, config]) => {
            const alias = ownerAlias(charId, 'chr');
            if (alias) charAliases.set(alias, charId);
            const number = alias.split(':')[0];
            if (number) {
                if (!charNumbers.has(number)) charNumbers.set(number, []);
                charNumbers.get(number).push(charId);
            }
            const grow = growth?.[charId] || {};
            entities.set(`character:${charId}`, {
                id: charId,
                sourcePrefix: charId,
                entityKind: 'character',
                sectionId: 'characters',
                sectionName: t('groups.characters', null, '角色'),
                sectionOrder: 0,
                name: gameText(config?.name, gameText(grow?.name, grow?.engName || charId)),
                secondaryName: grow?.engName || '',
                icon: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/charremoteicon/icon_${charId}.png`,
                rarity: Number(config?.rarity ?? grow?.rarity ?? 0),
                sourceOrder: Number(config?.sortOrder ?? characterOrder.get(charId) ?? 999999),
                items: []
            });
        });

        const enemyEntries = Object.entries(enemies || {}).sort(([left], [right]) => right.length - left.length);
        const enemyDisplayOrder = new Map(Object.keys(enemyDisplay || {}).map((id, index) => [id, index]));
        const otherEntities = new Map();

        manifest.forEach(sourceItem => {
            const item = { ...sourceItem };
            const bodyId = String(item.id || '').replace(/^buff_/, '');
            let owner = null;

            if (/^chr_/i.test(bodyId)) {
                const alias = ownerAlias(bodyId, 'chr');
                let charId = charAliases.get(alias);
                if (!charId && alias) {
                    const matches = charNumbers.get(alias.split(':')[0]) || [];
                    if (matches.length === 1) charId = matches[0];
                }
                if (charId) owner = entities.get(`character:${charId}`);
                if (!owner) {
                    const prefix = inferredOwnerPrefix(item.id, 'chr');
                    const key = `character:${prefix || alias || 'unknown'}`;
                    if (!otherEntities.has(key)) otherEntities.set(key, {
                        id: prefix || alias || 'chr_unknown', sourcePrefix: prefix,
                        entityKind: 'character', sectionId: 'characters', sectionName: t('groups.characters', null, '角色'),
                        sectionOrder: 0, name: prefix || item.id, secondaryName: '', icon: '', rarity: 0,
                        sourceOrder: 999999, items: []
                    });
                    owner = otherEntities.get(key);
                }
            } else if (/^eny_/i.test(bodyId)) {
                const match = enemyEntries.find(([enemyId]) => bodyId === enemyId || bodyId.startsWith(`${enemyId}_`));
                const sourcePrefix = match?.[0] || inferredOwnerPrefix(item.id, 'eny');
                const templateId = match?.[1]?.templateId || sourcePrefix;
                const display = enemyDisplay?.[templateId] || enemyDisplay?.[sourcePrefix] || {};
                const key = `enemy:${templateId || sourcePrefix}`;
                if (!otherEntities.has(key)) otherEntities.set(key, {
                    id: templateId || sourcePrefix || 'eny_unknown', sourcePrefix,
                    entityKind: 'enemy', sectionId: 'monsters', sectionName: t('groups.monsters', null, '怪物'),
                    sectionOrder: 10, name: gameText(display.name, templateId || sourcePrefix || item.id),
                    secondaryName: gameText(display.nickname, ''),
                    icon: templateId ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/monstericonbig/${templateId}.png` : '',
                    rarity: 0, sourceOrder: enemyDisplayOrder.get(templateId) ?? 999999, items: []
                });
                owner = otherEntities.get(key);
            } else {
                const category = categoryFor(item.id);
                const definition = CATEGORY_DEFINITIONS[category];
                const key = `category:${category}`;
                if (!otherEntities.has(key)) otherEntities.set(key, {
                    id: key, sourcePrefix: '', entityKind: 'category', sectionId: category,
                    sectionName: t(definition.key, null, definition.fallback), sectionOrder: definition.order,
                    name: t(definition.key, null, definition.fallback), secondaryName: '', icon: '', rarity: 0,
                    sourceOrder: definition.order, items: []
                });
                owner = otherEntities.get(key);
            }

            item.displayName = state.conditionNames?.statuses?.get(item.id) || shortBuffName(item, owner);
            item.searchText = [item.id, item.name, item.displayName, owner.id, owner.name, owner.secondaryName]
                .filter(Boolean).join(' ').toLowerCase();
            owner.items.push(item);
        });

        const directory = [...entities.values(), ...otherEntities.values()].filter(owner => owner.items.length);
        directory.forEach(owner => {
            owner.items.sort((a, b) => Number(a.priority ?? 999999) - Number(b.priority ?? 999999)
                || String(a.id).localeCompare(String(b.id), 'en'));
            owner.items.forEach((item, i) => { item.ordinal = t('reading.entry', { n: i + 1 }); });
            owner.searchText = [owner.id, owner.name, owner.secondaryName, owner.sectionName].filter(Boolean).join(' ').toLowerCase();
        });
        directory.sort((a, b) => a.sectionOrder - b.sectionOrder
            || (a.entityKind === 'character' && b.entityKind === 'character' ? b.rarity - a.rarity : 0)
            || a.sourceOrder - b.sourceOrder || String(a.id).localeCompare(String(b.id), 'en'));
        return directory;
    }

    function rebuildIndex() {
        state.buffIndex = new Map();
        state.directory.forEach(owner => owner.items.forEach(item => {
            if (!state.buffIndex.has(item.id)) state.buffIndex.set(item.id, { item, owner });
        }));
    }

    function filteredDirectory() {
        if (!state.query) return state.directory;
        return state.directory.map(owner => {
            const items = window.AKEModuleSearch.matches(owner.searchText, state.query)
                ? owner.items
                : owner.items.filter(item => window.AKEModuleSearch.matches(item.searchText, state.query));
            return { ...owner, items };
        }).filter(owner => owner.items.length);
    }

    // Fetch descriptions for visible entries only, with a small shared
    // queue. Directory search retains both the original key and the summary.
    const pendingLabels = new Map();
    let waiting = 0;
    const observer = window.IntersectionObserver && new IntersectionObserver(entries => {
        for (const { isIntersecting, target } of entries) {
            if (!isIntersecting) pendingLabels.delete(target);
            else pendingLabels.set(target, target.dataset.buffId);
        }
        pumpLabels();
    });
    function pumpLabels() {
        while (!state.disposed && waiting < 2 && pendingLabels.size) {
            const [node, id] = pendingLabels.entries().next().value;
            pendingLabels.delete(node);
            observer.unobserve(node);
            const item = state.buffIndex.get(id)?.item;
            if (!node.isConnected || !item) continue;
            waiting++;
            fetchBuff(item).then(raw => {
                if (!state.disposed && node.isConnected) applyTitle(item, raw, node);
            }).catch(() => {
                // Keep the directory label. Opening this entry will retry.
            }).finally(() => { waiting--; pumpLabels(); });
        }
    }
    function applyTitle(item, raw, node) {
        const label = state.conditionNames?.statuses?.get(item.id) || getBuffTitle(raw);
        if (!item.reading && label) {
            item.reading = label;
            item.searchText += ' ' + label.toLowerCase();
        }
        if (!node || !item.reading) return;
        node.title = showHidden() ? item.id : item.reading;
        node.querySelector('.ake-ui-tree__item-title').textContent = item.reading;
        node.querySelector('.ake-ui-tree__item-subtitle').textContent = showHidden() ? item.displayName : item.ordinal;
    }

    function renderDirectoryNode(target, directory) {
        pendingLabels.clear();
        observer?.disconnect();
        if (!target) return;
        if (!directory.length) {
            target.innerHTML = `<div class="ake-ui-state" data-state="empty" data-density="compact">${escapeHtml(t('empty.noMatches', null, '没有匹配的 Buff'))}</div>`;
            return;
        }
        const sectionCounts = directory.reduce((map, owner) => {
            map.set(owner.sectionId, (map.get(owner.sectionId) || 0) + owner.items.length);
            return map;
        }, new Map());
        const disclosureIcon = window.AKEUI.icon('disclosure').outerHTML;
        let previousSection = '';
        target.innerHTML = directory.map(owner => {
            const sectionHeader = owner.sectionId !== previousSection
                ? `<div class="ake-ui-tree__section-header"><span>${escapeHtml(owner.sectionName)}</span><span>${escapeHtml(t('list.sectionCount', { count: sectionCounts.get(owner.sectionId) }, `${sectionCounts.get(owner.sectionId)} 条`))}</span></div>`
                : '';
            previousSection = owner.sectionId;
            const ownerOpen = Boolean(state.query) || state.expandedOwners.has(owner.id);
            const items = ownerOpen ? owner.items.map(item => `
                <a href="${escapeHtml(window.__akeRouter.entryUrl(MODULE_ID, item.id))}" data-ake-local-select
                    class="ake-ui-tree__item${item.id === state.activeBuffId ? ' is-active' : ''}"
                    data-buffv3-action="select-buff" data-buff-id="${escapeHtml(item.id)}"
                    data-ake-shortcut-id="${escapeHtml(item.id)}"
                    aria-current="${item.id === state.activeBuffId ? 'true' : 'false'}" title="${escapeHtml(showHidden() ? item.id : item.reading || item.displayName)}">
                    <span class="ake-ui-tree__item-title">${escapeHtml(item.reading || item.displayName)}</span>
                    <span class="ake-ui-tree__item-subtitle">${escapeHtml(showHidden() && item.reading ? item.displayName : item.ordinal)}</span>
                </a>`).join('') : '';
            const icon = owner.icon
                ? `<img class="ake-ui-tree__group-icon" src="${escapeHtml(owner.icon)}" alt="">`
                : `<span class="ake-ui-tree__group-marker" aria-hidden="true"></span>`;
            return `${sectionHeader}<section class="ake-ui-tree__group${ownerOpen ? ' is-open' : ''}">
                <button type="button" class="ake-ui-tree__group-toggle" data-buffv3-action="toggle-owner"
                    data-owner-id="${escapeHtml(owner.id)}" aria-expanded="${ownerOpen ? 'true' : 'false'}">
                    <span class="ake-ui-tree__group-label">${icon}<span>${escapeHtml(owner.name)}</span></span>
                    <span class="ake-ui-tree__group-count">${disclosureIcon}${escapeHtml(owner.items.length)}</span>
                </button>
                <div class="ake-ui-tree__children">${items}</div>
            </section>`;
        }).join('');
    }

    function renderDirectories() {
        const directory = filteredDirectory();
        renderDirectoryNode(elements.directory, directory);
        for (const node of elements.directory?.querySelectorAll('[data-buff-id]') || []) {
            const { item } = state.buffIndex.get(node.dataset.buffId) || {};
            if (item && !item.reading && node.dataset.buffId !== state.activeBuffId) observer?.observe(node);
        }
        const buffCount = directory.reduce((sum, owner) => sum + owner.items.length, 0);
        if (elements.meta) elements.meta.textContent = t('list.summary', { count: buffCount }, `${buffCount} 条 BuffData`);
    }

    function loadingHtml(title, message) {
        return `<div class="ake-ui-state" data-state="loading" role="status"><div><h2>${escapeHtml(title)}</h2><p>${escapeHtml(message)}</p></div></div>`;
    }

    function errorHtml(title, message, retry) {
        return `<div class="ake-ui-state" data-state="error" role="alert"><div><h2>${escapeHtml(title)}</h2><p>${escapeHtml(message)}</p>${retry ? `<button type="button" class="buffv3-command-button" data-buffv3-action="retry">${escapeHtml(t('common.retry', null, '重试'))}</button>` : ''}</div></div>`;
    }

    async function fetchBuff(item) {
        return sharedLoad(state.buffCache, item.id, async () => {
            const path = item.contentFile || `/public/Json/BuffData/${encodeURIComponent(item.id)}.json`;
            const response = await (window.akeFetch || fetch)(path);
            if (!response.ok) throw new Error(t('common.readFailed', { id: item.id }, `无法读取 ${item.id}`));
            const raw = await response.json();
            if (!isObject(raw) || raw.id && raw.id !== item.id) throw new Error(t('common.readFailed', { id: item.id }));
            return raw;
        }, undefined, () => true);
    }

    async function analyzeCurrent(token) {
        const analyzer = window.AKEV3BuffData?.analyzeBuff;
        let result;
        if (typeof analyzer !== 'function') {
            result = { warnings: [{ code: 'ANALYZER_UNAVAILABLE' }] };
        } else {
            try {
                const { inputs, example } = buffExample(state.source?.assignments);
                state.example = example;
                result = await analyzer(state.currentRaw, {
                    manifestItem: state.currentItem, owner: state.activeOwner, skillInputs: inputs
                });
            } catch (error) {
                result = { warnings: [{ code: 'ANALYSIS_FAILED', message: error.message || error }] };
            }
        }
        if (state.disposed || token !== state.detailToken) return;
        state.analysis = normalizeAnalysis(result, state.currentRaw);
        state.characterData = state.source?.characterData;
        if (!state.skillIds && state.analysis.links.some(link => link.kind === 'skill')) {
            const files = await window.akeAssetIndex.listJsonFiles('SkillData', { hidden: showHidden() }).catch(() => null);
            if (state.disposed || token !== state.detailToken) return;
            if (files) state.skillIds = new Set(files.filter(item => visibleCombatSkill(item, showHidden())).map(item => item.id));
        }
        applyTitle(state.currentItem, state.currentRaw, elements.directory?.querySelector('[data-buff-id][aria-current="true"]'));
        renderDetail();
    }

    async function selectBuff(buffId, options) {
        if (state.disposed) return false;
        const settings = options || {};
        const record = state.buffIndex.get(buffId);
        if (!record) return false;
        previewObserver?.disconnect();
        state.activeBuffId = buffId;
        state.activeOwner = record.owner;
        state.currentItem = record.item;
        state.currentRaw = null;
        cancelSourceSearch();
        state.source = null;
        state.sourceError = false;
        state.sourceParams = settings.params || null;
        state.sourceResults = null;
        state.sourceCharacter = state.sourceOptions.some(item => item.id === record.owner.id) ? record.owner.id : '';
        state.analysis = emptyAnalysis();
        state.activeTab = 'events';
        state.showPerformance = false;
        state.expandedOwners.add(record.owner.id);
        renderDirectories();
        closeDirectoryDrawer(root, { restoreFocus: false });
        clearScale();
        elements.detail.innerHTML = loadingHtml(record.item.displayName, t('common.loadingDetail', null, '正在解析 BuffData'));
        elements.detail.scrollTop = 0;
        if (settings.focusDetail !== false) elements.detail.focus({ preventScroll: true });
        const token = ++state.detailToken;
        if (settings.updateUrl !== false) {
            window.__akeRouter?.updateUrl?.(MODULE_ID, buffId, { resetCombatContext: true });
            if (state.sourceParams) reflectSource(state.sourceParams);
        }
        try {
            const [raw, source] = await Promise.all([
                fetchBuff(record.item), resolveSource(buffId, state.sourceParams)
            ]);
            if (token !== state.detailToken) return true;
            state.currentRaw = raw;
            state.source = source;
            state.sourceError = !source && !!state.sourceParams?.has('fromSkill');
            await analyzeCurrent(token);
        } catch (error) {
            if (token !== state.detailToken) return true;
            elements.detail.innerHTML = errorHtml(record.item.displayName,
                t('common.loadFailed', { message: error.message || error }, `加载失败：${error.message || error}`), true);
        }
        return true;
    }

    function cancelSourceSearch() {
        state.sourceRequest?.abort();
        state.sourceRequest = null;
    }

    async function resolveSource(buffId, params) {
        if (!params?.has('fromSkill')) return null;
        try {
            return await getBuffSource(buffId, params);
        } catch {
            // The Buff itself remains readable if the referring skill cannot be loaded.
            return null;
        }
    }

    async function changeSource(params, focusAction) {
        cancelSourceSearch();
        const token = ++state.detailToken;
        const old = elements.detail.querySelector('.buffv3-overview');
        old?.setAttribute('aria-busy', 'true');
        if (old) old.inert = true;
        const source = await resolveSource(state.activeBuffId, params);
        if (state.disposed || token !== state.detailToken) return;
        state.source = source;
        state.sourceParams = params;
        state.sourceError = !!params && !source;
        reflectSource(params);
        await analyzeCurrent(token);
        if (token !== state.detailToken) return;
        const selector = `[data-buffv3-action="${focusAction}"]`;
        elements.detail.querySelector(selector)?.focus({ preventScroll: true });
    }

    function reflectSource(params) {
        const url = new URL(window.location.href);
        if (url.searchParams.get('plugin') !== MODULE_ID || url.searchParams.get('id') !== state.activeBuffId) return;
        for (const key of ['fromSkill', 'fromLevel', 'fromPath', 'fromIndex']) {
            if (params?.has(key)) url.searchParams.set(key, params.get(key));
            else url.searchParams.delete(key);
        }
        history.replaceState(history.state, '', url);
    }

    function sourceButton(action, label, attributes = '') {
        return `<button type="button" class="ake-ui-button ake-ui-button--secondary" data-buffv3-action="${action}" ${attributes}>${escapeHtml(label)}</button>`;
    }

    function sourceContext(row) {
        const time = row.frame != null && !row.indirect ? t('reading.atTime', { n: formatNumber(+(row.frame / 30).toFixed(2)) }) : '';
        const effect = row.target ? overview('appliedTo', { target: row.target }) : overview('apply');
        return phraseList([time, effect]);
    }

    function sourceResultsHtml() {
        const rows = state.sourceResults;
        if (!rows) return '';
        const notice = rows.incomplete ? overview('partial') : rows.length ? '' : overview('noSource');
        const groups = new Map();
        for (const [index, row] of rows.entries()) {
            const key = JSON.stringify([row.skillId, row.level, row.target, row.assignments, row.actionBound, row.windowSeconds]);
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push({ index, row });
        }
        const buttons = [...groups.values()].map((group, i) => {
            const { index, row } = group[0];
            const title = overview('result', { index: i + 1, name: row.name, level: row.level });
            if (group.length === 1) return sourceButton('use-source', phraseList([title, sourceContext(row)]), `data-index="${index}"`);
            const choices = group.map(({ row, index }, j) => sourceButton('use-source',
                t('reading.way', { n: j + 1, text: conditioned(row.conditions, sourceContext(row)) }), `data-index="${index}"`));
            return `<details class="ake-ui-details"><summary>${escapeHtml(t('reading.paths', { name: title, n: group.length }))}
                ${window.AKEUI.icon('disclosure').outerHTML}</summary><div class="ake-ui-details__body buffv3-source-bar">${choices.join('')}</div></details>`;
        });
        return `${notice ? `<p class="buffv3-overview-note">${escapeHtml(notice)}</p>` : ''}
            ${buttons.length ? `<div class="buffv3-source-bar">${buttons.join('')}</div>` : ''}`;
    }

    async function searchSources() {
        cancelSourceSearch();
        state.sourceResults = null;
        const panel = elements.detail.querySelector('#buffv3SourceResults');
        if (!state.sourceCharacter || !panel) return;
        const request = new AbortController();
        state.sourceRequest = request;
        const status = text => {
            if (!request.signal.aborted) panel.textContent = text;
        };
        status(overview('looking'));
        try {
            const rows = await findBuffSources(state.activeBuffId, {
                characterId: state.sourceCharacter, signal: request.signal,
                onProgress: (done, total) => status(overview('progress', { done, total }))
            });
            if (request.signal.aborted) return;
            state.sourceResults = rows;
            panel.innerHTML = sourceResultsHtml();
        } catch {
            status(overview('lookupFailed'));
        } finally {
            if (request === state.sourceRequest) state.sourceRequest = null;
        }
    }

    function renderSourceControls() {
        const source = state.source;
        const options = state.sourceOptions.map(row =>
            `<option value="${escapeHtml(row.id)}"${row.id === state.sourceCharacter ? ' selected' : ''}>${escapeHtml(row.name)}</option>`
        ).join('');
        const levels = source?.levels?.length ? source.levels : [source?.level];
        const selection = source ? `<div class="buffv3-source-bar">
            <span>${escapeHtml(overview('appliedBy'))}</span>
            <a href="${escapeHtml(source.href)}">${escapeHtml(source.name)}</a>
            <span>${escapeHtml(sourceContext(source))}</span>
            <select class="ake-ui-control ake-ui-control--select" data-buffv3-action="source-level" aria-label="${escapeHtml(overview('level'))}">
                ${levels.map(level => `<option value="${escapeHtml(level)}"${level === source.level ? ' selected' : ''}>${escapeHtml(overview('levelN', { level }))}</option>`).join('')}
            </select>
            ${sourceButton('clear-source', overview('clear'))}
        </div>${source.conditions.length ? `<details class="ake-ui-details"><summary>
            ${window.AKEUI.icon('disclosure').outerHTML}${escapeHtml(t('reading.sourceOf'))}</summary>
            <div class="ake-ui-details__body">${escapeHtml(source.conditions.join(' → '))}</div></details>` : ''}` : state.sourceError ? `<div class="buffv3-source-bar" role="status">
            <span>${escapeHtml(overview('missing'))}</span>${sourceButton('retry-source', overview('retry'))}
            ${sourceButton('clear-source', overview('clear'))}
        </div>` : '';
        const dataset = window.akeDataSource?.getState?.();
        const warning = dataset && dataset.selection !== 'latest'
            ? `<p class="buffv3-overview-note">${escapeHtml(combatT('sourceWarning'))}</p>` : '';
        const lookup = `<div class="buffv3-source-bar">
                <select class="ake-ui-control ake-ui-control--select" data-buffv3-action="source-character" aria-label="${escapeHtml(overview('character'))}">
                    <option value="">${escapeHtml(overview('character'))}</option>${options}
                </select>
                ${sourceButton('find-source', overview('find'), state.sourceCharacter ? '' : 'disabled')}
            </div>
            <p class="buffv3-overview-note">${escapeHtml(overview('scope'))}</p>
            <div id="buffv3SourceResults" role="status">${sourceResultsHtml()}</div>`;
        return warning + selection + (source ? `<details class="ake-ui-details"><summary>
            ${window.AKEUI.icon('disclosure').outerHTML}${escapeHtml(overview('find'))}</summary>
            <div class="ake-ui-details__body">${lookup}</div></details>` : lookup);
    }

    function displayPair(key, value) {
        const enumGroups = {
            formula: 'formulaTypes', formulaType: 'formulaTypes', formulaItem: 'formulaTypes',
            stackingType: 'stackingTypes', identifierType: 'identifierTypes', lifeType: 'lifeTypes',
            processorType: 'processorTypes', globalModifierType: 'globalModifierTypes'
        };
        const formatted = formatFieldValue(key, value, enumGroups[key] || null);
        if (!formatted) return '';
        const unit = resolvedUnit(value);
        return `<div class="buffv3-data-pair"><span>${escapeHtml(fieldLabel(key))}</span><strong>${escapeHtml(formatted)}</strong>${unit ? `<small>${escapeHtml(unit)}</small>` : ''}</div>`;
    }

    function scalarPairs(source, limit) {
        if (!isObject(source)) return [];
        const keys = [...new Set([...FIELD_PRIORITY, ...Object.keys(source)])];
        const pairs = [];
        for (const key of keys) {
            if (!Object.prototype.hasOwnProperty.call(source, key) || FIELD_META_KEYS.has(key)) continue;
            if (key === 'param' && Object.prototype.hasOwnProperty.call(source, 'value')) continue;
            if (key === 'formulaItem' && Object.prototype.hasOwnProperty.call(source, 'formula')) continue;
            const value = source[key];
            const scalar = unwrapped(value);
            const usable = ['string', 'number', 'boolean'].includes(typeof scalar)
                || (Array.isArray(scalar) && scalar.length && scalar.every(item => ['string', 'number', 'boolean'].includes(typeof unwrapped(item))))
                || (isObject(value) && isPresent(formatCompactValue(value)));
            if (!usable || scalar === '') continue;
            const html = displayPair(key, value);
            if (html) pairs.push(html);
            if (pairs.length >= (limit || 10)) break;
        }
        return pairs;
    }

    function nestedSummary(item, key) {
        const entries = collection(item?.[key]);
        if (!entries.length) return '';
        return `<div class="buffv3-nested-summary"><span>${escapeHtml(fieldLabel(key))}</span><div>${entries.map(entry => {
            const label = formatCompactValue(entry) || t('values.configured', null, '已配置');
            return `<span class="buffv3-token">${escapeHtml(label)}</span>`;
        }).join('')}</div></div>`;
    }

    function renderDescriptors(item, key) {
        const entries = collection(item?.[key]);
        if (!entries.length) return '';
        return `<div class="buffv3-descriptor-list"><span>${escapeHtml(fieldLabel(key))}</span><div>${entries.map((entry, index) => {
            const rawType = entry?.type || entry?.processorType || `${fieldLabel(key)} ${index + 1}`;
            const title = localizedEnum('processorTypes', rawType);
            const pairs = [...scalarPairs(entry, 8), ...summaryFieldPairs(entry?.summaryFields, entry, 12)];
            return `<div class="buffv3-descriptor"><strong>${escapeHtml(title)}</strong>${pairs.length ? `<div class="buffv3-data-grid">${pairs.join('')}</div>` : ''}</div>`;
        }).join('')}</div></div>`;
    }

    function summaryFieldPairs(fields, source, limit) {
        if (!Array.isArray(fields)) return [];
        const seen = new Set();
        Object.entries(source || {}).forEach(([key, value]) => {
            const display = formatFieldValue(key, value);
            if (display) seen.add(`${key}|${display}`);
        });
        const pairs = [];
        fields.forEach((entry, index) => {
            if (pairs.length >= (limit || 10)) return;
            const key = entry?.key || entry?.field || `value${index + 1}`;
            const value = entry?.value ?? entry?.resolvedValue;
            const display = formatFieldValue(key, value);
            const signature = `${key}|${display}`;
            if (!display || seen.has(signature) || /(?:^|_)type$/i.test(key)) return;
            seen.add(signature);
            const html = displayPair(key, value);
            if (html) pairs.push(html);
        });
        return pairs;
    }

    function renderDescriptorObject(item, key) {
        const descriptor = item?.[key];
        if (!isObject(descriptor)) return '';
        const pairs = [...scalarPairs(descriptor, 8), ...summaryFieldPairs(descriptor.summaryFields, descriptor, 12)];
        if (!pairs.length) return '';
        const title = localizedEnum('processorTypes', descriptor.type || key);
        return `<div class="buffv3-descriptor-list"><span>${escapeHtml(fieldLabel(key))}</span><div><div class="buffv3-descriptor"><strong>${escapeHtml(title)}</strong><div class="buffv3-data-grid">${pairs.join('')}</div></div></div></div>`;
    }

    function renderModifierCondition(item) {
        const condition = item?.condition;
        if (!isObject(condition)) return '';
        const actionIndices = collection(condition.actionIndices);
        const activeFlags = Object.fromEntries(Object.entries(condition).filter(([key, value]) =>
            !['actionIndices', 'actionCount'].includes(key) && value !== false && isPresent(value)));
        const flags = scalarPairs(activeFlags, 4);
        if (!actionIndices.length && !flags.length) return '';
        const count = actionIndices.length;
        return `<details class="buffv3-effect-actions"><summary><span>${escapeHtml(t('sections.conditions', null, '条件'))}</span><small>${escapeHtml(t('units.actions', { count }, `${count} 个 Action`))}</small></summary>${flags.length ? `<div class="buffv3-data-grid">${flags.join('')}</div>` : ''}${actionIndices.length ? `<div class="buffv3-action-tree">${renderGroupActions({ actionIndices })}</div>` : ''}</details>`;
    }

    function effectTitle(item, index, fallback) {
        if (!isObject(item)) return formatCompactValue(item) || `${fallback} ${index + 1}`;
        const value = item.attributeType ?? item.attrType ?? item.processorType ?? item.modifierType ?? item.type
            ?? item.formulaType ?? item.damageType ?? item.healType ?? item.poiseType;
        if (!isPresent(value) || ['attribute', 'damage', 'heal', 'poise', 'global', 'shield'].includes(String(value).toLowerCase())) {
            return `${fallback} ${index + 1}`;
        }
        return localizedEnum('globalModifierTypes', value);
    }

    function renderEffectCollection(title, values, options) {
        const items = collection(values);
        if (!items.length) return '';
        return `<section class="buffv3-effect-group">
            <header><h3>${escapeHtml(title)}</h3><span>${options?.converted ? `<strong class="buffv3-conversion-badge">${escapeHtml(t('modifierTypes.attributeConversion', null, '属性转换'))}</strong>` : ''}${escapeHtml(t('list.sectionCount', { count: items.length }, `${items.length} 条`))}</span></header>
            <div class="buffv3-effect-list">${items.map((item, index) => {
                const pairs = scalarPairs(isObject(item) ? item : { value: item }, 12);
                const nested = renderDescriptors(item, 'processors') + renderDescriptors(item, 'damageAbsorptions')
                    + renderDescriptorObject(item, 'calculation') + nestedSummary(item, 'rules') + renderModifierCondition(item);
                const card = window.AKEUI.card({ density: 'compact', header: { title: effectTitle(item, index, title) } });
                card.querySelector('.ake-ui-card__content').appendChild(window.AKEUI.fragment(
                    `<div class="ake-ui-card__body">${pairs.length ? `<div class="buffv3-data-grid">${pairs.join('')}</div>` : ''}${nested}</div>`
                ));
                return card.outerHTML;
            }).join('')}</div>
        </section>`;
    }

    function renderTags() {
        const tags = state.analysis.tags || {};
        if (!showHidden()) {
            const words = tagNames(tags.extendAfterTrigger);
            return words.length ? `<p>${escapeHtml(t('fields.extendTags'))} · ${escapeHtml(phraseList(words))}</p>` : '';
        }
        const groups = [
            [collection(tags.apply), t('fields.applyTags', null, '应用标签')],
            [collection(tags.extendAfterTrigger), t('fields.extendTags', null, '触发延长标签')]
        ].filter(([items]) => items.length);
        if (!groups.length) return '';
        return `<section class="buffv3-effect-group buffv3-effect-group--tags"><header><h3>${escapeHtml(t('sections.tags', null, '战斗标签'))}</h3></header><div class="buffv3-tag-groups">${groups.map(([items, label]) => `
            <div><span>${escapeHtml(label)}</span><div>${items.map(item => `<code>${escapeHtml(formatCompactValue(item?.tagId ?? item) || formatValue(item?.tagId ?? item))}</code>`).join('')}</div></div>`).join('')}</div></section>`;
    }

    function renderEffectsPanel() {
        const modifiers = state.analysis.modifiers || {};
        const conversionNotice = modifiers.isConvertedAttribute === true && !collection(modifiers.attributes).length
            ? `<div class="buffv3-conversion-notice">${escapeHtml(t('modifierTypes.attributeConversion', null, '属性转换'))}</div>` : '';
        const content = EFFECT_GROUPS.map(([key, translation, fallback]) =>
            renderEffectCollection(t(translation, null, fallback), modifiers[key], {
                converted: key === 'attributes' && modifiers.isConvertedAttribute === true
            })).join('') + renderTags();
        const body = conversionNotice + content;
        if (!body && !showHidden()) return '';
        return `<section class="ake-ui-section"><header class="ake-ui-section__header"><div><span class="ake-ui-detail-eyebrow">BuffData</span><h2 class="ake-ui-section__title">${escapeHtml(t('sections.effects', null, '战斗效果'))}</h2></div></header>${body || `<div class="ake-ui-state" data-state="empty" data-density="compact">${escapeHtml(t('empty.noEffects', null, '没有可展示的战斗效果'))}</div>`}</section>`;
    }

    function eventChildrenMap() {
        const map = new Map();
        state.analysis.events.forEach(event => {
            if (!isPresent(event.parentEventIndex)) return;
            const key = String(event.parentEventIndex);
            if (!map.has(key)) map.set(key, []);
            map.get(key).push(event);
        });
        return map;
    }

    function eventByIndex() {
        return new Map(state.analysis.events.map((event, index) => [String(event.index ?? index), event]));
    }

    function groupEvents(group) {
        const byIndex = eventByIndex();
        const indices = collection(group?.actionIndices).map(value => String(unwrapped(value)));
        if (indices.length) return indices.map(index => byIndex.get(index)).filter(Boolean);
        return state.analysis.events.filter(event => {
            if (group?.kind && event.eventKind && group.kind !== event.eventKind) return false;
            if (isPresent(group?.eventName) && isPresent(event.eventName) && String(group.eventName) !== String(event.eventName)) return false;
            if (isPresent(group?.groupIndex) && isPresent(event.groupIndex) && Number(group.groupIndex) !== Number(event.groupIndex)) return false;
            return Boolean(group?.kind || group?.eventName || isPresent(group?.groupIndex));
        });
    }

    function visibleEventCount(events, children) {
        const visited = new Set();
        let count = 0;
        function walk(event) {
            const index = String(event.index ?? '');
            if (index && visited.has(index)) return;
            if (index) visited.add(index);
            if (state.showPerformance || !event.presentation) count += 1;
            (children.get(index) || []).forEach(walk);
        }
        events.forEach(walk);
        return count;
    }

    function eventFieldEntries(event) {
        const source = event.summaryFields;
        let entries = [];
        if (Array.isArray(source)) {
            entries = source.map((entry, index) => {
                if (isObject(entry)) return [entry.key || entry.field || entry.name || `value${index + 1}`, entry.value ?? entry.resolvedValue ?? entry.summary];
                return [`value${index + 1}`, entry];
            });
        } else if (isObject(source)) {
            entries = Object.entries(source);
        }
        const seen = new Set();
        return [...flattenDetailEntries(event.details), ...entries].filter(([key, value]) => {
            const display = formatFieldValue(key, value);
            const signature = `${key}|${display}`;
            if (!display || seen.has(signature)) return false;
            seen.add(signature);
            return true;
        });
    }

    function flattenDetailEntries(value) {
        if (!isObject(value) && !Array.isArray(value)) return [];
        const entries = [];
        const seen = new WeakSet();
        function visit(item, key, depth) {
            if (entries.length >= 24 || item === null || item === undefined || item === '') return;
            const scalar = unwrapped(item);
            if (scalar !== item || ['string', 'number', 'boolean'].includes(typeof scalar)) {
                entries.push([key || 'value', item]);
                return;
            }
            if (!item || typeof item !== 'object' || depth > 4 || seen.has(item)) return;
            seen.add(item);
            if (Array.isArray(item)) {
                if (item.every(child => ['string', 'number', 'boolean'].includes(typeof unwrapped(child)))) {
                    entries.push([key || 'values', item]);
                } else {
                    item.slice(0, 8).forEach((child, index) => visit(child, `${key || 'item'}${index + 1}`, depth + 1));
                }
                return;
            }
            Object.entries(item).forEach(([childKey, child]) => {
                if (!FIELD_META_KEYS.has(childKey)) visit(child, childKey, depth + 1);
            });
        }
        visit(value, '', 0);
        return entries;
    }

    function renderActionFields(event) {
        const entries = eventFieldEntries(event)
            .filter(([key, value]) => isPresent(formatFieldValue(key, value))
                && (showHidden() || !/(?:^|_)(?:id|key|path)$|(?:id|key|path)$/i.test(key)));
        if (!entries.length) return '';
        const fields = entries.map(([key, value]) => ({
            label: fieldLabel(key), value: formatFieldValue(key, value), note: resolvedUnit(value)
        }));
        const visible = window.AKEUI.metaGrid(fields.slice(0, 4), { layout: 'auto' })?.outerHTML || '';
        const remaining = fields.length - 4;
        if (remaining <= 0) return visible;
        const details = window.AKEUI.metaGrid(fields.slice(4), { layout: 'auto' })?.outerHTML || '';
        const panelId = `buffv3ActionFields-${++actionDisclosureSequence}`;
        const count = t('units.entries', { count: remaining }, `${remaining} 项`);
        const button = window.AKEUI.disclosureButton({
            className: 'buffv3-action-more-button',
            expandLabel: `${t('buttons.expand', null, '展开')} ${count}`,
            collapseLabel: `${t('buttons.collapse', null, '收起')} ${count}`,
            attributes: { 'aria-controls': panelId, 'data-buffv3-action': 'toggle-action-fields' }
        });
        return `${visible}<div class="buffv3-action-more">${button.outerHTML}<div id="${panelId}" class="buffv3-action-more-panel" hidden>${details}</div></div>`;
    }

    function renderActionNode(event, children, visited) {
        const index = String(event.index ?? '');
        if (index && visited.has(index)) return '';
        if (index) visited.add(index);
        const childEvents = children.get(index) || [];
        const childHtml = childEvents.map(child => renderActionNode(child, children, visited)).join('');
        if (event.presentation && !state.showPerformance) return childHtml;
        const type = String(event.type || 'UnknownAction');
        const rawType = String(event.rawType || type).split(',')[0];
        const relation = event.relation ? t(`relations.${enumKey(event.relation)}`, null, splitIdentifier(event.relation, false)) : '';
        const card = window.AKEUI.card({ density: 'compact', header: {
            title: actionLabel(event), subtitle: showHidden() ? rawType : '',
            badges: [
                relation ? { label: relation, tone: 'muted' } : null,
                event.enabled === false ? { label: t('values.disabled', null, '已禁用'), tone: 'danger' } : null,
                event.presentation ? { label: t('values.presentation', null, '表现'), tone: 'muted' } : null
            ].filter(Boolean)
        } });
        card.classList.add('buffv3-action');
        card.querySelector('.ake-ui-card__content').appendChild(window.AKEUI.fragment(
            `${renderActionFields(event)}${childHtml ? `<div class="buffv3-action-children">${childHtml}</div>` : ''}`
        ));
        return card.outerHTML;
    }

    function renderGroupActions(group) {
        const children = eventChildrenMap();
        const seeds = groupEvents(group);
        const seedIds = new Set(seeds.map((event, index) => String(event.index ?? index)));
        const roots = seeds.filter(event => !seedIds.has(String(event.parentEventIndex)));
        const candidates = roots.length ? roots : seeds;
        const html = candidates.map(event => renderActionNode(event, children, new Set())).join('');
        return html || `<div class="ake-ui-state" data-state="empty" data-density="compact">${escapeHtml(t('empty.noVisibleActions', null, '没有可展示的战斗动作'))}</div>`;
    }

    function performanceToggle() {
        const hasPresentation = state.analysis.events.some(event => event.presentation);
        if (!hasPresentation) return '';
        return `<label class="buffv3-performance-toggle"><input type="checkbox" class="ake-ui-switch" data-buffv3-action="toggle-performance"${state.showPerformance ? ' checked' : ''}><span>${escapeHtml(t('buttons.showPerformance', null, '显示表现动作'))}</span></label>`;
    }

    function renderEventsTab() {
        const groups = state.analysis.eventGroups;
        if (!groups.length) return `<div class="ake-ui-state" data-state="empty" data-density="compact">${escapeHtml(t('empty.noEvents', null, '没有事件动作'))}</div>`;
        const children = eventChildrenMap();
        const toggle = performanceToggle();
        const disclosureIcon = window.AKEUI.icon('disclosure').outerHTML;
        return `${toggle ? `<div class="buffv3-tab-toolbar">${toggle}</div>` : ''}<div class="buffv3-event-groups">${groups.map((group, index) => {
            const events = groupEvents(group);
            const count = visibleEventCount(events, children);
            const kind = t(`eventKinds.${enumKey(group.kind || 'buff')}`, null, splitIdentifier(group.kind || 'buff', false));
            return `<details class="ake-ui-details buffv3-event-group"${index === 0 ? ' open' : ''}><summary>${disclosureIcon}<span><small>${escapeHtml(kind)}</small><strong>${escapeHtml(eventGroupTitle(group))}</strong>${group.finishAfterIgnited ? `<em>${escapeHtml(t('values.finishAfterIgnited', null, '触发后结束'))}</em>` : ''}</span><span>${escapeHtml(t('units.actions', { count }, `${count} 个动作`))}</span></summary><div class="ake-ui-details__body buffv3-action-tree">${renderGroupActions(group)}</div></details>`;
        }).join('')}</div>`;
    }

    function timelineRange(group) {
        const start = numberValue(group.startFrame) ?? 0;
        const end = numberValue(group.endFrame);
        const openEnded = group.openEnded === true || (end !== null && end >= 999999);
        return { start, end: openEnded || end === null ? start : end, openEnded };
    }

    function renderTimelineTab() {
        const groups = [...state.analysis.timelineGroups].sort((a, b) => timelineRange(a).start - timelineRange(b).start);
        if (!groups.length) return `<div class="ake-ui-state" data-state="empty" data-density="compact">${escapeHtml(t('empty.noTimeline', null, '没有时间轴动作'))}</div>`;
        const ranges = groups.map(timelineRange);
        const finiteEnd = Math.max(1, ...ranges.filter(range => !range.openEnded).map(range => range.end), ...ranges.map(range => range.start + 1));
        const marks = finiteEnd < 4 ? [0, finiteEnd] : [0, Math.round(finiteEnd / 2), finiteEnd];
        const ruler = window.AKEUI.timelineRuler(marks.map(formatNumber));
        const toggle = performanceToggle();
        const disclosureIcon = window.AKEUI.icon('disclosure').outerHTML;
        return `${toggle ? `<div class="buffv3-tab-toolbar">${toggle}</div>` : ''}<div class="buffv3-timeline-axis"><span></span>${ruler.outerHTML}<span></span></div><div class="buffv3-timeline-groups">${groups.map((group, index) => {
            const range = ranges[index];
            const duration = range.openEnded ? null : (numberValue(group.durationFrames) ?? Math.max(0, range.end - range.start));
            const endLabel = range.openEnded ? t('values.openEnded', null, '开放结束') : formatNumber(range.end);
            const seconds = duration === null ? '' : (duration / 30).toFixed(duration % 30 === 0 ? 1 : 2);
            const rawGroupNumber = Number(group.groupIndex ?? index);
            const groupNumber = Number.isFinite(rawGroupNumber) ? rawGroupNumber + 1 : index + 1;
            const frameRange = `${formatNumber(range.start)}–${endLabel}`;
            const track = window.AKEUI.timelineTrack({
                start: range.start, end: range.end, max: finiteEnd, openEnded: range.openEnded
            });
            return `<details class="ake-ui-details buffv3-timeline-group"${index === 0 ? ' open' : ''}>
                <summary>${disclosureIcon}<span class="buffv3-timeline-label"><strong>${escapeHtml(t('units.group', { number: groupNumber }, `组 ${groupNumber}`))}</strong><small>${escapeHtml(t('units.frames', { value: range.openEnded ? formatNumber(range.start) : frameRange }, `${frameRange} 帧`))}</small></span>${track.outerHTML}<span class="buffv3-timeline-duration"><strong>${escapeHtml(duration === null ? endLabel : `≈${t('units.seconds', { value: seconds }, `${seconds} 秒`)}`)}</strong></span></summary>
                <div class="ake-ui-details__body buffv3-action-tree">${renderGroupActions(group)}</div>
            </details>`;
        }).join('')}</div>`;
    }

    function normalizedLinks() {
        const seen = new Set();
        return state.analysis.links.filter(link => {
            if (link?.kind && !['buff', 'skill'].includes(link.kind)) return false;
            const event = state.analysis.events[link.eventIndex];
            if (event && (!event.enabled || event.presentation)) return false;
            const id = linkId(link);
            const path = link.relation === 'create' || link.relation === 'aura' ? link.path : '';
            const key = JSON.stringify([link.kind, id, link?.resolvedId?.blackboardKey, link.relation, path]);
            if (!id || seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    }

    function linkId(link) {
        const resolved = unwrapped(link?.resolvedId);
        if (isPresent(resolved)) return String(resolved);
        if (isPresent(link?.id)) return String(link.id);
        const blackboardKey = link?.resolvedId?.blackboardKey;
        return blackboardKey ? `@${blackboardKey}` : '';
    }

    function renderLinksTab() {
        const links = normalizedLinks();
        if (!links.length) return `<div class="ake-ui-state" data-state="empty" data-density="compact">${escapeHtml(t('empty.noLinks', null, '当前 Buff 未直接引用其他 Buff'))}</div>`;
        return `<div class="buffv3-link-note">${escapeHtml(t('header.linksScope', null, '仅展示当前 BuffData 内可确认的直接关联'))}</div><div class="buffv3-link-list">${links.map(link => {
            const id = linkId(link);
            const dynamic = link.dynamic === true || link.resolvedId?.usesBlackboard && link.resolvedId.status !== 'skill-input';
            if (link.kind === 'skill') {
                const label = combatT('overview.via.' + link.relation, null, t('reading.skillLink'));
                if (dynamic || !visibleCombatSkill({ id }, showHidden())) return `<span>${escapeHtml(label)} · ${escapeHtml(t('values.dynamic'))}</span>`;
                if (!state.skillIds?.has(id)) return `<span>${escapeHtml(label)} · ${escapeHtml(t('reading.missingSkill'))}</span>`;
                const href = combatUrl('v3_skill', id, { level: state.source?.level });
                return `<a class="ake-ui-button ake-ui-button--secondary" href="${escapeHtml(href)}">${escapeHtml(label)} · ${escapeHtml(showHidden() ? id : t('reading.skillLink'))}</a>`;
            }
            const target = !dynamic ? state.buffIndex.get(id) : null;
            const relation = link.relation ? t(`relations.${enumKey(link.relation)}`, null, splitIdentifier(link.relation, false)) : t('values.directReference', null, '直接引用');
            const blackboardKey = String(link.resolvedId?.blackboardKey || '');
            const technicalId = dynamic && blackboardKey
                ? `@${blackboardKey}${id && !id.startsWith('@') ? ` -> ${id}` : ''}`
                : id;
            const label = state.conditionNames?.statuses?.get(id) || target?.item.reading || (showHidden() ? (target?.item.displayName || id) : t('header.buffData', null, 'BuffData 条目'));
            const application = state.applications.findIndex(item => item.id === id && item.path === link.path);
            const card = window.AKEUI.card({
                density: 'compact', interactive: Boolean(target),
                header: {
                    title: label,
                    subtitle: showHidden() ? technicalId : '',
                    badges: [
                        { label: relation, tone: 'muted' },
                        dynamic ? { label: t('values.dynamic', null, '动态值'), tone: 'muted' } : null
                    ].filter(Boolean)
                },
                attributes: target ? { 'data-buffv3-action': 'select-link', 'data-buff-id': id, 'data-index': application,
                    'aria-label': `${t('buttons.openLinkedBuff', null, '打开关联 Buff')}：${label}` } : {}
            });
            return card.outerHTML;
        }).join('')}</div>`;
    }

    function technicalBlock(title, value) {
        const pairs = scalarPairs(value, 18);
        if (!pairs.length) return '';
        return `<section class="buffv3-technical-block"><h3>${escapeHtml(title)}</h3><div class="buffv3-data-grid">${pairs.join('')}</div></section>`;
    }

    function warningText(warning) {
        if (!isObject(warning)) return formatValue(warning) || String(warning || '');
        const code = String(warning.code || 'UNKNOWN');
        const message = formatValue(warning.message);
        return t(`warnings.${code}`, {
            ...warning,
            message: message || code,
            start: warning.start ?? warning.startFrame ?? '',
            end: warning.end ?? warning.endFrame ?? ''
        }, message || splitIdentifier(code, false));
    }

    function renderBlackboard() {
        const blackboard = state.analysis.blackboard || {};
        const entries = collection(blackboard.entries);
        if (!entries.length) return '';
        const items = entries.map((entry, index) => {
            const key = entry?.key ?? entry?.blackboardKey ?? entry?.name ?? `#${index + 1}`;
            const value = entry?.value ?? entry?.defaultValue ?? entry?.fallbackValue;
            const source = entry?.status ?? entry?.source;
            return {
                label: key,
                value: formatValue(value),
                note: source ? t(`blackboardSources.${enumKey(source)}`, null, splitIdentifier(source, false)) : ''
            };
        });
        return `<section class="buffv3-technical-block"><h3>${escapeHtml(t('sections.blackboard', null, '黑板参数'))}</h3>${window.AKEUI.metaGrid(items, { columns: 2 })?.outerHTML || ''}</section>`;
    }

    function renderDependencies() {
        const dependencies = collection(state.analysis.blackboard?.dependencies);
        if (!dependencies.length) return '';
        const hasExternal = dependencies.some(entry => entry?.status === 'external-key');
        const items = dependencies.map((entry, index) => {
            const key = entry?.key || `#${index + 1}`;
            const status = entry?.status || 'external-key';
            const value = status === 'unresolved-input' ? overview('unresolved')
                : isPresent(entry?.value) ? entry.value : entry?.fallbackValue;
            const source = status === 'skill-input' ? overview(entry.dynamic ? 'inputDynamic' : 'input')
                : status === 'unresolved-input' ? overview('unresolved')
                : t(`blackboardSources.${enumKey(status)}`, null, splitIdentifier(status, false));
            return {
                label: key,
                value: formatValue(value),
                note: entry?.path ? `${source} · ${entry.path}` : source
            };
        });
        return `<section class="buffv3-technical-block"><h3>${escapeHtml(t('technical.references', null, 'Blackboard 引用'))}</h3>${hasExternal ? `<p class="buffv3-technical-note">${escapeHtml(t('technical.externalNotice', null, '外部 Blackboard 键需要运行时上下文，不视为解析错误。'))}</p>` : ''}${window.AKEUI.metaGrid(items, { columns: 2 })?.outerHTML || ''}</section>`;
    }

    function renderTechnicalTab() {
        const content = [
            technicalBlock(t('sections.stacking', null, '叠加设置'), state.analysis.stacking),
            technicalBlock(t('sections.dispel', null, '驱散设置'), state.analysis.dispel),
            renderBlackboard(),
            renderDependencies()
        ].join('');
        const warnings = state.analysis.warnings.length ? `<section class="buffv3-technical-block buffv3-technical-block--warning"><h3>${escapeHtml(t('sections.warnings', null, '解析提示'))}</h3><div class="buffv3-warning-list">${state.analysis.warnings.map(warning => `<div><code>${escapeHtml(warning?.code || 'INFO')}</code><span>${escapeHtml(warningText(warning))}</span></div>`).join('')}</div></section>` : '';
        return content || warnings ? `${content}${warnings}` : `<div class="ake-ui-state" data-state="empty" data-density="compact">${escapeHtml(t('empty.noTechnical', null, '没有额外技术参数'))}</div>`;
    }

    function tabDefinitions() {
        const eventCount = state.analysis.eventGroups.length;
        const timelineCount = state.analysis.timelineGroups.length;
        const linkCount = normalizedLinks().length;
        const technicalCount = collection(state.analysis.blackboard?.entries).length
            + collection(state.analysis.blackboard?.dependencies).length + state.analysis.warnings.length;
        return [
            ['events', 'tabs.events', '事件', eventCount],
            ['timeline', 'tabs.timeline', '时间轴', timelineCount],
            ['links', 'tabs.links', '关联', linkCount],
            ['technical', 'tabs.technical', '技术详情', technicalCount]
        ];
    }

    function renderActiveTab() {
        const renderers = { events: renderEventsTab, timeline: renderTimelineTab, links: renderLinksTab, technical: renderTechnicalTab };
        return renderers[state.activeTab]();
    }

    function renderTabs() {
        const tabs = tabDefinitions();
        const logicTitle = t('sections.eventLogic', null, '触发与执行逻辑');
        const tabBar = window.AKEUI.tabs({
            label: logicTitle, layout: 'equal', attached: true,
            items: tabs.map(([id, key, fallback, count]) => ({
                id: `buffv3Tab-${id}`, label: t(key, null, fallback), count,
                active: state.activeTab === id, controls: 'buffv3TabPanel',
                attributes: { 'data-buffv3-action': 'switch-tab', 'data-tab': id }
            }))
        });
        return `<section class="ake-ui-section buffv3-logic-section"><header class="ake-ui-section__header"><div><span class="ake-ui-detail-eyebrow">ActionData</span><h2 class="ake-ui-section__title">${escapeHtml(logicTitle)}</h2></div></header>${tabBar.outerHTML}<div class="ake-ui-tabs__panel" id="buffv3TabPanel" role="tabpanel" aria-labelledby="buffv3Tab-${state.activeTab}">${renderActiveTab()}</div></section>`;
    }

    function applicationLine(row) {
        if (typeof row === 'string') return escapeHtml(row);
        const { link, fallback } = row;
        const index = state.applications.indexOf(link);
        if (index < 0 || !state.buffIndex.has(link.id)) return escapeHtml(fallback);
        const button = sourceButton('select-link', t('reading.read'),
            `data-buff-id="${escapeHtml(link.id)}" data-index="${index}"`);
        return `<span class="buffv3-application"><span data-application="${index}">${escapeHtml(fallback)}</span> ${button}</span>`;
    }

    // Resolve one real application slot at a time, only when it can be
    // seen. A check/removal can lead to the same ID but supplies no inputs.
    function loadApplicationPreviews() {
        previewObserver?.disconnect();
        const nodes = [...elements.detail.querySelectorAll('[data-application]')];
        if (!nodes.length) return;
        const token = state.detailToken;
        const pending = new Set();
        let active = 0;
        const current = node => !state.disposed && token === state.detailToken && node.isConnected;
        async function resolve(node) {
            const link = state.applications[Number(node.dataset.application)];
            const item = state.buffIndex.get(link.id)?.item;
            if (!item || !current(node)) return;
            const raw = item.id === state.activeBuffId ? state.currentRaw : await fetchBuff(item);
            if (!current(node)) return;
            const child = describeBuff(raw, { ...link, names: state.conditionNames,
                character: state.source?.character, characterData: state.characterData });
            const line = applicationPreview(link, child);
            if (line) node.textContent = line;
        }
        function pump() {
            while (pending.size && active < 2) {
                const node = pending.values().next().value;
                pending.delete(node);
                if (!current(node)) continue;
                previewObserver?.unobserve(node);
                active++;
                resolve(node).catch(() => {
                    // Preserve the original application text and link. A
                    // later click can retry independently of this preview.
                }).finally(() => { active--; pump(); });
            }
        }
        if (!window.IntersectionObserver) {
            nodes.slice(0, 5).forEach(node => pending.add(node));
            pump();
            return;
        }
        previewObserver = new IntersectionObserver(entries => {
            for (const { isIntersecting, target } of entries) {
                if (isIntersecting) pending.add(target);
                else pending.delete(target);
            }
            pump();
        });
        for (const node of nodes) previewObserver.observe(node);
    }

    function renderOverview(metrics, { rows, unclassified, links }, scale) {
        state.applications = links.filter(link => link.relation === 'create' || link.relation === 'aura');
        const timing = buffTiming(state);
        const summary = timing.length ? `<p class="buffv3-summary">${timing.map(escapeHtml).join(combatT('prose.sentenceSpace'))}</p>` : '';
        const renderRows = items => `<dl class="buffv3-flow">${items.map(([label, lines]) =>
            `<div><dt>${escapeHtml(label)}</dt><dd>${lines.map(applicationLine).join('<br>')}</dd></div>`
        ).join('')}</dl>`;
        const extra = rows.length > 5 ? `<details class="ake-ui-details"><summary>
            ${window.AKEUI.icon('disclosure').outerHTML}${escapeHtml(overview('more', { count: rows.length - 5 }))}
            </summary><div class="ake-ui-details__body">${renderRows(rows.slice(5))}</div></details>` : '';
        return `<section class="ake-ui-section buffv3-overview buffv3-core">
            <header class="ake-ui-section__header"><h2 class="ake-ui-section__title">${escapeHtml(overview('title'))}</h2></header>
            ${state.example ? `<p class="buffv3-overview-note">${escapeHtml(state.example)}</p>` : ''}
            ${summary}
            ${rows.length ? renderRows(rows.slice(0, 5)) + extra : ''}
            ${renderSourceControls()}
            ${scale ? '<div data-buff-scale></div>' : ''}
            ${metrics.length ? `<details class="ake-ui-details"><summary>
                ${window.AKEUI.icon('disclosure').outerHTML}${escapeHtml(t('reading.parameters'))}</summary>
                <div class="ake-ui-details__body">${window.AKEUI.metaGrid(metrics, { layout: 'auto' })?.outerHTML || ''}</div></details>` : ''}
            ${unclassified.size ? `<details class="ake-ui-details"><summary>
                ${window.AKEUI.icon('disclosure').outerHTML}${escapeHtml(combatT('overview.unknown', { n: unclassified.size }))}</summary>
                <div class="ake-ui-details__body">${[...unclassified].map(escapeHtml).join(' · ')}</div></details>` : ''}
            <p class="buffv3-overview-note">${escapeHtml(overview(rows.length ? 'note' : 'noSummary'))}</p>
        </section>`;
    }

    function renderDetail() {
        clearScale();
        if (!state.currentItem || !state.activeOwner) {
            elements.detail.innerHTML = `<div class="ake-ui-state" data-state="empty" role="status"><div><h2>${escapeHtml(buffT('title', null, 'Buff'))}</h2><p>${escapeHtml(t('empty.select', null, '请选择 Buff'))}</p></div></div>`;
            return;
        }
        const item = state.currentItem;
        const owner = state.activeOwner;
        const identity = state.analysis.identity || {};
        const configuredIcon = identity.iconPath || identity.iconConfig?._spritePath || identity.iconConfig?.spritePath;
        const buffIcon = identity.hasIcon === false ? '' : iconPath(configuredIcon);
        const ownerIcon = owner.icon ? `<img src="${escapeHtml(owner.icon)}" alt="">` : '';
        const ownerPlugin = owner.icon && owner.entityKind === 'character' ? 'v3_character' : (owner.icon && owner.entityKind === 'enemy' ? 'v3_enemy' : '');
        const ownerChip = ownerPlugin
            ? window.AKEUI.entryLinkHtml({ plugin: ownerPlugin, id: owner.id, label: owner.name, className: 'buffv3-owner-chip', contentHtml: `${ownerIcon}<span>${escapeHtml(owner.name)}</span>` })
            : `<span class="buffv3-owner-chip">${ownerIcon}<span>${escapeHtml(owner.name)}</span></span>`;
        const { main, extra } = coreMetrics(state);
        const metrics = window.AKEUI.metaGrid(extra, { layout: 'auto' });
        const detailHeader = window.AKEUI.detailHeader({
            layout: 'showcase',
            icon: buffIcon ? { src: buffIcon } : null,
            beforeTitle: window.AKEUI.fragment(`<div class="ake-ui-detail-meta">${ownerChip}<span>BuffData</span></div>`),
            title: state.conditionNames?.statuses?.get(item.id) || getBuffTitle(state.currentRaw) || item.displayName,
            id: showHidden() ? item.id : '',
            after: showHidden() ? window.AKEUI.fragment(`<aside class="ake-ui-detail-aside"><strong class="ake-ui-detail-aside__title">${escapeHtml(t('header.ownerHint', null, '归属提示'))}</strong><span class="ake-ui-detail-aside__body">${escapeHtml(t('header.prefixNotice', null, '目录归属由 ID 前缀推断，不代表运行时来源。'))}</span></aside>`) : null
        });
        const facts = overviewRows(state, true, true);
        const scale = healingGuide(facts.highlights);
        elements.detail.innerHTML = `<div class="ake-ui-detail" data-detail-kind="buff">
            ${detailHeader?.outerHTML || ''}
            ${renderOverview(main, facts, scale)}
            ${metrics ? `<details class="ake-ui-details buffv3-core"><summary>${window.AKEUI.icon('disclosure').outerHTML}
                ${escapeHtml(t('reading.statusDetails'))}</summary><div class="ake-ui-details__body">${metrics.outerHTML}</div></details>` : ''}
            ${renderEffectsPanel()}
            ${renderTabs()}
        </div>`;
        elements.detail.querySelectorAll('.buffv3-source-bar select').forEach(control => window.AKEUI.refreshSelect(control));
        if (scale) releaseScale = mountScale?.(elements.detail.querySelector('[data-buff-scale]'), scale);
        loadApplicationPreviews();
    }

    function onDirectoryClick(event) {
        const control = event.target.closest('[data-buffv3-action]');
        if (!control) return;
        const action = control.dataset.buffv3Action;
        if (action === 'toggle-owner') {
            const id = control.dataset.ownerId;
            const target = elements.directory;
            window.AKEUI.animateTreeToggle({
                button: control,
                animate: !state.query,
                toggle: () => {
                    if (state.expandedOwners.has(id)) state.expandedOwners.delete(id);
                    else state.expandedOwners.add(id);
                },
                render: renderDirectories,
                findButton: () => [...target.querySelectorAll('[data-buffv3-action="toggle-owner"]')]
                    .find(button => button.dataset.ownerId === id)
            });
        } else if (action === 'select-buff') {
            selectBuff(control.dataset.buffId);
        }
    }

    function selectTab(tab) {
        const panel = elements.detail.querySelector('#buffv3TabPanel');
        const bar = panel.previousElementSibling;
        const section = panel.parentElement;
        const top = elements.detail.getBoundingClientRect().top;
        const scrolledPastTabs = bar.getBoundingClientRect().bottom > panel.getBoundingClientRect().top;
        state.activeTab = tab;
        const active = bar.querySelector(`#buffv3Tab-${tab}`);
        for (const button of bar.querySelectorAll('[role="tab"]')) {
            const selected = button === active;
            button.setAttribute('aria-selected', String(selected));
            button.tabIndex = selected ? 0 : -1;
            button.classList.toggle('is-active', selected);
        }
        panel.setAttribute('aria-labelledby', active.id);
        panel.innerHTML = renderActiveTab();
        if (scrolledPastTabs) elements.detail.scrollTop += section.getBoundingClientRect().top - top;
        active.focus({ preventScroll: true });
    }

    function onDetailClick(event) {
        const control = event.target.closest('[data-buffv3-action]');
        if (!control) return;
        const action = control.dataset.buffv3Action;
        if (action === 'switch-tab') {
            selectTab(control.dataset.tab);
        } else if (action === 'find-source') {
            searchSources();
        } else if (action === 'use-source') {
            const row = state.sourceResults?.[Number(control.dataset.index)];
            if (row?.buffHref) changeSource(new URL(row.buffHref, window.location.href).searchParams, 'source-level');
        } else if (action === 'clear-source') {
            changeSource(null, 'source-character');
        } else if (action === 'retry-source') {
            changeSource(state.sourceParams, 'source-level');
        } else if (action === 'toggle-action-fields') {
            const panel = document.getElementById(control.getAttribute('aria-controls'));
            if (!panel) return;
            const expanded = control.getAttribute('aria-expanded') !== 'true';
            panel.hidden = !expanded;
            window.AKEUI.setDisclosureButtonExpanded(control, expanded);
        } else if (action === 'select-link') {
            const link = state.applications[Number(control.dataset.index)];
            const source = state.source;
            const path = source && link && childSource(source.path, state.activeBuffId, link);
            const params = path ? new URL(buffUrl(link.id, source.skillId, source.level, path, source.index)).searchParams : null;
            selectBuff(control.dataset.buffId, { params });
        } else if (action === 'retry' && state.currentItem) {
            state.buffCache.delete(state.currentItem.id);
            selectBuff(state.currentItem.id, { params: state.sourceParams, updateUrl: false });
        }
    }

    function onDetailChange(event) {
        if (event.target.dataset.buffv3Action === 'source-level' && state.sourceParams) {
            const params = new URLSearchParams(state.sourceParams);
            params.set('fromLevel', event.target.value);
            changeSource(params, 'source-level');
            return;
        }
        if (event.target.dataset.buffv3Action === 'source-character') {
            cancelSourceSearch();
            state.sourceResults = null;
            state.sourceCharacter = event.target.value;
            elements.detail.querySelector('#buffv3SourceResults').textContent = '';
            elements.detail.querySelector('[data-buffv3-action="find-source"]').disabled = !state.sourceCharacter;
            return;
        }
        const control = event.target.closest('[data-buffv3-action="toggle-performance"]');
        if (!control) return;
        state.showPerformance = control.checked;
        const panel = elements.detail.querySelector('#buffv3TabPanel');
        const groups = '.buffv3-event-group, .buffv3-timeline-group';
        const open = [...panel.querySelectorAll(groups)].map(group => group.open);
        panel.innerHTML = renderActiveTab();
        panel.querySelectorAll(groups).forEach((group, index) => { group.open = open[index]; });
        panel.querySelector('[data-buffv3-action="toggle-performance"]')?.focus({ preventScroll: true });
    }

    function onDetailKeyDown(event) {
        const tab = event.target.closest('[role="tab"][data-tab]');
        if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const ids = tabDefinitions().map(([id]) => id);
        const current = Math.max(0, ids.indexOf(tab.dataset.tab));
        let next = current;
        if (event.key === 'ArrowLeft') next = (current - 1 + ids.length) % ids.length;
        if (event.key === 'ArrowRight') next = (current + 1) % ids.length;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = ids.length - 1;
        selectTab(ids[next]);
    }

    function onSearchInput(event) {
        const value = String(event.target.value || '');
        state.query = value.trim().toLowerCase();
        if (elements.search && elements.search.value !== value) elements.search.value = value;
        renderDirectories();
    }

    async function loadManifest() {
        return window.akeAssetIndex.listJsonFiles('BuffData', { hidden: showHidden() });
    }

    async function initialize() {
        try {
            const [manifest, characters, growth, enemyDisplay, enemies, unlocks, effects] = await Promise.all([
                loadManifest(),
                window.AKEV3.table('CharacterTable'),
                window.AKEV3.table('CharGrowthTable'),
                window.AKEV3.table('EnemyTemplateDisplayInfoTable'),
                window.AKEV3.table('EnemyTable'),
                window.AKEV3.table('CharacterPotentialTable', undefined, { optional: true }).catch(() => null),
                window.AKEV3.table('PotentialTalentEffectTable', undefined, { optional: true }).catch(() => null),
                prepareBuffAttributes()
            ]);
            if (state.disposed) return;
            state.rawManifest = collection(manifest);
            state.manifest = state.rawManifest.filter(item => visibleCombatBuff(item, showHidden()));
            state.conditionNames = conditionNames(growth, unlocks, effects);
            state.directory = buildDirectory(state.manifest, characters, growth, enemyDisplay, enemies);
            state.sourceOptions = Object.entries(growth || {})
                .filter(([id, row]) => visibleCombatSkill({ id }, showHidden()) && Object.keys(row?.skillGroupMap || {}).length)
                .map(([id, row]) => ({ id, name: gameText(characters?.[id]?.name, gameText(row.name, row.engName)) }))
                .filter(row => row.name)
                .sort((left, right) => left.name.localeCompare(right.name, currentLocale()));
            rebuildIndex();
            renderDirectories();
            if (!state.manifest.length) {
                elements.detail.innerHTML = errorHtml(buffT('title', null, 'Buff'), t('empty.manifest', null, 'BuffData 清单为空'));
                return;
            }
            if (state.pendingDeepId) {
                const selected = await selectBuff(state.pendingDeepId, { updateUrl: false, focusDetail: false, params: initialParams });
                if (selected) return;
                if (root.isConnected) {
                    window.__akeRouter?.onDeepLinkNotFound?.(state.pendingDeepId,
                        state.rawManifest.some(item => item.id === state.pendingDeepId));
                }
            }
            const first = state.directory[0]?.items?.[0];
            if (first) selectBuff(first.id, { focusDetail: false, updateUrl: root.isConnected });
        } catch (error) {
            if (state.disposed) return;
            elements.meta.textContent = t('common.loadFailedShort', null, '加载失败');
            elements.directory.innerHTML = '';
            elements.detail.innerHTML = errorHtml(buffT('title', null, 'Buff'),
                t('common.loadFailed', { message: error.message || error }, `加载失败：${error.message || error}`));
        }
    }

    elements.directory.addEventListener('click', onDirectoryClick);
    elements.detail.addEventListener('click', onDetailClick);
    elements.detail.addEventListener('change', onDetailChange);
    elements.detail.addEventListener('keydown', onDetailKeyDown);
    elements.search?.addEventListener('input', onSearchInput);

    window.__akeV3BuffController = {
        destroy() {
            state.disposed = true;
            clearScale();
            observer?.disconnect();
            previewObserver?.disconnect();
            pendingLabels.clear();
            state.buffCache.clear();
            cancelSourceSearch();
            state.detailToken += 1;
            elements.directory.removeEventListener('click', onDirectoryClick);
            elements.detail.removeEventListener('click', onDetailClick);
            elements.detail.removeEventListener('change', onDetailChange);
            elements.detail.removeEventListener('keydown', onDetailKeyDown);
            elements.search?.removeEventListener('input', onSearchInput);
        }
    };

    window.__akeRouter?.registerEntrySelector(MODULE_ID, id => selectBuff(id, { updateUrl: false }), initialize());
}
