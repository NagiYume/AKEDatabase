export default function initialize() {
    'use strict';
    window.AKECatalog.mount({
        id: 'tech_tree',
        itemIcons: true,
        showRaw: false,
        createView: options => window.AKETechTreeView.create(options),
        tables: ['FacSTTGroupTable', 'FacSTTCategoryTable', 'FacSTTLayerTable', 'FacSTTNodeTable', 'FacSTTConditionTable', 'FacSTTPackConditionTable', 'FacSTTBuildingDomainLimitTechTable', 'MachineId2MachineTechIdTable', 'FactoryBuildingTable', 'FactoryBuildingItemTable', 'FactoryMachineCrafterTable', 'FactoryMachineCraftModeTable', 'DomainDataTable', 'DungeonTable'],
        primary: ['FacSTTGroupTable', 'FacSTTLayerTable', 'FacSTTNodeTable'],
        build(c) {
            const result = [];
            for (const [source, kind] of [['FacSTTGroupTable', 'plan'], ['FacSTTLayerTable', 'layer'], ['FacSTTNodeTable', 'node']]) {
                for (const [key, row] of c.entries(c.tables[source])) {
                    const plan = kind === 'plan' ? row : c.tables.FacSTTGroupTable[row.groupId];
                    if (!plan) c.issue('missing-reference', 'FacSTTGroupTable', row.groupId, key);
                    const category = c.tables.FacSTTCategoryTable[row.category];
                    result.push({ id: `${kind}:${key}`, key, kind, raw: row,
                        name: c.name(row.groupName || row.name, key), group: c.name(plan?.groupName, row.groupId),
                        search: [c.text(row.desc), c.text(row.unlockDesc), c.text(category?.name)].join(' '), sources: [{ table: source, key }] });
                }
            }
            return result.sort((a, b) => a.group.localeCompare(b.group) || (a.raw.sortId ?? a.raw.order ?? -1) - (b.raw.sortId ?? b.raw.order ?? -1));
        },
        render(entry, c) {
            const r = entry.raw, T = c.tables;
            const ui = window.AKEUI;
            const section = (title, content) => `<section class="ake-ui-section"><header class="ake-ui-section__header"><h3 class="ake-ui-section__title">${c.rich(title)}</h3></header><div class="ake-ui-section__body">${content || c.state()}</div></section>`;
            const meta = rows => ui.metaGrid(rows.map(([label, value]) => ({ label, value: ui.fragment(value) })), { layout: 'auto' }).outerHTML;
            const materials = items => c.items(items, { layout: 'wrap' });
            const links = items => items.length ? `<div class="ake-ui-material__items">${items.join('')}</div>` : c.h(c.t('none'));
            const prerequisites = row => Array.isArray(row.preNode) ? row.preNode : [];
            // Exact composite keys are backed by each machine's declared modes,
            // not inferred by stripping arbitrary suffixes from machine identifiers.
            const machineModes = new Map(c.entries(T.FactoryMachineCrafterTable).flatMap(([buildingId, row]) =>
                (row.modeMap || []).map(mode => [`${buildingId}+${mode.modeName}`, { buildingId, mode: mode.modeName }])));
            const buildingLink = key => {
                const mode = machineModes.get(key);
                const buildingId = T.FactoryBuildingItemTable[key]?.buildingId || mode?.buildingId || key;
                const building = T.FactoryBuildingTable[buildingId];
                if (building) return c.link('factory', `building:${buildingId}`, c.name(building.name, buildingId))
                    + (mode ? ` · ${c.rich(c.name(T.FactoryMachineCraftModeTable[mode.mode]?.machineModeTypeName, mode.mode))}` : '');
                if (T.ItemTable[key]) return c.item(key);
                // Action identifiers (e.g. FacConveyor) are not building IDs.
                c.issue('unmapped-machine-building', 'MachineId2MachineTechIdTable', key, entry.key);
                return c.h(c.name(null, key));
            };
            const techLink = id => {
                const node = T.FacSTTNodeTable[id];
                if (!node) c.issue('missing-reference', 'FacSTTNodeTable', id, entry.key);
                return c.link('tech_tree', `node:${id}`, c.name(node?.name, id));
            };
            const layerLink = id => c.link('tech_tree', `layer:${id}`, c.name(T.FacSTTLayerTable[id]?.name, id));
            const mergedConditions = [...c.list(r.conditions)];
            for (const condition of c.values(entry.kind === 'plan' ? T.FacSTTPackConditionTable : T.FacSTTConditionTable)) {
                if ((entry.kind === 'plan' ? condition.groupId : condition.techId) === entry.key && !mergedConditions.some(row => row.conditionId === condition.conditionId)) mergedConditions.push(condition);
            }
            const descriptions = [r.desc, r.unlockDesc].map(value => c.rich(value)).filter(Boolean);
            let html = descriptions.length
                ? `<section class="ake-ui-section" data-variant="surface"><div class="ake-ui-section__body">${descriptions.join('<br>')}</div></section>`
                : '';
            const conditions = mergedConditions.length ? section(c.t('conditions'), c.conditions(mergedConditions)) : '';
            if (entry.kind === 'plan') {
                html += section(c.t('overview'), meta([
                    [c.t('domain'), c.rich(c.domain(r.domainId))], [c.t('researchCurrency'), c.item(r.costPointType)]
                ]));
                html += conditions;
                const layers = c.entries(T.FacSTTLayerTable).filter(([, row]) => row.groupId === entry.key).sort((a, b) => a[1].order - b[1].order);
                html += section(c.t('layers'), c.table([c.t('name'), c.t('prerequisites'), c.t('cost')], layers.map(([id, row]) => [
                    layerLink(id), row.preLayer ? layerLink(row.preLayer) : '—', materials(row.costItems)
                ])));
            }
            if (entry.kind === 'layer') {
                html += section(c.t('prerequisites'), r.preLayer ? layerLink(r.preLayer) : c.h(c.t('none')));
                html += conditions;
                html += section(c.t('cost'), materials(r.costItems));
            }
            if (entry.kind !== 'node') {
                // Enumerate the node table as well as explicit lists: new unlisted nodes remain visible.
                const ids = new Set([...(r.techIds || []), ...c.entries(T.FacSTTNodeTable).filter(([, row]) => entry.kind === 'plan' ? row.groupId === entry.key : row.layer === entry.key).map(([id]) => id)]);
                html += section(c.t('technologies'), c.table([c.t('name'), c.t('category'), c.t('prerequisites'), c.t('cost')], [...ids].map(id => {
                    const node = T.FacSTTNodeTable[id] || {};
                    const points = `${c.number(node.costPointCount)} ${c.h(c.t('researchPoints'))}`;
                    const costs = c.list(node.costItems);
                    return [techLink(id), c.rich(c.name(T.FacSTTCategoryTable[node.category]?.name, node.category)),
                        links(prerequisites(node).map(techLink)), costs.length ? points + materials(costs) : points];
                })));
            } else {
                const plan = T.FacSTTGroupTable[r.groupId];
                html += section(c.t('overview'), meta([
                    [c.t('plan'), c.link('tech_tree', `plan:${r.groupId}`, c.name(plan?.groupName, r.groupId))],
                    [c.t('layer'), r.layer ? layerLink(r.layer) : '—'],
                    [c.t('category'), c.rich(c.name(T.FacSTTCategoryTable[r.category]?.name, r.category))],
                    [c.t('initiallyUnlocked'), c.h(c.t(r.alreadyUnlock ? 'yes' : 'no'))]
                ]));
                html += section(c.t('prerequisites'), links(prerequisites(r).map(techLink)));
                html += conditions;
                const layer = T.FacSTTLayerTable[r.layer];
                if (layer) html += section(c.t('layers'), meta([
                    [c.t('layer'), layerLink(r.layer)],
                    [c.t('prerequisites'), layer.preLayer ? layerLink(layer.preLayer) : c.h(c.t('none'))],
                    [c.t('cost'), materials(layer.costItems)]
                ]));
                const costs = c.list(r.costItems);
                const cost = plan?.costPointType
                    ? materials([{ id: plan.costPointType, count: r.costPointCount }, ...costs])
                    : c.number(r.costPointCount) + (costs.length ? materials(costs) : '');
                html += section(c.t('cost'), cost);
                html += section(c.t('unlocks'), materials(r.unlockReward));
                const successors = c.entries(T.FacSTTNodeTable).filter(([, row]) => prerequisites(row).includes(entry.key));
                html += section(c.t('nextTechnologies'), links(successors.map(([id]) => techLink(id))));
                const machines = c.entries(T.MachineId2MachineTechIdTable).filter(([, row]) => row.techId === entry.key);
                if (machines.length) html += section(c.t('buildings'), links(machines.map(([id]) => buildingLink(id))));
                const limits = c.values(T.FacSTTBuildingDomainLimitTechTable).flatMap(row => (row.stepTechIds || []).flatMap((id, index) => id === entry.key ? [[c.rich(c.domain(row.domainId)), buildingLink(row.buildingId), c.number(row.baseLimit), c.number(row.stepLimits?.[index])]] : []));
                if (limits.length) html += section(c.t('buildingLimits'), c.table([c.t('domain'), c.t('name'), c.t('baseLimit'), c.t('limit')], limits));
                if (r.action && !c.text(r.unlockDesc) && !r.unlockReward?.length) {
                    c.issue('untranslated-action', 'FacSTTNodeTable', entry.key, r.action.actionType);
                    html += section(c.t('effect'), c.h(c.t('actionType', { value: r.action.actionType })));
                }
            }
            if (r.blackboxIds?.length) html += section(c.t('blackboxes'), links(r.blackboxIds.map(c.dungeon)));
            if (r.adventurebookRewardId) html += section(c.t('rewards'), c.reward(r.adventurebookRewardId));
            return html;
        }
    });
}
