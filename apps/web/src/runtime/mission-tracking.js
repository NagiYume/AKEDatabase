import { constant, objectiveTrackers } from './mission-flow.js';

// Tracking stores a scene-local script number. A slot is unique only inside
// that script, even when two objectives belong to the same scene.
const SCRIPT_RANGE = 100_000_000;

// A tracked NPC can have different conversations before and after a quest.
// Ignore other missions, never choose by array position, and keep repeated
// tracking of one NPC as references rather than extra playback events.
export function npcDialogueBindings(mission, npcTable) {
    const bindings = new Map();
    if (!npcTable?.data) return bindings;
    for (const [questId, quest] of Object.entries(mission?.questDic || {})) {
        for (const objective of quest.objectiveList || []) {
            for (const { npcProxyId } of objectiveTrackers(objective)) {
                if (!npcProxyId) continue;
                const rows = npcTable.data[npcProxyId] || [];
                const ids = new Set(rows.filter(row => row.dialogId && (!row.missionId || row.missionId === mission.missionId))
                    .map(row => row.dialogId));
                if (ids.size !== 1) continue;
                const [id] = ids;
                if (!bindings.has(id)) bindings.set(id, new Set());
                bindings.get(id).add(questId);
            }
        }
    }
    return bindings;
}

// Return entry points for the caller's action traversal. A matching target
// establishes an association, not a quest state change or a guaranteed play.
export function trackedDialogueBindings(mission, scriptEntries, levelInfo) {
    const targets = new Map();
    for (const [questId, quest] of Object.entries(mission?.questDic || {})) {
        for (const objective of quest.objectiveList || []) {
            for (const tracker of objectiveTrackers(objective)) {
                if (tracker.trackScriptEntity !== true) continue;
                const { sceneId, scriptId, entitySlotId } = tracker;
                const level = levelInfo?.[sceneId]?.idNum;
                if (!sceneId || !Number.isSafeInteger(level) || level < 0 ||
                    !Number.isInteger(scriptId) || scriptId < 0 || scriptId >= SCRIPT_RANGE ||
                    !Number.isSafeInteger(entitySlotId) || entitySlotId <= 0) continue;
                const fullId = level * SCRIPT_RANGE + scriptId;
                if (!Number.isSafeInteger(fullId)) continue;
                const key = `${sceneId}/${fullId}`;
                if (!targets.has(key)) targets.set(key, new Map());
                const slots = targets.get(key);
                if (!slots.has(entitySlotId)) slots.set(entitySlotId, new Set());
                slots.get(entitySlotId).add(questId);
            }
        }
    }

    const bindings = [];
    if (!targets.size) return bindings;
    for (const { sceneId, scriptId, script } of scriptEntries || []) {
        const slots = targets.get(`${sceneId}/${scriptId}`);
        if (!slots) continue;
        for (const header of script?.actionMap?.dataMap?.headerList || []) {
            if (header._triggerTarget !== 'SPECIFY_ENTITY' || header._filterMode === false) continue;
            const target = constant(header._targetEntity);
            if (target?.useSlotId !== true) continue;
            for (const questId of slots.get(target.slotId) || []) {
                bindings.push({ questId, sceneId, scriptId: String(scriptId), header });
            }
        }
    }
    return bindings;
}
