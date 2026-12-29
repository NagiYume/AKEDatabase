import { gameTextHtml, gamePlainText } from './game-text.js';
import { closeDirectoryDrawer } from './directory-drawer.js'
import { cnRange, formatCnRange } from './game-time.js';
import { npcDialogueBindings } from './mission-tracking.js';
import { actionDialogId, DIALOGUE_KINDS, levelScriptDialogFlow, inheritScriptStages, orderScriptEntries,
    missionScriptEvents, missionClientEvents, scriptRadioQuests } from './mission-actions.js';
import { storyIndex, storyView, cuePositions, comparePlayback, timelineCaption } from './mission-story.js';
import { dialogueRefs, snsGroup, snsMedia, documentGroups, snsAttachment } from './mission-messages.js';
import { missionVoices } from './mission-voice.js';
import { dialogueSequence, dialogueFragments, recordingText, speakerName } from './mission-recording.js';
import { missionInstances, instanceScriptIds } from './mission-instances.js';
import { questEntries, questFlow, constant, conditionType, objectiveTrackers, tracksNpc, loadGameplayTable, loadMissionLocations } from './mission-flow.js';
import { missionDetails } from './mission-details.js';
import { sharedLoad } from './shared-request.js';

export default function initialize() {
    'use strict';
    let pendingRouteId = window.__deepLinkId;
    window.__deepLinkId = null;

    const root = document.getElementById('missionModule');
    if (!root || root.dataset.initialized === 'true') return;
    root.dataset.initialized = 'true';
    const timeText = window.akeI18n.scope('modules.missionTimes');
    const flowText = window.akeI18n.scope('modules.missionFlow');

    const t = window.akeI18n.scope('modules.missionStory');
    const canInspect = window.akeData?.getConfig?.().showHidden === true;
    let disposed = false;

    const TYPE_DEFS = {
        0: { enumName: 'Main', view: 'main' },
        1: { enumName: 'Char', view: 'side' },
        2: { enumName: 'Factory', view: 'discovery' },
        4: { enumName: 'Hide', view: 'other' },
        5: { enumName: 'Misc', view: 'other' },
        7: { enumName: 'World', view: 'discovery' },
        8: { enumName: 'WeekRaid', view: 'other' },
        9: { enumName: 'FakeMain', view: 'main' },
        10: { enumName: 'Side', view: 'side' },
        11: { enumName: 'Activity', view: 'activity' },
        12: { enumName: 'TBCMain', view: 'main' },
        Easter: { enumName: 'Easter', view: 'other' }
    };
    const TYPE_IDS_BY_ENUM = Object.fromEntries(
        Object.entries(TYPE_DEFS).map(([id, definition]) => [definition.enumName, Number.isFinite(Number(id)) ? Number(id) : id])
    );
    const IMPORTANCE = { 1: '高', 2: '中', 3: '低', High: '高', Mid: '中', Low: '低' };
    const IMPORTANCE_LEVEL = { 1: '1', 2: '2', 3: '3', High: '1', Mid: '2', Low: '3' };
    const TABLE_NAMES = {
        auxiliary: ['RewardTable', 'ItemTable', 'LevelDescTable', 'CharacterTable', 'MissionExtraInfoTable', 'EnemyTemplateDisplayInfoTable',
            'TimeRangeTable', 'ActivityTable', 'ActivityConditionalMultiStageTable', 'ActivitySnapshotChallengeTable'],
        dialogue: ['DialogTextTable', 'Dialog2DTextTable', 'DialogOptionTable', 'DialogSummaryTable', 'SNSDialogTable',
            'SNSDialogOptionTable', 'SNSChatTable', 'NpcTable', 'CharacterTable', 'RadioTable', 'RemoteCommonTable',
            'ReadingPopUpTable', 'RichContentTable', 'PrtsRecord']
    };

    const state = {
        manifest: [],
        missionEntries: new Map(),
        metaEntries: new Map(),
        stats: { missionCount: 0, metaCount: 0, questCount: 0, objectiveCount: 0 },
        typeInfo: {},
        textTable: {},
        rows: [],
        selectedId: null,
        search: '',
        type: 'all',
        chapter: 'all',
        mode: 'story',
        story: null,
        showInternal: false,
        showHidden: false,
        closedParts: new Set(),
        overviewTop: 0,
        tableSets: new Map(),
        avatarCache: new Map(),
        dialogueChoices: new Map(),
        levelScriptScenes: new Map(),
        gameplayTables: new Map(),
        missionOwnedScripts: new Map(),
        renderToken: 0
    };

    const player = { variant: 'M', name: t('endmin') };
    const avatarRoot = '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/charremoteicon/';
    const playerAvatars = { M: avatarRoot + 'icon_chr_0002_endminm.png', F: avatarRoot + 'icon_chr_0003_endminf.png' };
    const story = storyView({ state, t, escapeHtml });
    const voices = missionVoices(root, t, player.variant, updateVoiceLine);
    const elements = {
        search: document.getElementById('missionSearchInput'),
        filterPanel: document.getElementById('missionFilterBar'),
        type: document.getElementById('missionTypeFilter'),
        chapter: document.getElementById('missionChapterFilter'),
        technical: document.getElementById('missionTechnicalToggle'),
        hidden: document.getElementById('missionHiddenToggle'),
        summary: document.getElementById('missionListSummary'),
        list: document.getElementById('missionList'),
        detail: document.getElementById('missionDetail'),
        home: document.getElementById('missionHomeButton'),
    };

    function updateFilterSummary() {
        const count = Number(state.type !== 'all') + Number(state.chapter !== 'all') + Number(state.mode === 'all' && state.showInternal) + Number(state.showHidden);
        window.AKEUI?.updateFilterPanel(elements.filterPanel, {
            summary: count ? `${t('filter')} (${count})` : t('filter')
        });
    }

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, char => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[char]);
    }

    function richText(value) {
        const text = String(value || '');
        return gameTextHtml(text);
    }

    function shortType(value) {
        return String(value || '').replace(/,.*$/, '').replace(/^Beyond\.Gameplay\./, '') || 'Unknown';
    }

    function naturalCompare(a, b) {
        return String(a || '').localeCompare(String(b || ''), 'en', { numeric: true, sensitivity: 'base' });
    }

    function typeDefinition(type) {
        const base = TYPE_DEFS[type] || { name: String(type), enumName: `Type${type}`, view: 'other' };
        const config = state.typeInfo?.[type] || {};
        const viewNames = { 0: 'main', 1: 'discovery', 2: 'side', 3: 'activity', 4: 'other' };
        return {
            ...base,
            name: base.name || t('typeNames.' + type),
            view: viewNames[config.missionViewType] || base.view,
            visible: config.isVisible !== undefined ? Boolean(config.isVisible) : type !== 4 && type !== 8 && type !== 'Easter',
            priority: Number(config.typePriority ?? 0)
        };
    }

    function missionTypeId(value) {
        const numeric = Number(value);
        if (Number.isFinite(numeric)) return numeric;
        return TYPE_IDS_BY_ENUM[String(value || '')] ?? String(value || 'Unknown');
    }

    function chapterName(value) {
        const key = { 0: 'noChapter', 1: 'section.one', 2: 'section.two', 4: 'third' }[value];
        return key ? t(key) : t('unknownChapter', { value });
    }

    function walk(value, visitor, path = '$', seen = new WeakSet()) {
        if (!value || typeof value !== 'object' || seen.has(value)) return;
        seen.add(value);
        visitor(value, path);
        if (Array.isArray(value)) value.forEach((child, index) => walk(child, visitor, `${path}[${index}]`, seen));
        else Object.entries(value).forEach(([key, child]) => walk(child, visitor, `${path}.${key}`, seen));
    }


    function buildSearchText(entry, name) {
        return [entry.id, name, entry.missionName?.key, typeDefinition(missionTypeId(entry.missionType)).name]
            .filter(Boolean).join('\n').toLowerCase();
    }

    function createRow(entry) {
        const nameKey = entry.missionName?.key;
        const name = state.textTable[nameKey]?.text || t('unnamed');
        const type = missionTypeId(entry.missionType);
        return {
            id: entry.id, entry, mission: null, meta: null, name, description: '', type,
            typeDef: typeDefinition(type),
            chapter: state.chapterValues[entry.missionChapterBitmask] ?? entry.missionChapterBitmask ?? 0,
            importance: entry.missionImportance,
            questCount: Number(entry.questCount ?? 0),
            objectiveCount: Number(entry.objectiveCount ?? 0),
            searchText: buildSearchText(entry, name)
        };
    }

    function rebuildRows() {
        state.rows = Array.from(state.missionEntries.values()).map(createRow).sort((a, b) =>
            b.typeDef.priority - a.typeDef.priority
            || Number(IMPORTANCE_LEVEL[a.importance] || 99) - Number(IMPORTANCE_LEVEL[b.importance] || 99)
            || naturalCompare(a.id, b.id)
        );
        state.rowsById = new Map(state.rows.map(row => [row.id, row]));
        state.story = storyIndex(state.rowsById, player);
        for (const [id, { part }] of state.story.positions) {
            const row = state.rowsById.get(id);
            row.storyHint = state.textTable[part.objectives?.[id]]?.text || '';
            row.searchText += '\n' + [part.title, row.storyHint].join('\n').toLowerCase();
        }
        if (!state.story.ordered.length) state.mode = 'all';
    }

    function collectLevelScriptSceneIds(row) {
        const sceneIds = new Set();
        const inspect = value => {
            for (const key of ['sceneId', 'levelId', 'levelIdOverride', '_mapId', '_levelId']) {
                const sceneId = typeof value[key] === 'string' ? value[key] : constant(value[key]);
                if (typeof sceneId === 'string' && sceneId.trim()) sceneIds.add(sceneId.trim());
            }
        };
        walk(row?.mission, inspect);
        walk(row?.meta, inspect);
        return Array.from(sceneIds);
    }

    async function loadLevelScriptScene(sceneId) {
        return sharedLoad(state.levelScriptScenes, sceneId, async () => {
            const manifest = await window.akeAssetIndex.listJsonFiles(`LevelScriptData/${sceneId}`);
            const scripts = await Promise.all(manifest.map(async entry => {
                try {
                    // A scene can contain hundreds of scripts. Keep the next mission and its text ahead of them.
                    const script = await window.akeDataLoader.loadJson(entry.contentFile, { priority: 'prefetch' });
                    if (String(script.scriptId) !== String(entry.id)) throw new Error('Level script ID mismatch');
                    return { sceneId, scriptId: String(entry.id), script };
                } catch (error) {
                    console.warn(`LevelScriptData ${sceneId}/${entry.id} 加载失败。`, error);
                    return null;
                }
            }));
            return { scripts: scripts.filter(Boolean), incomplete: scripts.includes(null) };
        }, undefined, result => result.incomplete);
    }

    async function ensureMissionLevelScripts(row, sceneIds) {
        const loadScene = async sceneId => {
            try {
                return await loadLevelScriptScene(sceneId);
            } catch (error) {
                console.warn(`任务 ${row.id} 的 LevelScriptData 场景 ${sceneId} 加载失败。`, error);
                return { scripts: [], incomplete: true };
            }
        };
        const groups = sceneIds.map(loadScene);
        const tables = {};
        await Promise.all(['LevelBasicInfoTable', 'FocusModeInstanceTable', 'SubGameInstanceDataTable'].map(async name => {
            try {
                tables[name] = await loadGameplayTable(name, state.gameplayTables);
            } catch (error) {
                tables.incomplete = true;
                console.warn('Mission instance data unavailable', name, error);
            }
        }));
        const instances = missionInstances(row.id, tables);
        for (const sceneId of new Set(instances.map(item => item.sceneId))) {
            if (!sceneIds.includes(sceneId)) groups.push(loadScene(sceneId));
        }
        const results = await Promise.all(groups);
        return { scripts: results.flatMap(group => group.scripts), instances, incomplete: tables.incomplete || results.some(group => group.incomplete) };
    }

    function missionOwnedScriptIds(row, sceneIds) {
        return sharedLoad(state.missionOwnedScripts, JSON.stringify([row.id, sceneIds]), async () => {
            const groups = await Promise.all(sceneIds.map(async sceneId => {
                const scene = encodeURIComponent(sceneId);
                const path = `/public/Json/LevelData/${scene}/${scene}_lv_data_sub_${encodeURIComponent(row.id)}.json`;
                const data = await window.akeDataLoader.loadJson(path, { optional404: true, revalidate: true }).catch(error => {
                    if (error.status === 404) return null;
                    throw error;
                });
                return Object.keys(data?.levelScriptBriefDataDict || {});
            }));
            return new Set(groups.flat());
        });
    }

    function loadLevelDataEntry(entry) {
        return window.akeDataLoader.loadJson(entry.contentFile, { priority: 'prefetch' });
    }

    async function levelDataForScript(sceneId, missionId, scriptId, sceneFiles) {
        const entries = await sharedLoad(sceneFiles, sceneId,
            () => window.akeAssetIndex.listJsonFiles(`LevelData/${sceneId}`));
        const group = Number(String(scriptId).slice(2, 6));
        const candidateIds = new Set([
            `${sceneId}_lv_data`, `${sceneId}_lv_data_sub_${missionId}`,
            ...(Number.isFinite(group) ? [`${sceneId}_lv_data_sub_${String(group).padStart(2, '0')}`] : [])
        ]);
        const matches = data => Boolean(data.levelScriptBriefDataDict?.[scriptId]) ||
            (data.spawners || []).some(spawner => String(spawner.belongLevelScriptId) === scriptId);
        const preferred = entries.filter(entry => candidateIds.has(entry.id));
        const loaded = await Promise.all(preferred.map(entry =>
            entry.id === `${sceneId}_lv_data_sub_${missionId}`
                ? window.akeDataLoader.loadJson(entry.contentFile, { revalidate: true, priority: 'prefetch' })
                : loadLevelDataEntry(entry)));
        const found = loaded.filter(matches);
        if (found.length) return found;
        // Probe a small window, retaining the first match in manifest order.
        const remaining = entries.filter(item => !candidateIds.has(item.id));
        const batchSize = 4;
        for (let i = 0; i < remaining.length; i += batchSize) {
            const batch = await Promise.allSettled(remaining.slice(i, i + batchSize).map(loadLevelDataEntry));
            for (const result of batch) {
                if (result.status === 'rejected') throw result.reason;
                if (matches(result.value)) return [result.value];
            }
        }
        return [];
    }

    async function loadSpawnerConfig(sceneId, configId) {
        const path = `/public/Json/SpawnerConfig/${encodeURIComponent(sceneId)}/${encodeURIComponent(configId)}.json`;
        return window.akeDataLoader.loadJson(path, { revalidate: true, priority: 'prefetch' }).catch(error => {
            if (error.status === 404) return null;
            throw error;
        });
    }

    async function stepEnemies(row, scripts, sceneFiles) {
        const fixed = new Map();
        const waves = [];
        const entries = [...scripts];
        const levels = await Promise.all(entries.map(entry => levelDataForScript(entry.sceneId, row.id, entry.scriptId, sceneFiles)));
        const spawners = [];
        for (const [index, entry] of entries.entries()) {
            const levelFiles = levels[index];
            for (const level of levelFiles) {
                const worldIds = new Set((level.levelScriptBriefDataDict?.[entry.scriptId]?.refWorldEntityIdList || []).map(String));
                (level.enemies || []).filter(enemy => worldIds.has(String(enemy.levelLogicId))).forEach(enemy =>
                    fixed.set(String(enemy.levelLogicId), enemy)
                );
                for (const spawner of (level.spawners || []).filter(item => String(item.belongLevelScriptId) === entry.scriptId)) {
                    spawners.push({ sceneId: entry.sceneId, configId: spawner.configId });
                }
            }
            Object.entries(entry.script?.enemies || {}).forEach(([slot, enemy]) =>
                fixed.set(`${entry.scriptId}:${slot}`, enemy)
            );
        }
        const configs = await Promise.all(spawners.map(({ sceneId, configId }) => loadSpawnerConfig(sceneId, configId)));
        for (const [index, config] of configs.entries()) {
            const library = new Map((config?.enemyLibrary || []).map(enemy => [enemy.key, enemy]));
            Object.values(config?.waveMap || {}).forEach(wave => Object.values(wave.groupMap || {}).forEach(group =>
                Object.values(group.actionMap || {}).forEach(action => {
                    const enemy = library.get(action.libraryKey);
                    if (enemy?.enemyId && Number(action.spawnCount) > 0) waves.push({
                        wave: wave.waveId, id: enemy.enemyId, level: enemy.enemyLevel,
                        count: Number(action.spawnCount), configId: spawners[index].configId
                    });
                })
            ));
        }
        return { fixed: [...fixed.values()], waves };
    }

    async function loadCore() {
        const [manifest, typeInfo, textTable, chapters] = await Promise.all([
            window.akeAssetIndex.listJsonFiles('MissionRuntimeAsset'),
            window.AKEV3.table('MissionTypeInfoTable'),
            window.AKEV3.table('TextTable'),
            window.AKEV3.table('MissionChapterSelectTable', undefined, { optional: true }).catch(error => {
                console.warn('Mission chapter mapping unavailable', error);
                return {};
            })
        ]);
        state.chapterValues = { None: 0, ...Object.fromEntries(Object.values(chapters || {})
            .filter(entry => entry.selectChapter && entry.missionChapter != null)
            .map(entry => [entry.selectChapter, entry.missionChapter])) };
        state.manifest = manifest;
        state.typeInfo = typeInfo || {};
        state.textTable = textTable || {};
        manifest.forEach(entry => {
            if (!entry?.id || !entry?.contentFile) return;
            if (entry.id.endsWith('_meta')) state.metaEntries.set(entry.id.slice(0, -5), entry);
            else state.missionEntries.set(entry.id, entry);
        });
        const entries = Array.from(state.missionEntries.values());
        if (entries.some(entry => entry.missionType === undefined || !entry.missionName || entry.missionImportance === undefined || entry.questCount === undefined)) {
            throw new Error('MissionRuntimeAsset 远端资产索引缺少任务基础索引字段');
        }
        state.stats = {
            missionCount: entries.length,
            metaCount: state.metaEntries.size,
            questCount: entries.reduce((sum, entry) => sum + Number(entry.questCount || 0), 0),
            objectiveCount: entries.reduce((sum, entry) => sum + Number(entry.objectiveCount || 0), 0)
        };
        rebuildRows();
    }

    async function loadMission(row) {
        if (row.mission) return row.mission;
        row.mission = await window.akeDataLoader.loadJson(row.entry.contentFile, { priority: 'foreground' });
        const descriptionKey = row.mission?.missionDescription?.key;
        row.description = state.textTable[descriptionKey]?.text || '';
        return row.mission;
    }

    async function loadMeta(row) {
        if (row.meta || !state.metaEntries.has(row.id)) return row.meta;
        row.meta = await window.akeDataLoader.loadJson(state.metaEntries.get(row.id).contentFile, { priority: 'foreground' });
        return row.meta;
    }

    function loadTableSet(group) {
        return sharedLoad(state.tableSets, group, async () => {
            const tables = {};
            await Promise.all(TABLE_NAMES[group].map(async name => {
                try {
                    const table = await window.AKEV3.table(name, undefined, { strict: true });
                    tables[name] = table;
                    if (table.__akeIncompleteText) tables.incomplete = true;
                } catch (error) {
                    tables.incomplete = true;
                    console.warn('Mission table unavailable', name, error);
                }
            }));
            return tables;
        }, undefined, tables => tables.incomplete);
    }

    function filteredRows() {
        const search = state.search.trim().toLowerCase();
        const byPart = /^p\s*0*(\d+)$/i.exec(search);
        const rows = state.mode === 'story' ? state.story.ordered : state.rows;
        return rows.filter(row => {
            if (state.mode === 'all' && !state.showInternal && !row.typeDef.visible) return false;
            if (state.type !== 'all' && String(row.type) !== state.type) return false;
            if (state.chapter !== 'all' && String(row.chapter) !== state.chapter) return false;
            if (byPart) return state.story.positions.get(row.id)?.part.page === Number(byPart[1]);
            return !search || window.AKEModuleSearch.matches(row.searchText, search);
        });
    }

    function renderTypeOptions() {
        const rows = state.mode === 'story' ? state.story.ordered : state.rows;
        const types = Array.from(new Set(rows.map(row => row.type))).sort(naturalCompare);
        elements.type.replaceChildren(new Option(t('allTypes'), 'all'), ...types.map(type => {
            const name = typeDefinition(type).name;
            const count = rows.filter(row => row.type === type).length;
            const option = new Option(gamePlainText(name) + ' (' + count + ')', type);
            option.dataset.akeGameText = name + ' (' + count + ')';
            return option;
        }));
        const chapters = [...new Set(rows.map(row => row.chapter))].sort(naturalCompare);
        elements.chapter.replaceChildren(new Option(t('allChapters'), 'all'), ...chapters.map(chapter => new Option(chapterName(chapter), chapter)));
        elements.chapter.value = state.chapter;
        if (!elements.chapter.value) state.chapter = elements.chapter.value = 'all';
        window.AKEUI?.refreshSelect(elements.chapter);
        elements.type.value = state.type;
        window.AKEUI?.refreshSelect(elements.type);
    }

    function createMissionDirectoryItem(row) {
        const importanceLevel = IMPORTANCE_LEVEL[row.importance];
        return window.AKEUI.directoryItem({
            layout: 'entity',
            title: row.name,
            subtitle: row.storyHint,
            plugin: 'v3_mission',
            shortcutId: row.id,
            id: state.showHidden ? row.id : null,
            meta: [
                { label: row.typeDef.name, kind: 'mission-type' },
                { label: t('steps', {count: row.questCount}), kind: 'mission-steps' },
                state.mode === 'all' && importanceLevel
                    ? { label: IMPORTANCE[row.importance], kind: `mission-importance-${importanceLevel}` }
                    : null
            ].filter(Boolean),
            accent: {
                type: 'mission',
                value: importanceLevel ? `importance-${importanceLevel}` : row.typeDef.view
            },
            active: row.id === state.selectedId,
            attributes: {
                'data-mission-id': row.id,
                'data-view': row.typeDef.view,
                'data-importance': row.importance ?? ''
            },
            onSelect: event => {
                if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) selectMission(row.id);
            }
        });
    }

    function renderList() {
        const rows = filteredRows();
        for (const button of root.querySelectorAll('[data-mission-mode]')) {
            button.setAttribute('aria-pressed', String(button.dataset.missionMode === state.mode));
        }
        const inStory = state.mode === 'story';
        elements.hidden.closest('.ake-ui-filter__group').hidden = inStory;
        const parts = new Map();
        const output = document.createDocumentFragment();
        for (const row of rows) {
            const item = createMissionDirectoryItem(row);
            if (!inStory) {
                output.append(item);
                continue;
            }
            const { part, number } = state.story.positions.get(row.id);
            if (!parts.has(part)) {
                const group = document.createElement('details');
                group.className = 'mission-directory-part';
                group.dataset.part = part.page;
                group.open = !!state.search || !state.closedParts.has(part.page);
                const summary = document.createElement('summary');
                summary.innerHTML = `<span class="mission-number">P${String(part.page).padStart(2, '0')}</span><span>${escapeHtml(part.label)}</span>${window.AKEUI.icon('chevron-right').outerHTML}`;
                group.append(summary);
                group.addEventListener('toggle', () => {
                    if (state.search || !elements.list.contains(group)) return;
                    if (group.open) state.closedParts.delete(part.page);
                    else state.closedParts.add(part.page);
                });
                parts.set(part, group);
                output.append(group);
            }
            item.prepend(window.AKEUI.element('span', 'mission-position', String(number).padStart(2, '0')));
            parts.get(part).append(item);
        }
        elements.summary.textContent = inStory ? t('counts', { parts: parts.size, count: rows.length }) : t('total', { count: rows.length });
        elements.list.replaceChildren(output);
        if (!rows.length) elements.list.innerHTML = `<div class="ake-ui-state" data-state="empty" data-density="compact">${t('empty')}</div>`;
        if (!state.selectedId && inStory) replaceDetail(story.overview(rows));
    }

    function replaceDetail(html) {
        voices.stopWithin(elements.detail);
        elements.detail.innerHTML = html;
    }

    function renderOverview(restore = false) {
        ++state.renderToken;
        state.selectedId = null;
        renderList();
        closeDirectoryDrawer(root);
        window.__akeRouter?.updateUrl('v3_mission');
        if (state.mode === 'story') {
            elements.detail.scrollTop = restore ? state.overviewTop : 0;
            return;
        }
        const currentRows = state.rows;
        const stats = state.stats;
        const version = window.akeDataSource?.getState?.()?.selected?.id || 'local';
        const typeCards = Array.from(new Set(currentRows.map(row => row.type))).sort((a, b) => {
            return typeDefinition(b).priority - typeDefinition(a).priority || a - b;
        }).map(type => {
            const definition = typeDefinition(type);
            const rows = currentRows.filter(row => row.type === type);
            const objectives = rows.reduce((sum, row) => sum + row.objectiveCount, 0);
            return `<button class="ake-ui-card is-interactive" data-card-kind="mission-type" type="button" data-overview-type="${type}">
                <b class="ake-ui-card__title">${escapeHtml(definition.name)}</b><strong>${rows.length}</strong><small class="ake-ui-card__subtitle">${objectives} 个目标 · ${definition.visible ? '列表可见' : '内部类型'}</small>
            </button>`;
        }).join('');
        replaceDetail(`<div class="ake-ui-page" data-ake-view="overview">
            <header class="ake-ui-page__header"><div><div class="ake-ui-page__eyebrow">Mission Runtime Database</div><h2>任务总览</h2><p class="ake-ui-page__summary">${t('configOrder')}</p></div><div class="ake-ui-page__status">${escapeHtml(version)}</div></header>
            <div class="ake-ui-card-grid" data-size="compact"><div class="ake-ui-card" data-card-kind="mission-stat"><b>${stats.missionCount}</b><span>任务</span></div><div class="ake-ui-card" data-card-kind="mission-stat"><b>${stats.questCount}</b><span>Quest 步骤</span></div><div class="ake-ui-card" data-card-kind="mission-stat"><b>${stats.objectiveCount}</b><span>任务目标</span></div><div class="ake-ui-card" data-card-kind="mission-stat"><b>${stats.metaCount}</b><span>Meta 配置</span></div></div>
            <section class="ake-ui-section"><header class="ake-ui-section__header"><h2 class="ake-ui-section__title">全部任务数据</h2></header><div class="ake-ui-card-grid" data-size="narrow">${typeCards}</div></section>
            <section class="ake-ui-section"><header class="ake-ui-section__header"><h2 class="ake-ui-section__title">数据范围</h2></header><div class="mission-description">打开任务后加载任务流程、相关剧情与奖励。无法确认触发步骤的剧情单独列出。</div></section>
        </div>`);
        elements.detail.querySelectorAll('[data-overview-type]').forEach(button => button.addEventListener('click', () => {
            state.type = button.dataset.overviewType;
            if (!typeDefinition(state.type).visible) state.showInternal = elements.hidden.checked = true;
            elements.type.value = state.type;
            elements.type.dispatchEvent(new Event('change', { bubbles: true }));
            elements.list.querySelector('[data-mission-id]')?.focus();
        }));
        elements.detail.scrollTop = 0;
    }

    function clearFilters() {
        state.search = elements.search.value = '';
        state.type = elements.type.value = 'all';
        state.chapter = elements.chapter.value = 'all';
        window.AKEUI.refreshSelect(elements.type);
        window.AKEUI.refreshSelect(elements.chapter);
        updateFilterSummary();
    }

    async function selectMission(id) {
        const row = state.rowsById.get(id);
        if (!row || disposed) return;
        if (!state.selectedId) state.overviewTop = elements.detail.scrollTop;
        const pos = state.story.positions.get(id);
        if (!pos && state.mode !== 'all') {
            state.mode = 'all';
            renderTypeOptions();
        }
        if (state.mode === 'all' && !row.typeDef.visible) state.showInternal = elements.hidden.checked = true;
        if (!filteredRows().includes(row)) clearFilters();
        updateFilterSummary();
        if (pos) state.closedParts.delete(pos.part.page);
        const token = ++state.renderToken;
        state.selectedId = id;
        let item = elements.list.querySelector(`[data-mission-id="${CSS.escape(id)}"]`);
        if (!item || !!item.closest('.mission-directory-part') !== (state.mode === 'story')) {
            renderList();
            item = elements.list.querySelector(`[data-mission-id="${CSS.escape(id)}"]`);
        }
        const group = item?.closest('details');
        if (group) group.open = true;
        window.AKEUI.setDirectoryItemActive(elements.list, item);
        requestAnimationFrame(() => {
            if (!disposed && state.selectedId === id) item?.scrollIntoView({ block: 'nearest' });
        });
        elements.detail.scrollTop = 0;
        closeDirectoryDrawer(root);
        window.__akeRouter?.updateUrl('v3_mission', id);
        replaceDetail(`<article class="ake-ui-detail" data-detail-kind="mission">${story.navigation(row)}
            <div class="ake-ui-state" data-state="loading"><p>正在读取任务详情…</p></div></article>`);
        const loading = elements.detail.querySelector('article > [data-state="loading"]');
        const auxiliary = loadTableSet('auxiliary');
        row.metaFailed = false;
        try {
            await Promise.all([loadMission(row), loadMeta(row).catch(error => {
                row.metaFailed = true;
                console.warn(`任务 ${id} 的 Meta 加载失败。`, error);
            })]);
        } catch (error) {
            if (token === state.renderToken) {
                console.warn('Mission load failed', error);
                loading.outerHTML = `<div class="ake-ui-state" data-state="error">
                    <span>${t('failed')}</span>
                    <button type="button" class="ake-ui-button" data-story-select="${escapeHtml(id)}">${t('retry')}</button>
                </div>`;
            }
            return;
        }
        if (!disposed && token === state.renderToken) renderSelectedMission(row, loading, auxiliary);
    }

    function renderHero(row) {
        const mission = row.mission || {};
        const mapId = mission.levelId || '未指定地图';
        const mapCode = state.showHidden ? window.AKEUI.element('code', 'ake-ui-detail-id', mapId) : null;
        if (mapCode) mapCode.title = mapId;
        const header = window.AKEUI.detailHeader({
            id: state.showHidden ? row.id : null,
            title: row.name,
            subtitle: row.description
                ? window.AKEUI.fragment(richText(row.description))
                : t('noDescription'),
            content: window.AKEUI.fragment(`<div class="ake-ui-detail-badges">${window.AKEUI.filterBadge('missionTypeFilter', row.type, { label: row.typeDef.name }).outerHTML}${window.AKEUI.filterBadge('missionChapterFilter', row.chapter, { label: chapterName(row.chapter) }).outerHTML}<span class="ake-ui-badge">${t('importance')} ${IMPORTANCE[row.importance] ?? '未配置'}</span><span class="ake-ui-badge">${t('steps', {count: row.questCount})}</span></div>`),
            after: mapCode
        });
        return header?.outerHTML || '';
    }

    function renderSelectedMission(row, loading, auxiliary = loadTableSet('auxiliary')) {
        const body = `${renderHero(row)}<section id="missionPanel" aria-busy="true"><div class="ake-ui-state" data-state="loading"><p>正在加载任务内容…</p></div></section>`;
        if (loading) loading.outerHTML = body;
        else replaceDetail(`<article class="ake-ui-detail" data-detail-kind="mission">${story.navigation(row)}${body}</article>`);
        renderQuestPanel(row, elements.detail.querySelector('#missionPanel'), ++state.renderToken, auxiliary);
    }

    function renderInfoGrid(row, auxiliary) {
        const mission = row.mission || {};
        const level = auxiliary?.LevelDescTable?.[mission.levelId];
        const character = auxiliary?.CharacterTable?.[mission.charId];
        const extraInfo = auxiliary?.MissionExtraInfoTable?.[row.id];
        const cells = [
            ['类型', row.typeDef.name],
            ['重要度', IMPORTANCE[row.importance] ?? '未配置'], ['章节', chapterName(row.chapter)],
            ['地图', level?.showName?.text || (state.showHidden ? mission.levelId : '未配置')], ['关联角色', character?.name?.text || (state.showHidden ? mission.charId : '无')],
            ['额外说明', extraInfo?.extraInfoDesc?.text || '无']
        ];
        const recommended = conditionPeriods(mission.recommendedCondition, auxiliary);
        const importance = conditionPeriods(mission.importanceOverrideCondition, auxiliary);
        if (recommended) cells.push([timeText('recommended'), recommended]);
        if (importance) cells.push([timeText('importance'), importance]);
        if (state.showHidden) cells.unshift(['任务 ID', row.id]);
        return `<dl class="ake-ui-meta-grid">${cells.map(([label, value]) => {
            const content = label === '关联角色' && mission.charId
                ? window.AKEUI.entryLinkHtml({ plugin: 'v3_character', id: mission.charId, label: value, contentHtml: escapeHtml(value) })
                : escapeHtml(value);
            return `<div class="ake-ui-meta-grid__item"><dt>${label}</dt><dd>${content}</dd></div>`;
        }).join('')}</dl>`;
    }

    function missionPeriod(id, tables) {
        const range = id && cnRange(tables.TimeRangeTable, id);
        return range && (range.open || range.close) ? formatCnRange(range.open, range.close) : '';
    }

    function conditionPeriods(condition, tables) {
        if (!condition) return '';
        const type = shortType(condition.$type);
        if (type === 'SimpleConditionCheckTimeTableInRange') return missionPeriod(condition.timeId, tables);
        if (type === 'CheckInTimeTableTimeRange' && !condition._timeId?.m_variableBind) return missionPeriod(condition._timeId?.constValue, tables);
        return [...new Set((condition.subConditions || []).map(child => conditionPeriods(child, tables)).filter(Boolean))].join(' / ');
    }

    function renderRelatedEvents(row, tables) {
        const entries = [];
        const append = (activityId, label, id) => {
            const period = missionPeriod(id, tables);
            if (!period) return;
            const activity = tables.ActivityTable?.[activityId];
            const name = window.AKEV3.text(activity?.name, timeText('event'));
            const link = window.AKEUI.entryLinkHtml({ plugin: 'v3_activity', id: activityId, label: name, contentHtml: escapeHtml(name) });
            entries.push(`<tr><td>${link}</td><td>${escapeHtml(label)}</td><td>${escapeHtml(period)}</td></tr>`);
        };
        for (const [activityId, activity] of Object.entries(tables.ActivityTable || {})) {
            if (row.mission.questDic?.[activity.introMissionQuestId]) append(activityId, timeText('intro'), activity.timeId);
            if (row.mission.questDic?.[activity.endMissionQuestId]) append(activityId, timeText('ending'), activity.timeId);
            const stages = Object.values(tables.ActivityConditionalMultiStageTable?.[activityId]?.stageList || {}).sort((a, b) => a.sortId - b.sortId);
            for (const stage of stages) {
                const snapshotMission = tables.ActivitySnapshotChallengeTable?.[stage.stageId]?.missionId;
                if (stage.missionId !== row.id && snapshotMission !== row.id) continue;
                const name = window.AKEV3.text(stage.phaseName) || window.AKEV3.text(stage.name);
                const label = timeText('stage', { value: stage.sortId });
                append(activityId, name ? `${label} · ${name}` : label, stage.timeId);
            }
        }
        if (!entries.length) return '';
        const headings = ['event', 'relation', 'eventPeriod'].map(key => `<th>${escapeHtml(timeText(key))}</th>`).join('');
        return `<section class="ake-ui-section"><h3 class="ake-ui-section__title">${escapeHtml(timeText('related'))}</h3><div class="ake-ui-table-wrap"><table class="ake-ui-table"><thead><tr>${headings}</tr></thead><tbody>${entries.join('')}</tbody></table></div></section>`;
    }

    function conditionSummary(objective) {
        const condition = objective?.condition || {};
        const parts = [shortType(condition.$type)];
        const progress = constant(condition._progressToCompare);
        if (progress != null) parts.push(`目标 ${progress}`);
        for (const id of [constant(condition._itemId), constant(condition._dialogId)]) if (id) parts.push(id);
        const tracking = objectiveTrackers(objective).map(item => shortType(item.$type)).filter(Boolean);
        if (tracking.length) parts.push(`追踪：${tracking.join(' / ')}`);
        return parts.join(' · ');
    }

    function rewardHtml(rewardId, auxiliary) {
        const reward = auxiliary?.RewardTable?.[rewardId];
        if (!rewardId) return '';
        if (!reward) return `<div class="mission-reward-list"><div class="mission-reward"><b>${state.showHidden ? escapeHtml(rewardId) : '奖励数据暂不可用'}</b></div></div>`;
        const bundles = [...(reward.itemBundles || []), ...(reward.probItemBundles || [])];
        return `<div class="mission-reward-list">${bundles.map(bundle => {
            const item = auxiliary.ItemTable?.[bundle.id] || {};
            const icon = item.iconId ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${item.iconId}.png` : '';
            const name = item.name?.text || (state.showHidden ? bundle.id : '未命名物品');
            return window.AKEUI.entryLinkHtml({ plugin: 'v3_item', id: bundle.id, label: name, className: 'mission-reward', contentHtml: `${icon ? `<img src="${escapeHtml(icon)}" alt="">` : ''}<div><b>${escapeHtml(name)}</b><br><small>× ${escapeHtml(bundle.count ?? '?')}</small></div>` });
        }).join('') || `<div class="mission-reward"><b>${state.showHidden ? escapeHtml(rewardId) : '未配置奖励物品'}</b></div>`}</div>`;
    }

    function bindStepEnemies(panel, scripts, row, steps, token, auxiliary) {
        // Several steps in this panel can reference the same scene's LevelData directory.
        const sceneFiles = new Map();
        const byQuest = new Map();
        for (const entry of scripts) {
            for (const header of entry.script.actionMap?.dataMap?.headerList || []) {
                if (conditionType(header) !== 'OnQuestStateChanged' || header._filterMode === false) continue;
                const id = constant(header._filtedQuestId);
                if (!id) continue;
                if (!byQuest.has(id)) byQuest.set(id, new Set());
                byQuest.get(id).add(entry);
            }
        }
        panel.querySelectorAll('[data-mission-step]').forEach((details, index) => {
            const related = byQuest.get(steps[index].id);
            if (!related) return;
            const load = async () => {
                if (!details.open || details.dataset.enemyLoaded) return;
                details.dataset.enemyLoaded = 'loading';
                const target = details.querySelector('.mission-quest__body');
                const marker = document.createElement('div');
                marker.className = 'mission-objective__meta';
                marker.textContent = '正在读取敌人配置…';
                target.append(marker);
                try {
                    const enemies = await stepEnemies(row, related, sceneFiles);
                    if (token === state.renderToken && panel.contains(details)) {
                        const html = renderStepEnemies(enemies, auxiliary);
                        if (html) marker.innerHTML = html;
                        else marker.remove();
                    }
                    details.dataset.enemyLoaded = 'done';
                } catch (error) {
                    details.dataset.enemyLoaded = '';
                    if (token === state.renderToken && panel.contains(details)) marker.textContent = '敌人配置暂不可用';
                    console.warn(`任务 ${row.id} 的敌人配置加载失败。`, error);
                }
            };
            details.addEventListener('toggle', load);
            if (details.open) load();
        });
    }

    async function renderQuestPanel(row, panel, token, auxiliaryRequest) {
        const locations = loadMissionLocations(row, state.gameplayTables).catch(error => {
            console.warn('Mission locations unavailable', error);
            return {};
        });
        const dialogue = loadTableSet('dialogue');
        const sceneIds = collectLevelScriptSceneIds(row);
        const sceneRequest = Promise.all([ensureMissionLevelScripts(row, sceneIds), locations, missionOwnedScriptIds(row, sceneIds).catch(error => {
            console.warn('Mission subscene unavailable', row.id, error);
            return null;
        })]).catch(error => ({ error }));
        // Read only the small dialogue proxy when a recorded branch can
        // depend on it. Loading area geometry must not block reading.
        const hasBranches = row.questCount > (row.mission.mainPathQuests?.length || 0);
        const [auxiliary, npcs] = await Promise.all([
            auxiliaryRequest,
            state.mode === 'story' && hasBranches && tracksNpc(row.mission)
                ? loadGameplayTable('NpcProxyExDataTable', state.gameplayTables).catch(() => null) : null
        ]);
        if (token !== state.renderToken || state.selectedId !== row.id) return;
        const flow = missionFlow(row, npcs);
        const steps = flow.ordered;
        const renderItems = ids => ids.map(itemId => {
            const name = auxiliary.ItemTable?.[itemId]?.name?.text || (state.showHidden ? itemId : '未命名物品');
            return window.AKEUI.entryLinkHtml({ plugin: 'v3_item', id: itemId, label: name, contentHtml: escapeHtml(name) });
        }).join('、');
        const view = missionDetails({ row, flow, state, auxiliary, t: flowText, storyText: t, escapeHtml, missionPeriod });
        // KeepAlive temporarily detaches the entire module. Its own panel is still valid.
        const current = () => token === state.renderToken && state.selectedId === row.id && elements.detail.contains(panel);
        panel.innerHTML = `<details class="ake-ui-details mission-facts"><summary>${t('technical')}</summary>
                <div class="ake-ui-details__body">${renderInfoGrid(row, auxiliary)}</div></details>${state.mode === 'all' ? `<p class="mission-order-note">${t('configOrder')}</p>` : ''}
            <div class="mission-voice-tools"></div>${view.acceptance()}${renderRelatedEvents(row, auxiliary)}
            <section class="ake-ui-section"><header class="ake-ui-section__header"><h2 class="ake-ui-section__title">${flowText('steps')}</h2>
                ${steps.length ? `<div class="mission-step-tools"><select class="ake-ui-control ake-ui-control--select" data-step-picker aria-label="${t('target')}">
                    <option value="">${t('target')}</option>${steps.map(step => `<option value="${step.index}">${step.marker} · ${escapeHtml(gamePlainText(view.stepTitle(step)))}</option>`).join('')}
                    </select><button type="button" class="ake-ui-button ake-ui-button--secondary" data-mission-toggle>${flowText('collapseSteps')}</button></div>` : ''}
            </header>
            <div class="mission-objective__meta" role="status" data-mission-dialogue-status>${flowText('dialogueLoading')}</div>
            <div class="mission-quest-list">${steps.map((step, index) => {
                const { quest, objectives } = step;
                const sceneIds = new Set(objectives.flatMap(o => objectiveTrackers(o).map(track => track.sceneId).filter(Boolean)));
                if (quest.overrideLevelId && quest.levelIdOverride) sceneIds.add(quest.levelIdOverride);
                const scenes = [...sceneIds].map(id => auxiliary.LevelDescTable?.[id]?.showName?.text || (state.showHidden ? id : flowText('unknownMap')));
                const periods = [...new Set(objectives.map(o => conditionPeriods(o.condition, auxiliary)).filter(Boolean))];
                const extras = `
                    ${scenes.length ? `<div class="mission-objective__meta">区域：${scenes.map(escapeHtml).join('、')}</div>` : ''}
                    ${quest.needItemIds?.length ? `<div class="mission-objective__meta">需要：${renderItems(quest.needItemIds)}</div>` : ''}
                    ${periods.map(value => `<div class="mission-objective__meta">${escapeHtml(timeText('stepPeriod', { value }))}</div>`).join('')}
                    ${state.showHidden ? `<div class="mission-objective__meta">${escapeHtml(step.id)}${objectives.map(o => `<br>${escapeHtml(conditionSummary(o))}`).join('')}</div>` : ''}
                    ${rewardHtml(quest.rewardId, auxiliary)}`;
                return view.stepHtml(step, true, extras);
            }).join('')}</div></section><div data-mission-other-dialogue></div>${row.mission.rewardId ? `<div class="mission-description"><b>任务完成奖励</b>${rewardHtml(row.mission.rewardId, auxiliary)}</div>` : ''}`;
        const toggle = panel.querySelector('[data-mission-toggle]');
        const details = [...panel.querySelectorAll('[data-mission-step]')];
        const updateToggle = () => {
            if (toggle) toggle.textContent = flowText(details.every(step => step.open) ? 'collapseSteps' : 'expandSteps');
        };
        for (const step of details) step.addEventListener('toggle', updateToggle);
        toggle?.addEventListener('click', () => {
            const open = !details.every(step => step.open);
            for (const step of details) step.open = open;
            updateToggle();
        });
        function jump(index) {
            const target = details[index];
            if (!target) return;
            target.open = true;
            target.querySelector('summary').focus({ preventScroll: true });
            target.scrollIntoView({ block: 'start' });
        }
        const picker = panel.querySelector('[data-step-picker]');
        picker?.addEventListener('change', () => {
            if (picker.value !== '') jump(Number(picker.value));
            picker.value = '';
            window.AKEUI.refreshSelect(picker);
        });
        panel.onclick = event => {
            const button = event.target.closest('[data-mission-jump]');
            if (button && current()) jump(button.dataset.missionJump);
        };
        locations.then(data => {
            if (current()) view.fillLocations(panel, data);
        });
        // Text can be resolved from mission assets and tables before any scene scripts arrive.
        const status = panel.querySelector('[data-mission-dialogue-status]');
        let scene = null;
        let tables = null;
        let data = null;
        function displayDialogue(scripts = scene?.scripts, owned = scene?.owned) {
            if (!current() || !tables) return;
            try {
                const resolved = dialogueData(row, tables, scripts, flow, owned, scene?.levelInfo, scene?.npcs || npcs, scene?.instances);
                renderMissionDialogue(panel, resolved, auxiliary, refreshDialogue);
                data = resolved;
                status.textContent = tables.incomplete ? flowText('dialoguePartial') : '';
            } catch (error) {
                console.warn(`任务 ${row.id} 的剧情事件加载失败。`, error);
                if (!data && scripts?.length) displayDialogue([], new Set());
                status.textContent = flowText('dialoguePartial');
            }
        }
        function refreshDialogue() {
            if (current()) renderMissionDialogue(panel, data, auxiliary, refreshDialogue);
        }
        const initial = dialogue.then(value => {
            if (!current()) return;
            tables = value;
            displayDialogue();
        }).catch(error => {
            if (current()) status.textContent = flowText('dialoguePartial');
            console.warn('Mission dialogue unavailable', error);
        });

        const checks = panel.querySelector('[data-mission-checks]');
        try {
            const result = await sceneRequest;
            if (!current()) return;
            if (result.error) throw result.error;
            const [{ scripts, instances, incomplete }, areaData, owned] = result;
            const ownedScriptIds = new Set(owned || []);
            // A shared focus area alone does not establish ownership.
            const exclusive = instances.filter(instance => instance.exclusive);
            for (const id of instanceScriptIds(exclusive, scripts)) ownedScriptIds.add(id);
            scene = { scripts, instances, owned: ownedScriptIds, levelInfo: areaData.LevelBasicInfoTable, npcs: areaData.NpcProxyExDataTable };
            if (scripts.length || scene.npcs) displayDialogue();
            bindStepEnemies(panel, scripts, row, steps, token, auxiliary);
            const warning = incomplete || !owned ? `<div class="mission-objective__meta">${flowText('missingScripts')}</div>` : '';
            checks.innerHTML = warning + view.scriptChecks(scripts, ownedScriptIds);
            if (checks.querySelector('[data-mission-area]')) {
                const areas = areaData.MissionAreaTable ? areaData : await loadMissionLocations(row, state.gameplayTables, true);
                if (current()) view.fillLocations(panel, areas);
            }
        } catch (error) {
            if (current()) checks.textContent = flowText('missingScripts');
            console.warn('Mission scene details unavailable', row.id, error);
        }
        await initial;
        if (current()) panel.setAttribute('aria-busy', 'false');
    }

    function renderMissionDialogue(panel, data, auxiliary, refresh) {
        const fragments = data.groups.flatMap(dialogueFragments);
        const first = fragments.filter(group => group.cue).sort(comparePlayback)[0];
        const groups = new Map(fragments.map(group => [group.key || group.id, group]));
        // A mission's dialogue reference can also point to a later event.
        // Only move the recording's first fragment into the opening section.
        for (const group of fragments) {
            if (group.acquisition && group.cue && group !== first) group.acquisition = false;
        }
        const intro = fragments.filter(group => group.acquisition && !group.unplaced);
        const shownGroups = new Set(intro.map(group => group.id));
        const sections = [...panel.querySelectorAll('[data-mission-lines]')];
        const lines = sections.map(() => []);
        const other = [];
        const append = (html, index) => (lines[index] || other).push(html);
        const unplaced = [];
        const moved = cuePositions(fragments, sections.length, data.steps);
        const between = new Map();
        const entries = [];
        for (const event of data.events) {
            const group = groups.get(event.id);
            if (group && shownGroups.has(group.id)) continue;
            if (group) shownGroups.add(group.id);
            entries.push({ event, group, index: group ? group.stepOrder : event.stepOrder });
        }
        for (const group of fragments) {
            if (!shownGroups.has(group.key || group.id)) entries.push({ group, index: group.stepOrder });
        }
        for (const entry of entries) {
            const key = entry.group?.key || entry.group?.id;
            if (moved.has(key)) entry.index = moved.get(key);
        }
        if (state.mode === 'all') orderScriptEntries(entries);
        // Keep the original slots of technical events. Within a step, use
        // recording time for the dialogues actually observed in the video.
        const recorded = new Map();
        for (const entry of entries) {
            if (!entry.group?.cue) continue;
            if (!recorded.has(entry.index)) recorded.set(entry.index, []);
            recorded.get(entry.index).push(entry);
        }
        for (const batch of recorded.values()) batch.sort((a, b) => comparePlayback(b.group, a.group));
        for (const entry of entries) {
            const { event, group, index } = entry.group?.cue ? recorded.get(entry.index).pop() : entry;
            const html = event ? renderMissionEvent(event, group, auxiliary) : renderDialogueGroup(group);
            if (group?.unplaced) {
                unplaced.push(html);
                continue;
            }
            if (!moved.has(group?.key || group?.id)) {
                append(html, index);
                continue;
            }
            const hint = data.steps.get(group.cue.readingQuest || group.scriptQuest);
            const label = hint && !hint.unresolved && hint.index === index
                ? (group.cue.readingQuest ? 'related' : 'scriptPosition') : 'unknownStep';
            const placed = group.focusOpening && index === -0.5 ? html
                : `<div class="mission-recorded"><small>${t(label)}</small> ${html}</div>`;
            if (Number.isInteger(index)) append(placed, index);
            else {
                if (!between.has(index)) between.set(index, []);
                between.get(index).push(placed);
            }
        }
        for (const group of groups.values()) {
            if (group.key && group.key !== group.id) continue;
            if (!group.acquisition && !moved.has(group.id) && group.stepIndices.length < 2 && !group.unplaced) continue;
            const label = group.acquisition ? flowText('intro') : flowText('phase.steps', { steps: group.stepMarkers.join(' / ') });
            const preview = group.lines?.find(line => line.id === group.cue?.events[0]?.id)?.text || group.lines?.find(line => line.text)?.text || Object.values(group.nodes || {}).find(node => node.text)?.text;
            const link = `<div><button type="button" class="mission-flow-link" data-dialog-target="${escapeHtml(group.id)}">
                ${escapeHtml(label)}${preview ? ` · ${escapeHtml(gamePlainText(preview).slice(0, 60))}` : ''}</button></div>`;
            for (const index of group.stepIndices) {
                if (group.unplaced || group.acquisition || moved.has(group.id) || index !== group.stepOrder) append(link, index);
            }
        }
        voices.stopWithin(panel);
        const introTarget = panel.querySelector('[data-mission-accept-dialog]');
        const open = introTarget.querySelector('details')?.open ?? true;
        introTarget.innerHTML = intro.length ? `<details class="ake-ui-details" data-mission-intro${open ? ' open' : ''}>
            <summary>${flowText('intro')}</summary><div class="ake-ui-details__body">${intro.map(renderDialogueGroup).join('')}</div></details>` : '';
        panel.querySelectorAll('[data-between-steps]').forEach(node => node.remove());
        const list = panel.querySelector('.mission-quest-list');
        for (const [position, blocks] of between) {
            const wrapper = document.createElement('div');
            wrapper.dataset.betweenSteps = '';
            wrapper.innerHTML = blocks.join('');
            list.insertBefore(wrapper, sections[Math.ceil(position)]?.closest('[data-mission-step]') ?? null);
        }
        sections.forEach((section, i) => { section.innerHTML = lines[i].join(''); });
        if (unplaced.length) other.push(`<details class="mission-unplaced"><summary>${t('unplacedGroups', { count: unplaced.length })}</summary>
            ${unplaced.join('')}</details>`);
        panel.querySelector('[data-mission-other-dialogue]').innerHTML = other.length ? `<section class="ake-ui-section">
            <header class="ake-ui-section__header"><h2 class="ake-ui-section__title">${flowText('dialogueOther')}</h2></header>
            ${other.join('')}</section>` : '';
        bindDialogueActions(panel, data, refresh);
        voices.bind(panel);
    }

    function visitDialogueRefs(value, add) {
        const dialogId = actionDialogId(value);
        const radioId = constant(value?._radioId);
        const communication = constant(value?._remoteCommId);
        if (dialogId && String(dialogId).startsWith('dlg_')) add('dialog', dialogId);
        if (value?.snsDialogId) add('sns', value.snsDialogId);
        if (dialogId && String(dialogId).startsWith('sns_')) add('sns', dialogId);
        if (radioId) add('radio', radioId);
        if (communication) add('remotecomm', communication);
    }

    function collectRuntimeDialogueRefs(mission, scriptEntries = [], events, runs) {
        const refs = dialogueRefs(runs);
        let sequence = 0;
        const add = (kind, id) => {
            if (!id) return;
            const normalized = String(id);
            refs[kind].add(normalized);
            if (!refs.order.has(normalized)) refs.order.set(normalized, sequence++);
        };
        const inspect = value => visitDialogueRefs(value, add);
        Object.values(mission?.questDic || {}).forEach(quest => walk(quest, inspect));
        Object.entries(mission || {}).filter(([key]) => key !== 'questDic').forEach(([, value]) => walk(value, inspect));
        const linked = events || missionScriptEvents({ id: mission.missionId, mission }, scriptEntries);
        for (const event of linked) {
            if (DIALOGUE_KINDS.has(event.kind)) add(event.kind, event.id);
        }
        return refs;
    }

    function dialogueAvatar(value, tables) {
        const raw = String(value || '').trim();
        if (!raw) return '';
        const variant = state.mode === 'story' && state.story.player?.variant;
        const cacheKey = (variant || '') + '/' + raw;
        if (state.avatarCache.has(cacheKey)) return state.avatarCache.get(cacheKey);
        const alias = raw.replace(/^sns_(?:npc|chr)_/, '').replace(/^chr_\d+_/, '');
        if (alias === 'endmin') return playerAvatars[variant || 'F'];
        let iconId = alias === 'fiona' ? 'icon_chr_0102_fiona' : '';
        if (!iconId) {
            const characterId = Object.keys(tables.CharacterTable || {}).find(id => id === raw || id.endsWith(`_${alias}`));
            if (characterId) iconId = `icon_${characterId}`;
        }
        if (!iconId) {
            const directNpc = tables.NpcTable?.[raw] || tables.NpcTable?.[alias];
            const npc = directNpc || Object.values(tables.NpcTable || {}).find(item =>
                item?.npcId === alias || String(item?.dataKey || '').toLowerCase().includes(alias.toLowerCase())
            );
            if (npc?.headIcon && npc.headIcon !== 'icon_default') iconId = npc.headIcon;
        }
        const path = iconId ? avatarRoot + iconId + '.png' : '';
        state.avatarCache.set(cacheKey, path);
        return path;
    }

    // Initial text, the script pass and the timeline share the same table snapshot.
    // Keep display-dependent names and avatars out of the index.
    const dialogueIndexes = new WeakMap();
    function dialogueIndex(tables) {
        if (dialogueIndexes.has(tables)) return dialogueIndexes.get(tables);
        const linesById = new Map();
        const optionsById = new Map();
        const summariesById = new Map();
        const snsByMission = new Map();
        const append = (map, key, value) => {
            if (!map.has(key)) map.set(key, []);
            map.get(key).push(value);
        };
        for (const key of [...Object.keys(tables.DialogTextTable || {}), ...Object.keys(tables.Dialog2DTextTable || {})]) {
            const match = key.match(/^(dlg_.+)_(\d+)$/);
            if (match) append(linesById, match[1], key);
        }
        for (const [id, option] of Object.entries(tables.DialogOptionTable || {})) {
            const match = id.match(/^option_(.+)_(\d+)_(\d+)$/);
            if (match) append(optionsById, match[1], { id, text: option.optionText?.text || '', iconType: option.iconType || '',
                group: Number(match[2]), index: Number(match[3]) });
        }
        for (const [id, summary] of Object.entries(tables.DialogSummaryTable || {})) {
            const match = id.match(/^summary_(.+)_\d+$/);
            if (match) append(summariesById, match[1], { id, text: summary.text || '' });
        }
        for (const [id, dialog] of Object.entries(tables.SNSDialogTable || {})) {
            const owners = new Set(Object.values(dialog.dialogContentData || {}).map(node => node.linkMissionId));
            for (const owner of owners) if (owner) append(snsByMission, owner, id);
        }
        const index = { linesById, optionsById, summariesById, snsByMission };
        dialogueIndexes.set(tables, index);
        return index;
    }

    function standardDialogGroups(missionId, mission, tables, refs = collectRuntimeDialogueRefs(mission)) {
        const { linesById, optionsById, summariesById } = dialogueIndex(tables);
        if (missionId) for (const id of linesById.keys()) {
            if (id.startsWith(`dlg_${missionId}_`)) refs.dialog.add(id);
        }
        return Array.from(refs.dialog).sort(naturalCompare).map(dialogId => {
            const lines = [...(linesById.get(dialogId) || [])].sort(naturalCompare).map(id => {
                const book = tables.Dialog2DTextTable?.[id];
                if (book) return { id, speaker: book.dialog2dTitle?.text || t('panel'), text: book.dialog2dText?.text || '', panel: true };
                const line = tables.DialogTextTable[id];
                return { id, speaker: speakerName(line.actorName?.text) || (state.showHidden && line.actorNameId) || t('narration'),
                    avatar: dialogueAvatar(line.actorNameId, tables), text: line.dialogText?.text || '', hint: line.hint?.text || '', audio: line.audioOverride || '' };
            });
            const options = [...(optionsById.get(dialogId) || [])];
            options.sort((a, b) => a.group - b.group || a.index - b.index);
            const optionGroups = Array.from(new Set(options.map(option => option.group))).map(group => ({
                group, options: options.filter(option => option.group === group)
            }));
            if (!missionId) return { id: dialogId, lines, optionGroups };
            const summaries = [...(summariesById.get(dialogId.replace(/^dlg_/, '')) || [])]
                .sort((a, b) => naturalCompare(a.id, b.id));
            return { kind: 'dialog', id: dialogId, lines, options, optionGroups, summaries };
        });
    }

    function snsSpeaker(value, tables) {
        const raw = String(value || '');
        if (!raw) return t('system');
        if (raw === 'endmin') return t('endmin');
        const id = raw.replace(/^sns_(?:npc|chr)_/, '');
        return tables.SNSChatTable?.[raw]?.name?.text || tables.NpcTable?.[id]?.name?.text || (state.showHidden ? id : flowText('unknownNpc'));
    }

    function snsDialogGroups(missionId, tables, refs) {
        if (missionId) for (const [id, row] of Object.entries(tables.SNSDialogTable || {})) {
            if (row.relatedMissionId === missionId || id.startsWith('sns_' + missionId + '_')) refs.sns.add(id);
        }
        return [...refs.sns].sort(naturalCompare).map(id =>
            snsGroup(id, tables, missionId, { t, speaker: snsSpeaker, avatar: dialogueAvatar }));
    }

    function messageGroups(refs, tables) {
        // Both arrays preserve playback order. The numeric indices can go backwards.
        return ['radio', 'remotecomm'].flatMap(kind => [...refs[kind]].map(id => {
            const remote = kind === 'remotecomm';
            const row = remote ? tables.RemoteCommonTable?.[id] : tables.RadioTable?.[id];
            const items = remote ? row?.remoteCommSingleDataList : row?.radioSingleDataList;
            const lines = (items || []).map(item => ({
                id: remote ? item.singleId : item.id,
                speaker: speakerName(item.actorName?.text) || (state.showHidden && item.actorNameId) || t(kind),
                avatar: dialogueAvatar(remote ? item.middleId : item.actorNameId, tables),
                text: (remote ? item.remoteCommText : item.radioText)?.text || '',
                audio: (remote ? item.voiceId : item.audioOverride) || ''
            }));
            return { kind, id, lines, missing: !row };
        }));
    }

    function questDialogueIds(quest) {
        const ids = new Set();
        walk(quest, value => visitDialogueRefs(value, (_, id) => ids.add(String(id))));
        return ids;
    }

    function missionFlow(row, npcs) {
        const part = state.mode === 'story' ? state.story.positions.get(row.id)?.part : null;
        return questFlow(row.mission, part?.firstQuest?.[row.id], part?.cues, npcDialogueBindings(row.mission, npcs));
    }

    function dialogueData(row, tables, scriptEntries = [], flow = missionFlow(row), ownedScriptIds = new Set(), levelInfo, npcs, instances) {
        const events = [...missionClientEvents(row), ...missionScriptEvents(row, scriptEntries, ownedScriptIds, levelInfo, instances)];
        const position = state.mode === 'story' && state.story.positions.get(row.id);
        const refs = collectRuntimeDialogueRefs(row.mission, scriptEntries, events, position?.runs);
        const npcBindings = npcDialogueBindings(row.mission, npcs);
        for (const id of npcBindings.keys()) refs.dialog.add(id);
        const acquisition = new Set();
        const mode = row.meta?.acceptMode;
        if (mode?.mode === 'NPC' && mode.modeInfo?.dialogId) {
            const id = mode.modeInfo.dialogId;
            acquisition.add(id);
            (id.startsWith('sns_') ? refs.sns : refs.dialog).add(id);
        }
        for (const id of dialogueIndex(tables).snsByMission.get(row.id) || []) {
            refs.sns.add(id);
            acquisition.add(id);
        }

        const scriptFlow = levelScriptDialogFlow(scriptEntries);
        const standard = standardDialogGroups(row.id, row.mission, tables, refs);
        const sns = snsDialogGroups(row.id, tables, refs);
        const stages = new Map();
        const link = (id, questId) => {
            if (!flow.byId.has(questId)) return;
            if (!stages.has(id)) stages.set(id, new Set());
            stages.get(id).add(questId);
        };
        for (const step of flow.ordered) {
            questDialogueIds(step.quest).forEach(id => link(id, step.id));
        }
        // Confirm the script against the objective itself, before combining
        // events with the same dialogue ID from potentially different scenes.
        const radioQuests = position && scriptRadioQuests(flow.ordered, events, stages);
        // Keep every binding even when several branches lead to the same dialogue.
        const grouped = new Map();
        const distinct = [];
        for (const event of events) {
            if (DIALOGUE_KINDS.has(event.kind)) {
                event.bindings.forEach(binding => link(event.id, binding.questId));
                const earlier = grouped.get(event.id);
                if (earlier) {
                    earlier.bindings.push(...event.bindings);
                    if (earlier.sceneId !== event.sceneId) earlier.sceneId = '';
                    continue;
                }
                grouped.set(event.id, event);
            }
            distinct.push(event);
        }
        inheritScriptStages(scriptFlow, stages, acquisition);
        const markers = ids => [...ids].map(id => flow.byId.get(id)).filter(Boolean).sort((a, b) => a.index - b.index);
        const phaseRank = { start: 0, processing: 1, completed: 3, failed: 3 };
        for (const event of distinct) {
            event.questAnchors = [...new Set(event.bindings.map(binding => binding.questId).filter(Boolean))];
            const anchored = markers(event.questAnchors);
            event.stepMarkers = anchored.map(step => step.marker);
            event.stepOrder = anchored[0]?.index ?? null;
            const phases = [...new Set(event.bindings.map(binding => binding.phase).filter(Boolean))];
            event.phase = phases.length === 1 ? phases[0] : '';
            event.timing = phases.map(phase => {
                const ids = new Set(event.bindings.filter(binding => binding.phase === phase).map(binding => binding.questId));
                const labels = markers(ids).map(step => step.marker);
                const label = flowText(`phase.${phase}`);
                if (phase === 'mission') {
                    const states = event.bindings.filter(binding => binding.phase === phase && binding.nextState)
                        .map(binding => flowText(`state.${binding.nextState}`, {}, binding.nextState));
                    return [label, ...new Set(states)].join(' · ');
                }
                return phases.length > 1 && labels.length ? `${labels.join(' / ')} · ${label}` : label;
            }).join(' · ');
        }
        distinct.sort((a, b) => (phaseRank[a.phase] ?? 2) - (phaseRank[b.phase] ?? 2));
        const documents = documentGroups(refs, tables, state.textTable, t);
        const groups = [...standard, ...sns, ...messageGroups(refs, tables), ...documents].map(group => {
            const direct = stages.get(group.id);
            const npc = npcBindings.get(group.id);
            const linked = markers(new Set([...(direct || []), ...(npc || [])]));
            const step = direct?.size ? markers(direct)[0] : linked.length === 1 ? linked[0] : null;
            if (npc?.size) group.npcMarkers = markers(npc).map(item => item.marker);
            if (position) {
                const occurrences = state.story.byGroup.get(group.id) || [];
                const runs = occurrences.filter(run => run.owner === row.id);
                group.missionPage = position.part.page;
                group.recordedWith = [...new Set(occurrences.map(run => run.owner).filter(id => id && id !== row.id))];
                group.runs = runs;
                group.cue = runs[0];
                // Only the first recorded visit can open this instance. Its
                // event already carries the localized Focus Mode timing.
                group.focusOpening = runs.length > 0 && runs[0] === position.runs[0] && grouped.get(group.id)?.phase === 'focus';
                if (!linked.length) group.scriptQuest = radioQuests.get(group.id);
                group.recordingOptionTable = group.kind === 'sns' ? null : tables.DialogOptionTable;
                group.unplaced = !runs.length;
            }
            return { ...group, acquisition: acquisition.has(group.id), stepMarkers: linked.map(item => item.marker),
                stepIndices: linked.map(item => item.index),
                stepNumber: step?.marker ?? null, stepLabel: step?.marker || '', stepOrder: step?.index ?? Infinity };
        }).sort((a, b) => a.stepOrder - b.stepOrder || naturalCompare(a.id, b.id));
        const byId = new Map(groups.map(group => [group.id, group]));
        for (const group of groups) {
            group.transitions = (scriptFlow.get(group.id) || []).map(edge => ({
                ...edge,
                links: edge.targets.map(id => {
                    const target = byId.get(id);
                    const line = target?.lines?.find(line => line.id === target.cue?.events[0]?.id) || target?.lines?.[0];
                    return { id, available: Boolean(target), preview: gamePlainText(line?.text || '').slice(0, 42) };
                })
            }));
        }
        return { groups, events: distinct, steps: flow.byId };
    }

    function updateVoiceLine(row, variant) {
        // A variant may only change how another speaker refers to the player.
        const avatar = row.querySelector('[data-player-avatar]');
        if (avatar && avatar.dataset.playerAvatar !== variant) {
            avatar.dataset.playerAvatar = variant;
            avatar.src = playerAvatars[variant];
        }
        const content = row.querySelector('[data-voice-text]');
        if (!content) return;
        const text = recordingText(content.dataset.voiceText, { ...player, variant });
        content.innerHTML = richText(text);
        const first = row.closest('.mission-timed-line:first-child');
        const caption = first?.closest('.mission-cue')?.querySelector('[data-cue-caption]');
        if (caption) caption.textContent = timelineCaption(gamePlainText(text));
    }

    function renderDialogueLine(line) {
        const variant = line.avatar === playerAvatars.M ? 'M' : line.avatar === playerAvatars.F ? 'F' : '';
        const playerIcon = variant ? ` data-player-avatar="${variant}"` : '';
        const avatar = line.avatar
            ? `<img class="mission-dialog-line__avatar"${playerIcon} src="${escapeHtml(line.avatar)}" alt="" loading="lazy">` : '';
        const extra = line.hint ? `<div class="mission-objective__meta">${richText(line.hint)}</div>` : '';
        const document = line.paragraphs?.length
            ? `<details class="mission-document"><summary>${t('document')}</summary>
                ${line.paragraphs.map(paragraph => `<div>${richText(paragraph)}</div>`).join('')}</details>` : '';
        const technical = state.showHidden ? `<div class="mission-dialog-line__id">${escapeHtml(line.id)}${line.audio
            ? ' · ' + escapeHtml(line.audio) : ''}</div>` : '';
        const audio = String(line.audio || '').trim();
        const voice = audio && audio !== '0' ? ` data-mission-audio="${escapeHtml(audio)}"` : '';
        const source = line.sourceText || line.text;
        const text = line.text ? richText(line.text) : t('emptyLine');
        const content = voice && source?.includes('{M}') && source.includes('{F}')
            ? `<span data-voice-text="${escapeHtml(source)}">${text}</span>` : text;
        return `<div class="mission-dialog-line${avatar ? ' has-avatar' : ''}"${voice}>${avatar}
            <div class="mission-dialog-line__speaker">${escapeHtml(line.speaker)}</div>
            <div class="mission-dialog-line__text">${content}${snsMedia(line, escapeHtml)}${extra}${document}</div>
            ${technical}</div>`;
    }

    function snsChoiceState(groupId) {
        if (!state.dialogueChoices.has(groupId)) state.dialogueChoices.set(groupId, new Map());
        return state.dialogueChoices.get(groupId);
    }

    function snsTimeline(group) {
        const items = [];
        const choices = snsChoiceState(group.id);
        const visited = new Set();
        let contentId = group.start;
        while (contentId !== undefined && contentId !== null && Number(contentId) >= 0) {
            const key = String(contentId);
            const node = group.nodes?.[key];
            if (!node || visited.has(key)) break;
            visited.add(key);
            if (node.text) items.push({ kind: 'line', line: node });
            const options = node.optionIds.map(id => group.optionTable[id]).filter(Boolean);
            if (options.length) {
                const saved = choices.get(key);
                const selected = options.find(option => option.id === saved) || options[0];
                items.push({ kind: 'choice', contentId: key, options, selectedId: selected.id });
                contentId = selected.next;
            } else {
                contentId = node.nextContentId;
            }
        }
        return items;
    }

    function selectSnsOption(group, contentId, optionId) {
        const choices = snsChoiceState(group.id);
        const choiceItems = snsTimeline(group).filter(item => item.kind === 'choice');
        const selectedIndex = choiceItems.findIndex(item => item.contentId === contentId);
        choiceItems.slice(selectedIndex + 1).forEach(item => choices.delete(item.contentId));
        choices.set(contentId, optionId);
    }

    function renderSnsDialogueGroup(group) {
        const timeline = snsTimeline(group);
        const content = timeline.map(item => {
            if (item.kind === 'line') return renderDialogueLine(item.line);
            return `<div class="mission-dialog-choice"><div class="mission-dialog-choice__label">${t('simulate')}</div>
                <div class="mission-dialog-choice__buttons">${item.options.map(option =>
                    `<button class="mission-dialog-choice__button${option.id === item.selectedId ? ' is-selected' : ''}" type="button"
                        data-sns-group="${escapeHtml(group.id)}" data-sns-content="${escapeHtml(item.contentId)}"
                        data-sns-option="${escapeHtml(option.id)}" aria-pressed="${option.id === item.selectedId}">
                        ${richText(option.text || t('missing'))}${snsMedia(option, escapeHtml)}</button>`).join('')}</div></div>`;
        }).join('');
        return `<section class="mission-dialog-group"><h2 class="mission-dialog-group__title"><span class="ake-ui-badge">${t('sns')}</span>
            ${state.showHidden ? `<code>${escapeHtml(group.id)}</code>` : ''}</h2>
            ${content || `<div class="mission-dialog-empty">${t('missing')}</div>`}</section>`;
    }

    function renderDialogueBody(group, runs, timeline = false, optionTable, rows) {
        const { ordered, other } = rows ? { ordered: rows, other: [] } : group.prepared || dialogueSequence(group, runs, optionTable);
        const renderOption = (option, selectedId, focusedId) => {
            const selected = selectedId === option.id;
            const focused = focusedId === option.id;
            const marker = selected ? ' data-recorded-choice' : focused ? ' data-recorded-focus' : '';
            const label = selected ? 'recordedChoice' : focused ? 'recordedFocus' : 'choice';
            return `<div class="mission-dialog-option" data-option-id="${escapeHtml(option.id)}"${marker}>
                <small>${t(label)}</small> ${richText(option.text || t(option.missing ? 'missing' : 'unnamedChoice'))}
                ${snsMedia(option, escapeHtml)}${state.showHidden ? `<code>${escapeHtml(option.id)}</code>` : ''}</div>`;
        };
        const render = ({ line, options, id, page, seconds, selectedId, focusedId, gap }) => {
            const content = options
                ? options.map(option => renderOption(option, selectedId, focusedId)).join('')
                : line ? renderDialogueLine(line) : `<span class="ake-ui-muted">${t(gap ? 'missingSubtitle' : 'missing')}${state.showHidden && id ? ' · ' + escapeHtml(id) : ''}</span>`;
            if (!page) return content;
            const key = id || options?.map(option => option.id).join(' ') || '';
            const part = state.story.parts[page - 1];
            const label = !timeline && (group.missionPage !== page || group.runs.some(run => run.page !== page)) ? `<small>P${page}</small>` : '';
            return `<div class="mission-timed-line" data-recording-page="${page}" data-recording-time="${seconds}" data-recording-id="${escapeHtml(key)}">
                <div class="mission-line-time">${label}${story.videoLink(part, seconds)}</div><div>${content}</div></div>`;
        };
        const rest = !timeline && other.length ? `<details class="mission-unplaced"><summary>${t('unplaced', { count: other.length })}</summary>
            ${other.map(render).join('')}</details>` : '';
        return ordered.map(render).join('') + rest;
    }

    function renderDialogueGroup(group) {
        const npc = group.npcMarkers?.length
            ? `<div class="mission-objective__meta">${t('npcLink')} · ${escapeHtml(group.npcMarkers.join(' / '))}</div>` : '';
        const related = group.stepMarkers?.length > 1 && group.npcMarkers?.length !== group.stepMarkers.length
            ? `<div class="mission-objective__meta">${escapeHtml(flowText('phase.steps', { steps: group.stepMarkers.join(' / ') }))}</div>` : '';
        const content = renderDialogueContent(group) + renderTransitions(group);
        const links = (group.recordedWith || []).map(id => {
            const row = state.rowsById.get(id);
            const part = state.story.positions.get(id)?.part;
            if (!row || !part) return '';
            return `<button type="button" class="mission-flow-link" data-story-select="${escapeHtml(id)}">
                ${t('recordedWith')} P${part.page} · ${escapeHtml(gamePlainText(row.name))}</button>`;
        }).join('');
        return related + npc + links + (group.kind === 'dialog' ? content : `<div id="mission-dialog-${escapeHtml(group.key || group.id)}">${content}</div>`);
    }

    function renderTransitions(group) {
        const links = (group.transitions || []).map(edge => {
            const finish = Number.isInteger(edge.finishId) && edge.finishId >= 0;
            if (!finish && !edge.links.length) return '';
            const label = finish ? flowText('dialogEnd') + ' ' + edge.finishId
                : edge.kind === 'exit' ? t('actionExit') : t('actionLink');
            const source = state.showHidden ? `<code>${escapeHtml(edge.scriptId)}</code>` : '';
            const buttons = edge.links.map(({ id, available, preview }) => {
                const title = state.showHidden ? id : preview || t(available ? 'actionTarget' : 'missing');
                return available ? `<button class="mission-flow-link" type="button" data-dialog-target="${escapeHtml(id)}">${escapeHtml(title)}</button>`
                    : `<span>${escapeHtml(title)}</span>`;
            }).join(' / ');
            return `<div>${source} ${escapeHtml(label)} → ${buttons || t('end')}</div>`;
        }).join('');
        return links ? `<div class="mission-objective__meta mission-transitions">${links}</div>` : '';
    }

    function renderDialogueContent(group) {
        if (group.kind === 'sns' && !group.cue) return renderSnsDialogueGroup(group);
        const lines = renderDialogueBody(group, group.runs, false, group.recordingOptionTable);
        const summaries = (group.summaries || []).map(item => `<div class="mission-description">${richText(item.text)}</div>`).join('');
        const target = group.kind === 'dialog' ? ` id="mission-dialog-${escapeHtml(group.key || group.id)}"` : '';
        const title = t(group.kind === 'dialog' ? 'dialogTitle' : group.kind);
        return `<section class="mission-dialog-group"${target}><h2 class="mission-dialog-group__title">
            <span class="ake-ui-badge">${title}</span>${state.showHidden ? `<code>${escapeHtml(group.id)}</code>` : ''}
            </h2>${summaries}${lines || `<div class="mission-dialog-empty">${t('missing')}</div>`}</section>`;
    }

    function renderMissionEvent(event, group, auxiliary) {
        const scene = auxiliary.LevelDescTable?.[event.sceneId]?.showName?.text || (state.showHidden ? event.sceneId : '');
        const title = event.titleKey ? (state.textTable?.[event.titleKey]?.text || (state.showHidden ? event.titleKey : '')) : '';
        const content = group ? renderDialogueGroup(group)
            : `<div class="mission-dialog-group"><span class="ake-ui-badge">${escapeHtml(flowText(`phase.${event.kind}`))}</span>${title ? ` ${richText(title)}` : ''}${state.showHidden ? ` <code>${escapeHtml(event.id)}</code>` : ''}</div>`;
        const related = !group && event.stepMarkers.length > 1
            ? flowText('phase.steps', { steps: event.stepMarkers.join(' / ') }) : '';
        const timing = [event.timing, related, scene].filter(Boolean).join(' · ');
        return (timing ? `<div class="mission-objective__meta">${escapeHtml(timing)}</div>` : '') + content;
    }

    function renderStepEnemies(enemies, auxiliary) {
        const fixed = new Map();
        enemies.fixed.forEach(enemy => {
            const key = `${enemy.entityDataIdKey}:${enemy.level}`;
            if (!enemy.entityDataIdKey) return;
            if (!fixed.has(key)) fixed.set(key, { id: enemy.entityDataIdKey, level: enemy.level, count: 0 });
            fixed.get(key).count++;
        });
        const waves = new Map();
        enemies.waves.forEach(enemy => {
            const key = `${enemy.configId}:${enemy.wave}:${enemy.id}:${enemy.level}`;
            if (!waves.has(key)) waves.set(key, { ...enemy, count: 0 });
            waves.get(key).count += enemy.count;
        });
        const totals = new Map();
        [...fixed.values(), ...waves.values()].forEach(enemy => {
            const key = `${enemy.id}:${enemy.level}`;
            if (!totals.has(key)) totals.set(key, { id: enemy.id, level: enemy.level, count: 0 });
            totals.get(key).count += enemy.count;
        });
        const entry = enemy => {
            const name = auxiliary.EnemyTemplateDisplayInfoTable?.[enemy.id]?.name?.text || (state.showHidden ? enemy.id : '未命名敌人');
            const link = window.AKEUI.entryLinkHtml({ plugin: 'v3_enemy', id: enemy.id, label: name, contentHtml: escapeHtml(name) });
            return `${link} Lv.${escapeHtml(enemy.level ?? '?')} ×${escapeHtml(enemy.count)}`;
        };
        const parts = [];
        if (totals.size) parts.push(`出现敌人：${[...totals.values()].map(entry).join('、')}`);
        if (fixed.size) parts.push(`场景配置：${[...fixed.values()].map(entry).join('、')}`);
        if (waves.size) parts.push(`刷怪配置：${[...waves.values()].map(enemy => `配置第${escapeHtml(enemy.wave)}波 ${entry(enemy)}`).join('、')}`);
        return parts.join('<br>');
    }

    function bindDialogueActions(panel, data, refresh) {
        panel.querySelectorAll('[data-sns-option]').forEach(button => button.addEventListener('click', () => {
            const group = data.groups.find(item => item.kind === 'sns' && item.id === button.dataset.snsGroup);
            if (!group) return;
            selectSnsOption(group, button.dataset.snsContent, button.dataset.snsOption);
            refresh();
        }));
        panel.querySelectorAll('[data-dialog-target]').forEach(button => button.addEventListener('click', () => {
            const target = document.getElementById(`mission-dialog-${button.dataset.dialogTarget}`);
            if (!target) return;
            for (let parent = target.parentElement; parent && parent !== panel; parent = parent.parentElement) {
                if (parent.tagName === 'DETAILS') parent.open = true;
            }
            target.scrollIntoView({ block: 'start' });
        }));
    }

    async function enrichDialogueSearch() {
        try {
            const tables = await loadTableSet('dialogue');
            if (disposed) return;
            const standardByMission = new Map();
            const currentRows = state.rows;
            const rowById = state.rowsById;
            const idsWithSeparator = currentRows.map(row => row.id).filter(id => id.includes('_')).sort((a, b) => b.length - a.length);
            const missionIdFromPrefixedKey = (key, prefix) => {
                const rest = String(key || '').slice(prefix.length);
                const direct = rest.split('_')[0];
                if (rowById.has(direct)) return direct;
                return idsWithSeparator.find(id => rest.startsWith(`${id}_`)) || '';
            };
            const addTexts = (key, ...content) => {
                const owners = new Set((state.story.byGroup.get(key) || []).map(run => run.owner));
                owners.add(missionIdFromPrefixedKey(key, key.split('_')[0] + '_'));
                for (const owner of owners) {
                    if (!rowById.has(owner)) continue;
                    if (!standardByMission.has(owner)) standardByMission.set(owner, []);
                    for (const raw of content) {
                        if (!raw) continue;
                        standardByMission.get(owner).push(raw);
                        if (raw.includes('{')) standardByMission.get(owner).push(recordingText(raw, player));
                    }
                }
            };
            for (const [id, line] of Object.entries(tables.DialogTextTable || {})) {
                if (id.startsWith('dlg_')) addTexts(id.slice(0, id.lastIndexOf('_')), line.actorName?.text, line.dialogText?.text);
            }
            for (const [id, line] of Object.entries(tables.Dialog2DTextTable || {})) {
                addTexts(id.slice(0, id.lastIndexOf('_')), line.dialog2dTitle?.text, line.dialog2dText?.text);
            }
            for (const [id, radio] of Object.entries(tables.RadioTable || {})) {
                for (const line of radio.radioSingleDataList || []) addTexts(id, line.actorName?.text, line.radioText?.text);
            }
            for (const [id, remote] of Object.entries(tables.RemoteCommonTable || {})) {
                for (const line of remote.remoteCommSingleDataList || []) addTexts(id, line.actorName?.text, line.remoteCommText?.text);
            }
            for (const [id, option] of Object.entries(tables.DialogOptionTable || {})) {
                const group = id.match(/^option_(dlg_.+)_\d+_\d+$/)?.[1];
                if (group) addTexts(group, option.optionText?.text);
            }
            for (const [key, dialog] of Object.entries(tables.SNSDialogTable || {})) {
                const nodes = Object.values(dialog.dialogContentData || {});
                const linked = new Set([dialog.relatedMissionId, ...nodes.map(node => node.linkMissionId)]);
                const texts = nodes.flatMap(node => [
                    snsAttachment(node, tables, t).text || node.content?.text,
                    ...(node.dialogOptionIds || []).map(id => tables.SNSDialogOptionTable?.[id]?.optionDesc?.text)
                ]).filter(Boolean);
                addTexts(key, ...texts);
                for (const id of linked) {
                    if (!rowById.has(id)) continue;
                    if (!standardByMission.has(id)) standardByMission.set(id, []);
                    standardByMission.get(id).push(...texts);
                }
            }
            const runs = state.story.parts.flatMap(part => part.runs);
            for (const group of documentGroups(dialogueRefs(runs), tables, state.textTable, t)) {
                for (const line of group.lines) addTexts(group.id, line.text, ...(line.paragraphs || []));
            }
            state.rows.forEach(row => {
                if (standardByMission.has(row.id)) row.searchText += `\n${standardByMission.get(row.id).filter(Boolean).join('\n').toLowerCase()}`;
            });
            if (!disposed && state.search && !/^p\s*\d+$/i.test(state.search)) renderList();
        } catch (error) {
            console.warn('无法为任务列表建立对话全文索引。', error);
        }
    }

    async function toggleTimeline(button) {
        const part = state.story.parts.find(p => p.page === Number(button.dataset.videoCues));
        const heading = button.closest('.mission-part__heading');
        const existing = heading.parentElement.querySelector('[data-timeline]');
        button.setAttribute('aria-expanded', String(!existing));
        if (existing) {
            voices.stopWithin(existing);
            return existing.remove();
        }
        const target = window.AKEUI.element('div', 'mission-timeline', flowText('dialogueLoading'));
        target.dataset.timeline = '';
        heading.parentElement.append(target);
        try {
            const tables = await loadTableSet('dialogue');
            if (!elements.detail.contains(target) || disposed) return;
            const refs = dialogueRefs(part.runs);
            const groups = [...standardDialogGroups(null, null, tables, refs), ...messageGroups(refs, tables),
                ...snsDialogGroups(null, tables, refs), ...documentGroups(refs, tables, state.textTable, t)];
            target.innerHTML = (tables.incomplete ? `<p role="status">${flowText('dialoguePartial')}</p>` : '') +
                story.timeline(part, groups, renderDialogueBody, tables.DialogOptionTable);
            story.bindTimeline(target);
            voices.bind(target);
        } catch (error) {
            console.warn('Mission timeline unavailable', error);
            target.textContent = t('failed');
        }
    }

    async function followTimeline(page, current) {
        const part = state.story.parts[page - 1];
        if (!part?.runs.length) return;
        const expanded = current.closest('[data-timeline]')?.parentElement.querySelector('[data-video-cues]');
        if (expanded) await toggleTimeline(expanded);
        const findButton = () => elements.detail.querySelector(`[data-video-cues="${page}"]`);
        if (!findButton()) {
            if (state.selectedId && part.rows.length) await selectMission(part.rows[0].id);
            else {
                clearFilters();
                renderOverview();
            }
        }
        const button = findButton();
        if (!button) return;
        if (button.getAttribute('aria-expanded') !== 'true') await toggleTimeline(button);
        if (!button.isConnected) return;
        button.focus({ preventScroll: true });
        button.closest('.mission-part__heading').scrollIntoView({ block: 'start' });
    }

    function installEvents() {
        elements.technical.closest('.ake-ui-filter__group').hidden = !canInspect;
        root.addEventListener('error', event => {
            if (event.target.matches?.('.mission-sns-picture, .mission-sns-emoji, .mission-dialog-line__avatar')) {
                if (event.target.matches('.mission-dialog-line__avatar')) event.target.parentElement?.classList.remove('has-avatar');
                event.target.remove();
            }
        }, true);
        root.addEventListener('click', event => {
            const segment = event.target.closest('a.mission-segment[data-ake-entry-id]');
            if (segment) {
                if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                if (segment.dataset.akeEntryId !== state.selectedId) selectMission(segment.dataset.akeEntryId);
                return;
            }
            const button = event.target.closest('button');
            if (!button) return;
            const { missionMode, videoCues, storyJump, storySelect, storyHome } = button.dataset;
            if (missionMode) {
                state.mode = missionMode;
                clearFilters();
                renderTypeOptions();
                renderOverview();
                elements.list.scrollTop = 0;
            } else if (storyHome !== undefined) renderOverview(true);
            else if (storyJump) {
                const title = elements.detail.querySelector(`[data-story-section="${CSS.escape(storyJump)}"] h3`);
                title?.focus({ preventScroll: true });
                title?.scrollIntoView({ block: 'start' });
            } else if (videoCues) toggleTimeline(button);
            else if (button.dataset.cuePart) followTimeline(Number(button.dataset.cuePart), button);
            else if (storySelect) selectMission(storySelect);
        });
        elements.search.addEventListener('input', () => {
            state.search = elements.search.value;
            renderList();
            elements.list.scrollTop = 0;
            if (!state.selectedId) elements.detail.scrollTop = 0;
        });
        for (const key of ['type', 'chapter']) {
            elements[key].addEventListener('change', () => {
                state[key] = elements[key].value;
                if (key === 'type' && state.mode === 'all' && state.type !== 'all' && !typeDefinition(state.type).visible) {
                    state.showInternal = elements.hidden.checked = true;
                }
                updateFilterSummary();
                renderList();
            });
        }
        elements.hidden.addEventListener('change', () => {
            state.showInternal = elements.hidden.checked;
            updateFilterSummary();
            renderList();
        });
        elements.technical.addEventListener('change', () => {
            state.showHidden = canInspect && window.akeData?.getConfig?.().showHidden === true && elements.technical.checked;
            updateFilterSummary();
            renderList();
            const row = state.rowsById.get(state.selectedId);
            if (row?.mission && elements.detail.querySelector('#missionPanel')) renderSelectedMission(row);
        });
        elements.home.addEventListener('click', () => {
            clearFilters();
            renderOverview();
        });
    }

    async function initialize() {
        try {
            if (!window.AKEV3?.table) throw new Error('AKEV3 数据适配层尚未加载');
            await loadCore();
            if (disposed) return;
            renderTypeOptions();
            installEvents();
            updateFilterSummary();
            const deepId = pendingRouteId;
            pendingRouteId = null;
            if (deepId) {
                const row = state.rowsById.get(deepId);
                if (row) await selectMission(row.id);
                else {
                    window.__akeRouter?.onDeepLinkNotFound?.(deepId, false);
                    renderOverview();
                }
            } else renderOverview();
            enrichDialogueSearch();
        } catch (error) {
            console.error('任务模块初始化失败', error);
            elements.detail.innerHTML = `<div class="ake-ui-state" data-state="error"><div><b>任务模块加载失败</b><br>${escapeHtml(error.message)}</div></div>`;
            elements.summary.textContent = '加载失败';
        }
    }

    window.__akeMission = {
        state, dialogueData, questEntries, collectRuntimeDialogueRefs, levelScriptDialogFlow, snsTimeline, selectSnsOption,
        showOverview() {
            if (!disposed && state.selectedId) renderOverview(true);
        }
    };
    window.__akeRouter?.registerEntrySelector('v3_mission',
        id => state.rowsById?.has(id) ? selectMission(id) : false, initialize());
    return () => {
        disposed = true;
        voices.stopWithin(root);
        ++state.renderToken;
        if (window.__akeMission?.state === state) delete window.__akeMission;
    };
}
