import { enemyDropIds } from './enemy-drop-data.js';

export const TERM_FIELDS = ['primAttrTermIds', 'secAttrTermIds', 'skillTermIds'];

export function energyPointRewardItemId(id) {
    // Pool IDs have no ItemTable row. The reward bundle keeps its count when displaying the base rarity item.
    const rarity = /^item_gem_(gold|purple)_ep_/.exec(id)?.[1];
    return { gold: 'item_gem_rarity_5', purple: 'item_gem_rarity_4' }[rarity] || id;
}

export function energyPointStages(id, group, stages) {
    return Object.values(group.worldLevel2GameMechanicsIdMap || {})
        .map(stageId => stages[stageId])
        .filter(stage => stage?.gameGroupId === id)
        .sort((a, b) => Number(a.worldLevel) - Number(b.worldLevel));
}

export function energyPointFromJump(jump, groups) {
    if (jump?.phaseId !== 'Map' || !jump.phaseArgs) return null;
    try {
        const prefix = 'mark_p_enemyspawner';
        const marker = JSON.parse(jump.phaseArgs)?.instId;
        if (typeof marker !== 'string' || !marker.startsWith(prefix)) return null;
        const id = marker.slice(prefix.length);
        return Object.hasOwn(groups, id) ? id : null;
    } catch {
        return null;
    }
}

export function handbookItemIds(unlocks) {
    return new Set(Object.values(unlocks).map(row => row.itemId).filter(Boolean));
}

export function energyPointHandbookDrops(stages, enemies, drops, handbookItems, selectedItem = '') {
    const enemyIds = new Set();
    const itemIds = new Set();
    const stageEnemyIds = new Set(stages.flatMap(stage => stage.enemyIds || []));
    for (const enemyId of stageEnemyIds) {
        const matches = enemyDropIds(enemyId, enemies, drops)
            .filter(id => handbookItems.has(id) && (!selectedItem || id === selectedItem));
        if (!selectedItem || matches.length) enemyIds.add(enemies[enemyId]?.templateId || enemyId);
        for (const itemId of matches) itemIds.add(itemId);
    }
    return { enemyIds, itemIds };
}

export async function loadEnergyPointSpawners(sceneId, groupId, signal) {
    const index = window.akeAssetIndex;
    const entries = await index.listJsonFiles(`LevelData/${sceneId}`);
    const load = entry => window.akeDataLoader.loadJson(entry.contentFile, {
        signal, priority: 'dependency', cacheKey: entry.md5
    });
    const levels = await Promise.all(entries
        .filter(entry => /_lv_data(?:_sub_(?:world_)?energypoint)?$/i.test(entry.id))
        .map(load));
    const bindings = levels.flatMap(level => {
        if (level.sceneId !== sceneId) return [];
        const points = (level.interactives || []).filter(entity =>
            entity.componentProperties?.WorldEnergyPointSystemComponent?.some(property =>
                property.key === 'system_inst_key'
                && property.value?.valueArray?.some(value => value.valueString === groupId)));
        return points.map(point => ({ level, point }));
    });
    if (bindings.length !== 1) return null;
    const { level, point } = bindings[0];
    const scripts = Object.values(level.levelScriptBriefDataDict || {}).filter(script =>
        script.levelScriptType === 'ControlledGame' && script.refWorldEntityIdList?.includes(point.levelLogicId));
    if (scripts.length !== 1) return null;
    const [brief] = scripts;
    const scriptFile = String(brief.dataPath || '').match(/^Data\/Json\/(LevelScriptData\/.+\.json)$/)?.[1];
    const scriptEntry = scriptFile && await index.getJsonFile(scriptFile);
    if (!scriptEntry) return null;
    const script = await load(scriptEntry);
    if (script.scriptId !== brief.scriptId) return null;

    const spawnerIds = new Set(Object.values(script.modules || {}).map(module => module.spawnerId).filter(Boolean));
    for (const { value } of brief.properties || []) {
        if (value?.type === 'SpawnerPtr') {
            for (const ptr of value.valueArray || []) if (ptr.valueBit64) spawnerIds.add(ptr.valueBit64);
        }
    }
    const placements = (level.spawners || []).filter(placement =>
        spawnerIds.has(placement.spawnerId) || placement.belongLevelScriptId === brief.scriptId);
    if ([...spawnerIds].some(id => !placements.some(placement => placement.spawnerId === id))) return null;
    const ids = [...new Set(placements.map(placement => placement.configId))];
    if (!ids.length || ids.some(id => !id)) return null;
    const configs = await Promise.all(ids.map(async id => {
        const entry = await index.getJsonFile(`SpawnerConfig/${sceneId}/${id}.json`);
        if (!entry) return null;
        const config = await load(entry);
        return config.configId === id ? config : null;
    }));
    if (!configs.every(Boolean)) return null;
    return {
        configs,
        scriptBuffs: window.AKECombatData.indexScriptBuffs(sceneId, [script]),
        scriptEnemies: window.AKECombatData.extractScriptEnemies(script)
    };
}
