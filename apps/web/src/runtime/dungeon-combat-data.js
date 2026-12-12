import { safeSegmentPath } from './ake-asset-index.js';
import { sharedLoad } from './shared-request.js';
import { extraSpawnerIds, trainingSpawnerCandidate } from './dungeon-extra-spawners.js';

function readJson(path) {
    const parts = safeSegmentPath(path);
    return window.akeDataLoader.loadJson('/public/Json/' + parts.map(encodeURIComponent).join('/'), {
        priority: 'dependency', revalidate: true
    });
}

function readSceneFile(path, kind, sceneId) {
    const parts = safeSegmentPath(path);
    if (parts.length !== 5 || parts[0] !== 'Data' || parts[1] !== 'Json' || parts[2] !== kind
        || parts[3] !== sceneId || !parts[4].endsWith('.json')) {
        throw new Error(`Invalid ${kind} path for ${sceneId}: ${path}`);
    }
    return readJson(parts.slice(2).join('/'));
}

function emptyCombat() {
    return { spawners: {}, scriptBuffs: {}, scriptEnemies: [], levelDataEnemies: [], mainLevelData: null, incomplete: true };
}

async function readScene(sceneId, bindings) {
    if (safeSegmentPath(sceneId).length !== 1) throw new Error(`Invalid dungeon scene: ${sceneId}`);
    const config = await readJson(`LevelConfig/${sceneId}.json`);
    if (config.id !== sceneId || !config.levelDataPaths?.length) throw new Error(`Invalid LevelConfig for ${sceneId}`);
    const paths = [...new Set(config.levelDataPaths)];
    const levels = await Promise.all(paths.map(path => readSceneFile(path, 'LevelData', sceneId)));
    const stages = new Map();
    const placements = new Map();
    const enemies = [];
    let boundGames = 0;
    for (const level of levels) {
        if (level.sceneId !== sceneId) throw new Error(`LevelData scene mismatch: ${sceneId}`);
        for (const [key, stage] of Object.entries(level.levelScriptBriefDataDict || {})) {
            if (String(stage.scriptId) !== key || stages.has(stage.scriptId)) throw new Error(`Conflicting script ${key}`);
            stages.set(stage.scriptId, stage);
            boundGames += bindings.get(stage.scriptId) || 0;
        }
        for (const placement of level.spawners || []) {
            if (placements.has(placement.spawnerId)) throw new Error(`Duplicate spawner ${placement.spawnerId}`);
            placements.set(placement.spawnerId, placement);
        }
        enemies.push(...(level.enemies || []));
    }
    const scripts = new Map();
    const spawners = new Map();
    function getScript(id) {
        return sharedLoad(scripts, id, async () => {
            const script = await readSceneFile(stages.get(id)?.dataPath, 'LevelScriptData', sceneId);
            if (script?.scriptId !== id) throw new Error(`Level script mismatch: ${id}`);
            return script;
        });
    }
    function getSpawner(id) {
        return sharedLoad(spawners, id, async () => {
            const configId = placements.get(id)?.configId;
            if (!configId || safeSegmentPath(configId).length !== 1) throw new Error(`Missing spawner placement: ${id}`);
            const value = await readJson(`SpawnerConfig/${sceneId}/${configId}.json`);
            if (value?.configId !== configId) throw new Error(`Spawner mismatch: ${configId}`);
            return value;
        });
    }
    const mainIndex = paths.findIndex(path => path.endsWith(`/${sceneId}_lv_data.json`));
    return { sceneId, stages, placements, enemies, boundGames, getScript, getSpawner, mainLevelData: levels[mainIndex] || null };
}

function stageSpawnerIds(scene, stage, script) {
    const ids = new Set();
    for (const placement of scene.placements.values()) {
        if (placement.belongLevelScriptId === stage.scriptId) ids.add(placement.spawnerId);
    }
    for (const { value } of stage.properties || []) {
        if (value?.type !== 'SpawnerPtr') continue;
        for (const ptr of value.valueArray || []) if (ptr.valueBit64) ids.add(ptr.valueBit64);
    }
    for (const module of Object.values(script.modules || {})) if (module.spawnerId) ids.add(module.spawnerId);
    return ids;
}

function worldEnemies(scene, stage, script) {
    const refs = new Set(stage.refWorldEntityIdList || []);
    // Some boss encounters identify world entities only in their kill objectives.
    for (const task of Object.values(script.taskMap || {})) {
        for (const { condition } of Object.values(task.conditionDict || {})) {
            if (condition?.$type !== 'Beyond.Gameplay.CheckMonsterKilled, Gameplay.Beyond') continue;
            const field = condition._enemyIds;
            if (field?.m_variableBind || field?.paramSource) continue;
            for (const target of field?.constValue || []) {
                if (target.useSlotId === false && target.logicId) refs.add(target.logicId);
            }
        }
    }
    return window.AKECombatData.extractLevelDataEnemies(scene.enemies, refs);
}

async function readCombat(row, scene, game, bindings) {
    const scriptId = game.bindScriptId;
    const stage = scene.stages.get(scriptId);
    if (!stage || bindings.get(scriptId) !== 1) throw new Error(`Missing or ambiguous binding: ${scriptId}`);
    const script = await scene.getScript(scriptId);
    const scripts = new Map([[scriptId, script]]);
    const ids = stageSpawnerIds(scene, stage, script);
    const result = { ...emptyCombat(), sceneId: scene.sceneId, mainLevelData: scene.mainLevelData, incomplete: false };
    const report = error => {
        result.incomplete = true;
        console.warn('Incomplete dungeon combat data', row.dungeonId, error);
    };
    const properties = stage.properties || [];
    const extraEnabled = properties.some(({ key, value }) =>
        key === 'needExtraScript' && value?.type === 'Bool' && value.valueArray?.[0]?.valueBit64 === 1);
    if (extraEnabled) {
        const extraIds = properties.filter(({ key, value }) => key === 'extraScript' && value?.type === 'LevelScriptPtr')
            .flatMap(({ value }) => value.valueArray || []).map(ptr => ptr.valueBit64).filter(Boolean);
        if (!extraIds.length) report(new Error('Missing extraScript reference'));
        const mainIds = [...ids];
        for (const id of new Set(extraIds)) {
            try {
                if (bindings.has(id)) throw new Error(`Extra script bound to another game: ${id}`);
                const extra = await scene.getScript(id);
                scripts.set(id, extra);
                const extras = await extraSpawnerIds(mainIds, scene.stages.get(id), extra, row, scene.getSpawner);
                if (!extras.length && [...scene.placements.values()].some(item => item.belongLevelScriptId === id)) {
                    throw new Error(`Unresolved spawners for extra script: ${id}`);
                }
                for (const spawnerId of extras) {
                    if (scene.placements.get(spawnerId)?.belongLevelScriptId !== id) throw new Error(`Extra spawner mismatch: ${spawnerId}`);
                    ids.add(spawnerId);
                }
            } catch (error) { report(error); }
        }
    }
    // Standalone story levels often keep combat in separate world scripts. Never
    // use this scene-wide source when multiple games share the scene.
    if (!ids.size && !extraEnabled && scene.boundGames === 1 && scene.placements.size) {
        result.sceneScoped = true;
        for (const id of scene.placements.keys()) ids.add(id);
    }
    if (game.gameMechanicsType === 'DungeonTraining' && game.teamConfigId && ids.size === 1 && !scene.placements.has([...ids][0])) {
        // The unresolved reference is deliberately retained so the UI still reports it.
        try {
            const candidate = await trainingSpawnerCandidate(scene, game.teamConfigId, row, bindings);
            if (candidate) {
                result.trainingCandidate = true;
                ids.add(candidate);
            }
        } catch (error) { report(error); }
    }
    const ownerIds = new Set();
    for (const id of ids) {
        const owner = scene.placements.get(id)?.belongLevelScriptId;
        if (!owner || scripts.has(owner)) continue;
        if (bindings.has(owner)) {
            report(new Error(`Spawner ${id} belongs to another dungeon`));
            ids.delete(id);
        } else if (scene.stages.has(owner)) ownerIds.add(owner);
    }
    const [configs] = await Promise.all([
        Promise.all([...ids].map(id => scene.getSpawner(id).catch(report))),
        Promise.all([...ownerIds].map(async id => {
            try { scripts.set(id, await scene.getScript(id)); } catch (error) { report(error); }
        }))
    ]);
    result.spawners = Object.fromEntries(configs.filter(Boolean).map(config => [config.configId, config]));
    if (game.gameMechanicsType === 'DungeonContingencyContract') {
        result.contractScript = {
            graph: script.actionMap?.dataMap,
            configIds: Object.fromEntries([...ids].map(id => [id, scene.placements.get(id)?.configId]))
        };
    }
    result.levelDataEnemies = worldEnemies(scene, stage, script);
    result.scriptEnemies = window.AKECombatData.extractScriptEnemies(script);
    const buffs = window.AKECombatData.indexScriptBuffs(scene.sceneId, [...scripts.values()]);
    for (const id of ids) {
        const configId = scene.placements.get(id)?.configId;
        const rows = buffs[window.AKECombatData.configId(scene.sceneId, id)];
        if (rows && Object.hasOwn(result.spawners, configId)) result.scriptBuffs[configId] = rows;
    }
    return result;
}

export async function loadDungeonCombat(rows) {
    const result = new Map(rows.map(row => [row.dungeonId, emptyCombat()]));
    if (!rows.length) return result;
    const [instances, levels] = await Promise.all([
        readJson('GameplayConfig/SubGameInstanceDataTable.json').catch(error => console.warn('Dungeon bindings unavailable', error)),
        readJson('GameplayConfig/LevelBasicInfoTable.json').catch(error => console.warn('Level number lookup unavailable', error))
    ]);
    if (!instances?.dataTable) return result;
    const bindings = new Map();
    for (const { bindScriptId } of Object.values(instances.dataTable)) {
        if (bindScriptId) bindings.set(bindScriptId, (bindings.get(bindScriptId) || 0) + 1);
    }
    const scenes = new Map();
    const byNumber = new Map();
    for (const [id, info] of Object.entries(levels || {})) {
        if (id === info.id) byNumber.set(info.idNum, byNumber.has(info.idNum) ? null : id);
    }
    await Promise.all(rows.map(async row => {
        const id = row.dungeonId;
        try {
            const game = instances.dataTable[id];
            if (game?.id !== id || !Number.isSafeInteger(game.bindScriptId) || !game.bindScriptId) {
                throw new Error(`Missing dungeon binding: ${id}`);
            }
            // Scene hints can be absent or swapped. The global script number
            // identifies a candidate only; both the brief and file must match.
            const candidate = byNumber.get(Math.floor(game.bindScriptId / 100000000));
            const sceneId = candidate || row.sceneId || row.levelId;
            if (!sceneId) throw new Error(`Missing dungeon scene: ${id}`);
            const scene = await sharedLoad(scenes, sceneId, () => readScene(sceneId, bindings));
            result.set(id, await readCombat(row, scene, game, bindings));
        } catch (error) {
            console.warn('Dungeon combat unavailable', id, error);
        }
    }));
    return result;
}
