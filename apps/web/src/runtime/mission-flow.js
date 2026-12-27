import { sharedLoad } from './shared-request.js';

function branchSuffix(index) {
    let suffix = '';
    for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
        suffix = String.fromCharCode(65 + (n - 1) % 26) + suffix;
    }
    return suffix;
}

// The main path can list both branches, just one, or neither. Keep sibling
// chains together for reading without adding any edges between them.
function parallelRuns(batch, nodes, ranks) {
    const runs = batch.map(node => [node]);
    if (runs.length < 2) return runs;
    const multipleRanked = batch.filter(node => ranks.has(node.id)).length > 1;
    for (const run of runs) {
        let tail = run[0];
        const ranked = ranks.has(tail.id);
        while (tail.next.length === 1) {
            const child = nodes.get(tail.next[0]);
            if (child.previous.length !== 1 || ranks.has(child.id) !== ranked) break;
            if (ranked && ranks.get(child.id) !== ranks.get(tail.id) + 1) break;
            run.push(child);
            tail = child;
        }
    }
    const sameIds = (a, b) => a.length === b.length && a.every(id => b.includes(id));
    return runs.map(run => {
        const start = run[0];
        if (run.length === 1 || (multipleRanked && ranks.has(start.id))) return run;
        const exits = run.at(-1).next;
        const sibling = runs.some(other => {
            if (other === run || other.length === 1 || !sameIds(start.previous, other[0].previous)
                || !sameIds(exits, other.at(-1).next)) return false;
            // An unrelated side flow can stay open for the rest of a mission.
            // Don't move it past the entire main route just because both end.
            return !start.previous.length || exits.length > 0 || start.quest.flowIndex === other[0].quest.flowIndex
                || (!ranks.has(start.id) && !ranks.has(other[0].id));
        });
        return sibling ? run : [start];
    });
}

// Date a branch by a direct objective or an unambiguous tracked NPC.
// Never infer a time for a reused dialogue or a compound condition.
function branchTimes(nodes, cues, npcBindings) {
    const times = new Map();
    if (!cues) return times;
    const owners = new Map();
    for (const node of nodes.values()) {
        const objectives = node.quest.objectiveList || [];
        for (const objective of objectives) {
            for (const check of conditions(objective.condition)) {
                const id = constant(check._dialogId);
                if (!id || !Number.isFinite(cues[id])) continue;
                const direct = objectives.length === 1 && check === objective.condition
                    && conditionType(check) === 'CheckTalkOptionFinish';
                owners.set(id, direct && !owners.has(id) ? node : null);
            }
        }
    }
    for (const [id, node] of owners) if (node) times.set(node, cues[id]);
    const tracked = new Map();
    for (const [id, quests] of npcBindings || []) {
        if (!Number.isFinite(cues[id]) || owners.has(id) || quests.size !== 1) continue;
        const [questId] = quests;
        const node = nodes.get(questId);
        if (node?.quest.objectiveList?.length !== 1 || times.has(node)) continue;
        if (conditionType(node.quest.objectiveList[0].condition) !== 'GameConditionServerPlaceHolder') continue;
        tracked.set(node, tracked.has(node) ? null : cues[id]);
    }
    for (const [node, time] of tracked) if (Number.isFinite(time)) times.set(node, time);
    return times;
}

export function questFlow(mission, firstQuest, cues, npcBindings) {
    const nodes = new Map(Object.entries(mission?.questDic || {}).map(([id, quest]) => {
        const previous = [...new Set(quest.prevQuestIdList || [])];
        return [id, { id, quest: { ...quest, id }, previous, next: [], remaining: previous.length }];
    }));
    const path = [...new Set(mission?.mainPathQuests || [])].filter(id => nodes.has(id));
    const ranks = new Map(path.map((id, i) => [id, i]));
    const times = branchTimes(nodes, cues, npcBindings);
    for (const node of nodes.values()) {
        for (const id of node.previous) nodes.get(id)?.next.push(node.id);
    }
    const compare = (a, b) => (ranks.get(a.id) ?? Infinity) - (ranks.get(b.id) ?? Infinity)
        || (a.quest.flowIndex ?? 0) - (b.quest.flowIndex ?? 0)
        || a.id.localeCompare(b.id, 'en', { numeric: true });
    let ready = [...nodes.values()].filter(node => !node.remaining);
    let pathIndex = 0;
    const ordered = [];
    const byId = new Map();
    function append(node, marker, parallel, unresolved = false) {
        const step = { id: node.id, quest: node.quest, objectives: node.quest.objectiveList || [],
            previous: node.previous, next: node.next, marker, mainPath: ranks.has(node.id),
            parallel, unresolved, index: ordered.length };
        ordered.push(step);
        byId.set(node.id, step);
    }
    for (let layer = 1; ready.length; layer++) {
        const candidates = parallelRuns(ready.sort(compare), nodes, ranks);
        ready = [];
        // A branch can itself fork. Leave later route entries ready until
        // the intervening steps and their off-path prerequisites are done.
        const runs = [];
        for (const run of candidates) {
            const id = run[0].id;
            if (pathIndex !== null && ranks.has(id)) {
                if (path[pathIndex] !== id) {
                    ready.push(run[0]);
                    continue;
                }
                pathIndex += run.length;
            }
            runs.push(run);
        }
        if (!runs.length) {
            // An inconsistent route must never block a real dependency.
            console.warn('Mission route conflicts with quest dependencies', mission.missionId, path[pathIndex]);
            pathIndex = null;
            runs.push(...candidates);
            ready = [];
        }
        // Compare only ready branches with evidence on every side. Preserve
        // the configured order whenever the main path lists several of them.
        if (runs.length > 1 && runs.every(([root]) => times.has(root))
            && runs.filter(([root]) => ranks.has(root.id)).length <= 1) {
            runs.sort(([a], [b]) => times.get(a) - times.get(b));
        }
        // A recorded opening may be the alternate branch. It can only
        // break a tie among already available roots, never skip prerequisites.
        if (layer === 1 && firstQuest && !ranks.has(firstQuest)) {
            const start = runs.findIndex(run => run[0].id === firstQuest);
            if (start > 0) runs.unshift(...runs.splice(start, 1));
        }
        runs.forEach((run, index) => {
            const marker = String(layer) + (runs.length > 1 ? branchSuffix(index) : '');
            run.forEach((node, part) => {
                append(node, run.length > 1 ? marker + '.' + (part + 1) : marker, runs.length > 1);
            });
            // Inside a run every step has exactly one edge to the next.
            for (const id of run.at(-1).next) {
                const successor = nodes.get(id);
                if (--successor.remaining === 0) ready.push(successor);
            }
        });
    }
    // Missing predecessors and cycles cannot be assigned a reliable position.
    const unresolved = [...nodes.values()].filter(node => !byId.has(node.id));
    unresolved.sort(compare).forEach((node, i) => append(node, '?' + (i + 1), false, true));
    if (unresolved.length) console.warn('Unresolved mission dependencies', mission.missionId, unresolved);
    const byPosition = (a, b) => (byId.get(a)?.index ?? Infinity) - (byId.get(b)?.index ?? Infinity);
    for (const step of ordered) {
        step.previous.sort(byPosition);
        step.next.sort(byPosition);
    }
    return { ordered, byId };
}

export function questEntries(mission) {
    return questFlow(mission).ordered.map(step => step.quest);
}

export function constant(field) {
    if (field?.m_variableBind || (field?.paramSource != null && field.paramSource !== 0)) return undefined;
    return field?.constValue;
}

export function conditionType(condition) {
    return condition?.$type?.split(',')[0].split('.').pop() || 'Unknown';
}

function processingQuest(field, getters) {
    const resolve = input => input?.paramSource === -1 && !input.m_variableBind && Number.isInteger(input.idRef)
        ? getters.get(input.idRef) : undefined;
    const check = resolve(field);
    if (conditionType(check) === 'CheckMissionOrQuestIsProcessing' && constant(check._isQuest) === true) {
        // The same field stores a quest ID when the quest switch is set.
        return constant(check._missionId);
    }
    if (conditionType(check) !== 'CompareQuestState' || constant(check._comparer) !== 'Equal') return;
    const state = resolve(check._valueA);
    if (conditionType(state) === 'GetQuestState' && constant(check._valueB) === 'Processing') {
        return constant(state._questId);
    }
}

export function processingActions(graph, mission, nextIds, eventFromAction) {
    const bindings = new Map();
    if (!graph?.getterList?.length || !graph.headerList?.length) return bindings;
    const getters = new Map(graph.getterList.map(node => [node._ID, node]));
    const guards = new Map();
    function guard(node, field, edge) {
        const questId = processingQuest(field, getters);
        if (!questId || !Object.hasOwn(mission.questDic || {}, questId)) return;
        if (!guards.has(questId)) guards.set(questId, new Map());
        guards.get(questId).set(node, edge);
    }
    for (const header of graph.headerList) guard(header, header._validate, 'header');
    for (const action of graph.actionList || []) {
        const type = conditionType(action);
        if (type === 'IfElseAction' && action._onTrueID !== action._onFalseID) {
            guard(action, action._condition, action._onTrueID);
        } else if (type === 'WhileAction' && action._doID !== action._nextID) {
            guard(action, action._condition, action._doID);
        } else if (type === 'CheckBoolIfTrue') {
            guard(action, action._value, action._nextID);
        }
    }
    if (!guards.size) return bindings;
    const nodes = new Map((graph.actionList || []).map(node => [Number(node._ID), node]));
    // Remove the positive edges for one quest at a time. An event still
    // reachable from any header can belong to a sibling branch or shared exit.
    function reachable(blocked) {
        const seen = new Set(graph.headerList);
        for (const node of seen) {
            const edge = blocked?.get(node);
            if (edge === 'header') continue;
            for (const id of nextIds(node, nodes)) {
                if (id !== edge && nodes.has(id)) seen.add(nodes.get(id));
            }
        }
        return seen;
    }
    const all = reachable();
    const events = [...nodes.values()].filter(node => all.has(node) && eventFromAction(node));
    for (const [questId, blocked] of guards) {
        const shared = reachable(blocked);
        for (const action of events) {
            if (shared.has(action)) continue;
            if (!bindings.has(action)) bindings.set(action, new Set());
            bindings.get(action).add(questId);
        }
    }
    return bindings;
}

export function* conditions(condition) {
    if (!condition) return;
    yield condition;
    for (const child of condition.subConditions || []) yield* conditions(child);
}

export function acceptanceAreas(mode) {
    if (mode?.mode !== 'EnterArea') return [];
    const info = mode.modeInfo;
    return info?.useMultiArea ? info.areas || [] : info ? [info] : [];
}

export function objectiveTrackers(objective) {
    if (objective.mapTrackingToMultiDesc) {
        return (objective.multiDescTrackingInfoList || []).flatMap(group => group.actualList || []);
    }
    return objective.trackingInfoList || [];
}

export function tracksNpc(mission) {
    return Object.values(mission.questDic || {}).some(quest => (quest.objectiveList || []).some(objective =>
        objectiveTrackers(objective).some(tracker => tracker.npcProxyId)));
}

export function loadGameplayTable(name, cache) {
    return sharedLoad(cache, name, () =>
        window.akeDataLoader.loadJson(`/public/Json/GameplayConfig/${name}.json`, { priority: 'dependency', revalidate: true }));
}

export async function loadMissionLocations(row, cache, scriptArea = false) {
    const mode = row.meta?.acceptMode;
    const names = ['LevelBasicInfoTable'];
    const quests = Object.values(row.mission.questDic || {});
    const needsAreas = scriptArea || mode?.mode === 'EnterArea' || quests.some(quest =>
        [quest.failedCondition, ...(quest.objectiveList || []).map(o => o.condition)].some(root =>
            [...conditions(root)].some(c => conditionType(c) === 'ReachDestination')));
    if (needsAreas) names.push('MissionAreaTable');
    const npc = mode?.modeInfo?.npcProxyId;
    if (npc) names.push('NpcProxyTable');
    if (npc || tracksNpc(row.mission)) names.push('NpcProxyExDataTable');
    const data = {};
    await Promise.all(names.map(async name => {
        try {
            data[name] = await loadGameplayTable(name, cache);
        } catch (error) {
            console.warn('Mission location data unavailable', name, error);
            data.incomplete = true;
        }
    }));
    return data;
}

export function missionArea(data, levelId, areaId) {
    const level = data.LevelBasicInfoTable?.[levelId];
    const area = data.MissionAreaTable?.m_areas?.[level?.idNum]?.[areaId];
    return level && area?.missionAreaId === areaId ? area?.shape : null;
}

function scriptConditions(task) {
    const entries = Object.values(task.conditionDict || {}).filter(item => item.condition);
    const checks = entries.map(item => item.condition);
    const main = entries.filter(item => item.isMainObjective);
    const root = main[0]?.condition;
    // Sibling order is not an operand index. Only regroup an unambiguous flat AND or OR.
    if (main.length !== 1 || conditionType(root) !== 'CombineCondition' || root.subConditions?.length) return checks;
    const expr = (root.conditionEvalString || '').replace(/\s/g, '').toLowerCase();
    if (!/^\{\d+\}(and|or)\{\d+\}(?:\1\{\d+\})*$/.test(expr)) return checks;
    const children = checks.filter(item => item !== root);
    const indices = expr.match(/\d+/g).map(Number);
    if (indices.length !== children.length || new Set(indices).size !== children.length ||
        indices.some(i => i >= children.length) || children.some(item => conditionType(item) === 'CombineCondition')) return checks;
    return [{ ...root, subConditions: children }];
}

// A state check in a script is evidence of a relationship, not proof that it grants the mission.
export function relatedScriptChecks(mission, scripts, owned) {
    const results = [];
    for (const { script, scriptId, sceneId } of scripts) {
        const tasks = [];
        for (const task of Object.values(script.taskMap || {})) {
            const checks = scriptConditions(task);
            const relevant = checks.some(check => [...conditions(check)].some(c =>
                constant(c._missionId) === mission.missionId || Object.hasOwn(mission.questDic || {}, constant(c._questId))));
            if (relevant) tasks.push(checks);
        }
        if (!tasks.length && !owned.has(scriptId)) continue;
        const volumes = [];
        if (owned.has(scriptId)) {
            for (const header of script.actionMap?.dataMap?.headerList || []) {
                if (conditionType(header) !== 'OnLeaderEnterTriggerVolume') continue;
                const slot = constant(header._triggerSlotIdFilter);
                const volume = script.triggerVolumes?.[slot];
                if (!volume || volume.slotId !== slot || !Number.isInteger(volume.exitShapeStartIndex)) continue;
                const split = volume.exitShapeStartIndex;
                if (!Array.isArray(volume.shapeList) || split < 1 || split > volume.shapeList.length) continue;
                volumes.push({ enter: volume.shapeList.slice(0, split), exit: volume.shapeList.slice(split) });
            }
        }
        if (tasks.length || volumes.length) results.push({ sceneId, scriptId, tasks, volumes });
    }
    return results;
}
