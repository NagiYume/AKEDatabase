function spawnedEnemies(config) {
    const byKey = new Map((config.enemyLibrary || []).map(enemy => [enemy.key, enemy]));
    const enemies = new Set();
    for (const wave of Object.values(config.waveMap || {})) {
        for (const group of Object.values(wave.groupMap || {})) {
            for (const action of Object.values(group.actionMap || {})) {
                if (!action.libraryKey || action.$type?.includes('Pause')) continue;
                const enemy = byKey.get(action.libraryKey);
                if (!enemy?.enemyId || !enemy.enemyLevel) throw new Error(`Invalid spawn in ${config.configId}`);
                enemies.add(`${enemy.enemyId}:${enemy.enemyLevel}`);
            }
        }
    }
    return enemies;
}

function pointerPath(field) {
    return field?.paramSource === 200 && !field.m_variableBind ? field.path : null;
}

// A broken task pointer is never repaired by number proximity. Only report a
// candidate when the battle script, guide group and actual roster all agree.
export async function trainingSpawnerCandidate(scene, team, row, bindings) {
    const expected = new Set((row.enemyIds || []).map((id, index) => `${id}:${row.enemyLevels?.[index]}`));
    if (!expected.size) return null;
    const candidates = [...scene.placements.values()].filter(({ belongLevelScriptId: owner, spawnerId }) =>
        !bindings.has(owner) && scene.stages.get(owner)?.properties?.some(({ value }) =>
            value?.type === 'SpawnerPtr' && value.valueArray?.some(ptr => ptr.valueBit64 === spawnerId)));
    const matches = await Promise.all(candidates.map(async ({ spawnerId, belongLevelScriptId }) => {
        const spawned = spawnedEnemies(await scene.getSpawner(spawnerId));
        if (spawned.size !== expected.size || ![...spawned].every(enemy => expected.has(enemy))) return null;
        const script = await scene.getScript(belongLevelScriptId);
        const guided = script.actionMap?.dataMap?.actionList?.some(node =>
            node.$type === 'Beyond.Gameplay.Actions.ManuallyStartGuideGroup, Gameplay.Beyond' &&
            !node._groupId?.paramSource && !node._groupId?.m_variableBind &&
            node._groupId?.constValue?.startsWith(`guide_${team}_`));
        return guided ? spawnerId : null;
    }));
    const unique = matches.filter(Boolean);
    return unique.length === 1 ? unique[0] : null;
}

// A shared script can monitor every difficulty. A death handler resumes its own
// spawner, so it cannot by itself identify which main encounter owns that spawner.
export async function extraSpawnerIds(mainSpawnerIds, extraStage, extraScript, row, getSpawner) {
    const pointers = (extraStage.properties || []).filter(({ key, value }) =>
        value?.type === 'SpawnerPtr' && /^extraSpawner(?:_|$)/.test(key));
    if (!pointers.length) return [];

    const graph = extraScript.actionMap?.dataMap;
    const headers = graph?.headerList || [];
    const watchesMain = headers.some(node => {
        const field = node._spawnerFilter;
        return node.$type === 'Beyond.Gameplay.Actions.LevelEvent.OnSpawnerEntitySpawn, Gameplay.Beyond' &&
            !field?.paramSource && !field?.m_variableBind && mainSpawnerIds.includes(field?.constValue?.id);
    });
    const mechanics = await window.AKEV3.table('GameMechanicTable');
    const group = mechanics[row.dungeonId]?.gameGroupId;
    if (!watchesMain || !group || (row.dungeonId !== group && !row.dungeonId.startsWith(group + '_'))) {
        throw new Error(`Unresolved extra encounter for ${row.dungeonId}`);
    }
    const key = 'extraSpawner' + row.dungeonId.slice(group.length);
    const seen = new Set();
    const candidates = pointers.map(({ key, value }) => {
        const id = value.valueArray?.[0]?.valueBit64;
        const onDeath = headers.some(node =>
            node.$type === 'Beyond.Gameplay.Actions.LevelEvent.OnSpawnerEntityDie, Gameplay.Beyond' &&
            pointerPath(node._spawnerFilter) === key);
        const resumed = (graph.actionList || []).some(node =>
            node.$type === 'Beyond.Gameplay.Actions.ResumeSpawner, Gameplay.Beyond' &&
            pointerPath(node._spawnerPtr) === key);
        if (!id || value.valueArray.length !== 1 || !onDeath || !resumed ||
            mainSpawnerIds.includes(id) || seen.has(key) || seen.has(id)) {
            throw new Error(`Invalid extra spawner ${key} for ${row.dungeonId}`);
        }
        seen.add(key);
        seen.add(id);
        return { key, id };
    });

    // Require the actual spawn actions to complete the roster uniquely, including levels.
    const expected = new Set((row.enemyIds || []).map((id, i) => `${id}:${row.enemyLevels?.[i]}`));
    const [configs, extras] = await Promise.all([
        Promise.all(mainSpawnerIds.map(id => getSpawner(id))),
        Promise.all(candidates.map(async ({ id }) => spawnedEnemies(await getSpawner(id))))
    ]);
    const main = new Set(configs.flatMap(config => [...spawnedEnemies(config)]));
    const matches = candidates.filter((_, i) => {
        const combined = new Set([...main, ...extras[i]]);
        return main.size && combined.size > main.size && combined.size === expected.size &&
            [...combined].every(enemy => expected.has(enemy));
    });
    if (matches.length !== 1 || matches[0].key !== key) {
        throw new Error(`Ambiguous extra spawner for ${row.dungeonId}`);
    }
    return [matches[0].id];
}
