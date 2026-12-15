import { catalogImagePath } from './ake-catalog.js';
import { itemRarityColor } from './item-rarity.js';

import { snapshot, paint, itemList } from './section-changes.js';

export default function initialize() {
    window.AKECatalog.mount(catalogSpec());
}

export function catalogSpec() {
    'use strict';
    // Specializations join by buildingId/id (or table key for keyed maps), never by display name.
    const specifications = [
        ['FactoryPowerPoleTable', 'power'], ['FactoryPowerStationTable', 'power'], ['FactoryHubTable', 'power'],
        ['FactoryStoragerTable', 'storage'], ['FactoryFluidContainerTable', 'storage'], ['FactoryGasContainerTable', 'storage'],
        ['FactoryUndergroundPipeTable', 'logistics'], ['FactoryFluidPumpOutTable', 'fluid'], ['FactoryFluidPumpInTable', 'fluid'],
        ['FactoryFluidSprayTable', 'fluid'], ['FactoryTransmuterTable', 'production'],
        ['FactoryMinerTable', 'mining'], ['FactoryGasMinerTable', 'mining'], ['FactoryBattleTable', 'combat'],
        ['FactoryGridBeltTable', 'logistics'], ['FactoryLiquidPipeTable', 'logistics'], ['FactoryMachineCrafterTable', 'production'],
        ['FactoryFluidValveTable', 'fluid'], ['FactoryLiquidConnectorTable', 'fluid'], ['FactoryLiquidRouterTable', 'fluid'],
        ['FactoryGridRouterTable', 'logistics'], ['FactoryGridConnecterTable', 'logistics'], ['FactoryBoxValveTable', 'logistics'],
        ['FactoryFluidConsumeTable', 'fluid']
    ];
    const recipeIndexes = new WeakMap();
    function machineRecipes(tables, id) {
        if (!recipeIndexes.has(tables)) {
            const index = new Map();
            for (const [key, row] of Object.entries(tables.FactoryMachineCraftTable)) {
                if (!index.has(row.machineId)) index.set(row.machineId, []);
                index.get(row.machineId).push([key, row]);
            }
            recipeIndexes.set(tables, index);
        }
        return recipeIndexes.get(tables).get(id) || [];
    }
    const unitData = row => row.beltData || row.pipeData || row.liquidUnitData || row.gridUnitData || row;
    const numericFields = ['capacity', 'msTransferCD', 'msPerRound', 'powerProvide', 'powerGenerate', 'powerStorageCapacity',
        'autoConnect', 'autoConnectLength', 'defaultCanBeWireStart', 'defaultEnableDiffuser', 'maximumSuply', 'consumeBindings',
        'consumeRate', 'consumeRateUpperLimit', 'attackCost', 'attackRange', 'attackRange1', 'minAttackRange', 'chargeInterval',
        'energyChargeCount', 'energyChargeMillSec', 'energyMax', 'volume', 'hasDroneMode'];
    const buildingFields = ['bandwidth', 'needPower', 'powerConsume', 'liquidEnabled', 'allowPlayerMove', 'canDelete'];
    const energyFields = ['BatteryEnergy', 'fuelEnergy', 'powerProvide', 'progressRound'];

    function properties(row, fieldKeys, dimensions) {
        const fields = fieldKeys.filter(key => row[key] != null).map(key => [key, row[key]]);
        if (dimensions) for (const key of ['width', 'depth', 'height']) fields.push([key, dimensions[key]]);
        return fields;
    }
    function renderProperties(row, fieldKeys, c, diff, prefix, dimensions) {
        const fields = properties(row, fieldKeys, dimensions);
        const grid = window.AKEUI.metaGrid(fields.map(([key, value]) => ({
            label: c.t(fieldKeys.includes(key) ? 'fields.' + key : key),
            value: window.AKEUI.fragment(paint(diff, prefix + key,
                typeof value === 'boolean' ? c.h(c.t(value ? 'yes' : 'no')) : c.number(value),
                typeof value === 'boolean' ? c.h : c.number))
        })), { layout: 'auto' });
        return grid?.outerHTML || '';
    }

    function renderDetailTable(layout, columns, rows) {
        const ui = window.AKEUI;
        const shell = ui.dataTable({ columns, rows: rows.map(row => row.map(value => ui.fragment(value))) });
        const table = shell.querySelector('table');
        table.dataset.factoryLayout = layout;
        table.setAttribute('role', 'table');
        for (const group of [table.tHead, ...table.tBodies]) {
            group.setAttribute('role', 'rowgroup');
            for (const row of group.rows) {
                row.setAttribute('role', 'row');
                for (const cell of row.cells) {
                    if (cell.tagName === 'TH') {
                        cell.setAttribute('role', 'columnheader');
                        continue;
                    }
                    cell.setAttribute('role', 'cell');
                    const label = ui.element('span', 'factory-table-label', columns[cell.cellIndex]);
                    label.setAttribute('aria-hidden', 'true');
                    cell.prepend(label);
                }
            }
        }
        return shell.outerHTML;
    }

    return {
        id: 'factory',
        itemIcons: true,
        showRaw: false,
        tables: ['FactoryBuildingTable', 'FactoryBuildingItemTable', 'FactoryQuickBarTypeTable', ...specifications.map(([name]) => name),
            'FactoryMachineCraftModeTable', 'FactoryMachineCraftGroupTable', 'FactoryMachineCraftTable',
            'FactoryBatteryItemTable', 'FactoryFuelItemTable', 'MachineId2MachineTechIdTable', 'FacSTTNodeTable',
            'FacSTTBuildingDomainLimitTechTable', 'DomainDataTable'],
        primary: ['FactoryBuildingTable', 'FactoryBatteryItemTable', 'FactoryFuelItemTable', ...specifications.map(([name]) => name)],
        build(c) {
            const T = c.tables, buildings = new Map();
            for (const [key, row] of c.entries(T.FactoryBuildingTable)) buildings.set(key, {
                id: `building:${key}`, key, kind: 'building', raw: row, specs: [], itemIds: new Set(), name: c.name(row.name, key),
                group: c.text(T.FactoryQuickBarTypeTable[row.quickBarType]?.name) || c.t('buildingType', { value: row.type ?? '?' }),
                search: c.text(row.desc), sources: [{ table: 'FactoryBuildingTable', key }]
            });
            for (const [source, group] of specifications) for (const [key, row] of c.entries(T[source])) {
                const id = row.buildingId || row.id || key;
                if (!buildings.has(id)) {
                    const data = unitData(row);
                    buildings.set(id, { id: `building:${id}`, key: id, kind: 'building', raw: {}, specs: [], itemIds: new Set(),
                        name: c.name(data.name || T.ItemTable[data.itemId]?.name, id), group: c.t(group), sources: [] });
                    c.issue('specialization-without-building', source, key, id);
                }
                const entry = buildings.get(id);
                entry.specs.push({ source, group, raw: row, prefix: source + "/" + key + "/" });
                entry.sources.push({ table: source, key });
                const itemId = unitData(row).itemId;
                if (itemId) entry.itemIds.add(itemId);
            }
            for (const { buildingId, itemId } of c.values(T.FactoryBuildingItemTable)) {
                if (itemId) buildings.get(buildingId)?.itemIds.add(itemId);
            }
            const rows = [...buildings.values()];
            for (const [source, kind] of [['FactoryBatteryItemTable', 'battery'], ['FactoryFuelItemTable', 'fuel']]) {
                for (const [key, row] of c.entries(T[source])) rows.push({ id: `${kind}:${key}`, key, kind, raw: row,
                    name: c.name(T.ItemTable[row.id || key]?.name, key), group: c.t(kind),
                    itemIds: new Set([row.id || key]), sources: [{ table: source, key }] });
            }
            for (const row of rows) {
                if (row.itemIds.size !== 1) continue;
                const [itemId] = row.itemIds;
                const item = T.ItemTable[itemId];
                if (!item) continue;
                const { rarity } = item;
                if (itemRarityColor(rarity)) row.directoryAccent = { type: 'rarity', value: Number(rarity) };
                const icon = catalogImagePath('itemiconbig', item.iconId);
                if (!icon) continue;
                row.icon = icon;
                row.identityItem = { id: itemId, icon, rarity, label: c.name(item.name, itemId) };
            }
            return rows.sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
        },
        snapshot(entry, c) {
            const T = c.tables, r = entry.raw;
            const view = snapshot(entry.id, entry.name, { base: r, specs: Object.fromEntries(entry.specs?.map(s => [s.prefix, s.raw]) || []) });
            const { put } = view;
            put('name', entry.name);
            const add = (row, keys, prefix, range) => {
                for (const [key, value] of properties(row, keys, range)) {
                    put(prefix + key, typeof value === 'boolean' ? c.t(value ? 'yes' : 'no') : value,
                        'number', c.t(keys.includes(key) ? 'fields.' + key : key));
                }
            };
            if (entry.kind !== 'building') {
                add(r, energyFields, '');
                return view;
            }
            put('desc', c.text(r.desc));
            add(r, buildingFields, '', r.range);
            for (const { raw, prefix } of entry.specs) {
                const data = unitData(raw);
                add(data, numericFields, prefix);
                for (const field of ['normalDesc', 'overloadDesc']) put(prefix + field, c.text(data[field]));
                if (typeof data.consumeItem === 'string' && data.consumeItem)
                    put(prefix + 'consume', itemList(T, [data.consumeItem]), 'reward', c.t('consumes'));
                for (const key of ['validItemIds', 'liquidable', 'enableLiquidIds'])
                    put(prefix + key, itemList(T, data[key]), 'relation', c.t('supportedItems'));
                for (const row of data.mineable || []) {
                    const put = view.child(prefix + 'mine/' + row.miningItemId);
                    const label = itemList(T, [row.miningItemId]);
                    put(prefix + row.miningItemId, row.produceRate, 'number', label);
                    put(prefix + 'cost/' + row.miningItemId, row.consumeItem?.id && itemList(T, [row.consumeItem]), 'reward', label);
                }
                for (const mode of data.modeMap || []) {
                    const put = view.child(prefix + 'mode/' + mode.modeName);
                    const info = T.FactoryMachineCraftModeTable[mode.modeName];
                    const label = c.text(info?.machineModeTypeName);
                    put(prefix + 'mode/' + mode.modeName, label);
                    put(prefix + 'desc/' + mode.modeName, c.text(info?.machineModeTypeDes), 'text', label);
                    const enabled = data.modeUnlockDefaultMap?.[mode.modeName];
                    put(prefix + 'initial/' + mode.modeName, enabled == null ? c.t('unavailable') : c.t(enabled ? 'yes' : 'no'), 'relation', label);
                    put(prefix + 'cycle/' + mode.modeName, T.FactoryMachineCraftGroupTable[mode.groupName]?.msPerRound, 'number', c.t('cycleMs'));
                }
            }
            const tech = T.MachineId2MachineTechIdTable[entry.key]?.techId;
            put('tech', c.text(T.FacSTTNodeTable[tech]?.name), 'relation', c.t('unlockTechnology'));
            for (const [key, recipe] of machineRecipes(T, entry.key)) {
                const put = view.child('recipe/' + key);
                put('recipe/' + key, c.text(recipe.formulaDesc), 'text', c.t('recipes'));
                put('products/' + key, itemList(T, (recipe.outcomes || []).flatMap(group => group.group || []).map(x => x.id)), 'relation', c.t('products'));
            }
            return view;
        },
        detailHeaderOptions(entry) {
            const ui = window.AKEUI;
            const tags = ui.element('div', 'ake-ui-detail-badges');
            const group = ui.filterBadge('factoryGroupFilter', entry.group, { label: entry.group });
            if (group) tags.appendChild(group);
            const item = entry.identityItem;
            const icon = item && ui.entryLink({ plugin: 'v3_item', id: item.id, label: item.label, title: item.label,
                attributes: { 'aria-label': item.label },
                content: ui.materialItem({ variant: 'square', icon: item.icon, rarity: item.rarity }) });
            return { subtitle: undefined, content: group ? tags : undefined, icon, iconClassName: 'ake-ui-detail-media ake-ui-detail-media--item' };
        },
        render(entry, c) {
            const T = c.tables, r = entry.raw;
            const section = (title, html) => html ? window.AKEUI.section({ title, content: window.AKEUI.fragment(html) }).outerHTML : '';
            const itemLinks = (ids, label) => ids.length
                ? `<div class="ake-ui-material__items">${label ? `<span class="factory-material-label">${c.h(label)}</span>` : ''}${ids.map(id => c.item(id)).join('')}</div>`
                : '—';
            const relatedItems = [...entry.itemIds].filter(id => id !== entry.identityItem?.id);
            const links = relatedItems.length ? section(c.t('buildingItems'), itemLinks(relatedItems)) : '';
            if (entry.kind !== 'building') {
                return section(c.t('specifications'), renderProperties(r, energyFields, c, entry.diff, '')) + links + c.raw(r);
            }
            const description = paint(entry.diff, 'desc', c.rich(r.desc));
            let html = description ? `<div class="ake-ui-detail-description">${description}</div>` : '';
            html += section(c.t('specifications'), renderProperties(r, buildingFields, c, entry.diff, '', r.range)) + links;
            for (const spec of entry.specs) {
                const data = unitData(spec.raw);
                let content = renderProperties(data, numericFields, c, entry.diff, spec.prefix);
                content += paint(entry.diff, spec.prefix + 'normalDesc', c.rich(data.normalDesc)) + paint(entry.diff, spec.prefix + 'overloadDesc', c.rich(data.overloadDesc));
                const specialPorts = [...(spec.raw.inputPorts || []).map((port, index) => ({ ...port, index, direction: 'input' })), ...(spec.raw.outputPorts || []).map((port, index) => ({ ...port, index, direction: 'output' }))];
                if (specialPorts.length) content += c.table([c.t('direction'), c.t('port'), c.t('position')], specialPorts.map(port => [
                    c.h(c.t(port.direction)), c.number(port.index), port.position ? [port.position.x, port.position.y, port.position.z].map(c.number).join(' / ') : '—'
                ]));
                if (spec.raw.range) content += c.table([c.t('rangeX'), c.t('rangeY'), c.t('rangeZ')], [[spec.raw.range.x, spec.raw.range.y, spec.raw.range.z].map(c.number)]);
                if (data.rangeExtend) content += c.table([c.t('rangeX'), c.t('rangeY'), c.t('rangeZ')], [[data.rangeExtend.x, data.rangeExtend.y, data.rangeExtend.z].map(c.number)]);
                if (data.consumeItem && typeof data.consumeItem === 'string') content += paint(entry.diff, spec.prefix + 'consume', itemLinks([data.consumeItem], c.t('consumes')));
                for (const field of ['validItemIds', 'liquidable', 'enableLiquidIds']) {
                    const ids = data[field];
                    if (ids?.length) content += paint(entry.diff, spec.prefix + field, itemLinks(ids, c.t('supportedItems')));
                }
                if (data.mineable?.length) content += c.table([c.t('item'), c.t('productionPerCycle'), c.t('consumes')], data.mineable.map(row => [c.item(row.miningItemId), paint(entry.diff, spec.prefix + row.miningItemId, c.number(row.produceRate), c.number), row.consumeItem?.id ? paint(entry.diff, spec.prefix + 'cost/' + row.miningItemId, c.items([row.consumeItem])) : '—']));
                if (data.modeMap?.length) content += renderDetailTable('mode', [c.t('mode'), c.t('description'), c.t('initiallyUnlocked'), c.t('cycleMs')], data.modeMap.map(mode => {
                    const modeInfo = T.FactoryMachineCraftModeTable[mode.modeName];
                    if (!modeInfo) c.issue('unmapped-mode', 'FactoryMachineCraftModeTable', mode.modeName, entry.key);
                    return [paint(entry.diff, spec.prefix + 'mode/' + mode.modeName, c.rich(c.name(modeInfo?.machineModeTypeName, mode.modeName))), paint(entry.diff, spec.prefix + 'desc/' + mode.modeName, c.rich(modeInfo?.machineModeTypeDes)) || '—',
                        paint(entry.diff, spec.prefix + 'initial/' + mode.modeName, c.h(data.modeUnlockDefaultMap?.[mode.modeName] === undefined ? c.t('unavailable') : c.t(data.modeUnlockDefaultMap[mode.modeName] ? 'yes' : 'no'))),
                        paint(entry.diff, spec.prefix + 'cycle/' + mode.modeName, c.number(T.FactoryMachineCraftGroupTable[mode.groupName]?.msPerRound), c.number)];
                }));
                html += section(c.t(spec.group), content);
            }
            const ports = [...(r.inputPorts || []).map(port => ({ ...port, direction: 'input' })), ...(r.outputPorts || []).map(port => ({ ...port, direction: 'output' }))];
            if (ports.length) html += section(c.t('ports'), c.table([c.t('direction'), c.t('port'), c.t('connection'), c.t('position')], ports.map(port => [
                c.h(c.t(port.direction)), c.number(port.index), c.h(c.t(port.isPipe ? 'pipe' : 'belt')),
                port.trans?.position ? [port.trans.position.x, port.trans.position.y, port.trans.position.z].map(c.number).join(' / ') : '—'
            ])));
            const techId = T.MachineId2MachineTechIdTable[entry.key]?.techId;
            if (techId) html += section(c.t('unlockTechnology'), paint(entry.diff, 'tech', c.link('tech_tree', `node:${techId}`, c.name(T.FacSTTNodeTable[techId]?.name, techId))));
            if (r.placeDomains?.length || r.recommendDomains?.length) html += section(c.t('domains'), c.table([c.t('allowedDomains'), c.t('recommendedDomains')], [[
                (r.placeDomains || []).map(id => c.h(c.domain(id))).join(' · ') || '—', (r.recommendDomains || []).map(id => c.h(c.domain(id))).join(' · ') || '—'
            ]]));
            const limits = c.values(T.FacSTTBuildingDomainLimitTechTable).filter(row => row.buildingId === entry.key);
            if (limits.length) html += section(c.t('buildingLimits'), c.table([c.t('domain'), c.t('baseLimit'), c.t('unlockTechnology'), c.t('limit')], limits.flatMap(row => (row.stepTechIds || []).map((id, index) => [
                c.rich(c.domain(row.domainId)), c.number(row.baseLimit), c.link('tech_tree', `node:${id}`, c.name(T.FacSTTNodeTable[id]?.name, id)), c.number(row.stepLimits?.[index])
            ]))));
            const recipes = machineRecipes(T, entry.key);
            if (recipes.length) html += section(c.t('recipes'), `<p>${c.h(c.t('recipeDetailsHint'))}</p>` + renderDetailTable('recipe', [c.t('description'), c.t('products')], recipes.map(([key, row]) => [
                paint(entry.diff, 'recipe/' + key, c.rich(row.formulaDesc)) || '—', paint(entry.diff, 'products/' + key, itemLinks((row.outcomes || []).flatMap(group => group.group || []).map(output => output.id)))
            ])));
            if (c.hidden()) html += c.raw({ FactoryBuildingTable: r, specializations: entry.specs.map(({ source, raw }) => ({ table: source, data: raw })) });
            return html;
        }
    };
}
