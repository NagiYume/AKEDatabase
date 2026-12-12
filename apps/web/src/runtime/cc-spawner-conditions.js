function kind(node) {
    return node?.$type?.split(',')[0].split('.').pop();
}

function constant(field) {
    if (!field?.paramSource && !field?.m_variableBind) return field?.constValue;
}

// Follow only the non-zero global Buff checks executed when the script starts.
function activationEvents(graph, nodes) {
    const events = new Map();
    for (const header of graph.headerList || []) {
        if (kind(header) !== 'OnScriptActive') continue;
        const count = nodes.get(header._nextID);
        if (kind(count) !== 'CheckGlobalBuffStackCount') continue;
        const check = nodes.get(count._nextID);
        if (kind(check) !== 'CheckBoolIfTrue') continue;
        const compare = nodes.get(check._value?.idRef);
        if (kind(compare) !== 'IntCompare' || constant(compare._comparer) !== 'NotEqual' ||
            constant(compare._valueB) !== 0 || !count._globalBuffStackCount?.path ||
            compare._valueA?.path !== count._globalBuffStackCount.path) continue;
        const target = nodes.get(check._nextID);
        if (kind(target) !== 'RaiseCustomLevelEvent') continue;
        const event = constant(target._eventKey)?.toLowerCase();
        const buff = constant(count._globalBuffId)?.id;
        if (event && buff) events.set(event, events.has(event) && events.get(event) !== buff ? null : buff);
    }
    return events;
}

function actualEnemies(config) {
    const library = new Map((config?.enemyLibrary || []).map(enemy => [enemy.key, enemy]));
    const result = [];
    for (const wave of Object.values(config?.waveMap || {})) {
        for (const group of Object.values(wave.groupMap || {})) {
            for (const action of Object.values(group.actionMap || {})) {
                if (action.spawnCount > 0 && library.has(action.libraryKey)) result.push(library.get(action.libraryKey));
            }
        }
    }
    return result;
}

// Each pause can repeat the same branch. Require all observed ResumeSpawner
// trees to agree. A previously unseen tree leaves every configuration visible.
function resolveMain(graph, nodes, configIds, getTag) {
    const trees = new Map();
    for (const node of graph.actionList || []) {
        if (node._condition?.path !== 'isEliteLevelup') continue;
        const branches = [];
        const visited = new Set();
        let current = node;
        while (kind(current) === 'IfElseAction' && !visited.has(current)) {
            visited.add(current);
            const target = nodes.get(current._onTrueID);
            const match = /^isEliteLevelup(_\d+)?$/.exec(current._condition?.path);
            if (!match || current._condition.paramSource !== 300 || kind(target) !== 'ResumeSpawner') break;
            const id = configIds[constant(target._spawnerPtr)?.id];
            branches.push({ id, tagId: getTag('elite_levelup' + (match[1] || ''), id) });
            current = nodes.get(current._onFalseID);
        }
        if (!branches.length) continue;
        if (kind(current) !== 'ResumeSpawner') return {};
        const main = configIds[constant(current._spawnerPtr)?.id];
        const tagIds = branches.map(branch => branch.tagId);
        if (!main || branches.some(branch => !branch.id || !branch.tagId) ||
            new Set([main, ...branches.map(branch => branch.id)]).size !== branches.length + 1) return {};
        const tree = { [main]: { role: 'default', tagId: tagIds[0], tagIds, activeWhenSelected: false, inferred: true } };
        for (const { id, tagId } of branches) {
            tree[id] = { role: 'alternate', tagId, activeWhenSelected: true, inferred: true };
        }
        trees.set(JSON.stringify(tree), tree);
    }
    return trees.size === 1 ? trees.values().next().value : {};
}

export function ccSpawnerConditions(dungeon, tags, offered) {
    const { graph, configIds } = dungeon.contractScript || {};
    if (!graph || !configIds) return {};
    const nodes = new Map([...(graph.actionList || []), ...(graph.getterList || [])].map(node => [node._ID, node]));
    const events = activationEvents(graph, nodes);
    const configs = dungeon.SpawnerConfig || {};
    const getTag = (event, configId) => {
        const buff = events.get(event);
        if (!buff || !configs[configId]) return;
        const matches = Object.keys(offered).filter(id => tags[id]?.tagTerms?.some(term => term.buffId === buff));
        if (matches.length === 1) return matches[0];
        // The second contract has no published tagTerms for this option. The
        // description and the extra half-HP spawn agree. Never synthesize a Buff.
        if (!matches.length && dungeon.dungeonId === 'indie_contract002' && offered['112303'] &&
            tags['112303'] && !tags['112303'].tagTerms?.length && buff === 'global_buff_cc_level_extra_jzogre' &&
            actualEnemies(configs[configId]).some(enemy => enemy.bornBuffList?.some(item =>
                item.buffId === 'buff_cc_eny_0113_jzogre_extra_half_hp'))) return '112303';
    };
    const result = resolveMain(graph, nodes, configIds, getTag);
    // The side encounter goes through CallServer, separate from the main branch.
    const extras = Object.keys(configs).filter(id => {
        const enemies = actualEnemies(configs[id]);
        return !result[id] && enemies.length && enemies.every(enemy => enemy.enemyId === 'eny_0112_jzmonk_cc');
    });
    if (extras.length === 1) {
        const tagId = getTag('jzmonk_extra', extras[0]);
        if (tagId) result[extras[0]] = { role: 'additional', tagId, activeWhenSelected: true, inferred: true };
    }
    return result;
}
