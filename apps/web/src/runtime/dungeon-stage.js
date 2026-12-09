import { renderSpawnMap } from './dungeon-spawn-map.js';

export function createDungeonCombatRenderer() {
    const t = window.akeI18n.scope('modules.dungeon');
    const ccT = window.akeI18n.scope('modules.cc');
    const commonT = window.akeI18n.scope('common');
    const ATTR_DISPLAY_ORDER = [0, 1, 2, 3, 20, 21, 27, 12, 8, 9, 10, 11, 94, 95, 96, 97, 98, 99];
    const IMAGE_BASE_PATH = '/public/images/';
    let attrMap = {};
    let attrNameToId = {};
    let buffCache = {};
    const FORMULA_TO_MODTYPE = window.AKEStats.FORMULA_TO_MODTYPE;
    const LEGACY_ELEMENT_RESISTANCE_ATTR_TYPES = window.AKEEnemyRenderer.LEGACY_ELEMENT_RESISTANCE_ATTR_TYPES;

    function getCurrentShowHidden() {
        return window.akeData?.getConfig().showHidden ?? false;
    }

    function parseText(text) {
        return window.parseText(text, IMAGE_BASE_PATH);
    }

    async function loadMaps() {
        try {
            const data = await window.akeLoadMaps();
            attrMap = data.ATTR_MAP || {};
            const attrEn = data.ATTR_MAP_EN || {};
            Object.entries(attrEn).forEach(([id, name]) => { attrNameToId[name] = parseInt(id, 10); });
        } catch (err) {
            console.error('加载映射数据失败:', err);
            attrMap = {};
            attrNameToId = {};
        }
    }

    async function loadBuff(buffId) {
        if (buffCache[buffId] !== undefined) return buffCache[buffId];
        try {
            const res = await window.akeFetch(`/public/Json/BuffData/${buffId}.json`);
            if (!res.ok) { buffCache[buffId] = null; return null; }
            buffCache[buffId] = await res.json();
            return buffCache[buffId];
        } catch { buffCache[buffId] = null; return null; }
    }

    async function loadAllBuffs(buffIds) {
        await Promise.all(buffIds.filter(id => buffCache[id] === undefined).map(id => loadBuff(id)));
    }

    function collectBuffIds(data) {
        const ids = new Set();
        Object.values(data.dungeontable || {}).forEach(dg => {
            Object.values(dg.enemyTable || {}).forEach(e => (e.bornBuffs || []).forEach(id => ids.add(id)));
            Object.values(dg.SpawnerConfig || {}).forEach(sc => {
                (sc.enemyLibrary || []).forEach(lib => (lib.bornBuffList || []).forEach(b => ids.add(b.buffId)));
            });
            (window.AKECombatData?.collectScriptBuffIds(dg) || []).forEach(id => ids.add(id));
        });
        return Array.from(ids);
    }

    function getBuffModifiers(buffId, blackboardOverrides) {
        const buff = buffCache[buffId];
        if (!buff) return [];
        const bb = {};
        (buff.blackboard || []).forEach(b => { bb[b.key] = b.valueDouble; });
        (blackboardOverrides || []).forEach(b => { bb[b.key] = b.valueFloat ?? b.valueDouble ?? 0; });
        const resolveAttrValue = param => param?.useBlackboardKey && param.blackboardKey
            ? (bb[param.blackboardKey] ?? param.value)
            : param?.value;
        const modifiers = (buff.attributeModifier?.attributeModifiers || []).map(mod => {
            const attrType = attrNameToId[mod.attributeType];
            if (attrType === undefined) return null;
            const mt = FORMULA_TO_MODTYPE[mod.formulaItem];
            if (mt === undefined) return null;
            return { attrType, attrValue: resolveAttrValue(mod.param), modifierType: mt };
        }).filter(Boolean);
        (buff.buffEventAction || []).forEach(event => (event.actions || []).forEach(action => {
            (action.actionData || []).forEach(actionData => {
                if (!String(actionData.$type || '').includes('OverrideRawAttributeAction')) return;
                (actionData.attributeOverrides || []).forEach(override => {
                    const attrType = attrNameToId[override.attributeType];
                    if (attrType === undefined) return;
                    modifiers.push({ attrType, attrValue: resolveAttrValue(override.overrideValue), modifierType: 9 });
                });
            });
        }));
        return modifiers;
    }

    function findTemplateId(instanceId, table) {
        if (table[instanceId]) return instanceId;
        let best = '';
        Object.keys(table).forEach(k => {
            if (instanceId.startsWith(k) && k.length > best.length) best = k;
        });
        return best || instanceId;
    }

    function escH(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

    function parseDungeonWaves(dungeon, spawnerIds) {
        const sc = dungeon.SpawnerConfig;
        if (!sc || Object.keys(sc).length === 0) return null;
        const enemyTable = dungeon.enemyTable || {};
        const displayTable = dungeon.enemyTemplateDisplayInfoTable || {};
        const attrTable = dungeon.enemyAttributeTemplateTable || {};
        const stageSpawnerIds = spawnerIds || (dungeon.dungeonCategory === 'dungeon_highdifficulty'
            ? new Set(dungeon.stageSpawnerConfigIds)
            : null);
        const dungeonLv = dungeon.recommendLv || 0;
        const allSpawners = [];
        Object.entries(sc).forEach(([configId, spawner]) => {
            if (stageSpawnerIds && !stageSpawnerIds.has(configId)) return;
            const libMap = {};
            const libLevels = new Set();
            (spawner.enemyLibrary || []).forEach(lib => {
                libMap[lib.key] = lib;
                libLevels.add(lib.enemyLevel);
            });
            if (libLevels.size === 1 && libLevels.has(0)) return;
            if (!stageSpawnerIds && dungeonLv > 0 && !libLevels.has(dungeonLv)) return;
            if (!Object.keys(libMap).length) return;
            const waves = [];
            Object.entries(spawner.waveMap || {}).forEach(([waveIdx, wave]) => {
                const enemies = [];
                const groups = [];
                let maxAlive = 0;
                let hasPause = false;
                Object.entries(wave.groupMap || {}).forEach(([mapIdx, group]) => {
                    const groupMode = group.groupMode || 'Sequence';
                    const previousGroupKey = groups[groups.length - 1]?.groupKey || '';
                    const groupInfo = {
                        groupKey: group.groupKey || mapIdx,
                        groupId: group.groupId,
                        groupMode,
                        groupModeTargetKey: group.groupModeTargetKey
                            || ((groupMode === 'PartKilled' || groupMode === 'AllKilled') ? previousGroupKey : ''),
                        groupModeKillCount: group.groupModeKillCount || 0,
                        maxCount: (group.limitGroupMaxCount && group.groupMaxCount > 0) ? group.groupMaxCount : 0,
                        timestamp: group.timestamp || 0,
                        spawns: []
                    };
                    if (groupInfo.maxCount > 0) maxAlive += groupInfo.maxCount;
                    Object.values(group.actionMap || {}).forEach(action => {
                        if (action.$type && action.$type.includes('Pause')) { hasPause = true; return; }
                        if (!action.libraryKey) return;
                        const lib = libMap[action.libraryKey];
                        if (!lib) return;
                        const eid = lib.enemyId;
                        const cfg = enemyTable[eid] || {};
                        const templateId = cfg.templateId || findTemplateId(eid, displayTable);
                        const attrTemplateId = cfg.attrTemplateId || findTemplateId(eid, attrTable);
                        const disp = displayTable[templateId] || {};
                        const name = disp.name?.text || (getCurrentShowHidden() ? templateId : commonT('unknown'));
                        const count = action.spawnCount || 1;
                        groupInfo.spawns.push({
                            instanceId: eid, templateId, attrTemplateId, name, count,
                            level: lib.enemyLevel, bornBuffList: lib.bornBuffList || [],
                            timestamp: action.timestamp || 0,
                            spawnInterval: action.spawnInterval || 0,
                            position: action.position || { x: 0, y: 0, z: 0 },
                            faceMainCharacter: action.faceMainCharacter ?? true,
                            randomizeRadius: action.randomizeRadius || 0,
                            routeId: action.routeId ?? null,
                            preWarnTime: lib.preWarnTime || 0
                        });
                        enemies.push(groupInfo.spawns[groupInfo.spawns.length - 1]);
                    });
                    if (groupInfo.spawns.length > 0) groups.push(groupInfo);
                });
                if (enemies.length > 0) {
                    waves.push({
                        waveIdx,
                        waveKey: wave.waveKey || waveIdx,
                        waveMode: wave.waveMode || 'Parallel',
                        targetWaveKey: wave.waveModeTargetKey,
                        killCount: wave.waveModeKillCount,
                        repeatable: wave.repeatable || false,
                        maxAlive,
                        hasPause,
                        enemies,
                        groups
                    });
                }
            });
            if (waves.length > 0) allSpawners.push({ configId, waves });
        });
        return allSpawners.length > 0 ? allSpawners : null;
    }

    function getAttrName(attrType) {
        return attrMap[attrType] || t('attributeFallback', { type: attrType });
    }

    function formatAttrModifiers(modifiers) {
        return window.AKEEnemyRenderer.summarizeModifiers(modifiers, getAttrName, getModifierZoneLabel);
    }

    function getModifierZoneLabel(modifierType) {
        const key = window.AKEEnemyRenderer.modifierZoneKey(modifierType);
        return key ? ccT(`modifierZones.${key}`) : ccT('modifierZones.unknown', { type: modifierType });
    }

    function renderVariantBonus(modifiers) {
        return window.AKEEnemyRenderer.renderVariantBonus(modifiers, {
            label: ccT('modifierSources.variant'),
            getAttrName,
            getZoneLabel: modifierType => window.AKEEnemyRenderer.modifierZoneKey(modifierType) || String(modifierType)
        });
    }

    function formatPlainValue(val) {
        if (typeof val !== 'number') return val;
        if (Math.abs(val) < 1 && val !== 0) {
            return (val * 100).toFixed(1) + '%';
        }
        return Number.isInteger(val) ? val.toString() : val.toFixed(2);
    }

    function formatValue(val) {
        const display = formatPlainValue(val);
        return window.renderRawValueTip ? window.renderRawValueTip(display, val) : display;
    }

    function renderRewards(rewardId, rewardTable, itemTable, bundleKey = 'itemBundles') {
        if (!rewardId || !rewardTable) return '';
        const reward = rewardTable[rewardId];
        const bundles = reward?.[bundleKey] || [];
        return renderRewardItems(bundles, itemTable);
    }

    function renderRewardItems(bundles, itemTable) {
        if (!bundles.length) return '';

        const list = window.AKEUI.element('span', 'ake-ui-material__items v2d-reward-items');
        bundles.forEach(bundle => {
            const item = itemTable?.[bundle.id];
            const name = item?.name?.text || (getCurrentShowHidden() ? bundle.id : commonT('unknown'));
            const rarity = item?.rarity || 0;
            const iconId = item?.iconId || bundle.id;
            const rewardItem = window.AKEUI.materialItem({
                className: 'v2d-reward-item',
                icon: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${iconId}.png`,
                name,
                count: bundle.count > 0 ? bundle.count : null,
                element: 'a',
                attributes: { ...(rarity > 0 ? { 'data-rarity': rarity } : {}), ...window.__akeRouter?.entryAttributes?.('v3_item', bundle.id, name) }
            });
            if (!rewardItem) return;
            if (rarity > 0) {
                const rarityDot = window.AKEUI.element('span', `v2d-reward-rarity r-${rarity}`);
                const nameNode = rewardItem.querySelector('.ake-ui-material__item-name');
                rewardItem.insertBefore(rarityDot, nameNode || null);
            }
            list.appendChild(rewardItem);
        });
        return list.childElementCount ? list.outerHTML : '';
    }

    function getEnemyAttrDisplayOrder() {
        const settings = window.akeData?.getEnemyAttrSettings?.();
        if (!settings || settings.enabled !== true) return ATTR_DISPLAY_ORDER;
        const selected = new Set((settings.types || []).map(Number).filter(type => Number.isInteger(type) && type >= 0));
        const order = ATTR_DISPLAY_ORDER.filter(type => selected.has(type));
        [...selected].sort((a, b) => a - b).forEach(type => {
            if (!order.includes(type)) order.push(type);
        });
        return order;
    }

    function getEnemyStatDetailsAtLevel(attrTemplateData, enemyLevel, modifiers, variantModifiers = []) {
        const displayOrder = getEnemyAttrDisplayOrder();
        return window.AKEStats.getEnemyStatDetailsAtLevel(attrTemplateData, enemyLevel, modifiers, {
            displayOrder,
            allowedAttrTypes: displayOrder,
            getAttrName,
            variantModifiers,
            includeModifierOnlyAttrs: false
        });
    }

    function formatStatValue(value, detail) {
        const display = formatPlainValue(value);
        if (!detail || !window.renderRawValueTip) return display;
        return window.renderRawValueTip(display, detail);
    }

    function renderEnemyCard(enemyId, enemyLevel, dungeonData, libraryBuffs, scriptedBuffs) {
        const enemyConfig = dungeonData.enemyTable?.[enemyId] || {};
        const displayTable = dungeonData.enemyTemplateDisplayInfoTable || {};
        const attrTable = dungeonData.enemyAttributeTemplateTable || {};
        const templateId = enemyConfig.templateId || findTemplateId(enemyId, displayTable);
        const attrTemplateId = enemyConfig.attrTemplateId || findTemplateId(enemyId, attrTable);
        const displayInfo = displayTable[templateId] || {};
        const attrData = attrTable[attrTemplateId] || {};

        const name = displayInfo.name?.text || (getCurrentShowHidden() ? templateId : commonT('unknown'));
        const nickname = displayInfo.nickname?.text || '';
        const desc = displayInfo.description?.text || '';
        const inlineModifiers = enemyConfig.attrModifiers || [];
        const iconSrc = `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/monstericonbig/${templateId}.png`;

        const ownBuffs = enemyConfig.bornBuffs || [];
        const libBuffs = [...(libraryBuffs || []), ...(window.AKECombatData?.staticEnemyBuffs(dungeonData, enemyId, enemyLevel) || [])];
        const ownBuffModifiers = ownBuffs.flatMap(id => getBuffModifiers(id, []));
        const libraryBuffModifiers = libBuffs.flatMap(b => getBuffModifiers(b.buffId, b.blackboard));
        const buffModifiers = [...ownBuffModifiers, ...libraryBuffModifiers];
        const allModifiers = buffModifiers;
        const scriptModifiers = (scriptedBuffs || []).flatMap(b => getBuffModifiers(b.buffId, b.blackboard));

        const flags = [];
        if (enemyConfig.isDangerous) flags.push(`<span class="ake-ui-badge" data-tone="danger">${t('flags.dangerous')}</span>`);
        if (enemyConfig.showBigEffect) flags.push(`<span class="ake-ui-badge" data-tone="accent">${t('flags.globalEffect')}</span>`);
        if (enemyConfig.showBigHeadbar) flags.push(`<span class="ake-ui-badge" data-tone="muted">${t('flags.pinnedHealthBar')}</span>`);

        const showHidden = getCurrentShowHidden();
        const modifierSummaryHtml = showHidden ? '' : window.AKEEnemyRenderer.renderModifierSources([
            ['variant', inlineModifiers],
            ['born', ownBuffModifiers],
            ['buff', libraryBuffModifiers],
            ['dungeon', scriptModifiers]
        ], formatAttrModifiers, key => ccT(`modifierSources.${key}`));
        const variantBonusHtml = showHidden ? renderVariantBonus(inlineModifiers) : '';

        const allBuffIds = [...new Set([...ownBuffs, ...libBuffs.map(b => b.buffId)])];
        const buffBbMap = {};
        libBuffs.forEach(b => {
            if (!buffBbMap[b.buffId]) buffBbMap[b.buffId] = [];
            (b.blackboard || []).forEach(bb => {
                if (!buffBbMap[b.buffId].find(x => x.key === bb.key)) buffBbMap[b.buffId].push(bb);
            });
        });
        const buffTagsHtml = showHidden && allBuffIds.length > 0 ?
            `<div class="v2d-enemy-buffs">${allBuffIds.map(id => {
                const bb = buffBbMap[id] || [];
                const buff = buffCache[id];
                const attrMods = buff?.attributeModifier?.attributeModifiers || [];
                const rows = [];
                attrMods.forEach(mod => {
                    const attrType = attrNameToId[mod.attributeType];
                    if (LEGACY_ELEMENT_RESISTANCE_ATTR_TYPES.includes(attrType)) return;
                    const label = attrType === undefined ? mod.attributeType : getAttrName(attrType);
                    const formula = mod.formulaItem;
                    let val;
                    if (mod.param.useBlackboardKey && mod.param.blackboardKey) {
                        const bbEntry = bb.find(b => b.key === mod.param.blackboardKey);
                        val = bbEntry ? (bbEntry.valueFloat ?? bbEntry.valueDouble ?? 0) : mod.param.value;
                    } else { val = mod.param.value; }
                    const pctTypes = ['Multiplier', 'FinalMultiplier', 'BaseMultiplier', 'BaseFinalMultiplier'];
                    const directMultiplierTypes = ['FinalMultiplier', 'BaseFinalMultiplier'];
                    const displayVal = directMultiplierTypes.includes(formula) ? val - 1 : val;
                    const display = pctTypes.includes(formula) ? `${(displayVal * 100).toFixed(0)}%` : val;
                    const converted = directMultiplierTypes.includes(formula);
                    const valueHtml = window.renderRawValueTip ? window.renderRawValueTip(display, converted ? {
                        name: mod.param.blackboardKey || label,
                        rawValue: val,
                        value: displayVal,
                        changed: true,
                        formula: `${val} - 1 = ${displayVal}`
                    } : val, converted ? undefined : (mod.param.blackboardKey || label)) : display;
                    rows.push(`${escH(label)} ${escH(formula)} ${valueHtml}`);
                });
                bb.forEach(b => {
                    if (!attrMods.find(m => m.param.useBlackboardKey && m.param.blackboardKey === b.key)) {
                        const rawVal = b.valueFloat ?? b.valueDouble ?? 0;
                        const valueHtml = window.renderRawValueTip ? window.renderRawValueTip(rawVal, rawVal, b.key) : rawVal;
                        rows.push(`${escH(b.key)}: ${valueHtml}`);
                    }
                });
                if (rows.length === 0) return window.AKEUI.entryLinkHtml({ plugin: 'v3_buff', id, label: id, className: 'v2d-buff-tag', contentHtml: escH(id) });
                const tipHtml = rows.map(r => `<div>${r}</div>`).join('');
                return window.AKEUI.entryLinkHtml({ plugin: 'v3_buff', id, label: id, className: 'v2d-buff-tag v2d-has-tip ake-ui-popover-anchor', contentHtml: `${escH(id)}<span class="v2d-buff-tip ake-ui-popover" data-placement="top">${tipHtml}</span>` });
            }).join('')}</div>` : '';

        const scriptBuffTagsHtml = showHidden && (scriptedBuffs || []).length ? `<div class="v2d-enemy-buffs">${scriptedBuffs.map(row => window.AKEUI.entryLinkHtml({ plugin: 'v3_buff', id: row.buffId, label: row.buffId, className: 'v2d-buff-tag v2d-script-buff v2d-has-tip ake-ui-popover-anchor', contentHtml: `${escH(row.buffId)}<small>脚本</small><span class="v2d-buff-tip ake-ui-popover" data-placement="top"><div>条件性脚本 Buff · LevelScript ${escH(row.scriptId)}</div></span>` })).join('')}</div>` : '';
        const statState = window.AKEEnemyRenderer.calculateStats({
            attrData,
            level: enemyLevel,
            baseModifiers: allModifiers,
            variantModifiers: inlineModifiers,
            scriptModifiers,
            getDetails: getEnemyStatDetailsAtLevel
        });
        return window.AKEEnemyRenderer.renderCard({
            dataAttributes: { akeEntryPlugin: 'v3_enemy', akeEntryId: templateId, akeEntryLabel: name },
            iconSrc,
            name,
            nickname,
            level: enemyLevel,
            descriptionHtml: desc ? parseText(desc) : '',
            extraHtml: `${variantBonusHtml}${modifierSummaryHtml}${buffTagsHtml}${scriptBuffTagsHtml}`,
            flags,
            statState,
            formatStatValue,
            formatBaseValue: formatValue
        });
    }

    function renderCombat(dungeon, options = {}) {
        const recommendLv = dungeon.recommendLv || '?';
        const waveSpawners = parseDungeonWaves(dungeon, options.spawnerIds);

        let waveHtml = '';
        let mapHtml = '';
        let enemiesHtml = '';

        if (waveSpawners) {
            const allWaves = [];
            waveSpawners.forEach(sp => {
                sp.waves.forEach(w => {
                    const existing = allWaves.find(aw => aw.waveIdx === w.waveIdx);
                    if (existing) {
                        existing.groups.push(...w.groups);
                        existing.enemies.push(...w.enemies);
                        existing.maxAlive += w.maxAlive;
                        if (w.hasPause) existing.hasPause = true;
                        if (w.repeatable) existing.repeatable = true;
                    } else {
                        allWaves.push({ ...w, groups: [...w.groups], enemies: [...w.enemies] });
                    }
                });
            });
            allWaves.sort((a, b) => (a.waveIdx || 0) - (b.waveIdx || 0));

            let totalWaves = allWaves.length, totalEnemies = 0;
            allWaves.forEach(w => w.enemies.forEach(e => totalEnemies += e.count));

            let waveDetailHtml = '';
            allWaves.forEach((wave, wIdx) => {
                waveDetailHtml += window.AKEUI.waveCard({
                    index: wIdx,
                    label: t('waves.number', { number: wave.waveIdx }),
                    active: wIdx === 0,
                    flags: [
                        ...(options.waveFlags?.(wave, allWaves) || []),
                        wave.repeatable && t('waves.repeatable'),
                        wave.maxAlive > 0 && t('waves.aliveLimit', { count: wave.maxAlive }),
                        wave.hasPause && t('waves.externallyControlled')
                    ],
                    enemies: wave.enemies.map(e => ({
                        id: e.instanceId,
                        name: e.name,
                        count: e.count,
                        level: e.level,
                        iconSrc: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/monstericonbig/${e.templateId}.png`
                    }))
                }).outerHTML;
            });

            const spawnMapHtml = renderSpawnMap(allWaves, t, escH);

            waveHtml = `<div class="v2d-wave-section"><h4 class="v2d-stage-subtitle">${t('waves.summaryLabel')} <small>${t('waves.summary', { waves: totalWaves, enemies: totalEnemies })}</small></h4><div class="v2d-wave-detail v2d-wave-detail--cards">${waveDetailHtml}</div></div>`;
            mapHtml = spawnMapHtml;

            const enemyLibBuffs = {};
            const enemyScriptBuffs = {};
            waveSpawners.forEach(sp => {
                const scriptedBuffs = dungeon.ScriptBuffsBySpawner?.[sp.configId] || [];
                sp.waves.forEach(wave => {
                    wave.enemies.forEach(e => {
                        if (!enemyLibBuffs[e.instanceId]) enemyLibBuffs[e.instanceId] = [];
                        e.bornBuffList.forEach(b => {
                            if (!enemyLibBuffs[e.instanceId].find(x => x.buffId === b.buffId))
                                enemyLibBuffs[e.instanceId].push(b);
                        });
                        if (!enemyScriptBuffs[e.instanceId]) enemyScriptBuffs[e.instanceId] = [];
                        scriptedBuffs.forEach(b => {
                            if (!enemyScriptBuffs[e.instanceId].find(x => x.buffId === b.buffId && x.scriptId === b.scriptId)) enemyScriptBuffs[e.instanceId].push(b);
                        });
                    });
                });
            });

            const seenEnemies = new Set();
            const uniqueEnemies = [];
            waveSpawners.forEach(sp => {
                sp.waves.forEach(wave => {
                    wave.enemies.forEach(e => {
                        if (!seenEnemies.has(e.instanceId)) {
                            seenEnemies.add(e.instanceId);
                            uniqueEnemies.push(e);
                        }
                    });
                });
            });

            if (uniqueEnemies.length > 0) {
                enemiesHtml = `<h4 class="v2d-enemies-title">${t('enemyDetails')}</h4><div class="v2d-enemy-list">`;
                uniqueEnemies.forEach(e => {
                    enemiesHtml += renderEnemyCard(e.instanceId, e.level, dungeon, enemyLibBuffs[e.instanceId] || [], enemyScriptBuffs[e.instanceId] || []);
                });
                enemiesHtml += '</div>';
            }
        } else {
            const levelDataEnemies = dungeon.LevelDataEnemies || [];
            const enemies = levelDataEnemies.length
                ? levelDataEnemies
                : (dungeon.enemyIds || []).map((enemyId, index) => ({
                    enemyId,
                    level: dungeon.enemyLevels?.[index] || recommendLv
                }));
            if (enemies.length > 0) {
                enemiesHtml = `<h4 class="v2d-enemies-title">${t('enemyDetails')}</h4><div class="v2d-enemy-list">`;
                const uniqueEnemies = new Map(enemies.map(enemy =>
                    [`${enemy.enemyId}:${enemy.level}`, enemy]
                ));
                uniqueEnemies.forEach(enemy => {
                    enemiesHtml += renderEnemyCard(enemy.enemyId, enemy.level, dungeon, enemy.buffs || [], []);
                });
                enemiesHtml += '</div>';
            }
        }

        if (!waveHtml) waveHtml = options.emptyWaveHtml || '';
        return { waveHtml, mapHtml, enemiesHtml };
    }

    return { loadMaps, loadAllBuffs, collectBuffIds, renderRewards, renderRewardItems, renderCombat };
}

export function renderDungeonStageBody({ mainHtml, waveHtml, mapHtml, rewardsHtml, enemiesHtml }) {
    return `<div class="v2d-stage-grid${mapHtml ? '' : ' is-mapless'}">
        <div class="v2d-stage-main">${mainHtml}${waveHtml}</div>
        ${mapHtml}
    </div>
    ${rewardsHtml}
    ${enemiesHtml}`;
}

export function bindDungeonCombat(root, signal) {
    function adjustTipPosition(spot, map) {
        const tip = spot.querySelector('.v2d-map-tip');
        if (!tip) return;
        const mapRect = map.getBoundingClientRect();
        const spotRect = spot.getBoundingClientRect();
        const spotTop = spotRect.top - mapRect.top;
        tip.dataset.placement = spotTop < 60 ? 'bottom' : 'top';
    }

    function switchWave(wi, body) {
        const map = body.querySelector('.v2d-spawn-map');
        body.querySelectorAll('.v2d-wave-line').forEach(l => {
            const active = l.dataset.waveIdx === wi;
            window.AKEUI.setWaveCardActive(l, active);
        });
        map?.querySelectorAll('.v2d-map-spot').forEach(s => { s.style.display = s.dataset.wave === wi ? '' : 'none'; });
    }

    function clearHL(body) {
        if (!body) return;
        body.querySelectorAll('.v2d-map-spot').forEach(s => { s.classList.remove('group-highlight', 'target-highlight'); });
        body.querySelectorAll('.v2d-wave-enemy').forEach(e => { e.classList.remove('enemy-highlight', 'enemy-target-highlight'); });
    }

    root.addEventListener('click', (e) => {
        const wl = e.target.closest('.v2d-wave-line');
        if (wl) { const b = wl.closest('[data-card-kind="dungeon"]'); if (b && wl.dataset.waveIdx !== undefined) switchWave(wl.dataset.waveIdx, b); return; }
        const we = e.target.closest('.v2d-wave-enemy');
        if (we) { const b = we.closest('[data-card-kind="dungeon"]'); if (b && we.dataset.waveIdx !== undefined) switchWave(we.dataset.waveIdx, b); return; }
    }, { signal });

    root.addEventListener('mouseover', (e) => {
        const spot = e.target.closest('.v2d-map-spot');
        if (spot) {
            const map = spot.closest('.v2d-spawn-map');
            const card = spot.closest('[data-card-kind="dungeon"]');
            if (!map) return;
            adjustTipPosition(spot, map);
            const gk = spot.dataset.group, tg = spot.dataset.targetGroup, wi = spot.dataset.wave;
            map.querySelectorAll('.v2d-map-spot').forEach(s => {
                s.classList.remove('group-highlight', 'target-highlight');
                if (s.dataset.group === gk && s !== spot) s.classList.add('group-highlight');
                if (tg && s.dataset.group === tg) s.classList.add('target-highlight');
            });
            if (card) {
                const iconSrc = spot.querySelector('.v2d-map-spot-icon')?.src || '';
                card.querySelectorAll(`.v2d-wave-enemy[data-wave-idx="${wi}"]`).forEach(we => {
                    const weSrc = we.querySelector('.v2d-wave-icon')?.src || '';
                    if (iconSrc && weSrc && iconSrc === weSrc) we.classList.add('enemy-highlight');
                });
            }
            return;
        }
        const we = e.target.closest('.v2d-wave-enemy');
        if (we) {
            const card = we.closest('[data-card-kind="dungeon"]');
            if (!card) return;
            const map = card.querySelector('.v2d-spawn-map');
            if (!map) return;
            const wi = we.dataset.waveIdx, iconSrc = we.querySelector('.v2d-wave-icon')?.src || '';
            map.querySelectorAll(`.v2d-map-spot[data-wave="${wi}"]`).forEach(s => {
                const sSrc = s.querySelector('.v2d-map-spot-icon')?.src || '';
                if (iconSrc && sSrc && iconSrc === sSrc) {
                    s.classList.add('group-highlight');
                    const gk = s.dataset.group, tg = s.dataset.targetGroup;
                    map.querySelectorAll('.v2d-map-spot').forEach(ss => {
                        if (ss.dataset.group === gk && ss !== s) ss.classList.add('group-highlight');
                        if (tg && ss.dataset.group === tg) ss.classList.add('target-highlight');
                    });
                }
            });
            we.classList.add('enemy-highlight');
        }
    }, { signal });

    root.addEventListener('mouseout', (e) => {
        const spot = e.target.closest('.v2d-map-spot');
        const we = e.target.closest('.v2d-wave-enemy');
        if (!spot && !we) return;
        const card = (spot || we)?.closest('[data-card-kind="dungeon"]');
        if (card) clearHL(card);
    }, { signal });
}
