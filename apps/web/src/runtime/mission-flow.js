function branchSuffix(index) {
    let suffix = '';
    for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
        suffix = String.fromCharCode(65 + (n - 1) % 26) + suffix;
    }
    return suffix;
}

// The main path may start downstream of a required quest. It only breaks ties within a layer.
export function questFlow(mission) {
    const ranks = new Map((mission?.mainPathQuests || []).map((id, i) => [id, i]));
    const nodes = new Map(Object.entries(mission?.questDic || {}).map(([id, quest]) => {
        const previous = [...new Set(quest.prevQuestIdList || [])];
        return [id, { id, quest: { ...quest, id }, previous, next: [], remaining: previous.length }];
    }));
    for (const node of nodes.values()) {
        for (const id of node.previous) nodes.get(id)?.next.push(node.id);
    }
    const compare = (a, b) => (ranks.get(a.id) ?? Infinity) - (ranks.get(b.id) ?? Infinity)
        || (a.quest.flowIndex ?? 0) - (b.quest.flowIndex ?? 0)
        || a.id.localeCompare(b.id, 'en', { numeric: true });
    let ready = [...nodes.values()].filter(node => !node.remaining);
    const ordered = [];
    const byId = new Map();
    function append(node, marker, unresolved = false) {
        const step = { id: node.id, quest: node.quest, objectives: node.quest.objectiveList || [],
            previous: node.previous, next: node.next, marker, unresolved, index: ordered.length };
        ordered.push(step);
        byId.set(node.id, step);
    }
    for (let layer = 1; ready.length; layer++) {
        const batch = ready.sort(compare);
        ready = [];
        batch.forEach((node, index) => {
            append(node, String(layer) + (batch.length > 1 ? branchSuffix(index) : ''));
            for (const id of node.next) {
                const successor = nodes.get(id);
                if (--successor.remaining === 0) ready.push(successor);
            }
        });
    }
    // Missing predecessors and cycles cannot be assigned a reliable position.
    const unresolved = [...nodes.values()].filter(node => !byId.has(node.id));
    unresolved.sort(compare).forEach((node, i) => append(node, '?' + (i + 1), true));
    if (unresolved.length) console.warn('Unresolved mission dependencies', mission.missionId, unresolved);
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

export async function loadMissionLocations(row, scriptArea = false) {
    const mode = row.meta?.acceptMode;
    const names = [];
    const needsAreas = scriptArea || mode?.mode === 'EnterArea' || Object.values(row.mission.questDic || {}).some(quest =>
        [quest.failedCondition, ...(quest.objectiveList || []).map(o => o.condition)].some(root =>
            [...conditions(root)].some(c => conditionType(c) === 'ReachDestination')));
    if (needsAreas) names.push('LevelBasicInfoTable', 'MissionAreaTable');
    if (mode?.modeInfo?.npcProxyId) names.push('NpcProxyTable', 'NpcProxyExDataTable');
    const data = {};
    await Promise.all(names.map(async name => {
        try {
            data[name] = await window.akeDataLoader.loadJson(`/public/Json/GameplayConfig/${name}.json`, { priority: 'dependency', revalidate: true });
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
