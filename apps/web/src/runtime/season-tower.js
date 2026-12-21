import { changeLabel, changeTypes } from './version-changes.js';
import { fillParams } from './play-views.js';
import { blockAttribute, changeAttributes, compareRowChanges, paint, showChanges, pageChanges } from './section-changes.js';
import { gameTextHtml } from './game-text.js';
import { loadDungeonCombat } from './dungeon-combat-data.js';
import { closeDirectoryDrawer } from './directory-drawer.js'
import { cnRange, cnTimestamp, formatCnRangeParts, formatCnTime } from './game-time.js'

export default function initialize() {
    let pendingRouteId = window.__deepLinkId;
    window.__deepLinkId = null;
    const t = window.akeI18n.scope('modules.seasonTower');
    const ccT = window.akeI18n.scope('modules.cc');
    const commonT = window.akeI18n.scope('common');
    const MODULE_ID = 'season_tower';
    const DIFFICULTIES = { 1: t('normal'), 2: t('hard'), 3: t('brutal') };
    const ATTR_ORDER = [0, 1, 2, 3, 20, 21, 27, 12, 8, 9, 10, 11, 94, 95, 96, 97, 98, 99];

    const root = document.getElementById('seasonTowerModule');
    const list = document.getElementById('seasonTowerList');
    const detail = document.getElementById('seasonTowerDetail');
    const compactViewport = window.matchMedia('(max-width: 800px)');
    list.setAttribute('aria-label', t('list'));
    window.__akeSeasonTowerController?.destroy?.();
    const buffCache = {};
    const buffRequests = new Map();
    const seasonLoads = new Map();
    let destroyed = false;
    let seasons = [];
    let seasonBase = null;
    let activeSeasonId = '';
    let activeData = null;
    let selectionGeneration = 0;
    let attrMap = {};
    let attrNameToId = {};

    function text(ref, fallback) {
        return window.AKEV3.text(ref, fallback || '');
    }

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
    }

    function parseGameText(value) {
        return gameTextHtml(value);
    }

    function comparableText(value) {
        return String(value || '').replace(/\s+/g, ' ').trim();
    }

    function renderRange(open, close) {
        const parts = formatCnRangeParts(open, close);
        return `<span class="st-time-range">${parts.length
            ? parts.map(part => `<span>${escapeHtml(part)}</span>`).join(' ')
            : escapeHtml(t('timeMissing'))}</span>`;
    }

    function seasonStatus(season) {
        const now = Date.now();
        const open = cnTimestamp(season.openTime);
        const close = cnTimestamp(season.closeTime);
        if (!Number.isFinite(open) || !Number.isFinite(close)) return { key: 'unknown', label: t('timeMissing') };
        if (open && now < open) return { key: 'upcoming', label: t('upcoming') };
        if (close && now >= close) return { key: 'closed', label: t('closed') };
        return { key: 'active', label: t('active') };
    }

    function fallbackEnemies(dungeon) {
        const entities = [...(dungeon.combat?.levelDataEnemies || []), ...(dungeon.combat?.scriptEnemies || [])];
        if (entities?.length) return entities;
        return (dungeon.enemyIds || []).map((enemyId, index) => ({
            enemyId, level: dungeon.enemyLevels?.[index], buffs: []
        }));
    }

    async function loadBuffs(data) {
        const ids = new Set();
        const enemyIds = new Set();
        for (const dungeon of Object.values(data.dungeons)) {
            const combat = dungeon.combat;
            for (const config of Object.values(combat?.spawners || {})) {
                for (const enemy of config.enemyLibrary || []) {
                    enemyIds.add(enemy.enemyId);
                    for (const buff of enemy.bornBuffList || []) ids.add(buff.buffId);
                }
                for (const buff of combat.scriptBuffs?.[config.configId] || []) ids.add(buff.buffId);
            }
            for (const enemy of fallbackEnemies(dungeon)) {
                enemyIds.add(enemy.enemyId);
                for (const buff of enemy.buffs || []) ids.add(buff.buffId);
            }
        }
        enemyIds.forEach(id => (data.enemies[id]?.bornBuffs || []).forEach(buffId => ids.add(buffId)));
        await Promise.all(Array.from(ids).map(async id => {
            if (Object.prototype.hasOwnProperty.call(buffCache, id)) return;
            if (!buffRequests.has(id)) {
                buffRequests.set(id, window.akeDataLoader.loadJson(`/public/Json/BuffData/${encodeURIComponent(id)}.json`, { revalidate: true })
                    .then(buff => { buffCache[id] = buff; })
                    .catch(error => { if (error.status !== 404) throw error; })
                    .finally(() => buffRequests.delete(id)));
            }
            await buffRequests.get(id);
        }));
    }

    function buffModifiers(buffId, overrides) {
        const buff = buffCache[buffId];
        if (!buff?.attributeModifier?.attributeModifiers) return [];
        const blackboard = {};
        (buff.blackboard || []).forEach(row => { blackboard[row.key] = row.valueDouble ?? row.value ?? 0; });
        (overrides || []).forEach(row => { blackboard[row.key] = row.valueFloat ?? row.valueDouble ?? row.value ?? 0; });
        return buff.attributeModifier.attributeModifiers.map(modifier => {
            const attrType = attrNameToId[modifier.attributeType];
            const modifierType = window.AKEStats.FORMULA_TO_MODTYPE[modifier.formulaItem];
            if (attrType === undefined || modifierType === undefined) return null;
            const value = modifier.param.useBlackboardKey && modifier.param.blackboardKey
                ? blackboard[modifier.param.blackboardKey] ?? modifier.param.value
                : modifier.param.value;
            return { attrType, attrValue: value, modifierType };
        }).filter(Boolean);
    }

    function formatPlainAttr(value) {
        if (typeof value !== 'number') return escapeHtml(value);
        return Math.abs(value) < 1 && value !== 0 ? `${(value * 100).toFixed(1)}%` : (Number.isInteger(value) ? String(value) : value.toFixed(2));
    }

    function formatAttr(value) {
        const display = formatPlainAttr(value);
        return window.renderRawValueTip ? window.renderRawValueTip(display, value) : display;
    }

    function formatStat(value, detail) {
        const display = formatPlainAttr(value);
        return detail && window.renderRawValueTip ? window.renderRawValueTip(display, detail) : display;
    }

    function getEnemyAttrDisplayOrder() {
        const settings = window.akeData?.getEnemyAttrSettings?.();
        if (!settings || settings.enabled !== true) return ATTR_ORDER;
        const selected = new Set((settings.types || []).map(Number).filter(type => Number.isInteger(type) && type >= 0));
        const order = ATTR_ORDER.filter(type => selected.has(type));
        [...selected].sort((a, b) => a - b).forEach(type => {
            if (!order.includes(type)) order.push(type);
        });
        return order;
    }

    function getEnemyStatDetails(attrTemplate, level, modifiers, variantModifiers = []) {
        const displayOrder = getEnemyAttrDisplayOrder();
        return window.AKEStats.getEnemyStatDetailsAtLevel(attrTemplate, level, modifiers, {
            displayOrder,
            allowedAttrTypes: displayOrder,
            getAttrName: type => attrMap[type] || t('attribute', { id: type }),
            variantModifiers,
            includeModifierOnlyAttrs: false
        });
    }

    function formatModifierSummary(modifiers) {
        return window.AKEEnemyRenderer.summarizeModifiers(modifiers,
            type => attrMap[type] || t('attribute', { id: type }), getModifierZoneLabel);
    }

    function getModifierZoneLabel(modifierType) {
        const key = window.AKEEnemyRenderer.modifierZoneKey(modifierType);
        return key ? ccT(`modifierZones.${key}`) : ccT('modifierZones.unknown', { type: modifierType });
    }

    function renderVariantBonus(modifiers) {
        return window.AKEEnemyRenderer.renderVariantBonus(modifiers, {
            label: ccT('modifierSources.variant'),
            getAttrName: type => attrMap[type] || t('attribute', { id: type }),
            getZoneLabel: modifierType => window.AKEEnemyRenderer.modifierZoneKey(modifierType) || String(modifierType)
        });
    }

    function renderBuffs(inlineModifiers, ownBuffs, libraryBuffs, scriptedBuffs) {
        if (window.akeData?.getConfig?.().showHidden !== true) {
            const ownModifiers = (ownBuffs || []).flatMap(buffId => buffModifiers(buffId, []));
            const libraryModifiers = (libraryBuffs || []).flatMap(buff => buffModifiers(buff.buffId, buff.blackboard));
            const scriptModifiers = (scriptedBuffs || []).flatMap(buff => buffModifiers(buff.buffId, buff.blackboard));
            const groups = [
                ['variant', inlineModifiers || []],
                ['born', ownModifiers],
                ['buff', libraryModifiers],
                ['dungeon', scriptModifiers]
            ];
            return window.AKEEnemyRenderer.renderModifierSources(groups, formatModifierSummary,
                key => ccT(`modifierSources.${key}`));
        }
        const variantBonusHtml = renderVariantBonus(inlineModifiers || []);
        const rows = [...(ownBuffs || []).map(buffId => ({ buffId })), ...(libraryBuffs || []), ...(scriptedBuffs || [])];
        const unique = [...new Map(rows.map(row => [`${row.buffId}:${row.conditional ? 'script' : 'base'}`, row])).values()];
        if (!unique.length) return variantBonusHtml;
        const buffsHtml = `<div class="v2d-enemy-buffs">${unique.map(row => {
            const values = (row.blackboard || []).map(value => `${escapeHtml(value.key)}: ${escapeHtml(value.valueFloat ?? value.valueDouble ?? value.value ?? 0)}`);
            const source = row.conditional ? escapeHtml(t('scriptBuff', { id: row.scriptId })) : '';
            const tips = [source, ...values];
            const label = `${escapeHtml(row.buffId)}${row.conditional ? `<small>${escapeHtml(t('script'))}</small>` : ''}`;
            const className = `v2d-buff-tag${row.conditional ? ' v2d-script-buff' : ''}${tips.length ? ' v2d-has-tip ake-ui-popover-anchor' : ''}`;
            const contentHtml = tips.length ? `${label}<span class="v2d-buff-tip ake-ui-popover" data-placement="top">${tips.map(value => `<div>${value}</div>`).join('')}</span>` : label;
            return window.AKEUI.entryLinkHtml({ plugin: 'v3_buff', id: row.buffId, label: row.buffId, className, contentHtml });
        }).join('')}</div>`;
        return `${variantBonusHtml}${buffsHtml}`;
    }

    function renderEnemy(enemyId, level, libraryBuffs, scriptedBuffs, data) {
        const enemy = data.enemies[enemyId] || {};
        const display = data.enemyDisplay[enemy.templateId] || {};
        const attrTemplate = data.enemyAttrs[enemy.attrTemplateId] || {};
        const ownBuffs = enemy.bornBuffs || [];
        const modifiers = [];
        ownBuffs.forEach(id => modifiers.push(...buffModifiers(id, [])));
        (libraryBuffs || []).forEach(buff => modifiers.push(...buffModifiers(buff.buffId, buff.blackboard)));
        const scriptedModifiers = (scriptedBuffs || []).flatMap(buff => buffModifiers(buff.buffId, buff.blackboard));
        const flags = [];
        if (enemy.isDangerous) flags.push(`<span class="ake-ui-badge" data-tone="danger">${escapeHtml(t('danger'))}</span>`);
        if (enemy.showBigEffect) flags.push(`<span class="ake-ui-badge" data-tone="accent">${escapeHtml(t('effect'))}</span>`);
        if (enemy.showBigHeadbar) flags.push(`<span class="ake-ui-badge" data-tone="muted">${escapeHtml(t('headbar'))}</span>`);
        const statState = window.AKEEnemyRenderer.calculateStats({
            attrData: attrTemplate,
            level,
            baseModifiers: modifiers,
            variantModifiers: enemy.attrModifiers || [],
            scriptModifiers: scriptedModifiers,
            getDetails: getEnemyStatDetails
        });
        return window.AKEEnemyRenderer.renderCard({
            dataAttributes: {
                akeEntryPlugin: 'v3_enemy',
                akeEntryId: enemy.templateId || enemyId,
                akeEntryLabel: text(display.name, commonT('unknown'))
            },
            iconSrc: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/monstericonbig/${enemy.templateId || enemyId}.png`,
            name: text(display.name, commonT('unknown')),
            nickname: text(display.nickname),
            level,
            descriptionHtml: text(display.description) ? parseGameText(text(display.description)) : '',
            extraHtml: renderBuffs(enemy.attrModifiers || [], ownBuffs, libraryBuffs, scriptedBuffs),
            flags,
            statState,
            formatStatValue: formatStat,
            formatBaseValue: formatAttr
        });
    }

    function parseWaves(config, data) {
        const library = Object.fromEntries((config.enemyLibrary || []).map(enemy => [enemy.key, enemy]));
        return Object.entries(config.waveMap || {}).map(([waveId, wave]) => {
            const enemies = [];
            const groups = [];
            let maxAlive = 0;
            let externallyControlled = false;
            Object.entries(wave.groupMap || {}).forEach(([groupKey, group]) => {
                const mode = group.groupMode || 'Sequence';
                const previousGroupKey = groups[groups.length - 1]?.key || '';
                const groupInfo = {
                    key: group.groupKey || groupKey,
                    mode,
                    targetKey: group.groupModeTargetKey
                        || ((mode === 'PartKilled' || mode === 'AllKilled') ? previousGroupKey : ''),
                    killCount: group.groupModeKillCount || 0,
                    spawns: []
                };
                if (group.limitGroupMaxCount && group.groupMaxCount > 0) {
                    maxAlive += group.groupMaxCount;
                }
                Object.values(group.actionMap || {}).forEach(action => {
                    if (action.$type?.includes('Pause')) { externallyControlled = true; return; }
                    const entry = library[action.libraryKey];
                    if (!entry) return;
                    const enemy = data.enemies[entry.enemyId] || {};
                    const spawn = {
                        id: entry.enemyId,
                        templateId: enemy.templateId || entry.enemyId,
                        level: entry.enemyLevel,
                        count: action.spawnCount || 1,
                        buffs: entry.bornBuffList || [],
                        position: action.position || { x: 0, y: 0, z: 0 },
                        timestamp: action.timestamp || 0,
                        spawnInterval: action.spawnInterval || 0,
                        randomizeRadius: action.randomizeRadius || 0,
                        faceMainCharacter: action.faceMainCharacter ?? true,
                        preWarnTime: entry.preWarnTime || 0
                    };
                    groupInfo.spawns.push(spawn);
                    enemies.push(spawn);
                });
                if (groupInfo.spawns.length) groups.push(groupInfo);
            });
            return { waveId, enemies, groups, maxAlive, repeatable: wave.repeatable, externallyControlled };
        }).filter(wave => wave.enemies.length);
    }

    function renderSpawnMap(waves, data) {
        const projection = window.AKECombatData.spawnMapProjection(waves);
        if (!projection) return '';
        const { halfExtent, unitPct, toPct } = projection;
        const offsetPct = (0.3 * unitPct).toFixed(2);
        const modeLabels = { Parallel: t('parallel'), Sequence: t('sequence'), PartKilled: t('partKilled'), AllKilled: t('allKilled'), Deadline: t('deadline') };
        let spots = '';
        waves.forEach((wave, waveIndex) => {
            const positionCount = {};
            wave.groups.forEach(group => group.spawns.forEach(spawn => {
                const positionKey = `${Number(spawn.position.x).toFixed(1)},${Number(spawn.position.z).toFixed(1)}`;
                const stackIndex = positionCount[positionKey] || 0;
                positionCount[positionKey] = stackIndex + 1;
                const point = toPct(spawn.position);
                const enemyName = text(data.enemyDisplay[data.enemies[spawn.id]?.templateId]?.name, spawn.id);
                const condition = group.targetKey
                    ? (group.mode === 'AllKilled'
                        ? t('clearGroupSpawn', { id: group.targetKey })
                        : (group.killCount > 0
                            ? t('killGroupSpawn', { id: group.targetKey, count: group.killCount })
                            : t('defeatedGroupSpawn', { id: group.targetKey })))
                    : '';
                const groupLine = condition
                    ? `${t('group', { id: group.key })} · ${condition}`
                    : `${t('group', { id: group.key })} · ${modeLabels[group.mode] || group.mode}`;
                const details = [
                    [t('position', { x: Number(spawn.position.x).toFixed(1), z: Number(spawn.position.z).toFixed(1) }), spawn.randomizeRadius > 0 ? t('radius', { value: Number(spawn.randomizeRadius).toFixed(1) }) : ''].filter(Boolean).join(' · '),
                    groupLine,
                    [spawn.timestamp > 0 ? t('delay', { value: Number(spawn.timestamp).toFixed(1) }) : '', spawn.spawnInterval > 0 ? t('interval', { value: Number(spawn.spawnInterval).toFixed(1) }) : '', spawn.preWarnTime > 0 ? t('warning', { value: Number(spawn.preWarnTime).toFixed(1) }) : '', spawn.faceMainCharacter ? t('facing') : ''].filter(Boolean).join(' · ')
                ].filter(Boolean);
                const stackStyle = stackIndex ? `margin-left:${stackIndex * offsetPct}%;margin-top:-${stackIndex * offsetPct}%;z-index:${10 - stackIndex};` : 'z-index:10;';
                spots += `<div class="v2d-map-spot" data-ake-popover-anchor data-wave="${waveIndex}" data-group="${escapeHtml(group.key)}" data-target-group="${escapeHtml(group.targetKey)}" data-enemy-id="${escapeHtml(spawn.id)}" style="left:${point.left}%;top:${point.top}%;${waveIndex ? 'display:none;' : ''}${stackStyle}">
                    <img class="v2d-map-spot-icon" src="/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/monstericonbig/${escapeHtml(spawn.templateId)}.png" alt="">
                    <div class="v2d-map-tip ake-ui-popover" data-placement="top"><div><b>${escapeHtml(enemyName)} ×${spawn.count} Lv.${spawn.level}</b></div>${details.map(detail => `<div>${escapeHtml(detail)}</div>`).join('')}</div>
                </div>`;
            }));
        });
        return `<div class="v2d-spawn-map-container"><div class="v2d-spawn-map" style="--unit:${unitPct}%;--grid-cell-x:${unitPct}%;--grid-cell-z:${unitPct}%"><div class="v2d-map-center"></div>${spots}</div><div class="v2d-map-coords">X: ${-halfExtent} ~ ${halfExtent}&nbsp;&nbsp;Z: ${-halfExtent} ~ ${halfExtent}</div></div>`;
    }

    function renderCombat(gameId, dungeon, openByDefault, isHighestDifficulty) {
        const configs = Object.values(dungeon.combat?.spawners || {});
        const warning = dungeon.combat?.incomplete
            ? `<span class="ake-ui-badge" data-tone="danger">${escapeHtml(window.akeI18n.t('modules.dungeon.combatIncomplete'))}</span>` : '';
        if (!configs.length && !fallbackEnemies(dungeon).length) return warning;
        return `<details class="ake-ui-details st-combat" data-game-id="${escapeHtml(gameId)}"${isHighestDifficulty ? ' data-default-open="true"' : ''}${openByDefault ? ' open' : ''}><summary><span>${escapeHtml(t('combat'))}${configs.length ? escapeHtml(t('groups', { count: configs.length })) : ''}${warning}</span>${window.AKEUI.icon('disclosure').outerHTML}</summary><div class="ake-ui-details__body st-combat-body"><span class="st-muted">${escapeHtml(t('combatLoading'))}</span></div></details>`;
    }

    function renderCombatBody(dungeon, data) {
        const configs = Object.values(dungeon.combat?.spawners || {});
        const configHtml = configs.map(config => {
            const waves = parseWaves(config, data);
            if (!waves.length) return '';
            const total = waves.reduce((sum, wave) => sum + wave.enemies.reduce((count, enemy) => count + enemy.count, 0), 0);
            const scriptedBuffs = dungeon.combat.scriptBuffs?.[config.configId] || [];
            const unique = [...new Map(waves.flatMap(wave => wave.enemies)
                .map(enemy => [JSON.stringify([enemy.id, enemy.level, enemy.buffs]), enemy])).values()];
            const mapHtml = renderSpawnMap(waves, data);
            const waveCards = waves.map((wave, waveIndex) => window.AKEUI.waveCard({
                index: waveIndex,
                label: t('wave', { id: wave.waveId }),
                active: waveIndex === 0,
                flags: [
                    wave.repeatable && t('repeatable'),
                    wave.maxAlive > 0 && t('alive', { count: wave.maxAlive }),
                    wave.externallyControlled && t('external')
                ],
                enemies: wave.enemies.map(enemy => ({
                    id: enemy.id,
                    name: text(data.enemyDisplay[data.enemies[enemy.id]?.templateId]?.name,
                        window.akeData?.getConfig?.().showHidden === true ? enemy.id : commonT('unknown')),
                    count: enemy.count,
                    level: enemy.level,
                    iconSrc: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/monstericonbig/${enemy.templateId}.png`
                }))
            }).outerHTML).join('');
            return `<div class="st-config">
                <div class="st-config-title"><span>${escapeHtml(t('waveSummary', { waves: waves.length, count: total }))}</span>${window.akeData?.getConfig?.().showHidden === true ? `<code class="st-config-id">${escapeHtml(config.configId)}</code>` : ''}</div>
                <div class="v2d-wave-map-row"><div class="v2d-wave-section"><div class="v2d-wave-detail v2d-wave-detail--cards">${waveCards}</div></div>${mapHtml}</div>
                <div class="ake-ui-card-grid" data-size="wide">${unique.map(enemy => renderEnemy(enemy.id, enemy.level, enemy.buffs, scriptedBuffs, data)).join('')}</div>
            </div>`;
        }).join('');
        return configHtml || `<div class="ake-ui-card-grid" data-size="wide">${fallbackEnemies(dungeon)
            .map(enemy => renderEnemy(enemy.enemyId, enemy.level, enemy.buffs || [], [], data)).join('')}</div>`;
    }

    function itemReward(bundle, items) {
        const item = items[bundle.id] || {};
        const name = text(item.name, bundle.id);
        const content = window.AKEUI.materialItem({
            variant: 'compact', rarity: item.rarity, name, count: Number(bundle.count || 0).toLocaleString(),
            icon: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${encodeURIComponent(item.iconId || bundle.id)}.png`
        });
        return window.AKEUI.entryLinkHtml({ plugin: 'v3_item', id: bundle.id, label: name, className: 'st-reward', content });
    }

    function renderRanks(data) {
        const thresholds = data.constants.rankStarNum || [];
        const standard = Object.entries(data.ranks).filter(([id]) => Number(id) > 0 && Number(id) < 6).map(([id, rank], index) => `<div class="ake-ui-card" data-card-kind="tower-rank"><span class="st-rank-score">${paint(data.diff, 'star/' + id, escapeHtml(thresholds[index] ?? '?'))}<small>★</small></span><div class="ake-ui-card__content"><b class="ake-ui-card__title">${paint(data.diff, 'rank/' + id, escapeHtml(text(rank.rankName, t('rank', { id }))), escapeHtml)}</b><small class="ake-ui-card__subtitle">${escapeHtml(t('rankTitle'))}</small></div></div>`).join('');
        const glowing = data.ranks['6'];
        return standard + (glowing ? `<div class="ake-ui-card" data-card-kind="tower-rank" data-variant="glowing"><span class="st-rank-score">✦</span><div class="ake-ui-card__content"><b class="ake-ui-card__title">${paint(data.diff, 'rank/6', escapeHtml(text(glowing.rankName, t('glowing'))), escapeHtml)}</b><small class="ake-ui-card__subtitle">${escapeHtml(t('glowing'))}</small></div></div>` : '');
    }

    function renderDifficulty(entry, data, options) {
        const { gameId, star, dungeon, mechanic, rewardId, feature, special } = entry;
        const mark = (key, html, format) => paint(data.diff, options.prefix + star + '/' + key, html, format);
        const difficultyName = DIFFICULTIES[star] || t('difficulty', { id: star });
        const difficultyTitle = dungeon.dungeonSeriesId
            ? window.AKEUI.entryLinkHtml({ plugin: 'v3_dungeon', id: dungeon.dungeonSeriesId, label: difficultyName, contentHtml: escapeHtml(difficultyName) })
            : escapeHtml(difficultyName);
        return `<div class="st-difficulty st-difficulty--${star}">
            <div class="st-difficulty-head"><span>${star} ★</span><b>${difficultyTitle}</b><small>${mark('lv', escapeHtml(t('recommended', { level: dungeon.recommendLv || '-' })), level => escapeHtml(t('recommended', { level })))}</small></div>
            <div class="st-goal">${mark('goal', parseGameText(text(mechanic.desc, t('defeatAll'))))}</div>
            ${options.showFeature && (feature || data.diff?.fields.has(options.prefix + star + '/feature')) ? `<div class="st-feature">${mark('feature', parseGameText(feature))}</div>` : ''}
            ${options.showSpecial && (special || data.diff?.fields.has(options.prefix + star + '/special')) ? `<div class="st-special"><b>${escapeHtml(t('special'))}</b>${mark('special', parseGameText(special))}</div>` : ''}
            <div class="st-rewards">${mark('reward', (data.rewards[rewardId]?.itemBundles || []).map(bundle => itemReward(bundle, data.items)).join('') || `<span class="st-muted">${escapeHtml(t('noRewards'))}</span>`)}</div>
            ${renderCombat(gameId, dungeon, options.openCombat, options.isHighestDifficulty)}
        </div>`;
    }

    function rotationChanges(diff, prefix) {
        if (!diff?.fields.size) return;
        let added = false, modified = false;
        for (const [key, field] of diff.fields) {
            if (!key.startsWith(prefix)) continue;
            if (field.added || field.block === 'added') added = true;
            else modified = true;
        }
        return { changeTypes: changeTypes(added, modified) };
    }

    function rotationBadges(diff) {
        return (diff?.changeTypes || []).map(type => window.AKEUI.badge({ label: changeLabel(type), tone: type }).outerHTML).join('');
    }

    function renderStage(baseId, data, expandHighestDifficulty, prefix, changes) {
        const group = data.mechanicGroups[baseId] || {};
        const towerGroup = data.gameGroups[baseId] || {};
        const entries = Object.entries(towerGroup.stars || {}).map(([starValue, row]) => {
            const star = Number(starValue);
            const dungeon = data.dungeons[row.gameId] || {};
            return {
                gameId: row.gameId,
                star,
                dungeon,
                mechanic: data.mechanics[row.gameId] || {},
                rewardId: row.rewardId,
                feature: fillParams(text(dungeon.featureDesc), dungeon.paramList),
                special: fillParams(text(data.towerDungeons[row.gameId]?.specialBuffDesc), dungeon.paramList)
            };
        }).sort((a, b) => a.star - b.star);
        const highestStar = Math.max(0, ...entries.map(entry => entry.star));
        const sameFeature = !entries.some(e => data.diff?.fields.has(prefix + e.star + '/feature')) && new Set(entries.map(entry => comparableText(entry.feature))).size <= 1;
        const sameSpecial = !entries.some(e => data.diff?.fields.has(prefix + e.star + '/special')) && new Set(entries.map(entry => comparableText(entry.special))).size <= 1;
        const sharedFeature = sameFeature ? entries.find(entry => entry.feature)?.feature || '' : '';
        const sharedSpecial = sameSpecial ? entries.find(entry => entry.special)?.special || '' : '';
        return `<article class="ake-ui-card" data-card-kind="tower-stage" data-density="regular"${blockAttribute(data.diff, prefix)}>
            <header class="ake-ui-card__header"><div class="ake-ui-card__heading"><h3 class="ake-ui-card__title">${paint(data.diff, prefix + 'name', escapeHtml(text(group.gameGroupName, baseId)), escapeHtml)}</h3>${rotationBadges(changes)}<code class="ake-ui-card__id">${escapeHtml(baseId)}</code></div><span class="ake-ui-badge">${escapeHtml(t('maxStars', { count: highestStar }))}</span></header>
            <div class="ake-ui-card__body">${sharedFeature ? `<div class="st-feature st-feature--shared">${parseGameText(sharedFeature)}</div>` : ''}
            ${sharedSpecial ? `<div class="st-special st-special--shared"><b>${escapeHtml(t('special'))}</b>${parseGameText(sharedSpecial)}</div>` : ''}
            <div>${entries.map(entry => renderDifficulty(entry, data, {
                prefix, showFeature: !sameFeature,
                showSpecial: !sameSpecial,
                openCombat: expandHighestDifficulty && entry.star === highestStar,
                isHighestDifficulty: entry.star === highestStar
            })).join('')}</div></div>
        </article>`;
    }

    function renderWeek(week, index, data, changes) {
        const prefix = 'week/' + week.id + '/';
        const stages = week.groupIds.map(id => ({ id, diff: rotationChanges(data.diff, prefix + id + '/') })).sort(compareRowChanges);
        const status = seasonStatus(week);
        const open = status.key === 'active';
        const maxStars = week.groupIds.reduce((sum, id) => sum + Math.max(0, ...Object.keys(data.gameGroups[id]?.stars || {}).map(Number)), 0);
        return `<details class="ake-ui-details st-week st-week--${status.key}" data-week-id="${escapeHtml(week.id)}"${blockAttribute(data.diff, prefix)}${open ? ' open' : ''}>
            <summary class="st-week-head"><div><h2>${paint(data.diff, prefix + 'name', gameTextHtml(week.name))}</h2>${rotationBadges(changes)}<small>${escapeHtml(t('weekSummary', { index: index + 1, count: week.groupIds.length, stars: maxStars }))}</small></div><div class="st-week-time"><b class="st-week-status">${escapeHtml(status.label)}</b>${paint(data.diff, prefix + 'period', renderRange(week.openTime, week.closeTime))}</div>${window.AKEUI.icon('disclosure').outerHTML}</summary>
            <div class="ake-ui-details__body st-week-body"><div class="ake-ui-card-grid" data-size="full">${stages.map(({ id, diff }) => renderStage(id, data, open && !compactViewport.matches, prefix + id + '/', diff)).join('')}</div></div>
        </details>`;
    }

    function renderIntro(data) {
        if (!data.introPages.length) return '';
        return `<details class="ake-ui-details st-intro"${compactViewport.matches ? '' : ' open'}>
            <summary><span>${escapeHtml(t('instructions'))}</span>${window.AKEUI.icon('disclosure').outerHTML}</summary>
            <div class="ake-ui-details__body"><div class="ake-ui-card-grid" data-size="regular">${data.introPages.map(page => `<article class="ake-ui-card" data-card-kind="tower-intro" data-density="regular"><b class="ake-ui-card__title">${gameTextHtml(text(page.title, t('instruction', { id: page.pageIndex })))}</b><div class="ake-ui-card__body">${parseGameText(text(page.desc))}</div></article>`).join('')}</div></div>
        </details>`;
    }

    function renderSeason(season, data = season.data) {
        const status = seasonStatus(season);
        activeData = data;
        const detailHeader = window.AKEUI.detailHeader({
            icon: {
                src: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/activity/${data.activity.tabImg || 'activity_tab_bg_seasontower'}.png`
            },
            title: window.AKEUI.fragment(gameTextHtml(text(data.activity.name, t('title'))) + ' · ' + paint(season.diff, 'name', gameTextHtml(season.name))),
            beforeTitle: data.activity.activityId
                ? window.AKEUI.entryLink({ plugin: 'v3_activity', id: data.activity.activityId, label: text(data.activity.name, t('title')), content: text(data.activity.name, t('title')) })
                : null,
            subtitle: text(data.activity.desc),
            content: window.AKEUI.fragment(`<div class="ake-ui-detail-meta"><span class="ake-ui-badge" data-accent="status" data-accent-value="${status.key}">${escapeHtml(status.label)}</span>${renderRange(season.openTime, season.closeTime)}<span>${escapeHtml(window.akeI18n.t('gameTime.zone'))}</span></div>`)
        });
        detail.innerHTML = `<div class="ake-ui-detail" data-detail-kind="tower">${detailHeader?.outerHTML || ''}
        ${renderIntro(data)}
        <section class="ake-ui-section"><header class="ake-ui-section__header"><h2 class="ake-ui-section__title">${escapeHtml(t('ranks'))}</h2></header><div class="ake-ui-card-grid st-rank-grid" data-size="narrow">${renderRanks(data)}</div></section>
        <section class="ake-ui-section"><header class="ake-ui-section__header"><h2 class="ake-ui-section__title">${escapeHtml(t('rotations'))}</h2></header>${season.weeks.map((week, index) => ({ week, index, diff: rotationChanges(data.diff, 'week/' + week.id + '/') }))
            .sort(compareRowChanges).map(({ week, index, diff }) => renderWeek(week, index, data, diff)).join('')}</section></div>`;
        showChanges(detail, season.diff);
        loadOpenCombats(detail);
        detail.scrollTop = 0;
    }

    function seasonButton(season) {
        const status = seasonStatus(season);
        const seasonCode = `S${String(season.id).padStart(2, '0')}`;
        const dates = [season.openTime, season.closeTime].map(value => formatCnTime(value).slice(0, 10));
        return window.AKEUI.directoryItem({
            layout: 'entity',
            title: season.name,
            plugin: MODULE_ID,
            shortcutId: season.id,
            subtitle: dates.every(Boolean) ? dates.join(' – ') : (formatCnRangeParts(season.openTime, season.closeTime).join(' ') || t('timeMissing')),
            icon: window.AKEUI.element('span', 'ake-ui-directory__item-icon is-symbol', seasonCode),
            meta: [{ label: status.label, kind: `status-${status.key}` }],
            accent: { type: 'status', value: status.key },
            active: season.id === activeSeasonId,
            attributes: { 'data-season-id': season.id, ...changeAttributes(season.diff) }
        });
    }

    function renderLists() {
        list.replaceChildren(...[...seasons].sort(compareRowChanges).map(seasonButton));
    }

    function loadSeasonData(season) {
        if (season.data) return Promise.resolve(season.data);
        if (seasonLoads.has(season.id)) return seasonLoads.get(season.id);
        const request = (async () => {
            const groupIds = new Set(season.weeks.flatMap(week => week.groupIds));
            const dungeonIds = new Set([...groupIds].flatMap(id => Object.values(seasonBase.gameGroups[id]?.stars || {}).map(row => row.gameId)));
            const dungeons = Object.fromEntries([...dungeonIds]
                .filter(id => seasonBase.allDungeons[id])
                .map(id => [id, { ...seasonBase.allDungeons[id] }]));
            const combat = await loadDungeonCombat(Object.values(dungeons));
            for (const [id, dungeon] of Object.entries(dungeons)) dungeon.combat = combat.get(id);
            const data = { ...seasonBase, dungeons, diff: season.diff };
            await loadBuffs(data);
            if (!destroyed && Object.values(dungeons).every(dungeon => dungeon.combat && !dungeon.combat.incomplete)) season.data = data;
            return data;
        })();
        seasonLoads.set(season.id, request);
        request.finally(() => seasonLoads.delete(season.id)).catch(() => {});
        return request;
    }

    function selectSeason(id, updateUrl) {
        const season = seasons.find(entry => entry.id === String(id));
        if (!season) return false;
        activeSeasonId = season.id;
        const generation = ++selectionGeneration;
        renderLists();
        closeDirectoryDrawer(root);
        if (updateUrl) window.__akeRouter?.updateUrl(MODULE_ID, season.id);
        if (season.data) {
            renderSeason(season);
        } else {
            detail.innerHTML = `<div class="ake-ui-state" data-state="loading">${escapeHtml(t('loading'))}</div>`;
            loadSeasonData(season).then(data => {
                if (!destroyed && generation === selectionGeneration) renderSeason(season, data);
            }).catch(error => {
                if (!destroyed && generation === selectionGeneration) {
                    detail.innerHTML = `<div class="ake-ui-state" data-state="error"><div><b>${escapeHtml(t('loadFailed'))}</b><span>${escapeHtml(error.message)}</span></div></div>`;
                }
            });
        }
        return true;
    }


    function switchWave(config, waveIndex) {
        config.querySelectorAll('.v2d-wave-line').forEach(line => window.AKEUI.setWaveCardActive(line, line.dataset.waveIdx === waveIndex));
        config.querySelectorAll('.v2d-map-spot').forEach(spot => { spot.style.display = spot.dataset.wave === waveIndex ? '' : 'none'; });
    }

    function clearMapHighlights(config) {
        if (!config) return;
        config.querySelectorAll('.v2d-map-spot').forEach(spot => spot.classList.remove('group-highlight', 'target-highlight'));
        config.querySelectorAll('.v2d-wave-enemy').forEach(enemy => enemy.classList.remove('enemy-highlight', 'enemy-target-highlight'));
    }

    function loadCombat(combat) {
        if (!combat?.open || combat.dataset.loaded === 'true' || !activeData) return;
        const dungeon = activeData.dungeons[combat.dataset.gameId];
        if (!dungeon) return;
        combat.querySelector('.st-combat-body').innerHTML = renderCombatBody(dungeon, activeData);
        combat.dataset.loaded = 'true';
    }

    function loadOpenCombats(scope) {
        scope.querySelectorAll('.st-combat[open]').forEach(loadCombat);
    }

    function adjustMapTip(spot) {
        const map = spot.closest('.v2d-spawn-map');
        const tip = spot.querySelector('.v2d-map-tip');
        if (!map || !tip) return;
        const mapRect = map.getBoundingClientRect();
        const spotRect = spot.getBoundingClientRect();
        const top = spotRect.top - mapRect.top;
        tip.dataset.placement = top < 60 ? 'bottom' : 'top';
    }

    async function load() {
        try {
            const names = ['SeasonTowerTable', 'SeasonTowerGameGroupTable', 'GameMechanicGroupTable', 'DungeonTable', 'GameMechanicTable', 'SeasonTowerDungeonTable', 'RewardTable', 'ItemTable', 'TimeRangeTable', 'SeasonTowerConst', 'SeasonTowerRankTable', 'DungeonSeriesTable', 'EnemyTable', 'EnemyTemplateDisplayInfoTable', 'EnemyAttributeTemplateTable', 'IntroTable', 'ActivityTable'];
            const [seasonTable, gameGroups, mechanicGroups, allDungeons, mechanics, towerDungeons, rewards, items, times, constants, ranks, series, enemies, enemyDisplay, enemyAttrs, intros, activities, maps] = await Promise.all([
                ...names.map(name => window.AKEV3.table(name)), window.akeLoadMaps()
            ]);
            attrMap = maps.ATTR_MAP || {};
            attrNameToId = Object.fromEntries(Object.entries(maps.ATTR_MAP_EN || {}).map(([id, name]) => [name, Number(id)]));
            const towerActivities = Object.entries(activities).filter(([, row]) => row.panelId === 'ActivitySeasonTower').map(([activityId, row]) => ({ ...row, activityId }));
            const activity = towerActivities.length === 1 ? towerActivities[0] : {};
            if (towerActivities.length > 1) console.warn('SeasonTower: multiple activities without a season-to-activity relation', towerActivities.map(row => row.id));
            const groupIds = new Set(Object.values(seasonTable).flatMap(season => Object.values(season.weeks || {}).flatMap(week => week.includeGameIdList || [])));
            const dungeonIds = new Set([...groupIds].flatMap(id => Object.values(gameGroups[id]?.stars || {}).map(row => row.gameId)));
            const missingReferences = [...groupIds].filter(id => !gameGroups[id]).concat([...dungeonIds].filter(id => !allDungeons[id]));
            if (missingReferences.length) console.warn('SeasonTower: unresolved group/dungeon references', missingReferences);
            seasonBase = { gameGroups, mechanicGroups, allDungeons, mechanics, towerDungeons, rewards, items, constants, ranks, enemies, enemyDisplay, enemyAttrs, activity,
                introPages: [...(intros.season_tower?.dataArray || [])].sort((a, b) => Number(a.pageIndex) - Number(b.pageIndex)) };
            if (destroyed) return;
            const changes = await pageChanges(MODULE_ID, {
                SeasonTowerTable: seasonTable, SeasonTowerGameGroupTable: gameGroups, GameMechanicGroupTable: mechanicGroups,
                DungeonTable: allDungeons, GameMechanicTable: mechanics, SeasonTowerDungeonTable: towerDungeons,
                RewardTable: rewards, ItemTable: items, TimeRangeTable: times, SeasonTowerConst: constants, SeasonTowerRankTable: ranks
            });
            if (destroyed) return;
            seasons = Object.entries(seasonTable).map(([id, row]) => {
                const weeks = Object.entries(row.weeks || {}).map(([weekId, week]) => {
                    const range = cnRange(times, `time_activity_seasontower_season_${id}_week_${weekId}`);
                    return { id: weekId, name: text(week.weekShowName, t('rotation', { id: weekId })), groupIds: week.includeGameIdList || [], openTime: range.open, closeTime: range.close };
                });
                return { id, diff: changes.get(id), name: text(row.name, t('season', { id })), weeks, openTime: weeks[0]?.openTime || '', closeTime: weeks[weeks.length - 1]?.closeTime || '', data: null };
            }).sort((a, b) => Number(a.id) - Number(b.id));
            const deepId = pendingRouteId;
            pendingRouteId = null;
            if (deepId && !selectSeason(deepId, false)) window.__akeRouter?.onDeepLinkNotFound?.(deepId, false);
            if (!activeSeasonId) selectSeason((seasons.find(season => seasonStatus(season).key === 'active') || seasons[seasons.length - 1])?.id, false);
        } catch (error) {
            if (destroyed) return;
            detail.innerHTML = `<div class="ake-ui-state" data-state="error"><div><b>${escapeHtml(t('loadFailed'))}</b><span>${escapeHtml(error.message)}</span></div></div>`;
        }
    }

    root.addEventListener('click', event => {
        const seasonItem = event.target.closest('[data-season-id]');
        if (seasonItem) { selectSeason(seasonItem.dataset.seasonId, true); return; }
        const combatSummary = event.target.closest('.st-combat > summary');
        if (combatSummary) combatSummary.parentElement.dataset.userToggled = 'true';
        const wave = event.target.closest('.v2d-wave-line, .v2d-wave-enemy');
        const config = wave?.closest('.st-config');
        if (config && wave.dataset.waveIdx !== undefined) switchWave(config, wave.dataset.waveIdx);
    });
    root.addEventListener('mouseover', event => {
        const spot = event.target.closest('.v2d-map-spot');
        const enemy = event.target.closest('.v2d-wave-enemy');
        const config = (spot || enemy)?.closest('.st-config');
        if (!config) return;
        clearMapHighlights(config);
        if (spot) {
            adjustMapTip(spot);
            const group = spot.dataset.group;
            const target = spot.dataset.targetGroup;
            config.querySelectorAll(`.v2d-map-spot[data-wave="${spot.dataset.wave}"]`).forEach(other => {
                if (other !== spot && other.dataset.group === group) other.classList.add('group-highlight');
                if (target && other.dataset.group === target) other.classList.add('target-highlight');
            });
            config.querySelectorAll(`.v2d-wave-enemy[data-wave-idx="${spot.dataset.wave}"]`).forEach(row => {
                if (row.dataset.enemyId === spot.dataset.enemyId) row.classList.add('enemy-highlight');
            });
        } else if (enemy) {
            enemy.classList.add('enemy-highlight');
            config.querySelectorAll(`.v2d-map-spot[data-wave="${enemy.dataset.waveIdx}"]`).forEach(point => {
                if (point.dataset.enemyId !== enemy.dataset.enemyId) return;
                point.classList.add('group-highlight');
                const group = point.dataset.group;
                const target = point.dataset.targetGroup;
                config.querySelectorAll('.v2d-map-spot').forEach(other => {
                    if (other !== point && other.dataset.group === group) other.classList.add('group-highlight');
                    if (target && other.dataset.group === target) other.classList.add('target-highlight');
                });
            });
        }
    });
    root.addEventListener('mouseout', event => {
        const target = event.target.closest('.v2d-map-spot, .v2d-wave-enemy');
        if (target) clearMapHighlights(target.closest('.st-config'));
    });
    root.addEventListener('toggle', event => {
        if (event.target.matches?.('.st-week')) {
            if (!event.target.open) return;
            if (!compactViewport.matches) {
                event.target.querySelectorAll('.st-combat[data-default-open="true"]').forEach(combat => {
                    if (combat.dataset.userToggled !== 'true') combat.open = true;
                });
            }
            loadOpenCombats(event.target);
            return;
        }
        loadCombat(event.target.closest?.('.st-combat'));
    }, true);
    function onConfigChanged() {
        if (!root.isConnected) return;
        const season = seasons.find(entry => entry.id === activeSeasonId);
        if (season?.data) renderSeason(season);
    }
    window.addEventListener('globalConfigChanged', onConfigChanged);
    window.__akeSeasonTowerController = {
        destroy() { destroyed = true; window.removeEventListener('globalConfigChanged', onConfigChanged); }
    };
    window.__akeRouter?.registerEntrySelector(MODULE_ID, id => selectSeason(id, false), load());
}
