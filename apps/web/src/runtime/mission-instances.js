// GameplayConfig uses the high digits for LevelBasicInfoTable.idNum. Each
// sub-scene occupies a block of 10,000 script IDs within that level.
const LEVEL_RANGE = 100_000_000;
const SUB_SCENE_RANGE = 10_000;

function levelNumber(id) {
    return Number.isSafeInteger(id) && id > 0 ? Math.floor(id / LEVEL_RANGE) : null;
}

// A mission can have multiple instances and its own levelId may describe
// the entrance. Resolve the actual scenes independently of that field.
export function missionInstances(missionId, tables = {}) {
    if (!missionId) return [];
    const levels = new Map();
    for (const [sceneId, level] of Object.entries(tables.LevelBasicInfoTable || {})) {
        if (!Number.isInteger(level?.idNum)) continue;
        // An ambiguous reverse lookup must not pick an arbitrary scene.
        levels.set(level.idNum, levels.has(level.idNum) ? null : { sceneId, type: level.levelType });
    }

    const instances = [];
    const dungeonOwners = new Map();
    for (const [kind, table, field] of [
        ['focus', tables.FocusModeInstanceTable, 'missionId'],
        ['dungeon', tables.SubGameInstanceDataTable, 'dungeonMissionId']
    ]) {
        for (const [instanceId, row] of Object.entries(table?.dataTable || {})) {
            if (!row?.[field]) continue;
            const { subDataParentId } = row;
            const levelId = levelNumber(subDataParentId);
            const scene = levels.get(levelId);
            if (!scene) continue;
            if (kind === 'dungeon') {
                if (!dungeonOwners.has(scene.sceneId)) dungeonOwners.set(scene.sceneId, new Set());
                dungeonOwners.get(scene.sceneId).add(row[field]);
            }
            if (row[field] !== missionId || subDataParentId % SUB_SCENE_RANGE !== 0) continue;
            const bindScriptId = levelNumber(row.bindScriptId) === levelId ? row.bindScriptId : null;
            instances.push({
                kind, instanceId, missionId, sceneId: scene.sceneId, subDataParentId, bindScriptId,
                exclusive: kind === 'dungeon' && scene.type === 'Dungeon' && bindScriptId !== null
            });
        }
    }
    for (const instance of instances) {
        if (instance.exclusive && dungeonOwners.get(instance.sceneId).size !== 1) instance.exclusive = false;
    }
    return instances;
}

// Return only loaded scripts. Focus areas can also contain the parent's
// opening and closing conversations. A candidate alone does not prove that
// the instance plays a particular dialogue or that it owns its transcript.
export function instanceScriptIds(instances, scriptEntries) {
    const ids = new Set();
    if (!instances?.length) return ids;
    for (const { sceneId, scriptId, script } of scriptEntries || []) {
        const id = script?.scriptId;
        if (!Number.isSafeInteger(id) || String(id) !== String(scriptId)) continue;
        for (const instance of instances) {
            const parent = instance.subDataParentId;
            if (sceneId !== instance.sceneId || levelNumber(id) !== levelNumber(parent)) continue;
            if (id === instance.bindScriptId || instance.exclusive ||
                (instance.kind === 'focus' && id >= parent && id < parent + SUB_SCENE_RANGE)) {
                ids.add(String(id));
                break;
            }
        }
    }
    return ids;
}
