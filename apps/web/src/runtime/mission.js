import { gameTextHtml, gamePlainText } from './game-text.js';
import { closeDirectoryDrawer } from './directory-drawer.js'
import { cnRange, formatCnRange } from './game-time.js';
import { questEntries, questFlow, constant, conditionType, loadMissionLocations } from './mission-flow.js';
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

    const TYPE_DEFS = {
        0: { name: '主线', enumName: 'Main', view: 'main' },
        1: { name: '角色任务', enumName: 'Char', view: 'side' },
        2: { name: '探索任务', enumName: 'Factory', view: 'discovery' },
        4: { name: '隐藏任务', enumName: 'Hide', view: 'other' },
        5: { name: '杂项任务', enumName: 'Misc', view: 'other' },
        7: { name: '世界任务', enumName: 'World', view: 'discovery' },
        8: { name: '战争回响内部任务', enumName: 'WeekRaid', view: 'other' },
        9: { name: '伪主线', enumName: 'FakeMain', view: 'main' },
        10: { name: '支线', enumName: 'Side', view: 'side' },
        11: { name: '活动任务', enumName: 'Activity', view: 'activity' },
        12: { name: '待开放主线', enumName: 'TBCMain', view: 'main' }
    };
    const TYPE_IDS_BY_ENUM = Object.fromEntries(
        Object.entries(TYPE_DEFS).map(([id, definition]) => [definition.enumName, Number(id)])
    );
    const IMPORTANCE = { 1: '高', 2: '中', 3: '低', High: '高', Mid: '中', Low: '低' };
    const IMPORTANCE_LEVEL = { 1: '1', 2: '2', 3: '3', High: '1', Mid: '2', Low: '3' };
    const TABLE_NAMES = {
        auxiliary: ['RewardTable', 'ItemTable', 'LevelDescTable', 'CharacterTable', 'MissionExtraInfoTable', 'EnemyTemplateDisplayInfoTable',
            'TimeRangeTable', 'ActivityTable', 'ActivityConditionalMultiStageTable', 'ActivitySnapshotChallengeTable'],
        dialogue: ['DialogTextTable', 'DialogOptionTable', 'DialogSummaryTable', 'SNSDialogTable', 'SNSDialogOptionTable', 'SNSChatTable', 'NpcTable', 'CharacterTable', 'RadioTable']
    };
    const PLAY_DIALOG_ACTIONS = new Set([
        'StartDialogAction',
        'StartDialogAndTeleportAction',
        'PlayDialogAndHideSceneObjectAction'
    ]);

    const state = {
        manifest: [],
        missionEntries: new Map(),
        metaEntries: new Map(),
        missionCache: new Map(),
        metaCache: new Map(),
        stats: { missionCount: 0, metaCount: 0, questCount: 0, objectiveCount: 0 },
        typeInfo: {},
        textTable: {},
        rows: [],
        selectedId: null,
        search: '',
        type: 'all',
        chapter: 'all',
        showHidden: window.akeData?.getConfig?.().showHidden === true,
        auxiliary: new Map(),
        dialogue: new Map(),
        avatarCache: new Map(),
        dialogueChoices: new Map(),
        levelScriptScenes: new Map(),
        missionOwnedScripts: new Map(),
        levelDataScenes: new Map(),
        spawnerConfigs: new Map(),
        renderToken: 0
    };

    const elements = {
        search: document.getElementById('missionSearchInput'),
        filterPanel: document.getElementById('missionFilterBar'),
        type: document.getElementById('missionTypeFilter'),
        chapter: document.getElementById('missionChapterFilter'),
        hidden: document.getElementById('missionHiddenToggle'),
        summary: document.getElementById('missionListSummary'),
        list: document.getElementById('missionList'),
        detail: document.getElementById('missionDetail'),
        home: document.getElementById('missionHomeButton'),
    };

    function updateFilterSummary() {
        const count = Number(state.type !== 'all') + Number(state.chapter !== 'all') + Number(state.showHidden);
        window.AKEUI?.updateFilterPanel(elements.filterPanel, {
            summary: count ? `筛选 (${count})` : '筛选'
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

    function textByKey(key, table = state.textTable, fallback = '') {
        if (!key) return fallback;
        return table?.[key]?.text || fallback || key;
    }

    function typeDefinition(type) {
        const base = TYPE_DEFS[type] || { name: `类型 ${type}`, enumName: `Type${type}`, view: 'other' };
        const config = state.typeInfo?.[type] || {};
        const viewNames = { 0: 'main', 1: 'discovery', 2: 'side', 3: 'activity', 4: 'other' };
        return {
            ...base,
            view: viewNames[config.missionViewType] || base.view,
            visible: config.isVisible !== undefined ? Boolean(config.isVisible) : type !== 4 && type !== 8,
            priority: Number(config.typePriority ?? 0)
        };
    }

    function missionTypeId(value) {
        const numeric = Number(value);
        if (Number.isFinite(numeric)) return numeric;
        return TYPE_IDS_BY_ENUM[String(value || '')] ?? -1;
    }

    function chapterName(value) {
        if (Number(value) === 1) return '第一章';
        if (Number(value) === 2) return '第二章';
        if (Number(value) === 4) return '独立章节';
        return '未分章';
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
        const name = textByKey(nameKey, state.textTable, nameKey || entry.id);
        const type = missionTypeId(entry.missionType);
        return {
            id: entry.id, entry, mission: null, meta: null, name, description: '', type,
            typeDef: typeDefinition(type),
            chapter: Number(entry.missionChapterBitmask ?? 0),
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
    }

    async function fetchJson(url, { optional404 = false, revalidate = false } = {}) {
        const response = await window.akeFetch(url, { akeMissingOptional404: optional404, akeRevalidate: revalidate });
        if (optional404 && response.status === 404) return null;
        if (!response.ok) throw Object.assign(new Error(`无法加载 ${url} (HTTP ${response.status})`), { status: response.status });
        return response.json();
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
                    const script = await window.akeDataLoader.loadJson(entry.contentFile, { priority: 'dependency' });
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

    async function ensureMissionLevelScripts(row) {
        const groups = await Promise.all(collectLevelScriptSceneIds(row).map(async sceneId => {
            try {
                return await loadLevelScriptScene(sceneId);
            } catch (error) {
                console.warn(`任务 ${row.id} 的 LevelScriptData 场景 ${sceneId} 加载失败。`, error);
                return { scripts: [], incomplete: true };
            }
        }));
        return { scripts: groups.flatMap(group => group.scripts), incomplete: groups.some(group => group.incomplete) };
    }

    async function missionOwnedScriptIds(row) {
        if (!state.missionOwnedScripts.has(row.id)) {
            const request = Promise.all(collectLevelScriptSceneIds(row).map(async sceneId => {
                const scene = encodeURIComponent(sceneId);
                const path = `/public/Json/LevelData/${scene}/${scene}_lv_data_sub_${encodeURIComponent(row.id)}.json`;
                const data = await fetchJson(path, { optional404: true, revalidate: true });
                return Object.keys(data?.levelScriptBriefDataDict || {});
            })).then(groups => new Set(groups.flat())).catch(error => {
                state.missionOwnedScripts.delete(row.id);
                throw error;
            });
            state.missionOwnedScripts.set(row.id, request);
        }
        return state.missionOwnedScripts.get(row.id);
    }

    function loadLevelDataEntry(entry) {
        if (!state.levelDataScenes.has(entry.path)) {
            state.levelDataScenes.set(entry.path, fetchJson(entry.contentFile).catch(error => {
                state.levelDataScenes.delete(entry.path);
                throw error;
            }));
        }
        return state.levelDataScenes.get(entry.path);
    }

    async function levelDataForScript(sceneId, missionId, scriptId) {
        const entries = await window.akeAssetIndex.listJsonFiles(`LevelData/${sceneId}`);
        const group = Number(String(scriptId).slice(2, 6));
        const candidateIds = new Set([
            `${sceneId}_lv_data`, `${sceneId}_lv_data_sub_${missionId}`,
            ...(Number.isFinite(group) ? [`${sceneId}_lv_data_sub_${String(group).padStart(2, '0')}`] : [])
        ]);
        const matches = data => Boolean(data.levelScriptBriefDataDict?.[scriptId]) ||
            (data.spawners || []).some(spawner => String(spawner.belongLevelScriptId) === scriptId);
        const preferred = entries.filter(entry => candidateIds.has(entry.id));
        const loaded = await Promise.all(preferred.map(loadLevelDataEntry));
        const found = loaded.filter(matches);
        if (found.length) return found;
        for (const entry of entries.filter(item => !candidateIds.has(item.id))) {
            const data = await loadLevelDataEntry(entry);
            if (matches(data)) return [data];
        }
        return [];
    }

    async function loadSpawnerConfig(sceneId, configId) {
        const key = `${sceneId}/${configId}`;
        if (!state.spawnerConfigs.has(key)) {
            const path = `/public/Json/SpawnerConfig/${encodeURIComponent(sceneId)}/${encodeURIComponent(configId)}.json`;
            const request = fetchJson(path, { revalidate: true }).catch(error => {
                state.spawnerConfigs.delete(key);
                if (error.status === 404) return null;
                throw error;
            });
            state.spawnerConfigs.set(key, request);
        }
        return state.spawnerConfigs.get(key);
    }

    async function stepEnemies(row, scripts) {
        const fixed = new Map();
        const waves = [];
        for (const entry of scripts) {
            const levelFiles = await levelDataForScript(entry.sceneId, row.id, entry.scriptId);
            for (const level of levelFiles) {
                const worldIds = new Set((level.levelScriptBriefDataDict?.[entry.scriptId]?.refWorldEntityIdList || []).map(String));
                (level.enemies || []).filter(enemy => worldIds.has(String(enemy.levelLogicId))).forEach(enemy =>
                    fixed.set(String(enemy.levelLogicId), enemy)
                );
                for (const spawner of (level.spawners || []).filter(item => String(item.belongLevelScriptId) === entry.scriptId)) {
                    const config = await loadSpawnerConfig(entry.sceneId, spawner.configId);
                    const library = new Map((config?.enemyLibrary || []).map(enemy => [enemy.key, enemy]));
                    Object.values(config?.waveMap || {}).forEach(wave => Object.values(wave.groupMap || {}).forEach(group =>
                        Object.values(group.actionMap || {}).forEach(action => {
                            const enemy = library.get(action.libraryKey);
                            if (enemy?.enemyId && Number(action.spawnCount) > 0) waves.push({
                                wave: wave.waveId, id: enemy.enemyId, level: enemy.enemyLevel,
                                count: Number(action.spawnCount), configId: spawner.configId
                            });
                        })
                    ));
                }
            }
            Object.entries(entry.script?.enemies || {}).forEach(([slot, enemy]) =>
                fixed.set(`${entry.scriptId}:${slot}`, enemy)
            );
        }
        return { fixed: [...fixed.values()], waves };
    }

    function actionNodes(script) {
        const dataMap = script?.actionMap?.dataMap || {};
        return [...(dataMap.headerList || []), ...(dataMap.actionList || []), ...(dataMap.getterList || [])];
    }

    function actionNextIds(action, nodeMap) {
        const ids = [];
        const add = value => {
            if (value == null || value === '') return;
            const id = Number(value);
            if (Number.isFinite(id) && nodeMap.has(id) && !ids.includes(id)) ids.push(id);
        };
        const addList = value => (Array.isArray(value) ? value : []).forEach(add);
        add(action?._nextID);
        if (action?.m_nextID) add(action.m_nextID);
        addList(action?._idList);
        addList(action?._caseIDList);
        addList(action?.m_extraThreadIDList);
        add(action?._defaultID);
        add(action?._onTrueID);
        add(action?._onFalseID);
        add(action?._successID);
        add(action?._failedID);
        return ids;
    }

    function actionDialogId(action) {
        const field = action?._dialogId ?? action?.dialogId;
        const id = typeof field === 'string' ? field : constant(field);
        return typeof id === 'string' ? id : '';
    }

    function actionType(action) {
        return conditionType(action);
    }

    function downstreamDialogs(startId, nodeMap) {
        const targets = new Set();
        const queue = [Number(startId)];
        const visited = new Set();
        while (queue.length) {
            const id = queue.shift();
            if (!Number.isFinite(id) || visited.has(id)) continue;
            visited.add(id);
            const action = nodeMap.get(id);
            if (!action) continue;
            const type = actionType(action);
            const dialogId = actionDialogId(action);
            if (PLAY_DIALOG_ACTIONS.has(type) && dialogId) {
                targets.add(String(dialogId));
                continue;
            }
            actionNextIds(action, nodeMap).forEach(nextId => queue.push(nextId));
        }
        return Array.from(targets);
    }

    function levelScriptDialogFlow(scriptEntries) {
        const flow = new Map();
        scriptEntries.forEach(entry => {
            const nodes = actionNodes(entry.script);
            const nodeMap = new Map((entry.script.actionMap?.dataMap?.actionList || []).map(action => [Number(action._ID), action]));
            nodes.filter(action => actionType(action) === 'OnDialogExit').forEach(action => {
                const dialogId = constant(action._filteredDialogId);
                if (!dialogId) return;
                const finishId = Number(constant(action._filteredFinishId));
                const targets = downstreamDialogs(action?._nextID, nodeMap);
                const transition = {
                    finishId: Number.isFinite(finishId) ? finishId : -1,
                    targets,
                    sceneId: entry.sceneId,
                    scriptId: entry.scriptId
                };
                if (!flow.has(dialogId)) flow.set(dialogId, []);
                const transitions = flow.get(dialogId);
                const key = `${transition.finishId}|${targets.join(',')}`;
                if (!transitions.some(item => `${item.finishId}|${item.targets.join(',')}` === key)) transitions.push(transition);
            });
        });
        return flow;
    }

    function eventFromAction(action) {
        const type = actionType(action);
        let kind, id, titleKey;
        if (PLAY_DIALOG_ACTIONS.has(type)) {
            id = actionDialogId(action);
            kind = id.startsWith('sns_') ? 'sns' : 'dialog';
        } else if (type.startsWith('PlayRadio')) {
            id = constant(action._radioId);
            kind = 'radio';
        } else if (['PlayCutsceneAction', 'PlayFmvAction'].includes(type)) {
            id = constant(action._cutsceneId) || constant(action._moviePath) || action._ID;
            kind = 'cutscene';
        } else if (['ShowLimitedGuide', 'ManuallyStartGuideGroup', 'ManuallyAcceptClientGuideGroup'].includes(type)) {
            titleKey = constant(action._textId);
            id = constant(action._mediaGuideGroupId) || constant(action._guideGroupId) || constant(action._groupId) || titleKey || action._ID;
            kind = 'guide';
        } else if (['ShowChapterCompletedPanel', 'ShowChapterPanelWaitForFinish'].includes(type)) {
            id = constant(action._chapterId) ?? action._ID;
            kind = 'chapter';
        }
        return kind && id != null && id !== '' ? { kind, id: String(id), titleKey, actionId: action._ID } : null;
    }

    function visitActions(first, nodeMap, visit) {
        const visited = new Set();
        const queue = [...first];
        for (const id of queue) {
            if (visited.has(id) || !nodeMap.has(id)) continue;
            visited.add(id);
            const action = nodeMap.get(id);
            visit(action);
            queue.push(...actionNextIds(action, nodeMap));
        }
    }

    function missionScriptEvents(row, scriptEntries, ownedScriptIds = new Set()) {
        const events = [];
        for (const { script, sceneId, scriptId } of scriptEntries) {
            const graph = script.actionMap?.dataMap;
            if (!graph?.actionList?.length) continue;
            const actions = new Map(graph.actionList.map(action => [Number(action._ID), action]));
            const triggers = new Map();
            for (const header of graph.headerList || []) {
                const type = actionType(header);
                const questId = constant(header._filtedQuestId);
                const questMatch = type === 'OnQuestStateChanged' && row.mission.questDic?.[questId];
                const missionMatch = type === 'OnMissionStateChanged' && constant(header._filtedMissionId) === row.id;
                if (header._filterMode === false || (!questMatch && !missionMatch)) continue;
                const nextState = constant(header._filtedNewState);
                const phase = missionMatch ? 'mission' : ({
                    Processing: 'processing', Completed: 'completed', Failed: 'failed'
                })[nextState] || 'changed';
                visitActions(actionNextIds(header, actions), actions, action => {
                    if (!triggers.has(action)) triggers.set(action, []);
                    triggers.get(action).push({ questId: questMatch ? questId : null, phase, nextState });
                });
            }
            for (const action of actions.values()) {
                const event = eventFromAction(action);
                if (!event) continue;
                const bindings = triggers.get(action) || [];
                const inMission = ['dialog', 'sns', 'radio'].includes(event.kind) &&
                    event.id.startsWith(`${event.kind === 'dialog' ? 'dlg' : event.kind}_${row.id}_`);
                if (!bindings.length && !inMission && !ownedScriptIds.has(scriptId)) continue;
                events.push({ ...event, sceneId, scriptId, bindings });
            }
        }
        return events;
    }

    function missionClientEvents(row) {
        const mission = row.mission || {};
        const actions = new Map((mission.actionMapRaw?.dataMap?.actionList || []).map(action => [Number(action._ID), action]));
        const events = new Map();
        (mission.clientActionMapKey || []).forEach((binding, index) => {
            if (!mission.questDic?.[binding.questId]) return;
            const phase = ({ OnStartClientAction: 'start', OnSucceedClientAction: 'completed', OnFailClientAction: 'failed' })[binding.action];
            const first = mission.clientActionMapValue?.[index];
            if (first == null) return;
            visitActions([Number(first)], actions, action => {
                const event = eventFromAction(action);
                if (!event) return;
                if (!events.has(action)) events.set(action, { ...event, sceneId: mission.levelId, scriptId: '', bindings: [] });
                events.get(action).bindings.push({ questId: binding.questId, phase });
            });
        });
        return [...events.values()];
    }

    async function loadCore() {
        const [manifest, typeInfo, textTable] = await Promise.all([
            window.akeAssetIndex.listJsonFiles('MissionRuntimeAsset'),
            window.AKEV3.table('MissionTypeInfoTable'),
            window.AKEV3.table('TextTable')
        ]);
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
        if (!state.missionCache.has(row.id)) {
            state.missionCache.set(row.id, fetchJson(row.entry.contentFile).catch(error => {
                state.missionCache.delete(row.id);
                throw error;
            }));
        }
        row.mission = await state.missionCache.get(row.id);
        const descriptionKey = row.mission?.missionDescription?.key;
        row.description = textByKey(descriptionKey, state.textTable, descriptionKey || '');
        return row.mission;
    }

    async function loadMeta(row) {
        if (row.meta || !state.metaEntries.has(row.id)) return row.meta;
        if (!state.metaCache.has(row.id)) {
            state.metaCache.set(row.id, fetchJson(state.metaEntries.get(row.id).contentFile).catch(error => {
                state.metaCache.delete(row.id);
                throw error;
            }));
        }
        row.meta = await state.metaCache.get(row.id);
        return row.meta;
    }

    function versionKey(version) {
        return version?.id || 'current';
    }

    async function loadTableSet(names, version, cache, optional = false) {
        const key = versionKey(version);
        if (!cache.has(key)) {
            cache.set(key, Promise.all(names.map(name => window.AKEV3.table(name, version).catch(error => {
                if (!optional) throw error;
                console.warn(`可选 TableCfg ${name} 加载失败，按空表处理。`, error);
                return {};
            }))).then(values =>
                Object.fromEntries(names.map((name, index) => [name, values[index]]))
            ).catch(error => {
                cache.delete(key);
                throw error;
            }));
        }
        return cache.get(key);
    }

    function ensureAuxiliary(version) {
        return loadTableSet(TABLE_NAMES.auxiliary, version, state.auxiliary, true);
    }

    function ensureDialogue(version) {
        return sharedLoad(state.dialogue, versionKey(version), async () => {
            const tables = {};
            await Promise.all(TABLE_NAMES.dialogue.map(async name => {
                try {
                    const table = await window.AKEV3.table(name, version, { strict: true });
                    tables[name] = table;
                    if (table.__akeIncompleteText) tables.incomplete = true;
                } catch (error) {
                    tables.incomplete = true;
                    console.warn('Mission dialogue table unavailable', name, error);
                }
            }));
            return tables;
        }, undefined, tables => tables.incomplete);
    }

    function filteredRows() {
        const search = state.search.trim().toLowerCase();
        return state.rows.filter(row => {
            if (!state.showHidden && !row.typeDef.visible) return false;
            if (state.type !== 'all' && String(row.type) !== state.type) return false;
            if (state.chapter !== 'all' && String(row.chapter) !== state.chapter) return false;
            return !search || window.AKEModuleSearch.matches(row.searchText, search);
        });
    }

    function renderTypeOptions() {
        const types = Array.from(new Set(state.rows.map(row => row.type))).sort((a, b) => a - b);
        elements.type.replaceChildren(new Option('全部类型', 'all'), ...types.map(type => {
            const name = typeDefinition(type).name;
            const count = state.rows.filter(row => row.type === type).length;
            const option = new Option(gamePlainText(name) + ' (' + count + ')', type);
            option.dataset.akeGameText = name + ' (' + count + ')';
            return option;
        }));
        const chapters = [...new Set(state.rows.map(row => row.chapter))].sort((a, b) => a - b);
        elements.chapter.replaceChildren(new Option('全部章节', 'all'), ...chapters.map(chapter => new Option(chapterName(chapter), chapter)));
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
            plugin: 'v3_mission',
            shortcutId: row.id,
            id: row.id,
            meta: [
                { label: row.typeDef.name, kind: 'mission-type' },
                { label: `${row.questCount} 步`, kind: 'mission-steps' },
                importanceLevel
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
            onSelect: () => selectMission(row.id)
        });
    }

    function renderList() {
        const rows = filteredRows();
        elements.summary.textContent = `${rows.length} / ${state.rows.length} 个任务`;
        if (!rows.length) {
            elements.list.innerHTML = '<div class="ake-ui-state" data-state="empty" data-density="compact">没有符合条件的任务</div>';
            return;
        }
        elements.list.replaceChildren(...rows.map(createMissionDirectoryItem));
    }

    function renderOverview() {
        state.selectedId = null;
        renderList();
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
        elements.detail.innerHTML = `<div class="ake-ui-page" data-ake-view="overview">
            <header class="ake-ui-page__header"><div><div class="ake-ui-page__eyebrow">Mission Runtime Database</div><h2>任务总览</h2><p class="ake-ui-page__summary">汇总任务定义、目标、奖励与相关剧情。</p></div><div class="ake-ui-page__status">${escapeHtml(version)}</div></header>
            <div class="ake-ui-card-grid" data-size="compact"><div class="ake-ui-card" data-card-kind="mission-stat"><b>${stats.missionCount}</b><span>任务</span></div><div class="ake-ui-card" data-card-kind="mission-stat"><b>${stats.questCount}</b><span>Quest 步骤</span></div><div class="ake-ui-card" data-card-kind="mission-stat"><b>${stats.objectiveCount}</b><span>任务目标</span></div><div class="ake-ui-card" data-card-kind="mission-stat"><b>${stats.metaCount}</b><span>Meta 配置</span></div></div>
            <section class="ake-ui-section"><header class="ake-ui-section__header"><h2 class="ake-ui-section__title">全部任务数据</h2></header><div class="ake-ui-card-grid" data-size="narrow">${typeCards}</div></section>
            <section class="ake-ui-section"><header class="ake-ui-section__header"><h2 class="ake-ui-section__title">数据范围</h2></header><div class="mission-description">打开任务后加载任务流程、相关剧情与奖励。无法确认触发步骤的剧情单独列出。</div></section>
        </div>`;
        elements.detail.querySelectorAll('[data-overview-type]').forEach(button => button.addEventListener('click', () => {
            state.type = button.dataset.overviewType;
            elements.type.value = state.type;
            elements.type.dispatchEvent(new Event('change', { bubbles: true }));
            elements.list.querySelector('[data-mission-id]')?.focus();
        }));
        window.__akeRouter?.updateUrl('v3_mission');
    }

    async function selectMission(id) {
        const row = state.rows.find(item => item.id === id);
        if (!row) return;
        state.selectedId = id;
        renderList();
        requestAnimationFrame(() => elements.list.querySelector(`[data-mission-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' }));
        closeDirectoryDrawer(root);
        window.__akeRouter?.updateUrl('v3_mission', id);
        elements.detail.innerHTML = '<div class="ake-ui-state" data-state="loading"><p>正在读取任务详情…</p></div>';
        try {
            await loadMission(row);
        } catch (error) {
            if (state.selectedId === id) elements.detail.innerHTML = `<div class="ake-ui-state" data-state="error">任务数据加载失败：${escapeHtml(error.message)}</div>`;
            return;
        }
        row.metaFailed = false;
        await loadMeta(row).catch(error => {
            row.metaFailed = true;
            console.warn(`任务 ${id} 的 Meta 加载失败。`, error);
        });
        if (state.selectedId === id) renderSelectedMission(row);
    }

    function renderHero(row) {
        const mission = row.mission || {};
        const mapId = mission.levelId || '未指定地图';
        const mapCode = state.showHidden ? window.AKEUI.element('code', 'ake-ui-detail-id', mapId) : null;
        if (mapCode) mapCode.title = mapId;
        const header = window.AKEUI.detailHeader({
            eyebrow: row.typeDef.name,
            title: row.name,
            subtitle: row.description
                ? window.AKEUI.fragment(richText(row.description))
                : '该任务没有可用描述。',
            content: window.AKEUI.fragment(`<div class="ake-ui-detail-badges">${window.AKEUI.filterBadge('missionTypeFilter', row.type, { label: row.typeDef.name }).outerHTML}${window.AKEUI.filterBadge('missionChapterFilter', row.chapter, { label: chapterName(row.chapter) }).outerHTML}<span class="ake-ui-badge">重要度 ${IMPORTANCE[row.importance] ?? '未配置'}</span><span class="ake-ui-badge">${row.questCount} Quest</span></div>`),
            after: mapCode
        });
        return header?.outerHTML || '';
    }

    function renderSelectedMission(row) {
        elements.detail.innerHTML = `<article class="ake-ui-detail" data-detail-kind="mission">${renderHero(row)}<section id="missionPanel"><div class="ake-ui-state" data-state="loading"><p>正在加载任务内容…</p></div></section></article>`;
        renderActivePanel(row);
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
        const tracking = (objective.trackingInfoList || []).map(item => shortType(item.$type)).filter(Boolean);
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
        const byQuest = new Map();
        for (const entry of scripts) {
            for (const header of entry.script.actionMap?.dataMap?.headerList || []) {
                if (actionType(header) !== 'OnQuestStateChanged' || header._filterMode === false) continue;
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
                    const enemies = await stepEnemies(row, related);
                    if (token === state.renderToken && details.isConnected) {
                        const html = renderStepEnemies(enemies, auxiliary);
                        if (html) marker.innerHTML = html;
                        else marker.remove();
                    }
                    details.dataset.enemyLoaded = 'done';
                } catch (error) {
                    details.dataset.enemyLoaded = '';
                    if (details.isConnected) marker.textContent = '敌人配置暂不可用';
                    console.warn(`任务 ${row.id} 的敌人配置加载失败。`, error);
                }
            };
            details.addEventListener('toggle', load);
            if (details.open) load();
        });
    }

    async function renderQuestPanel(row, panel, token) {
        const auxiliary = await ensureAuxiliary().catch(() => ({}));
        if (token !== state.renderToken || state.selectedId !== row.id) return;
        const flow = questFlow(row.mission);
        const steps = flow.ordered;
        const renderItems = ids => ids.map(itemId => {
            const name = auxiliary.ItemTable?.[itemId]?.name?.text || (state.showHidden ? itemId : '未命名物品');
            return window.AKEUI.entryLinkHtml({ plugin: 'v3_item', id: itemId, label: name, contentHtml: escapeHtml(name) });
        }).join('、');
        const view = missionDetails({ row, flow, state, auxiliary, t: flowText, escapeHtml, missionPeriod });
        const current = () => token === state.renderToken && state.selectedId === row.id && panel.isConnected;
        panel.innerHTML = `${renderInfoGrid(row, auxiliary)}${view.acceptance()}${renderRelatedEvents(row, auxiliary)}
            <section class="ake-ui-section"><header class="ake-ui-section__header"><h2 class="ake-ui-section__title">${flowText('steps')}</h2>
                ${steps.length ? `<button type="button" class="ake-ui-button ake-ui-button--secondary" data-mission-toggle>${flowText('collapseSteps')}</button>` : ''}
            </header>
            <div class="mission-objective__meta" role="status" data-mission-dialogue-status>${flowText('dialogueLoading')}</div>
            <div class="mission-quest-list">${steps.map((step, index) => {
                const { quest, objectives } = step;
                const sceneIds = new Set(objectives.flatMap(o => (o.trackingInfoList || []).map(track => track.sceneId).filter(Boolean)));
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
        panel.onclick = event => {
            const button = event.target.closest('[data-mission-jump]');
            if (!button || !current()) return;
            const target = panel.querySelector(`[data-mission-step="${button.dataset.missionJump}"]`);
            if (!target) return;
            target.open = true;
            target.querySelector('summary').focus({ preventScroll: true });
            target.scrollIntoView({ block: 'nearest' });
        };
        const locations = loadMissionLocations(row).catch(error => {
            console.warn('Mission locations unavailable', error);
            return {};
        });
        locations.then(data => {
            if (current()) view.fillLocations(panel, data);
        });
        // Text can be resolved from mission assets and tables before any scene scripts arrive.
        const status = panel.querySelector('[data-mission-dialogue-status]');
        const dialogue = ensureDialogue();
        let scene = null;
        let tables = null;
        let data = null;
        function displayDialogue(scripts = scene?.scripts, owned = scene?.owned) {
            if (!current() || !tables) return;
            try {
                const resolved = dialogueData(row, tables, scripts, flow, owned);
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
        dialogue.then(value => {
            if (!current()) return;
            tables = value;
            displayDialogue();
        }).catch(error => {
            if (current()) status.textContent = flowText('dialoguePartial');
            console.warn('Mission dialogue unavailable', error);
        });

        const checks = panel.querySelector('[data-mission-checks]');
        try {
            const [{ scripts, incomplete }, owned] = await Promise.all([ensureMissionLevelScripts(row), missionOwnedScriptIds(row).catch(error => {
                console.warn('Mission subscene unavailable', row.id, error);
                return null;
            })]);
            if (!current()) return;
            const ownedScriptIds = owned || new Set();
            scene = { scripts, owned: ownedScriptIds };
            if (scripts.length) displayDialogue();
            bindStepEnemies(panel, scripts, row, steps, token, auxiliary);
            const warning = incomplete || !owned ? `<div class="mission-objective__meta">${flowText('missingScripts')}</div>` : '';
            checks.innerHTML = warning + view.scriptChecks(scripts, ownedScriptIds);
            if (checks.querySelector('[data-mission-area]')) {
                const data = await locations;
                if (!current()) return;
                const areas = data.MissionAreaTable ? data : await loadMissionLocations(row, true);
                if (current()) view.fillLocations(panel, areas);
            }
        } catch (error) {
            if (current()) checks.textContent = flowText('missingScripts');
            console.warn('Mission scene details unavailable', row.id, error);
        }
    }

    function renderMissionDialogue(panel, data, auxiliary, refresh) {
        const groups = new Map(data.groups.map(group => [group.id, group]));
        const intro = data.groups.filter(group => group.acquisition);
        const shownGroups = new Set(intro.map(group => group.id));
        const sections = [...panel.querySelectorAll('[data-mission-lines]')];
        const lines = sections.map(() => []);
        const other = [];
        const append = (html, index) => (lines[index] || other).push(html);
        for (const event of data.events) {
            const group = groups.get(event.id);
            if (group) {
                if (shownGroups.has(group.id)) continue;
                shownGroups.add(group.id);
            }
            append(renderMissionEvent(event, groups, auxiliary), group ? group.stepOrder : event.stepOrder);
        }
        for (const group of data.groups) {
            if (!shownGroups.has(group.id)) append(renderDialogueGroup(group), group.stepOrder);
            if (!group.acquisition && group.stepIndices.length < 2) continue;
            const label = group.acquisition ? flowText('intro') : flowText('phase.steps', { steps: group.stepMarkers.join(' / ') });
            const preview = group.lines?.find(line => line.text)?.text || Object.values(group.nodes || {}).find(node => node.text)?.text;
            const link = `<div><button type="button" class="mission-flow-link" data-dialog-target="${escapeHtml(group.id)}">
                ${escapeHtml(label)}${preview ? ` · ${escapeHtml(gamePlainText(preview).slice(0, 60))}` : ''}</button></div>`;
            for (const index of group.stepIndices) append(link, index);
        }
        const introTarget = panel.querySelector('[data-mission-accept-dialog]');
        const open = introTarget.querySelector('details')?.open ?? true;
        introTarget.innerHTML = intro.length ? `<details class="ake-ui-details" data-mission-intro${open ? ' open' : ''}>
            <summary>${flowText('intro')}</summary><div class="ake-ui-details__body">${intro.map(renderDialogueGroup).join('')}</div></details>` : '';
        sections.forEach((section, i) => { section.innerHTML = lines[i].join(''); });
        panel.querySelector('[data-mission-other-dialogue]').innerHTML = other.length ? `<section class="ake-ui-section">
            <header class="ake-ui-section__header"><h2 class="ake-ui-section__title">${flowText('dialogueOther')}</h2></header>
            ${other.join('')}</section>` : '';
        bindDialogueActions(panel, data, refresh);
    }

    function visitDialogueRefs(value, add) {
        const dialogId = actionDialogId(value);
        const radioId = constant(value?._radioId);
        if (dialogId && String(dialogId).startsWith('dlg_')) add('dialog', dialogId);
        if (value?.snsDialogId) add('sns', value.snsDialogId);
        if (dialogId && String(dialogId).startsWith('sns_')) add('sns', dialogId);
        if (radioId) add('radio', radioId);
    }

    function collectRuntimeDialogueRefs(mission, scriptEntries = [], events) {
        const refs = { dialog: new Set(), sns: new Set(), radio: new Set(), order: new Map() };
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
            if (['dialog', 'sns', 'radio'].includes(event.kind)) add(event.kind, event.id);
        }
        return refs;
    }

    function dialogueAvatar(value, tables) {
        const raw = String(value || '').trim();
        if (!raw) return '';
        if (state.avatarCache.has(raw)) return state.avatarCache.get(raw);
        const alias = raw.replace(/^sns_(?:npc|chr)_/, '').replace(/^chr_\d+_/, '');
        const overrides = {
            endmin: 'icon_chr_0003_endminf',
            fiona: 'icon_chr_0102_fiona'
        };
        let iconId = overrides[alias] || '';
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
        const path = iconId ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/charremoteicon/${iconId}.png` : '';
        state.avatarCache.set(raw, path);
        return path;
    }

    function standardDialogGroups(missionId, mission, tables, refs = collectRuntimeDialogueRefs(mission), scriptFlow = new Map()) {
        const linesById = new Map();
        for (const key of Object.keys(tables.DialogTextTable || {})) {
            const match = key.match(/^(dlg_.+)_(\d+)$/);
            if (!match) continue;
            const id = match[1];
            if (id.startsWith(`dlg_${missionId}_`)) refs.dialog.add(id);
            if (!refs.dialog.has(id)) continue;
            if (!linesById.has(id)) linesById.set(id, []);
            linesById.get(id).push(key);
        }
        return Array.from(refs.dialog).sort(naturalCompare).map(dialogId => {
            const lines = (linesById.get(dialogId) || []).sort(naturalCompare).map(id => {
                const line = tables.DialogTextTable[id];
                return { id, speaker: line.actorName?.text || (state.showHidden && line.actorNameId) || '旁白',
                    avatar: dialogueAvatar(line.actorNameId, tables), text: line.dialogText?.text || '', hint: line.hint?.text || '', audio: line.audioOverride || '' };
            });
            const options = [];
            for (const [id, option] of Object.entries(tables.DialogOptionTable || {})) {
                if (!id.startsWith(`option_${dialogId}_`)) continue;
                const match = id.match(/^option_(.+)_(\d+)_(\d+)$/);
                if (match?.[1] !== dialogId) continue;
                options.push({ id, text: option.optionText?.text || '', iconType: option.iconType || '', group: Number(match[2]), index: Number(match[3]) });
            }
            options.sort((a, b) => a.group - b.group || a.index - b.index);
            const optionGroups = Array.from(new Set(options.map(option => option.group))).map(group => ({
                group, options: options.filter(option => option.group === group)
            }));
            const summaryPrefix = `summary_${dialogId.replace(/^dlg_/, '')}_`;
            const summaries = Object.entries(tables.DialogSummaryTable || {})
                .filter(([key]) => key.startsWith(summaryPrefix) && /^\d+$/.test(key.slice(summaryPrefix.length)))
                .sort(([a], [b]) => naturalCompare(a, b)).map(([id, summary]) => ({ id, text: summary.text || '' }));
            return { kind: 'dialog', id: dialogId, lines, options, optionGroups, summaries, transitions: scriptFlow.get(dialogId) || [] };
        });
    }

    function snsSpeaker(value, tables) {
        const raw = String(value || '');
        if (!raw) return '系统';
        if (raw === 'endmin') return '管理员';
        const id = raw.replace(/^sns_(?:npc|chr)_/, '');
        return tables.SNSChatTable?.[raw]?.name?.text || tables.NpcTable?.[id]?.name?.text || id || raw;
    }

    function snsDialogGroups(missionId, mission, tables, refs = collectRuntimeDialogueRefs(mission)) {
        Object.entries(tables.SNSDialogTable || {}).forEach(([id, row]) => {
            if (row.relatedMissionId === missionId || id.startsWith(`sns_${missionId}_`)) refs.sns.add(id);
        });
        return Array.from(refs.sns).sort(naturalCompare).map(id => {
            const row = tables.SNSDialogTable?.[id];
            if (!row) return { kind: 'sns', id, nodes: {}, optionTable: {}, start: null, missing: true };
            const content = row.dialogContentData || {};
            const optionsTable = tables.SNSDialogOptionTable || {};
            const nodes = Object.fromEntries(Object.entries(content).filter(([key]) => Number(key) >= 0).map(([key, node]) => [key, {
                id: `${id}#${key}`,
                contentId: key,
                speaker: snsSpeaker(node.speaker, tables),
                avatar: dialogueAvatar(node.speaker, tables),
                text: node.content?.text || (node.linkMissionId === missionId ? flowText('otherMission') : ''),
                contentType: node.contentType,
                optionIds: node.dialogOptionIds || [],
                nextContentId: node.nextContentId
            }]));
            const optionTable = {};
            Object.values(nodes).forEach(node => node.optionIds.forEach(optionId => {
                const option = optionsTable[optionId] || {};
                optionTable[optionId] = {
                    id: optionId,
                    text: option.optionDesc?.text || optionId,
                    next: option.optionNextContentId
                };
            }));
            const start = Object.values(content).find(node => Number(node.preContentId) === 0 && Number(node.contentId) >= 0)?.contentId ??
                Object.keys(content).filter(key => Number(key) >= 0).sort(naturalCompare)[0];
            return { kind: 'sns', id, nodes, optionTable, start, chatId: row.chatId, missing: false };
        });
    }

    function radioGroups(refs, tables) {
        return Array.from(refs.radio).map(id => {
            const row = tables.RadioTable?.[id];
            const lines = [...(row?.radioSingleDataList || [])].sort((a, b) => Number(a.index || 0) - Number(b.index || 0)).map(line => ({
                id: line.id, speaker: line.actorName?.text || line.actorNameId || '广播',
                avatar: dialogueAvatar(line.actorNameId, tables), text: line.radioText?.text || '', audio: line.audioOverride || ''
            }));
            return { kind: 'radio', id, lines, missing: !row };
        });
    }

    function questDialogueIds(quest) {
        const ids = new Set();
        walk(quest, value => visitDialogueRefs(value, (_, id) => ids.add(String(id))));
        return ids;
    }

    function dialogueData(row, tables, scriptEntries = [], flow = questFlow(row.mission), ownedScriptIds = new Set()) {
        const events = [...missionClientEvents(row), ...missionScriptEvents(row, scriptEntries, ownedScriptIds)];
        const refs = collectRuntimeDialogueRefs(row.mission, scriptEntries, events);
        const acquisition = new Set();
        const mode = row.meta?.acceptMode;
        if (mode?.mode === 'NPC' && mode.modeInfo?.dialogId) {
            const id = mode.modeInfo.dialogId;
            acquisition.add(id);
            (id.startsWith('sns_') ? refs.sns : refs.dialog).add(id);
        }
        for (const [id, dialog] of Object.entries(tables.SNSDialogTable || {})) {
            if (Object.values(dialog.dialogContentData || {}).some(node => node.linkMissionId === row.id)) {
                refs.sns.add(id);
                acquisition.add(id);
            }
        }

        const scriptFlow = levelScriptDialogFlow(scriptEntries);
        const standard = standardDialogGroups(row.id, row.mission, tables, refs, scriptFlow);
        const sns = snsDialogGroups(row.id, row.mission, tables, refs);
        const stages = new Map();
        const link = (id, questId) => {
            if (!flow.byId.has(questId)) return;
            if (!stages.has(id)) stages.set(id, new Set());
            stages.get(id).add(questId);
        };
        for (const step of flow.ordered) {
            questDialogueIds(step.quest).forEach(id => link(id, step.id));
        }
        // Keep every binding even when several branches lead to the same dialogue.
        const grouped = new Map();
        const distinct = [];
        for (const event of events) {
            if (['dialog', 'sns', 'radio'].includes(event.kind)) {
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
        const markers = ids => [...ids].map(id => flow.byId.get(id)).filter(Boolean).sort((a, b) => a.index - b.index);
        const phaseRank = { start: 0, processing: 1, completed: 3, failed: 3 };
        for (const event of distinct) {
            event.questAnchors = [...new Set(event.bindings.map(binding => binding.questId).filter(Boolean))];
            const anchored = markers(event.questAnchors);
            event.stepMarkers = anchored.map(step => step.marker);
            event.stepOrder = anchored.length === 1 ? anchored[0].index : null;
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
        const groups = [...standard, ...sns, ...radioGroups(refs, tables)].map(group => {
            const linked = markers(stages.get(group.id) || []);
            const step = linked.length === 1 ? linked[0] : null;
            return { ...group, acquisition: acquisition.has(group.id), stepMarkers: linked.map(item => item.marker),
                stepIndices: linked.map(item => item.index),
                stepNumber: step?.marker ?? null, stepLabel: step?.marker || '', stepOrder: step?.index ?? Infinity };
        }).sort((a, b) => a.stepOrder - b.stepOrder || naturalCompare(a.id, b.id));
        return { groups, events: distinct };
    }

    function renderDialogueLine(line) {
        return `<div class="mission-dialog-line${line.avatar ? ' has-avatar' : ''}">${line.avatar ? `<img class="mission-dialog-line__avatar" src="${escapeHtml(line.avatar)}" alt="" loading="lazy">` : ''}<div class="mission-dialog-line__speaker">${escapeHtml(line.speaker)}</div><div class="mission-dialog-line__text">${line.text ? richText(line.text) : '<span class="ake-ui-muted">（空台词）</span>'}${line.hint ? `<div class="mission-objective__meta">${richText(line.hint)}</div>` : ''}</div>${state.showHidden ? `<div class="mission-dialog-line__id">${escapeHtml(line.id)}${line.audio ? ` · ${escapeHtml(line.audio)}` : ''}</div>` : ''}</div>`;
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
            return `<div class="mission-dialog-choice"><div class="mission-dialog-choice__label">选择任务选项</div><div class="mission-dialog-choice__buttons">${item.options.map(option => `<button class="mission-dialog-choice__button${option.id === item.selectedId ? ' is-selected' : ''}" type="button" data-sns-group="${escapeHtml(group.id)}" data-sns-content="${escapeHtml(item.contentId)}" data-sns-option="${escapeHtml(option.id)}" aria-pressed="${option.id === item.selectedId}">${richText(option.text || (state.showHidden ? option.id : '未命名选项'))}</button>`).join('')}</div></div>`;
        }).join('');
        return `<section class="mission-dialog-group"><h2 class="mission-dialog-group__title"><span class="ake-ui-badge">SNS 对话</span>${state.showHidden ? `<code>${escapeHtml(group.id)}</code>` : ''}${group.missing ? '<span class="ake-ui-badge">表中缺失</span>' : ''}</h2>${content || '<div class="mission-dialog-empty">找到了对话引用，但没有对应台词。</div>'}</section>`;
    }

    function renderDialogueGroup(group) {
        const related = group.stepMarkers?.length > 1
            ? `<div class="mission-objective__meta">${escapeHtml(flowText('phase.steps', { steps: group.stepMarkers.join(' / ') }))}</div>` : '';
        const content = renderDialogueContent(group);
        return related + (group.kind === 'dialog' ? content : `<div id="mission-dialog-${escapeHtml(group.id)}">${content}</div>`);
    }

    function renderDialogueContent(group) {
        if (group.kind === 'sns') return renderSnsDialogueGroup(group);
        if (group.kind === 'radio') return `<section class="mission-dialog-group"><h2 class="mission-dialog-group__title"><span class="ake-ui-badge">广播</span>${state.showHidden ? `<code>${escapeHtml(group.id)}</code>` : ''}</h2>${group.lines.map(renderDialogueLine).join('') || '<div class="mission-dialog-empty">未找到广播台词。</div>'}</section>`;
        const summaries = (group.summaries || []).map(item => `<div class="mission-description">${richText(item.text)}</div>`).join('');
        const lines = group.lines.map(renderDialogueLine).join('');
        const options = group.options.map(option => `<div class="mission-dialog-option">选择：${richText(option.text || (state.showHidden ? option.id : '未命名选项'))}${state.showHidden ? ` <small>${escapeHtml(option.id)}</small>` : ''}</div>`).join('');
        const specificTransitions = (group.transitions || []).filter(transition => transition.finishId >= 0);
        const maxFinishId = specificTransitions.reduce((max, transition) => Math.max(max, transition.finishId), -1);
        const optionGroup = [...(group.optionGroups || [])].reverse().find(item => item.options.length > maxFinishId);
        const transitions = (group.transitions || []).filter(transition => transition.finishId >= 0 || transition.targets.length).map(transition => {
            const option = transition.finishId >= 0 ? optionGroup?.options?.[transition.finishId] : null;
            const label = option?.text || (transition.finishId >= 0 ? `分支 ${transition.finishId + 1}` : '完成对话');
            const target = transition.targets[0] || '';
            const destination = transition.targets.length ? transition.targets.join(' / ') : '结束';
            return `<button class="mission-dialog-choice__button" type="button"${target ? ` data-dialog-target="${escapeHtml(target)}"` : ' disabled'}>${richText(label)} <small>→ ${state.showHidden ? escapeHtml(destination) : (target ? '下一段剧情' : '结束')}</small></button>`;
        }).join('');
        const flow = transitions ? `<div class="mission-dialog-choice"><div class="mission-dialog-choice__label">LevelScript 对话跳转</div><div class="mission-dialog-choice__buttons">${transitions}</div></div>` : '';
        return `<section class="mission-dialog-group" id="mission-dialog-${escapeHtml(group.id)}"><h2 class="mission-dialog-group__title"><span class="ake-ui-badge">剧情对话</span>${state.showHidden ? `<code>${escapeHtml(group.id)}</code>` : ''}${group.missing ? '<span class="ake-ui-badge">表中缺失</span>' : ''}</h2>${summaries}${lines || '<div class="mission-dialog-empty">找到了对话引用，但没有对应台词。</div>'}${options}${flow}</section>`;
    }

    function renderMissionEvent(event, groups, auxiliary) {
        const group = groups.get(event.id);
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
            const step = target.closest('details');
            if (step) step.open = true;
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }));
    }

    function renderActivePanel(row) {
        const panel = document.getElementById('missionPanel');
        if (!panel) return;
        const token = ++state.renderToken;
        panel.innerHTML = '<div class="ake-ui-state" data-state="loading"><p>正在加载数据…</p></div>';
        renderQuestPanel(row, panel, token);
    }

    async function enrichDialogueSearch() {
        try {
            const tables = await ensureDialogue();
            const standardByMission = new Map();
            const currentRows = state.rows;
            const rowById = new Map(currentRows.map(row => [row.id, row]));
            const idsWithSeparator = currentRows.map(row => row.id).filter(id => id.includes('_')).sort((a, b) => b.length - a.length);
            const missionIdFromPrefixedKey = (key, prefix) => {
                const rest = String(key || '').slice(prefix.length);
                const direct = rest.split('_')[0];
                if (rowById.has(direct)) return direct;
                return idsWithSeparator.find(id => rest.startsWith(`${id}_`)) || '';
            };
            Object.entries(tables.DialogTextTable || {}).forEach(([id, line]) => {
                const missionId = missionIdFromPrefixedKey(id, 'dlg_');
                if (!missionId) return;
                if (!standardByMission.has(missionId)) standardByMission.set(missionId, []);
                standardByMission.get(missionId).push(line.actorName?.text, line.dialogText?.text);
            });
            Object.values(tables.SNSDialogTable || {}).forEach(dialog => {
                const nodes = Object.values(dialog.dialogContentData || {});
                const linked = new Set([dialog.relatedMissionId, missionIdFromPrefixedKey(dialog.dialogId, 'sns_'), ...nodes.map(node => node.linkMissionId)]);
                for (const id of linked) {
                    if (!rowById.has(id)) continue;
                    if (!standardByMission.has(id)) standardByMission.set(id, []);
                    for (const node of nodes) standardByMission.get(id).push(node.content?.text);
                }
            });
            state.rows.forEach(row => {
                if (standardByMission.has(row.id)) row.searchText += `\n${standardByMission.get(row.id).filter(Boolean).join('\n').toLowerCase()}`;
            });
            if (state.search) renderList();
        } catch (error) {
            console.warn('无法为任务列表建立对话全文索引。', error);
        }
    }

    function installEvents() {
        elements.hidden.checked = state.showHidden;
        elements.search.addEventListener('input', () => { state.search = elements.search.value; renderList(); });
        elements.type.addEventListener('change', () => { state.type = elements.type.value; updateFilterSummary(); renderList(); });
        elements.chapter.addEventListener('change', () => { state.chapter = elements.chapter.value; updateFilterSummary(); renderList(); });
        elements.hidden.addEventListener('change', () => {
            state.showHidden = elements.hidden.checked;
            updateFilterSummary();
            renderList();
            const row = state.rows.find(item => item.id === state.selectedId);
            if (row?.mission && elements.detail.querySelector('#missionPanel')) renderSelectedMission(row);
        });
        elements.home.addEventListener('click', renderOverview);
    }

    async function initialize() {
        try {
            if (!window.AKEV3?.table) throw new Error('AKEV3 数据适配层尚未加载');
            await loadCore();
            renderTypeOptions();
            installEvents();
            updateFilterSummary();
            const deepId = pendingRouteId;
            pendingRouteId = null;
            if (deepId) {
                const row = state.rows.find(item => item.id === deepId);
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

    window.__akeMission = { state, dialogueData, questEntries, collectRuntimeDialogueRefs, levelScriptDialogFlow, snsTimeline, selectSnsOption };
    window.__akeRouter?.registerEntrySelector('v3_mission',
        id => state.rows.some(row => row.id === id) ? selectMission(id) : false, initialize());
}
