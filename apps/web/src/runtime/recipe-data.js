export const RECIPE_TABLES = [
    'ItemTable',
    'FactoryMachineCraftTable',
    'FactoryMachineCraftGroupTable',
    'FactoryManualCraftTable',
    'FactoryHubCraftTable',
    'FactoryBuildingTable',
    'FactoryEnvDisplayTable',
    'EquipFormulaTable',
    'EquipFormulaChainTable',
    'SpaceshipGrowCabinFormulaTable',
    'SpaceshipGrowCabinSeedFormulaTable',
    'SpaceshipManufactureFormulaTable',
    'FactoryFuelItemTable',
    'FactoryPowerStationTable',
    'FactoryMinerTable',
    'FactoryGasMinerTable',
    'FactoryFluidPumpInTable',
    'FactoryFluidConsumeItemTable',
    'FactoryFluidConsumeTable',
    'FactoryVaporizerTable'
];

export function entries(value) {
    if (Array.isArray(value)) return value.map((row, index) => [String(row?.id || index), row || {}]);
    return Object.entries(value || {});
}

export function list(value) {
    if (Array.isArray(value)) return value;
    if (value && typeof value === 'object') return Object.values(value);
    return [];
}

export function number(value, fallback) {
    const result = Number(value);
    return Number.isFinite(result) ? result : (fallback ?? 0);
}

function flattenBundles(value) {
    return list(value).flatMap(row => Array.isArray(row?.group) ? row.group : [row]).map(row => {
        const id = row?.id || row?.itemId || row?.itemID;
        if (!id) return null;
        const rawCount = row?.count ?? row?.num ?? row?.itemCount ?? row?.amount ?? 1;
        return { id: String(id), count: number(rawCount, 1) };
    }).filter(Boolean);
}

export function formatNumber(value) {
    const numeric = number(value, 0);
    return Number.isInteger(numeric)
        ? numeric.toLocaleString()
        : numeric.toLocaleString(undefined, { maximumFractionDigits: 3 });
}

export function spaceshipRecipeItems(row, kind) {
    const items = (id, count = 1) => id ? [{ id: String(id), count: number(count, 1) }] : [];
    if (kind === 'grow') {
        return {
            inputs: items(row.seedItemId, row.seedItemCount),
            outputs: items(row.outcomeItemId, row.outcomeItemCount)
        };
    }
    if (kind === 'seed') {
        return {
            inputs: items(row.materialItemId, row.materialItemCount),
            outputs: items(row.outcomeseedItemId, row.outcomeseedItemCount)
        };
    }
    return { inputs: [], outputs: items(row.outcomeItemId) };
}

export function normalizeRecipes(tables, environmentTextTable) {
    const [
        itemTable,
        machineCrafts,
        machineGroups,
        manualCrafts,
        hubCrafts,
        buildings,
        environments,
        equipFormulas,
        equipChains,
        growFormulas,
        seedFormulas,
        spaceshipFormulas,
        fuelItems,
        powerStations,
        miners,
        gasMiners,
        fluidPumps,
        fluidConsumeItems,
        fluidConsumes,
        vaporizers
    ] = tables;
    const tableText = window.AKEV3.text;
    const t = window.akeI18n.scope('modules.misc.recipeFlowViewer');
    const recipes = [];

    function environmentInfo(value, environments) {
        return window.AKEV3.factoryEnvironment(value, environments, environmentTextTable);
    }

    function addRecipe(recipe) {
        const inputs = (recipe.inputs || []).filter(entry => entry?.id);
        const outputs = (recipe.outputs || []).filter(entry => entry?.id);
        if (!inputs.length && !outputs.length) return;
        recipes.push({
            recipeId: String(recipe.recipeId || ''),
            kind: recipe.kind || '',
            kindOrder: number(recipe.kindOrder, 99),
            inputOrder: number(recipe.inputOrder, recipe.kindOrder ?? 99),
            name: recipe.name || '',
            inputs,
            outputs,
            meta: recipe.meta || '',
            environment: recipe.environment && typeof recipe.environment === 'object'
                ? recipe.environment : null,
            durationMs: number(recipe.durationMs, 0),
            destination: recipe.destination || '',
            facilityId: String(recipe.facilityId || ''),
            facilityName: recipe.facilityName || '',
            facilityIconId: recipe.facilityIconId || '',
            isEquipment: recipe.isEquipment === true,
            isSummary: recipe.isSummary === true,
            summaryText: recipe.summaryText || '',
            sortId1: number(recipe.sortId1, 999999),
            sortId2: number(recipe.sortId2, 999999)
        });
    }

    entries(machineCrafts).forEach(([recipeId, row]) => {
        const group = machineGroups?.[String(row.formulaGroupId)] || {};
        const building = buildings?.[String(row.machineId)] || {};
        const environment = environmentInfo(row.gasEnv, environments);
        const meta = [
            tableText(building.name, row.machineId || ''),
            environment?.name
        ].filter(Boolean).join(' / ');
        addRecipe({
            recipeId,
            kind: t('kinds.machine', null, 'Machine'),
            kindOrder: 10,
            inputOrder: 20,
            name: tableText(row.formulaDesc, ''),
            inputs: flattenBundles(row.ingredients),
            outputs: flattenBundles(row.outcomes),
            meta,
            environment,
            durationMs: number(row.progressRound, 0) * number(group.msPerRound, 0),
            facilityId: row.machineId,
            facilityName: tableText(building.name, row.machineId || ''),
            facilityIconId: building.iconOnPanel || '',
            sortId1: row.sortId
        });
    });

    entries(manualCrafts).forEach(([recipeId, row]) => {
        addRecipe({
            recipeId,
            kind: t('kinds.manual', null, 'Manual'),
            kindOrder: 30,
            inputOrder: 40,
            name: tableText(row.name, ''),
            inputs: flattenBundles(row.ingredients),
            outputs: flattenBundles(row.outcomes),
            sortId1: row.sortId
        });
    });

    entries(hubCrafts).forEach(([recipeId, row]) => {
        addRecipe({
            recipeId,
            kind: t('kinds.hub', null, 'Hub'),
            kindOrder: 20,
            inputOrder: 30,
            name: tableText(row.name, ''),
            inputs: flattenBundles(row.ingredients),
            outputs: flattenBundles(row.outcomes),
            meta: row.usableLevel ? t('usableLevel', { level: row.usableLevel }, 'Unlock level ' + row.usableLevel) : '',
            sortId1: row.sortId
        });
    });

    entries(equipFormulas).forEach(([formulaId, row]) => {
        window.AKEV3.equipmentRecipeVariants(formulaId, row, equipChains).forEach(variant => {
            const outputId = row.outcomeEquipId;
            if (!outputId) return;
            const outputName = tableText(itemTable[outputId]?.name, outputId);
            const level = row.level ? t('equipmentLevel', { level: row.level }, 'Level ' + row.level) : '';
            const chainName = t('equipmentChain', { chain: variant.chainId }, 'Chain ' + variant.chainId);
            addRecipe({
                recipeId: variant.recipeId,
                kind: t('kinds.equipment', null, 'Equipment'),
                kindOrder: 40,
                inputOrder: 70,
                name: outputName + ' ' + chainName,
                inputs: variant.inputs,
                outputs: variant.outputs,
                meta: level,
                isEquipment: true
            });
        });
    });

    entries(growFormulas).forEach(([recipeId, row]) => {
        addRecipe({
            recipeId,
            kind: t('kinds.grow', null, 'Grow cabin'),
            kindOrder: 70,
            inputOrder: 80,
            name: tableText(row.name, ''),
            ...spaceshipRecipeItems(row, 'grow'),
            meta: row.level ? t('facilityLevel', { level: row.level }, 'Level ' + row.level) : '',
            durationMs: number(row.totalProgress, 0)
        });
    });

    entries(seedFormulas).forEach(([recipeId, row]) => {
        addRecipe({
            recipeId,
            kind: t('kinds.seed', null, 'Seed collection'),
            kindOrder: 71,
            inputOrder: 81,
            name: tableText(row.name, ''),
            ...spaceshipRecipeItems(row, 'seed'),
            meta: row.level ? t('facilityLevel', { level: row.level }, 'Level ' + row.level) : ''
        });
    });

    entries(spaceshipFormulas).forEach(([recipeId, row]) => {
        addRecipe({
            recipeId,
            kind: t('kinds.spaceship', null, 'Spaceship'),
            kindOrder: 72,
            inputOrder: 82,
            name: tableText(row.name, ''),
            ...spaceshipRecipeItems(row, 'manufacture'),
            meta: row.level ? t('facilityLevel', { level: row.level }, 'Level ' + row.level) : '',
            durationMs: number(row.totalProgress, 0)
        });
    });

    entries(miners).forEach(([buildingId, row]) => {
        const building = buildings?.[String(buildingId)] || {};
        list(row.mineable).forEach((mineable, index) => {
            const outputId = mineable?.miningItemId;
            if (!outputId) return;
            const inputs = [];
            const consumeId = mineable.consumeItem?.id;
            const consumeCount = number(mineable.consumeItem?.count, 0);
            if (consumeId && consumeCount > 0) inputs.push({ id: String(consumeId), count: consumeCount });
            const separator = String(outputId).indexOf('_');
            if (separator >= 0) inputs.push({
                id: 'item_minepoint' + String(outputId).slice(separator),
                count: 1
            });
            addRecipe({
                recipeId: 'source:miner:' + buildingId + ':' + outputId + ':' + index,
                kind: t('kinds.miner', null, 'Mining'),
                kindOrder: 40,
                inputOrder: 50,
                name: t('sourceMining', null, 'Mining source'),
                inputs,
                outputs: [{ id: String(outputId), count: 1 }],
                meta: tableText(building.name, buildingId),
                durationMs: number(row.msPerRound, 0) / Math.max(0.001, number(mineable.produceRate, 1)),
                facilityId: buildingId,
                facilityName: tableText(building.name, buildingId),
                facilityIconId: building.iconOnPanel || '',
                sortId1: itemTable[outputId]?.sortId1,
                sortId2: itemTable[outputId]?.sortId2
            });
        });
    });

    entries(gasMiners).forEach(([buildingId, row]) => {
        const building = buildings?.[String(buildingId)] || {};
        list(row.mineable).forEach((mineable, index) => {
            const outputId = mineable?.miningItemId;
            if (!outputId) return;
            const marker = String(outputId).indexOf('gas');
            if (marker < 0) return;
            addRecipe({
                recipeId: 'source:gas:' + buildingId + ':' + outputId + ':' + index,
                kind: t('kinds.gasMiner', null, 'Gas collection'),
                kindOrder: 50,
                inputOrder: 51,
                name: t('sourceGas', null, 'Gas source'),
                inputs: [{ id: 'item_gaspoint' + String(outputId).slice(marker + 3), count: 1 }],
                outputs: [{ id: String(outputId), count: 1 }],
                meta: tableText(building.name, buildingId),
                durationMs: number(row.msPerRound, 0),
                facilityId: buildingId,
                facilityName: tableText(building.name, buildingId),
                facilityIconId: building.iconOnPanel || '',
                sortId1: itemTable[outputId]?.sortId1,
                sortId2: itemTable[outputId]?.sortId2
            });
        });
    });

    entries(fluidPumps).forEach(([buildingId, row]) => {
        const building = buildings?.[String(buildingId)] || {};
        list(row.enableLiquidIds).forEach((outputId, index) => {
            const liquidId = String(outputId || '');
            const marker = liquidId.indexOf('liquid');
            if (marker < 0) return;
            const pointId = 'item_liquidpoint' + liquidId.slice(marker + 6);
            if (!itemTable[pointId]) return;
            addRecipe({
                recipeId: 'source:pump:' + buildingId + ':' + liquidId + ':' + index,
                kind: t('kinds.pump', null, 'Liquid pump'),
                kindOrder: 60,
                inputOrder: 52,
                name: t('sourceLiquid', null, 'Liquid source'),
                inputs: [{ id: pointId, count: 1 }],
                outputs: [{ id: liquidId, count: 1 }],
                meta: tableText(building.name, buildingId),
                durationMs: number(row.msPerRound, 0),
                facilityId: buildingId,
                facilityName: tableText(building.name, buildingId),
                facilityIconId: building.iconOnPanel || '',
                sortId1: itemTable[liquidId]?.sortId1,
                sortId2: itemTable[liquidId]?.sortId2
            });
        });
    });

    entries(fluidConsumeItems).forEach(([itemId, row]) => {
        list(row.buildingIds).forEach((buildingId, index) => {
            const consume = fluidConsumes?.[String(buildingId)] || {};
            const building = buildings?.[String(buildingId)] || {};
            addRecipe({
                recipeId: 'use:fluid:' + itemId + ':' + buildingId + ':' + index,
                kind: t('kinds.fluid', null, 'Fluid use'),
                kindOrder: 85,
                inputOrder: 50,
                name: t('fluidConsume', null, 'Fluid consumption'),
                inputs: [{ id: String(itemId), count: 1 }],
                outputs: [],
                meta: tableText(building.name, buildingId),
                durationMs: number(consume.msPerRound, 0),
                destination: t('consumed', null, 'Consumed by facility'),
                facilityId: buildingId,
                facilityName: tableText(building.name, buildingId),
                facilityIconId: building.iconOnPanel || ''
            });
        });
    });

    entries(vaporizers).forEach(([buildingId, row]) => {
        const building = buildings?.[String(buildingId)] || {};
        list(row.groups).forEach((group, index) => {
            if (!group?.consumeItem) return;
            const environment = environmentInfo(group.genEnv, environments);
            const meta = [
                environment?.name,
                t('consumeRate', { rate: group.consumeRate }, 'Rate ' + number(group.consumeRate, 0))
            ].filter(Boolean).join(' / ');
            addRecipe({
                recipeId: 'use:vaporizer:' + buildingId + ':' + index,
                kind: t('kinds.vaporizer', null, 'Environment use'),
                kindOrder: 86,
                inputOrder: 60,
                name: t('vaporizerUse', null, 'Vaporizer'),
                inputs: [{ id: String(group.consumeItem), count: number(group.consumeRate, 1) }],
                outputs: [],
                meta,
                environment,
                destination: tableText(building.name, buildingId),
                facilityId: buildingId,
                facilityName: tableText(building.name, buildingId),
                facilityIconId: building.iconOnPanel || ''
            });
        });
    });

    const powerStation = Object.values(powerStations || {})[0] || {};
    entries(fuelItems).forEach(([fuelId, row]) => {
        const progressRound = number(row.progressRound, 0);
        const powerProvide = number(row.powerProvide, 0);
        const durationMs = progressRound * number(powerStation.msPerRound, 0);
        addRecipe({
            recipeId: 'fuel:' + fuelId,
            kind: t('kinds.fuel', null, 'Fuel'),
            kindOrder: 80,
            inputOrder: 10,
            name: t('fuelUse', null, 'Power station fuel'),
            inputs: [{ id: String(fuelId), count: 1 }],
            outputs: [],
            meta: t('fuelMeta', {
                energy: formatNumber(row.fuelEnergy),
                power: formatNumber(powerProvide),
                rounds: formatNumber(progressRound)
            }, formatNumber(row.fuelEnergy) + ' energy / ' + formatNumber(powerProvide) + ' power / ' + formatNumber(progressRound) + ' rounds'),
            durationMs,
            destination: t('powerStation', null, 'Power station')
        });
    });

    recipes.sort((a, b) => a.kindOrder - b.kindOrder || a.sortId1 - b.sortId1 ||
        a.sortId2 - b.sortId2 || a.recipeId.localeCompare(b.recipeId, 'en'));
    return recipes;
}
