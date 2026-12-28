import { constant, conditionType, conditions, processingActions, objectiveTrackers } from './mission-flow.js';
import { trackedDialogueBindings } from './mission-tracking.js';
import { instanceScriptIds } from './mission-instances.js';

export const DIALOGUE_KINDS = new Set(['dialog', 'sns', 'radio', 'remotecomm']);
const PLAY_DIALOG_ACTIONS = new Set([
    'StartDialogAction',
    'StartDialogAndTeleportAction',
    'PlayDialogAndHideSceneObjectAction'
]);

export function actionNextIds(action, nodeMap) {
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
    add(action?._failID);
    add(action?._doID);
    add(action?._onBreakID);
    return ids;
}

export function actionDialogId(action) {
    const field = action?._dialogId ?? action?.dialogId;
    const id = typeof field === 'string' ? field : constant(field);
    return typeof id === 'string' ? id : '';
}

// Only follow an explicit, single successor. A fork, guard, server call
// or loop may have different outcomes, even when a node ID is consecutive.
function* straightPath(startId, actions) {
    const visited = new Set();
    let node = actions.get(Number(startId));
    while (node && !visited.has(node)) {
        visited.add(node);
        yield node;
        if (node._nextID == null || node._condition || node.m_extraThreadIDList?.length ||
            ['CallServer', 'Split', 'CheckBoolIfTrue', 'WhileAction', 'IfElseAction'].includes(conditionType(node))) return;
        const next = actionNextIds(node, actions);
        if (next.length !== 1 || next[0] !== Number(node._nextID)) return;
        node = actions.get(next[0]);
    }
}

function nextPlayback(startId, actions) {
    for (const node of straightPath(startId, actions)) {
        const event = eventFromAction(node);
        if (DIALOGUE_KINDS.has(event?.kind)) return event;
    }
}

function downstreamDialogs(startId, actions) {
    const targets = new Set();
    const queue = [Number(startId)];
    const visited = new Set();
    for (const id of queue) {
        if (!actions.has(id) || visited.has(id)) continue;
        visited.add(id);
        const action = actions.get(id);
        const event = eventFromAction(action);
        if (DIALOGUE_KINDS.has(event?.kind)) targets.add(event.id);
        else queue.push(...actionNextIds(action, actions));
    }
    return [...targets];
}

// Action IDs are local to one script. Neither numeric sorting nor a dialogue
// suffix encodes the order of a conversation followed by a call or a radio.
export function levelScriptDialogFlow(scriptEntries) {
    const flow = new Map();
    for (const { script, sceneId, scriptId } of scriptEntries) {
        const graph = script?.actionMap?.dataMap;
        if (!graph?.actionList?.length) continue;
        const actions = new Map(graph.actionList.map(node => [Number(node._ID), node]));
        const add = (id, edge) => {
            if (!flow.has(id)) flow.set(id, []);
            const edges = flow.get(id);
            if (!edges.some(item => item.kind === edge.kind && item.finishId === edge.finishId &&
                item.direct === edge.direct && item.targets.join() === edge.targets.join())) {
                edges.push({ ...edge, sceneId, scriptId });
            }
        };
        for (const header of graph.headerList || []) {
            if (conditionType(header) !== 'OnDialogExit' || header._filterMode === false || constant(header._validate) === false) continue;
            const id = constant(header._filteredDialogId);
            if (!id) continue;
            const finishId = constant(header._filteredFinishId);
            const targets = downstreamDialogs(header._nextID, actions);
            const direct = constant(header._validate) === true && finishId === -1 &&
                targets.length === 1 && nextPlayback(header._nextID, actions)?.id === targets[0];
            add(id, { kind: 'exit', finishId: Number.isInteger(finishId) ? finishId : null, targets, direct });
        }
        for (const action of actions.values()) {
            if (action._nextID == null) continue;
            const from = eventFromAction(action);
            if (!DIALOGUE_KINDS.has(from?.kind)) continue;
            const path = straightPath(action._ID, actions);
            path.next();
            for (const node of path) {
                const to = eventFromAction(node);
                if (!DIALOGUE_KINDS.has(to?.kind)) continue;
                if (from.id !== to.id) add(from.id, { kind: 'chain', targets: [to.id], direct: true });
                break;
            }
        }
    }
    return flow;
}

// A single unguarded predecessor may supply a missing location. Do not
// extend that inference to conditional, ambiguous or cyclic predecessors.
export function inheritScriptStages(flow, stages, acquisition) {
    const incoming = new Map();
    for (const [source, edges] of flow) {
        for (const edge of edges) for (const target of edge.targets) {
            if (!incoming.has(target)) incoming.set(target, new Set());
            incoming.get(target).add(edge.direct ? source : null);
        }
    }
    function origin(id, seen) {
        if (seen.has(id) || acquisition.has(id)) return;
        if (stages.has(id)) return stages.get(id);
        const sources = incoming.get(id);
        if (sources?.size !== 1) return;
        const [source] = sources;
        if (!source) return;
        seen.add(id);
        return origin(source, seen);
    }
    for (const id of incoming.keys()) {
        if (stages.has(id)) continue;
        const quests = origin(id, new Set());
        if (quests?.size === 1) stages.set(id, new Set(quests));
    }
}

// A stage objective identifies a script, not a playback trigger. Only use it
// for reading order when a dialogue in that same script confirms the quest.
export function scriptRadioQuests(steps, events, stages) {
    const scripts = new Map();
    for (const step of steps) {
        if (step.unresolved) continue;
        for (const objective of step.objectives) {
            for (const check of conditions(objective.condition)) {
                if (conditionType(check) !== 'CheckLevelScriptStageReachMax') continue;
                const level = constant(check.levelId);
                const id = constant(check.scriptId)?.scriptId;
                if (!level || !Number.isSafeInteger(id) || id <= 0) continue;
                const key = level + '/' + id;
                if (!scripts.has(key)) scripts.set(key, new Set());
                scripts.get(key).add(step.id);
            }
        }
    }
    const radios = new Map();
    if (!scripts.size) return radios;
    const confirmed = new Map();
    for (const event of events) {
        if (event.kind !== 'dialog') continue;
        const key = event.sceneId + '/' + event.scriptId;
        const quests = scripts.get(key);
        const direct = stages.get(event.id);
        if (quests?.size !== 1 || !direct?.size) continue;
        const [quest] = quests;
        if (direct.size !== 1 || !direct.has(quest)) confirmed.set(key, null);
        else if (!confirmed.has(key)) confirmed.set(key, quest);
    }
    for (const event of events) {
        if (event.kind !== 'radio') continue;
        const quest = confirmed.get(event.sceneId + '/' + event.scriptId);
        if (!radios.has(event.id)) radios.set(event.id, quest);
        else if (radios.get(event.id) !== quest) radios.set(event.id, null);
    }
    return radios;
}

// In the configuration view, re-order only the original slots occupied by
// an unambiguous chain within one step. Cycles and forks keep their slots.
export function orderScriptEntries(entries) {
    const groups = new Map();
    for (const [index, entry] of entries.entries()) {
        if (entry.group) groups.set(entry.group.id, { entry, index, predecessors: [] });
    }
    for (const node of groups.values()) {
        const edges = node.entry.group.transitions || [];
        if (edges.length !== 1 || !edges[0].direct) continue;
        const next = groups.get(edges[0].targets[0]);
        if (!next || next.entry.index !== node.entry.index) continue;
        node.next = next;
        next.predecessors.push(node);
    }
    for (const root of groups.values()) {
        if (root.predecessors.length || !root.next) continue;
        const chain = [root];
        let node = root.next;
        while (node && node.predecessors.length === 1) {
            chain.push(node);
            node = node.next;
        }
        const slots = chain.map(item => item.index).sort((a, b) => a - b);
        slots.forEach((index, i) => { entries[index] = chain[i].entry; });
    }
}

function patrolTargets(mission) {
    const targets = new Map();
    for (const [id, quest] of Object.entries(mission?.questDic || {})) {
        for (const objective of quest.objectiveList || []) {
            if (conditionType(objective.condition) !== 'ReachDestination') continue;
            for (const { npcProxyId, sceneId } of objectiveTrackers(objective)) {
                if (!npcProxyId || !sceneId) continue;
                const key = sceneId + '/' + npcProxyId;
                if (!targets.has(key)) targets.set(key, new Set());
                targets.get(key).add(id);
            }
        }
    }
    return targets;
}

// Follow objectives can run a radio in parallel with the NPC's patrol.
// A split associates them, without imposing a playback order on its arms.
function patrolRadios(actions, targets, sceneId, triggers) {
    if (!targets.size) return;
    for (const split of actions.values()) {
        if (conditionType(split) !== 'Split') continue;
        const patrols = [], radios = [];
        for (const arm of split._idList || []) {
            for (const node of straightPath(arm, actions)) {
                if (conditionType(node) === 'NpcProxyPatrolStart') patrols.push({ arm, id: constant(node._targetProxy) });
                if (eventFromAction(node)?.kind === 'radio') radios.push({ arm, node });
            }
        }
        if (patrols.length !== 1 || !patrols[0].id || radios.length !== 1 || patrols[0].arm === radios[0].arm) continue;
        const quests = targets.get(sceneId + '/' + patrols[0].id);
        if (quests?.size !== 1 || triggers.has(radios[0].node)) continue;
        const [questId] = quests;
        triggers.set(radios[0].node, [{ questId, phase: 'patrol' }]);
    }
}

function focusOpening(actions, triggers) {
    for (const start of actions.values()) {
        if (conditionType(start) !== 'EnterFocusModeFadeOut') continue;
        for (const action of straightPath(start._ID, actions)) {
            if (conditionType(action) === 'EnterFocusModeShowToast') break;
            if (eventFromAction(action) && !triggers.has(action)) triggers.set(action, [{ phase: 'focus' }]);
        }
    }
}

export function eventFromAction(action) {
    const type = conditionType(action);
    let kind, id, titleKey;
    if (PLAY_DIALOG_ACTIONS.has(type)) {
        id = actionDialogId(action);
        kind = id.startsWith('sns_') ? 'sns' : 'dialog';
    } else if (type.startsWith('PlayRadio') || type.startsWith('Play3DRadio')) {
        id = constant(action._radioId);
        kind = 'radio';
    } else if (type === 'PlayRemoteComm') {
        id = constant(action._remoteCommId);
        kind = 'remotecomm';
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

export function missionScriptEvents(row, scriptEntries, ownedScriptIds = new Set(), levelInfo, instances = []) {
    const events = [];
    const tracked = new Map();
    const patrols = patrolTargets(row.mission);
    const focus = instanceScriptIds(instances.filter(item => item.kind === 'focus'), scriptEntries);
    for (const { header, questId } of trackedDialogueBindings(row.mission, scriptEntries, levelInfo)) {
        if (!tracked.has(header)) tracked.set(header, new Set());
        tracked.get(header).add(questId);
    }
    for (const { script, sceneId, scriptId } of scriptEntries) {
        const graph = script.actionMap?.dataMap;
        if (!graph?.actionList?.length) continue;
        const actions = new Map(graph.actionList.map(action => [Number(action._ID), action]));
        const triggers = new Map();
        for (const [action, quests] of processingActions(graph, row.mission, actionNextIds, eventFromAction)) {
            triggers.set(action, [...quests].map(questId => ({ questId, phase: 'processing' })));
        }
        for (const header of graph.headerList || []) {
            if (tracked.has(header)) {
                visitActions(actionNextIds(header, actions), actions, action => {
                    if (!triggers.has(action)) triggers.set(action, []);
                    const links = triggers.get(action);
                    for (const questId of tracked.get(header)) {
                        if (!links.some(link => link.questId === questId)) links.push({ questId, phase: 'tracked' });
                    }
                });
            }
            const type = conditionType(header);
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
        patrolRadios(actions, patrols, sceneId, triggers);
        if (focus.has(scriptId)) focusOpening(actions, triggers);
        for (const action of actions.values()) {
            const event = eventFromAction(action);
            if (!event) continue;
            const bindings = triggers.get(action) || [];
            const inMission = DIALOGUE_KINDS.has(event.kind) &&
                event.id.startsWith(`${event.kind === 'dialog' ? 'dlg' : event.kind}_${row.id}_`);
            if (!bindings.length && !inMission && !ownedScriptIds.has(scriptId)) continue;
            events.push({ ...event, sceneId, scriptId, bindings });
        }
    }
    return events;
}

export function missionClientEvents(row) {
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
