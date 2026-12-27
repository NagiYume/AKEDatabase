import { waitForShared as wait } from './shared-request.js';
import { trainingFor, trainingTables } from './combat-training.js';
import { visibleCombatSkill } from './combat-sources.js';
import { skillReference } from './combat-groups.js';
import { cashShopSalePeriod } from './shop-sale-periods.js';
import { arsenalShopIndex, gachaEntryId, gachaGifts } from './gacha-periods.js';
import { enemyDropRelations } from './enemy-drop-data.js';
import { equipmentSuitIds, factoryItemEntries } from './item-entry-links.js';
import { energyPointFromJump, energyPointHandbookDrops, energyPointRewardItemId, energyPointStages, handbookItemIds, TERM_FIELDS } from './energy-point-data.js';

export default function initialize() {
    'use strict';
    if (window.AKESearchData) return;
    const endpoint = 'https://endfield-assets.fffdan.com/i18n/search/all/';
    const responses = new Map();
    const own = (object, key) => object != null && Object.prototype.hasOwnProperty.call(object, key);
    const entries = object => Object.entries(object || {});
    const plain = value => window.AKEV3.text(value).replace(/<[^>]*>/g, '').trim();
    const title = row => [row?.name, row?.title, row?.groupName, row?.domainName, row?.categoryName,
        row?.dungeonName, row?.taskDesc, row?.list?.[0]?.suitName].map(value => window.AKEV3.text(value)).find(Boolean) || '';
    const abortCheck = signal => { if (signal?.aborted) throw new DOMException('Aborted', 'AbortError'); };

    function contextKey() {
        const state = window.akeDataSource?.getState?.();
        return JSON.stringify([endpoint, state?.baseUrl, state?.selected?.id, state?.selected?.hotfixVersion,
            state?.manifest?.sharedRevision, window.akeI18n.getLanguageInfo().table]);
    }

    function parseResponse(raw) {
        // Match complete JSON strings first, so numbers inside Path/string values are untouched.
        // The service uses uppercase Id, unlike the lowercase TableCfg text reference field.
        const protectedText = raw.replace(/("(?:\\.|[^"\\])*")|(-?\d{16,})(?=\s*[,}\]])/g,
            (token, string, integer) => string || `"${integer}"`);
        const data = JSON.parse(protectedText);
        if (!Array.isArray(data)) throw new Error('Invalid search response: expected an array');
        return data;
    }

    function pathParts(path, table) {
        if (typeof path !== 'string' || path[0] !== '$') return null;
        const parts = [];
        let offset = 1;
        while (offset < path.length) {
            const rest = path.slice(offset);
            const dot = /^\.([^.[\]]+)/.exec(rest);
            const index = /^\[(\d+)\]/.exec(rest);
            const quoted = /^\[("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')\]/.exec(rest);
            let key, length;
            if (dot) { key = dot[1]; length = dot[0].length; }
            else if (index) { key = index[1]; length = index[0].length; }
            else if (quoted) {
                try {
                    key = quoted[1][0] === '"' ? JSON.parse(quoted[1])
                        : quoted[1].slice(1, -1).replace(/\\(['\\])/g, '$1');
                } catch { return null; }
                length = quoted[0].length;
            } else return null;
            if (['__proto__', 'prototype', 'constructor'].includes(key) || key === '*') return null;
            parts.push(key); offset += length;
        }
        // Both tables store text references directly at the row key.
        const rowReference = table === 'TextTable' || table === 'CharBattleTagTable';
        return parts.length >= (rowReference ? 1 : 2) ? parts : null;
    }

    function atPath(value, parts) {
        for (const key of parts) {
            if (!own(value, key)) return undefined;
            value = value[key];
        }
        return value;
    }

    async function request(query, signal, refresh) {
        const key = `${contextKey()}|${query}`;
        const cached = responses.get(key);
        if (!refresh && cached && Date.now() - cached.time < 120000) return cached.data;
        const response = await (window.akeFetch || fetch)(endpoint + encodeURIComponent(query), {
            signal, akeProgress: false, cache: refresh ? 'reload' : 'default'
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = parseResponse(await response.text());
        abortCheck(signal);
        responses.delete(key);
        responses.set(key, { time: Date.now(), data });
        while (responses.size > 8) responses.delete(responses.keys().next().value);
        return data;
    }

    // These are entry routes, not table dependency declarations. Each relationship mirrors
    // the corresponding module's adapter. Unhandled dependencies remain unresolved.
    const direct = {
        CharacterTable: [['v3_character', '']],
        ItemTable: [['v3_item', '']],
        EnemyTemplateDisplayInfoTable: [['v3_enemy', '']],
        EquipSuitTable: [['v3_equip', '']],
        AchievementTypeTable: [['v3_achievement', '']],
        ActivityTable: [['v3_activity', '']],
        DomainDataTable: [['region', '']],
        SeasonTowerTable: [['season_tower', '']],
        FacSTTGroupTable: [['tech_tree', 'plan:']],
        FacSTTLayerTable: [['tech_tree', 'layer:']],
        FacSTTNodeTable: [['tech_tree', 'node:']],
        FactoryBuildingTable: [['factory', 'building:']],
        FactoryBatteryItemTable: [['factory', 'battery:']],
        FactoryFuelItemTable: [['factory', 'fuel:']],
        AdventureTaskTable: [['adventure', 'task:']],
        AdventureBookStageRewardTable: [['adventure', 'stage:']],
        AdventureWorldLevelTable: [['adventure', 'world:']],
        AdventureLevelTable: [['adventure', 'level:']],
        DailyActivationRewardTable: [['adventure', 'daily:']]
    };

    function append(index, key, value) {
        if (!index.has(key)) index.set(key, []);
        index.get(key).push(value);
    }

    async function energyPointIndex(source, table) {
        const [groups, stages] = await Promise.all([table('WorldEnergyPointGroupTable'), table('WorldEnergyPointTable')]);
        const isItem = source === 'ItemTable';
        const [mechanics, rewards, drops, enemies, enemyDrops, manualUnlocks] = await Promise.all([
            isItem && table('GameMechanicTable'), isItem && table('RewardTable'), isItem && table('RewardDropTable'),
            (isItem || source === 'EnemyTemplateDisplayInfoTable') && table('EnemyTable'),
            isItem && table('WikiEnemyDropTable', true), isItem && table('FactoryManualCraftFormulaUnlockTable', true)
        ]);
        const tracked = isItem && handbookItemIds(manualUnlocks);
        const index = new Map();
        for (const [id, group] of entries(groups)) {
            const levels = energyPointStages(id, group, stages);
            const last = levels.at(-1);
            const target = { id, title: plain(last?.gameName) || plain(group.gameGroupName), nameId: last?.gameName?.id };
            const keys = new Set();
            switch (source) {
                case 'WorldEnergyPointGroupTable':
                    if (!plain(last?.gameName)) keys.add(id);
                    break;
                case 'WorldEnergyPointTable':
                    for (const level of levels) keys.add(level.gameMechanicsId);
                    break;
                case 'LevelDescTable':
                    keys.add(last?.levelId);
                    break;
                case 'GemTable':
                    for (const field of TERM_FIELDS) for (const term of group[field] || []) keys.add(term);
                    break;
                case 'EnemyTemplateDisplayInfoTable':
                    for (const level of levels) for (const enemy of level.enemyIds || []) keys.add(enemies[enemy]?.templateId || enemy);
                    break;
                case 'ItemTable': {
                    const addReward = (rewardId, resolvePool = false) => {
                        const reward = rewards[rewardId];
                        const pool = drops[rewardId]?.itemIds || [];
                        for (const item of [...(reward?.itemBundles || []), ...(reward?.probItemBundles || [])]) {
                            keys.add(item.id);
                            if (resolvePool && pool.includes(item.id)) keys.add(energyPointRewardItemId(item.id));
                        }
                    };
                    addReward(group.firstPassRewardId);
                    for (const level of levels) {
                        const rewardId = mechanics[level.gameMechanicsId]?.rewardId;
                        if (rewardId) addReward(rewardId, true);
                        for (const item of (rewardId ? level.probGemItemIds : level.regularItemIds) || []) keys.add(item);
                    }
                    for (const item of energyPointHandbookDrops(levels, enemies, enemyDrops, tracked).itemIds) keys.add(item);
                    break;
                }
            }
            for (const key of keys) if (key != null) append(index, key, target);
        }
        return index;
    }

    // The mechanism viewer routes to a character, even when a shared action
    // or upgrade is referenced by more than one character.
    async function combactTargets(source, row, parts, { table, once }, add) {
        // targetsFor receives the original path, including a possible .text.
        // Only route text references whose ID has been checked by the worker.
        const path = parts.at(-1) === 'text' ? parts.slice(0, -1) : parts;
        const [key, field, slot, member] = parts;
        const group = field === 'skillGroupMap' && row.skillGroupMap?.[slot];
        const condition = /^condition(?:Name|Desc|PostDesc)(\d+)$/.exec(member);
        const groupText = group && path.length === 4 && (['name', 'desc'].includes(member)
            || (condition && group[`conditionId${condition[1]}`]));
        const talentName = field === 'talentNodeMap' && member === 'passiveSkillNodeInfo'
            && path.length === 5 && parts[4] === 'name' && row.talentNodeMap?.[slot]?.passiveSkillNodeInfo?.talentEffectId;
        const bySkill = source === 'SkillPatchTable' && field === 'SkillPatchDataBundle'
            && member === 'subDescDataList' && path.length === 6 && ['name', 'desc'].includes(parts[5]);
        const byEffect = source === 'PotentialTalentEffectTable' && field === 'desc' && path.length === 2;
        const characterName = field === 'name' && path.length === 2;
        const byTag = source === 'CharBattleTagTable' && path.length === 1;
        const byIntro = source === 'DungeonTable' && field === 'dungeonDesc' && path.length === 2;
        const byStep = source === 'DungeonCharTutorialStepTable' && ['iconDesc', 'stepDesc'].includes(field) && path.length === 2;
        if (!(bySkill || byEffect || byTag || byIntro || byStep || (source === 'CharacterTable' && characterName)
            || (source === 'CharGrowthTable' && (groupText || talentName || characterName))
            || (source === 'CharacterPotentialTable' && field === 'potentialUnlockBundle' && member === 'name'
                && path.length === 4 && row.potentialUnlockBundle?.[slot]?.potentialEffectId))) return;
        if (atPath(row, path.slice(1))?.id == null) return;

        const owners = await once('combactCharacters', async () => {
            const [growth, characters] = await Promise.all([table('CharGrowthTable'), table('CharacterTable')]);
            const hidden = window.akeData.getConfig().showHidden === true;
            const index = new Map();
            for (const [id, info] of entries(growth)) {
                if (!visibleCombatSkill({ id }, hidden) || !Object.keys(info.skillGroupMap || {}).length) continue;
                const primary = plain(characters[id]?.name);
                index.set(id, { info, character: characters[id], name: primary || plain(info.name), nameSource: primary ? 'CharacterTable' : 'CharGrowthTable' });
            }
            return index;
        });
        if (byTag || byIntro || byStep) {
            const refs = await once('combactTraining', async () => {
                const tables = Object.fromEntries(await Promise.all(trainingTables.map(async name => [name, await table(name, true)])));
                tables.CharacterTable = Object.fromEntries([...owners].map(([id, owner]) => [id, owner.character]));
                const index = new Map();
                for (const [id] of owners) {
                    const data = trainingFor(id, tables);
                    for (const tag of data.tags) append(index, 'tag/' + tag.key, id);
                    if (data.intro) append(index, 'intro/' + data.dungeon, id);
                    for (const stage of data.stages) for (const step of stage.steps) {
                        if (!step.missing) for (const ref of step.refs) append(index, 'step/' + ref, id);
                    }
                }
                return index;
            });
            for (const id of refs.get((byTag ? 'tag/' : byIntro ? 'intro/' : 'step/') + key) || []) add('combact', id, owners.get(id).name);
            return;
        }
        if (!bySkill && !byEffect) {
            const owner = owners.get(key);
            if (owner && (!characterName || owner.nameSource === source)) add('combact', key, owner.name);
            return;
        }
        const references = await once(`combactOwners:${source}`, async () => {
            const index = new Map();
            const patches = bySkill && await table('SkillPatchTable');
            const potentials = byEffect && await table('CharacterPotentialTable', true);
            for (const [id, { info }] of owners) {
                if (bySkill) {
                    for (const skillGroup of Object.values(info.skillGroupMap)) {
                        // combat-groups uses a group patch only if no member has level patches.
                        const ids = (skillGroup.skillIdList || []).filter(skill => patches[skill]?.SkillPatchDataBundle?.length);
                        if (!ids.length && skillGroup.skillGroupId) ids.push(skillGroup.skillGroupId);
                        for (const skill of ids) append(index, skill, id);
                    }
                } else {
                    for (const node of Object.values(info.talentNodeMap || {})) {
                        const effect = node.passiveSkillNodeInfo?.talentEffectId;
                        if (effect) append(index, effect, id);
                    }
                    for (const unlock of potentials[id]?.potentialUnlockBundle || []) {
                        if (unlock.potentialEffectId) append(index, unlock.potentialEffectId, id);
                    }
                }
            }
            return index;
        });
        for (const id of references.get(key) || []) add('combact', id, owners.get(id).name);
    }

    async function targetsFor(hit, row, parts, context) {
        const { table, visible, signal, once } = context;
        const results = new Map();
        const key = parts[0], source = hit.Table, field = parts[1];
        const add = (module, id, label) => {
            if (!visible.has(module) || id === undefined || id === null || id === '') return;
            // Keep in sync with the explicit page scope in spaceship.js.
            if (module === 'spaceship' && !['room:0', 'room:1', 'room:2', 'room:5', 'credit', 'logistics'].includes(String(id))) return;
            const target = { module, id: String(id), title: window.AKEV3.text(label) };
            results.set(`${module}:${id}`, target);
        };
        const has = id => visible.has(id);
        const from = async (sourceTable, id, module, prefix = '') => {
            if (!has(module) || id === undefined || id === null) return;
            const target = (await table(sourceTable))[id];
            if (target) add(module, prefix + id, title(target));
        };
        for (const [module, prefix] of direct[source] || []) add(module, prefix + key, title(row));

        if (source === 'ActivityPushPopupTable' && field === 'title' && row.isEnable && row.timeId) {
            await from('ActivityTable', row.activityId, 'v3_activity');
            if (has('cardgame') && row.activityId?.startsWith('activity_cardgame_') && row.previewCountdownTimeId
                && !(await table('ActivityTable'))[row.activityId]?.name) {
                add('cardgame', 'schedule', plain(row.title));
            }
        }
        if (source === 'ActivityConditionalMultiStageTaskConfigTable' && field === 'TaskConfigMap' && parts[3] === 'desc') {
            const task = row.TaskConfigMap?.[parts[2]];
            if (task?.unlockTimeId || task?.rewardId) await from('ActivityTable', key, 'v3_activity');
        }
        if (source === 'ActivityConditionalMultiStageTable' && field === 'stageList' && has('v3_activity')) {
            const stage = row.stageList?.[parts[2]];
            const displayField = parts[3];
            if (stage && (['name', 'desc'].includes(displayField)
                || (displayField === 'phaseName' && !plain(stage.name))
                || (displayField === 'phaseDesc' && !plain(stage.desc)))) {
                const fighting = key === 'dungeon_fighting' && (await table('ActivityDungeonFightingStageTable', true))[parts[2]];
                const dungeon = fighting && (await table('DungeonTable'))[fighting.levelId];
                const override = ['name', 'phaseName'].includes(displayField) ? dungeon?.dungeonName : dungeon?.dungeonDesc;
                if (!plain(override)) await from('ActivityTable', key, 'v3_activity');
            }
        }
        if (source === 'BattlePassSeasonTable' && field === 'name' && has('businesscard')) {
            const topic = (await table('BusinessCardTopicTable', true))[row.bussinessCardId];
            if (topic) add('businesscard', row.bussinessCardId, title((await table('ItemTable'))[topic.itemId]));
        }
        if (has('gamble') && ((source === 'ActivityTable' && field === 'name')
            || (source === 'ActivityConditionalMultiStageTable' && field === 'stageList' && ['phaseName', 'phaseDesc'].includes(parts[3])))) {
            const config = await table('GambleBattleConst', true);
            if (config.gambleBattleActivityId === key) add('gamble', 'category:schedule', window.akeI18n.t('modules.life.eventSchedule'));
        }
        if (has('inn') && ((source === 'ActivityTable' && field === 'name')
            || (source === 'ActivityConditionalMultiStageTable' && field === 'stageList' && ['phaseName', 'phaseDesc'].includes(parts[3])))) {
            const inn = await table('InnManagementConst', true);
            const activity = source === 'ActivityTable' ? row : (await table('ActivityTable', true))[key];
            if (inn.teachingQuestId && activity?.introMissionQuestId === inn.teachingQuestId) {
                add('inn', 'group:schedule', window.akeI18n.t('modules.inn.schedule'));
            }
        }
        if (has('v3_character') && source === 'GachaCharPoolTable' && field === 'name') {
            for (const id of row.upCharIds || []) await from('CharacterTable', id, 'v3_character');
        }
        if (has('v3_shop') && source === 'GachaWeaponPoolTable' && field === 'name') {
            const { byPool } = await once('shop:arsenal', async () => {
                const [groups, shops, goods] = await Promise.all([table('ShopGroupTable'), table('ShopTable'), table('ShopGoodsTable')]);
                return arsenalShopIndex(groups, shops, goods);
            });
            for (const entryId of byPool.get(key) || []) add('v3_shop', entryId, title(row));
        }
        if (has('v3_gacha') && field === 'name') {
            if (source === 'GachaCharPoolTable' || source === 'GachaWeaponPoolTable') {
                const type = source === 'GachaCharPoolTable' ? 'character' : 'weapon';
                add('v3_gacha', gachaEntryId(type, key), title(row));
            }
            if (source === 'CharacterTable' || source === 'ItemTable') {
                const character = source === 'CharacterTable';
                const pools = await once('gacha:' + source, async () => {
                    const index = new Map();
                    const rewards = character ? null : await table('RewardTable');
                    for (const type of character ? ['character'] : ['weapon', 'character']) {
                        const prefix = type === 'character' ? 'GachaCharPool' : 'GachaWeaponPool';
                        const members = character === (type === 'character');
                        const [data, contents, types] = await Promise.all([
                            table(prefix + 'Table'), members && table(prefix + 'ContentTable', true),
                            !character && table(prefix + 'TypeTable')
                        ]);
                        for (const [id, pool] of entries(data)) {
                            const entry = { id: gachaEntryId(type, id), title: title(pool) };
                            const targets = new Set();
                            if (members) {
                                for (const target of (character ? pool.upCharIds : pool.upWeaponIds) || []) targets.add(target);
                                for (const item of contents[id]?.list || []) targets.add(character ? item.charId : item.itemId);
                            }
                            if (!character) {
                                for (const gift of gachaGifts(pool, types[pool.type] || {}, rewards)) {
                                    for (const item of gift.items) targets.add(item.id);
                                }
                            }
                            for (const target of targets) if (target) append(index, target, entry);
                        }
                    }
                    return index;
                });
                for (const pool of pools.get(key) || []) add('v3_gacha', pool.id, pool.title);
            }
        }

        // The catalogue owns stable routes and explicitly displayed text fields.
        // Gamble keeps kind:source-key targets: its grouped view opens the category
        // and focuses that record. Do not merge distinct hits into category routes.
        const life = window.AKELifeCatalog;
        if (life) {
            for (const [module, definitions] of Object.entries(life.definitions)) {
                if (!has(module)) continue;
                for (const [kind, sourceTable] of definitions) {
                    if (module === 'inn' && kind === 'chef') continue;
                    if (module === 'inn' && kind === 'topic' && !['name', 'desc', 'extraDesc', 'objectiveDesc', 'requirementDesc'].includes(field)) continue;
                    if (source === sourceTable && life.textFields.includes(field)) add(module, `${kind}:${key}`, title(row) || plain(row.handTypeName || row.clientShowName || row.descText || row.requirementText || row.desc1));
                }
            }
            if (source === 'ItemTable' && field === 'name') {
                for (const [module, sourceTable, kind, idField] of [
                    ['inn', 'InnDishTable', 'dish', 'id'], ['inn', 'InnDrinkTable', 'drink', 'id'],
                    ['inn', 'CropObtainWayTable', 'crop', 'itemId'], ['inn', 'InnRanchFeedTable', 'feed', 'itemId']
                ]) if (has(module)) for (const [id, entity] of entries(await table(sourceTable))) {
                    if (String(entity[idField] || id) === key) add(module, `${kind}:${id}`, title(row));
                }
                if (has('inn')) for (const [id, dish] of entries(await table('InnDishTable'))) {
                    if ((dish.ingredient || []).includes(key)) add('inn', `dish:${id}`, title((await table('ItemTable'))[id]));
                }
                if (has('inn')) {
                    for (const [id, animal] of entries(await table('InnRanchAnimalTable'))) if ([animal.lowLevelProd, animal.highLevelProd].includes(key)) add('inn', `animal:${id}`, title(animal));
                    for (const [id, crop] of entries(await table('CropObtainWayTable'))) if (crop.soilItemId === key) add('inn', `crop:${id}`, title((await table('ItemTable'))[crop.itemId]));
                }
            }
            if (source === 'GambleBattleEnemyBuffTable' && field === 'desc' && has('gamble')) {
                for (const [id, hand] of entries(await table('GambleBattleHandTypeTable'))) if ([...(hand.handTypeBuffId || []), ...(hand.handTypeBuffPlusId || [])].includes(key)) add('gamble', `hand:${id}`, plain(hand.handTypeName));
            }
            if (source === 'EnemyTemplateDisplayInfoTable' && field === 'name' && has('gamble')) {
                const enemies = await table('EnemyTable');
                for (const [id, card] of entries(await table('GambleBattleCardTable'))) if ((card.enemyIdList || []).some(enemy => enemies[enemy]?.templateId === key)) add('gamble', `card:${id}`, title(row));
            }
            if (source === 'ActivityTable' && field === 'name' && has('gamble')) {
                for (const [id, milestone] of entries(await table('ActivityCommonUIMilestoneTable'))) if (milestone.activityId === key) add('gamble', `milestone:${id}`, title(row));
            }
        }

        if (source === 'ItemTable') {
            if (has('businesscard') && field === 'name') {
                for (const [id, topic] of entries(await table('BusinessCardTopicTable', true))) {
                    if (topic.itemId === key) add('businesscard', id, title(row));
                }
            }
            if (has('factory') && field === 'name') {
                const [buildingItems, buildings, batteries, fuels] = await Promise.all([
                    table('FactoryBuildingItemTable'), table('FactoryBuildingTable'),
                    table('FactoryBatteryItemTable'), table('FactoryFuelItemTable')
                ]);
                for (const entry of factoryItemEntries(key, buildingItems, buildings, batteries, fuels)) {
                    add('factory', entry.id, plain(entry.name) || title(row));
                }
            }
            // The character profile displays its own item description, not material descriptions.
            if (['name', 'desc'].includes(field)) await from('CharacterTable', key, 'v3_character');
            if (['name', 'desc', 'decoDesc'].includes(field)) {
                if (has('v3_weapon') && (await table('WeaponBasicTable'))[key]) add('v3_weapon', key, title(row));
                if (has('v3_equip') && (await table('EquipTable'))[key]) {
                    for (const id of equipmentSuitIds(key, await table('EquipSuitTable'))) add('v3_equip', id, title(row));
                }
            }
        }
        if (source === 'WeaponBasicTable' && has('v3_weapon')) add('v3_weapon', key, title((await table('ItemTable'))[key]));
        if (source === 'ForesightCharGrowthTable' && has('v3_character')) add('v3_character', key, title(row));
        if (source === 'ForesightCharWpnRecommendTable' && has('v3_character')) {
            const character = (await table('ForesightCharGrowthTable'))[key] || (await table('CharacterTable'))[key];
            if (character) add('v3_character', key, title(character));
        }
        if (source === 'ForesightWeaponTable' && has('v3_weapon')) {
            const item = (await table('ItemTable'))[key];
            add('v3_weapon', key, title(item) || title(row));
        }
        if (source === 'ForesightWeaponGemwishlistTable' && has('v3_weapon')) {
            const weaponId = row.weaponId || key;
            const item = (await table('ItemTable'))[weaponId];
            add('v3_weapon', weaponId, title(item) || title((await table('ForesightWeaponTable'))[weaponId]));
        }
        if (source === 'EnemyTable') await from('EnemyTemplateDisplayInfoTable', row.templateId, 'v3_enemy');
        if (source === 'WikiGroupTable' && key === 'wiki_type_monster' && field === 'list'
            && parts[3] === 'groupName' && has('v3_enemy')) {
            const groupId = row.list?.[parts[2]]?.groupId;
            if (groupId) {
                const [groups, wikiEntries, enemies] = await Promise.all([
                    table('WikiEntryTable', true), table('WikiEntryDataTable', true), table('EnemyTemplateDisplayInfoTable')
                ]);
                for (const entryId of groups[groupId]?.list || []) {
                    const templateId = wikiEntries[entryId]?.refMonsterTemplateId;
                    if (templateId && own(enemies, templateId)) add('v3_enemy', templateId, title(enemies[templateId]));
                }
            }
        }
        if (source === 'EquipTable' && has('v3_equip')) {
            const label = title((await table('ItemTable'))[key]);
            for (const id of equipmentSuitIds(key, await table('EquipSuitTable'))) add('v3_equip', id, label);
        }
        if (has('cardgame')) {
            const sections = {
                CardGameBlackjackEffectTable: ['effects', 'desc'],
                CardGameCardChangTable: ['changes', 'name', 'desc'],
                CardGameShopGoodsTable: ['shop', 'name', 'desc'],
                CardGameDoudizhuCardTypeTable: ['hands', 'cardTypeName', 'cardTypeDesc'],
                MultiplayerEmojiInfoTable: ['emoji', 'emojiDesc'],
                MultiplayerEmojiTabTable: ['emoji', 'emojiTabName'],
                MultiplayerNpcPoolInfoTable: ['npcs', 'nickname', 'signature'],
                MultiplayerGameCenterTable: ['room', 'name', 'desc']
            };
            const [section, ...fields] = sections[source] || [];
            const jump = id => add('cardgame', id, window.akeI18n.t(`modules.cardgame.${id}`));
            if (fields.includes(field)) jump(section);
            if (source === 'CardGameRelicInfoTable' && ['relicName', 'relicDesc'].includes(field)) add('cardgame', 'relic:' + key, plain(row.relicName));
            if (source === 'CardGameCardEnhanceTable' && ['name', 'desc'].includes(field)) add('cardgame', 'enhance:' + key, title(row));
            if (source === 'AchievementTable' && (field === 'name' || parts.includes('completeDesc'))
                && (await table('MultiplayerGameConst', true)).achievementIds?.includes(key)) jump('room');
            if (source === 'CharacterTable' && field === 'name'
                && Object.values(await table('MultiplayerNpcPoolInfoTable', true)).some(npc => npc.templateId === key)) jump('npcs');
            if (source === 'TextTable' && key.startsWith('guide_text_')) {
                for (const [id, guide] of entries(await table('GameplayGuideTable', true))) {
                    if (!id.startsWith('cardgame-')) continue;
                    if (guide.guideGroups.some(({ guideGroupId }) => {
                        const stem = /^guide_group_(\w+?_newbie_\d+)(?:_|$)/.exec(guideGroupId)?.[1];
                        return stem && key.startsWith(`guide_text_${stem}_`);
                    })) add('cardgame', 'guide:' + id, window.akeI18n.t('modules.cardgame.guide'));
                }
            }
        }
        if (source === 'HighDifficultyBossGroupTable' && field === 'bossName' && has('monument')) {
            const series = await table('DungeonSeriesTable');
            const ids = entries(await table('HighDifficultySeriesTable')).filter(([id, r]) =>
                r.hdId === row.hdId && series[id]?.gameCategory === 'dungeon_highdifficulty').map(([id]) => id).sort();
            if (ids.length) add('monument', ids[0], title(series[ids[0]]));
        }
        if (source === 'AchievementTable' && has('v3_achievement')) {
            for (const [id, type] of entries(await table('AchievementTypeTable'))) {
                if ((type.achievementGroupData || []).some(group => group.groupId === row.groupId)) add('v3_achievement', id, title(type));
            }
        }
        if (['DungeonTable', 'DungeonSeriesTable'].includes(source) && (has('v3_dungeon') || has('monument'))) {
            const id = source === 'DungeonTable' ? row.dungeonSeriesId : key;
            const series = (await table('DungeonSeriesTable'))[id];
            if (series?.gameCategory) add('v3_dungeon', id, title(series));
            if (series?.gameCategory === 'dungeon_highdifficulty' && has('monument')) add('monument', id, title(series));
        }
        if ((source === 'ItemTable' && field === 'name' && has('v3_enemy')) ||
            (source === 'EnemyTemplateDisplayInfoTable' && field === 'name' && has('v3_item'))) {
            const bySource = await once('enemyDrops', async () => {
                const byItem = new Map(), byEnemy = new Map();
                const [enemies, drops] = await Promise.all([table('EnemyTable'), table('WikiEnemyDropTable', true)]);
                for (const { itemId, templateId } of enemyDropRelations(enemies, drops)) {
                    append(byItem, itemId, templateId);
                    append(byEnemy, templateId, itemId);
                }
                return { ItemTable: byItem, EnemyTemplateDisplayInfoTable: byEnemy };
            });
            for (const id of new Set(bySource[source].get(key))) {
                if (source === 'ItemTable') await from('EnemyTemplateDisplayInfoTable', id, 'v3_enemy');
                else await from('ItemTable', id, 'v3_item');
            }
        }
        if (source === 'DistributionInfoTable' && field === 'areaName' && (has('v3_enemy') || has('energy_point'))) {
            if (has('v3_enemy')) {
                for (const [id, enemy] of entries(await table('EnemyTemplateDisplayInfoTable'))) {
                    if (enemy.distributionIds?.includes(key)) add('v3_enemy', id, title(enemy));
                }
            }
            if (has('energy_point') && row.jumpId) {
                const [jumps, groups, stages] = await Promise.all([
                    table('SystemJumpTable'), table('WorldEnergyPointGroupTable'), table('WorldEnergyPointTable')
                ]);
                const id = energyPointFromJump(jumps[row.jumpId], groups);
                if (id) add('energy_point', id, plain(energyPointStages(id, groups[id], stages).at(-1)?.gameName) || plain(row.areaName));
            }
        }
        const energyPointField = {
            WorldEnergyPointGroupTable: ['gameGroupName'],
            WorldEnergyPointTable: ['gameName', 'desc'],
            LevelDescTable: ['showName'],
            GemTable: ['tagName'],
            ItemTable: ['name'],
            EnemyTemplateDisplayInfoTable: ['name', 'nickname', 'description']
        }[source]?.includes(field);
        if (energyPointField && has('energy_point')) {
            const points = await once(`energy:${source}`, () => energyPointIndex(source, table));
            for (const point of points.get(key) || []) {
                if (source === 'WorldEnergyPointTable' && field === 'gameName' && String(point.nameId) !== hit.Id) continue;
                add('energy_point', point.id, point.title);
            }
        }
        if (['CharGrowthTable', 'CharacterPotentialTable', 'SpaceshipCharSkillTable'].includes(source)) await from('CharacterTable', key, 'v3_character');
        if (has('spaceship')) {
            const logisticsTitle = window.akeI18n.t('modules.spaceship.skills.title');
            if (source === 'SpaceshipSkillTable' && ['name', 'talentName', 'desc'].includes(field)) add('spaceship', 'logistics', logisticsTitle);
            if (source === 'SpaceshipCharSkillTable' && field === 'skillList' && parts.includes('unlockHint')) add('spaceship', 'logistics', logisticsTitle);
            if (source === 'CharacterTable' && field === 'name' && (await table('SpaceshipCharSkillTable'))[key]?.skillList?.length) add('spaceship', 'logistics', logisticsTitle);
            if (source === 'SpaceshipRoomTypeTable' && field === 'name'
                && entries(await table('SpaceshipSkillTable')).some(([, skill]) => String(skill.roomType) === key)) add('spaceship', 'logistics', logisticsTitle);
            if (field === 'name' && ['SpaceshipGrowCabinFormulaShowingTypeTable', 'SpaceshipClueDataIndex2IdTable', 'SpaceshipRoomAttrTypeTable'].includes(source)) {
                const used = entries(await table('SpaceshipSkillTable')).some(([, skill]) => {
                    const effect = String(skill.effectType);
                    const p = skill.parameters?.[effect === '6' ? 0 : 1];
                    const target = String(p?.valueFloatList?.[0] ?? p?.valueIntList?.[0] ?? '');
                    return (source === 'SpaceshipGrowCabinFormulaShowingTypeTable' && effect === '3' && target === key)
                        || (source === 'SpaceshipClueDataIndex2IdTable' && effect === '6' && target === key)
                        || (source === 'SpaceshipRoomAttrTypeTable' && effect === '7' && { '1': '16', '2': '17' }[target] === key);
                });
                if (used) add('spaceship', 'logistics', logisticsTitle);
            }
        }
        if (source === 'SpaceshipSkillTable' && has('v3_character')) {
            for (const [id, skills] of entries(await table('SpaceshipCharSkillTable'))) {
                if ((skills.skillList || []).some(skill => skill.skillId === key)) await from('CharacterTable', id, 'v3_character');
            }
        }
        if (has('combact')) await combactTargets(source, row, parts, context, add);
        if (has('v3_skill') && ((source === 'CharGrowthTable' && field === 'skillGroupMap' &&
            /^(name|desc|condition(Name|Desc|PostDesc)\d+)$/.test(parts[3])) ||
            (source === 'SkillPatchTable' && parts.includes('subDescDataList')))) {
            const skills = await once('combatSkillEntries', async () => {
                const hidden = window.akeData?.getConfig?.().showHidden === true;
                const files = await window.akeAssetIndex.listJsonFiles('SkillData', { hidden });
                const ids = new Set(files.filter(file => visibleCombatSkill(file, hidden)).map(file => file.id));
                const bySkill = new Map();
                for (const character of Object.values(await table('CharGrowthTable'))) {
                    for (const group of Object.values(character.skillGroupMap || {})) {
                        for (const id of group.skillIdList || []) {
                            if (ids.has(id)) append(bySkill, id, group);
                        }
                    }
                }
                return bySkill;
            });
            const group = source === 'CharGrowthTable' ? row.skillGroupMap?.[parts[2]] : null;
            for (const id of group?.skillIdList || (source === 'SkillPatchTable' ? [key] : [])) {
                for (const entry of skills.get(id) || []) {
                    if (!group || group === entry) add('v3_skill', id, skillReference(entry, id));
                }
            }
        }
        if (source === 'SkillPatchTable') {
            if (has('v3_character')) for (const [id, growth] of entries(await table('CharGrowthTable'))) {
                if (Object.values(growth.skillGroupMap || {}).some(group => group.skillGroupId === key || (group.skillIdList || []).includes(key))) {
                    await from('CharacterTable', id, 'v3_character');
                }
            }
            if (has('v3_weapon')) for (const [id, weapon] of entries(await table('WeaponBasicTable'))) {
                if ((weapon.weaponSkillList || []).includes(key)) add('v3_weapon', id, title((await table('ItemTable'))[id]));
            }
            if (has('v3_equip')) for (const [id, suit] of entries(await table('EquipSuitTable'))) {
                if ((suit.list || []).some(part => part.skillID === key)) add('v3_equip', id, plain(suit.list?.[0]?.suitName));
            }
        }
        if (source === 'PotentialTalentEffectTable' && has('v3_character')) {
            for (const [id, growth] of entries(await table('CharGrowthTable'))) {
                if (Object.values(growth.talentNodeMap || {}).some(node => node.passiveSkillNodeInfo?.talentEffectId === key)) await from('CharacterTable', id, 'v3_character');
            }
            for (const [id, potential] of entries(await table('CharacterPotentialTable'))) {
                if ((potential.potentialUnlockBundle || []).some(bundle => bundle.potentialEffectId === key)) await from('CharacterTable', id, 'v3_character');
            }
        }
        if (source === 'ActivityContingencyContractTable' && has('v3_cc')) {
            add('v3_cc', row.gameId, title((await table('ActivityTable'))[row.activityId]));
        }
        if (has('v3_cc') && (
            (source === 'CcTagTable' && ['name', 'desc'].includes(field))
            || (source === 'ActivityContingencyContractTaskGroupTable' && field === 'name')
            || (source === 'ActivityConditionalMultiStageTaskConfigTable' && field === 'TaskConfigMap' && parts.includes('desc'))
        )) {
            const activityContracts = entries(await table('ActivityContingencyContractTable'));
            const contracts = source === 'CcTagTable' ? await table('ContingencyContractTable') : {};
            const configs = source === 'ActivityContingencyContractTaskGroupTable' ? await table('ActivityConditionalMultiStageTaskConfigTable') : {};
            const activities = await table('ActivityTable');
            for (const [, activity] of activityContracts) {
                const matches = source === 'CcTagTable'
                    ? Object.values(contracts[activity.gameId]?.contractGroupMap || {}).some(group => Object.values(group.contractMap || {}).some(tag => String(tag.tagId) === key))
                    : source === 'ActivityContingencyContractTaskGroupTable'
                        ? Object.values(configs[activity.activityId]?.TaskConfigMap || {}).some(task => task.taskGroupId === key)
                        : activity.activityId === key;
                if (matches) add('v3_cc', activity.gameId, title(activities[activity.activityId]));
            }
        }
        if (source === 'LevelDescTable' && has('region')) {
            for (const [id, domain] of entries(await table('DomainDataTable'))) {
                if ((domain.levelGroup || []).includes(key)) add('region', id, title(domain));
            }
        }
        if (has('region') && (
            (source === 'FactoryPanelStoreTable' && field === 'name')
            || (source === 'FactoryFreeBusTable' && field === 'name')
            || (source === 'FacSTTNodeTable' && field === 'name')
            || (source === 'FacPanelStoreActionDescTable' && field === 'actionDesc' && key !== '5122')
            || (source === 'FacPanelStoreConditionDescTable' && field === 'conditionDesc')
        )) {
            const goods = source === 'FactoryPanelStoreTable' ? [row] : Object.values(await table('FactoryPanelStoreTable', true));
            const matches = goods.filter(good => {
                if (source === 'FactoryFreeBusTable') return (good.actions || []).some((type, index) => {
                    const params = good.actionParamsList?.[index]?.actionParams;
                    return type === 5122 && params?.[0] === good.regionId && params[1] === key && params[3] && Number.isFinite(Number(params[3]));
                });
                if (source === 'FacSTTNodeTable') return (good.conditions || []).some((type, index) =>
                    type === 5003 && good.conditionParamsList?.[index]?.conditionParams?.[0] === key);
                if (source === 'FacPanelStoreActionDescTable') return (good.actions || []).some(type => String(type) === key);
                if (source === 'FacPanelStoreConditionDescTable') return (good.conditions || []).some(type => String(type) === key);
                return true;
            });
            if (matches.length) {
                const regions = await table('FactoryMainRegionTable', true);
                for (const [id, domain] of entries(await table('DomainDataTable'))) {
                    if ((domain.levelGroup || []).some(levelId => (regions[levelId]?.list || []).some(main =>
                        matches.some(good => good.regionId === main.id && good.regionIndex === main.index)))) add('region', id, title(domain));
                }
            }
        }
        if (source === 'SettlementBasicDataTable' && field === 'settlementName') await from('DomainDataTable', row.domainId, 'region');
        if (['ShopGroupTable', 'CashShopGroupTable', 'ShopTable', 'CashShopTable', 'ShopGoodsTable', 'CashShopGoodsTable', 'CashShopHintTextTable'].includes(source) && has('v3_shop')) {
            const groups = await table('ShopGroupTable');
            const cash = source.startsWith('Cash');
            if (source.endsWith('GroupTable')) {
                if (groups[key]) add('v3_shop', groups[key].shopGroupId || key, plain(groups[key].shopGroupName));
            } else {
                const shops = await table(cash ? 'CashShopTable' : 'ShopTable');
                const shopIds = new Set(source === 'ShopTable' || source === 'CashShopTable' ? [key]
                    : entries(shops).filter(([, shop]) => (cash ? shop.cashGoodsIds : shop.shopGoodsIds)?.includes(key)).map(([id]) => id));
                const cashGroups = cash ? await table('CashShopGroupTable') : {};
                for (const [id, group] of entries(groups)) {
                    if ((cash ? cashGroups[id]?.cashShopIds : group.shopIds)?.some(shopId => shopIds.has(shopId))) {
                        add('v3_shop', group.shopGroupId || id, plain(group.shopGroupName));
                    }
                }
            }
        }
        if (['PrtsAllItem', 'PrtsFirstLv', 'PrtsReading', 'RichContentTable', 'RadioTable', 'ReadingPopUpTable'].includes(source) && has('v3_archive')) {
            if (source === 'PrtsAllItem') add('v3_archive', row.id || key, title(row));
            else if (source === 'PrtsFirstLv') add('v3_archive', row.firstLvId || key, title(row));
            else {
                const reading = source === 'PrtsReading' && parts[1] === 'list' ? row.list?.[parts[2]] : null;
                const contentId = ['RichContentTable', 'RadioTable'].includes(source) ? key : source === 'ReadingPopUpTable' ? row.contentId : reading?.contentId;
                if (contentId) {
                    const items = await once('archiveItems', async () => {
                        const byContent = new Map(), byId = new Map();
                        let order = 0;
                        for (const [id, item] of entries(await table('PrtsAllItem'))) {
                            const ref = { id: item.id || id, item, order: order++ };
                            append(byContent, item.contentId, ref);
                            append(byId, item.id, ref);
                        }
                        return { byContent, byId };
                    });
                    const linked = items.byContent.get(contentId) || [];
                    const extra = reading?.prtsId && items.byId.get(reading.prtsId);
                    const matches = extra ? [...new Set([...linked, ...extra])].sort((a, b) => a.order - b.order) : linked;
                    for (const ref of matches) add('v3_archive', ref.id, title(ref.item));
                    if (!matches.length) {
                        const readings = await once('readings', async () => {
                            const byContent = new Map();
                            for (const [sourceId, collection] of entries(await table('PrtsReading'))) {
                                for (const [listId, entry] of entries(collection.list)) {
                                    append(byContent, entry.contentId, { sourceId, listId, entry });
                                }
                            }
                            return byContent;
                        });
                        const rows = readings.get(contentId) || [];
                        const related = source === 'PrtsReading' ? rows.filter(ref => ref.sourceId === key) : rows;
                        for (const { sourceId, listId, entry } of related) {
                            add('v3_archive', `reading_list:${sourceId}:${entry.uniqId || listId || contentId}:entry`, title(entry) || title(row));
                        }
                        if (!related.length && window.akeAssetIndex?.readingReferences) {
                            const refs = await once('readingReferences', async () => window.akeAssetIndex.readingReferences(
                                await wait(window.akeAssetIndex.ready, signal), await table('ReadingPopUpTable')));
                            if (refs.byContentId.has(contentId)) add('v3_archive', `reading_list:orphan:${contentId}:entry`, title(row));
                        }
                    }
                }
            }
        }
        if (source === 'DialogTextTable' && has('v3_archive') && window.akeAssetIndex) {
            const id = /^(dlg_.+)_\d+$/.exec(key)?.[1];
            if (id) {
                const dialogs = await once('mapDialogs', async () => {
                    const index = await wait(window.akeAssetIndex.ready, signal);
                    const paths = new Map();
                    const files = index.datasets.json?.files || {};
                    for (const path of Object.keys(files)) {
                        if (!path.startsWith('LevelData/')) continue;
                        for (const dialogId of files[path].meta?.narrativeDialogIds || []) append(paths, dialogId, path);
                    }
                    return paths;
                });
                for (const path of dialogs.get(id) || []) add('v3_archive', `map_text:${path}:${id}:entry`, plain(row.dialogText));
            }
        }
        if (source === 'SNSDialogTable' && has('baker')) add('baker', row.dialogId || key, title((await table('SNSChatTable'))[row.chatId]));
        if (has('v3_mission') && window.akeAssetIndex && (
            source === 'TextTable' || (source === 'MissionExtraInfoTable' && field === 'extraInfoDesc') ||
            (source === 'SNSDialogTable' && field === 'dialogContentData' && parts[3] === 'content') ||
            (source === 'RadioTable' && field === 'radioSingleDataList' && ['actorName', 'radioText'].includes(parts[3])) ||
            (source === 'RemoteCommonTable' && field === 'remoteCommSingleDataList' && ['actorName', 'remoteCommText'].includes(parts[3])) ||
            (source === 'DialogTextTable' && ['actorName', 'dialogText', 'hint'].includes(field)) ||
            (source === 'Dialog2DTextTable' && ['dialog2dTitle', 'dialog2dText'].includes(field)) ||
            (source === 'DialogOptionTable' && field === 'optionText') ||
            (source === 'SNSDialogOptionTable' && field === 'optionDesc') ||
            (source === 'ReadingPopUpTable' && field === 'title') ||
            (source === 'PrtsRecord' && field === 'name') ||
            (source === 'RichContentTable' && (field === 'title' || (field === 'contentList' && parts[3] === 'content')))
        )) {
            const { missionSearchTargets } = await import('./mission-search.js');
            await missionSearchTargets(source, row, parts, { table, signal, once }, { add, append, entries, wait });
        }
        if (source === 'SNSChatTable' && has('baker')) {
            const dialogs = entries(await table('SNSDialogTable')).filter(([, dialog]) => dialog.chatId === key);
            if (!dialogs.length) add('baker', key, title(row));
            for (const [id, dialog] of dialogs) add('baker', dialog.dialogId || id, title(row));
        }
        if (source === 'SNSDialogOptionTable' && has('baker')) {
            for (const [id, dialog] of entries(await table('SNSDialogTable'))) {
                if (Object.values(dialog.dialogContentData || {}).some(node => (node.dialogOptionIds || []).map(String).includes(key))) {
                    add('baker', dialog.dialogId || id, title((await table('SNSChatTable'))[dialog.chatId]));
                }
            }
        }
        if (source === 'SNSDialogTopicTable' && has('baker')) {
            for (const [id, dialog] of entries(await table('SNSDialogTable'))) {
                if (dialog.topicId === key || (row.includeDialogIds || []).includes(dialog.dialogId || id)) add('baker', dialog.dialogId || id, title(row));
            }
        }
        if (source === 'WikiEntryDataTable' && has('tutorial')) {
            const page = Object.values(await table('WikiTutorialPageTable')).find(page => page.tutorialId === key);
            add('tutorial', key, title(page) || title(row));
        }
        if (source === 'WikiTutorialPageTable' && has('tutorial')) {
            const owners = new Set([row.tutorialId || key]);
            for (const [id, index] of entries(await table('WikiTutorialPageByEntryTable'))) if ((index.pageIds || []).includes(key)) owners.add(id);
            for (const id of owners) add('tutorial', id, title(row));
        }
        if (source === 'SpaceshipRoomTypeTable' && ['name', 'desc', 'helpDesc', 'extraDesc1'].includes(field)) {
            add('spaceship', `room:${key}`, title(row));
        }
        if (['SpaceshipRoomLvTable', 'SpaceshipControlCenterLvTable', 'SpaceshipManufacturingStationLvTable',
            'SpaceshipGrowCabinLvTable', 'SpaceshipGuestRoomLvTable', 'SpaceshipGuestRoomClueLvTable',
            'SpaceshipCommandCenterLvTable'].includes(source) && ['conditionDesc', 'unlockAreaText'].includes(field) && has('spaceship')) {
            const helper = (await table('SpaceshipRoomLvHelperTable'))[row.id || key];
            const type = row.roomType ?? helper?.roomType ?? 'unassigned';
            add('spaceship', `room:${type}`, title((await table('SpaceshipRoomTypeTable'))[type]));
        }
        if (source === 'FacSTTConditionTable') await from('FacSTTNodeTable', row.techId, 'tech_tree', 'node:');
        // Category headings are rendered in the owning plan's graph.
        if (source === 'FacSTTCategoryTable') await from('FacSTTGroupTable', row.groupId, 'tech_tree', 'plan:');
        if (source === 'FacSTTPackConditionTable') await from('FacSTTGroupTable', row.groupId, 'tech_tree', 'plan:');
        if (((source === 'FactoryBuildingTable' && field === 'name') ||
            (source === 'FactoryMachineCraftModeTable' && field === 'machineModeTypeName')) && has('tech_tree')) {
            const itemLinks = await table('FactoryBuildingItemTable');
            const modes = new Map(entries(await table('FactoryMachineCrafterTable')).flatMap(([buildingId, machine]) =>
                (machine.modeMap || []).map(mode => [`${buildingId}+${mode.modeName}`, { buildingId, mode: mode.modeName }])));
            for (const [machine, relation] of entries(await table('MachineId2MachineTechIdTable'))) {
                const mode = modes.get(machine);
                if (source === 'FactoryBuildingTable' ? (itemLinks[machine]?.buildingId || mode?.buildingId || machine) === key :
                    mode?.mode === key && Boolean((await table('FactoryBuildingTable'))[mode.buildingId])) {
                    await from('FacSTTNodeTable', relation.techId, 'tech_tree', 'node:');
                }
            }
            if (source === 'FactoryBuildingTable') for (const [, limit] of entries(await table('FacSTTBuildingDomainLimitTechTable'))) {
                if ((itemLinks[limit.buildingId]?.buildingId || limit.buildingId) === key) {
                    for (const techId of limit.stepTechIds || []) await from('FacSTTNodeTable', techId, 'tech_tree', 'node:');
                }
            }
        }
        abortCheck(signal);
        return [...results.values()];
    }

    async function search(query, { signal, refresh = false, onProgress } = {}) {
        abortCheck(signal);
        const raw = await wait(request(query, signal, refresh), signal);
        const visible = new Set((window.akeData.getModules?.() || []).filter(module => !module.disabled && !module.special
            && (!module.hidden || window.akeData.getConfig().showHidden === true)
            && window.akeData.isTokenUnlocked(module.token)).map(module => module.id));
        const diagnostics = { received: raw.length, duplicates: 0, invalid: 0, issues: [], context: contextKey() };
        // Cache per query: all workers share one build, never across versions or visibility changes.
        const loads = new Map();
        const once = (key, build) => {
            abortCheck(signal);
            if (!loads.has(key)) loads.set(key, build());
            return loads.get(key);
        };
        const table = (name, optional = false) => once(`table:${name}:${optional}`,
            () => window.AKEV3.table(name, undefined, { optional, signal, strict: true }));
        const context = { table, visible, signal, once };
        const byTable = new Map();
        for (const [module, definition] of entries(window.AKESearchIndex)) {
            if (!visible.has(module)) continue;
            for (const name of new Set(definition.tables)) append(byTable, name, module);
        }
        let cashTables;
        async function cashVisibility(id) {
            cashTables ||= Promise.all([table('CashShopGoodsTable'), table('GiftpackCashShopGoodsDataTable', true),
                table('CashShopHideInGameTable', true), table('TimeRangeTable', true)]);
            const [goods, cashGoodsMeta, hidden, times] = await cashTables;
            if (!goods[id]) return null;
            return {
                hidden: hidden[id]?.hideInGame === true || cashGoodsMeta[id]?.hideInGame === true,
                period: cashShopSalePeriod(goods[id], { times, cashGoodsMeta })
            };
        }
        let textMaps;
        const fallbackText = async id => {
            textMaps ||= window.AKEV3.preloadTextTable();
            const maps = await wait(textMaps, signal);
            return maps.localized?.[id] || maps.chinese?.[id] || '';
        };
        const seen = new Set(), hits = [];
        for (const rawHit of raw) {
            if (!rawHit || typeof rawHit.Table !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(rawHit.Table)
                || typeof rawHit.Path !== 'string' || !(typeof rawHit.Id === 'string' || Number.isSafeInteger(rawHit.Id))
                || !/^-?\d+$/.test(String(rawHit.Id))) {
                diagnostics.invalid++; continue;
            }
            const hit = { Table: rawHit.Table, Path: rawHit.Path, Id: String(rawHit.Id) };
            const identity = JSON.stringify([hit.Table, hit.Path, hit.Id]);
            if (seen.has(identity)) { diagnostics.duplicates++; continue; }
            seen.add(identity); hits.push(hit);
        }
        const results = new Array(hits.length);
        let cursor = 0, completed = 0;
        async function worker() {
            while (cursor < hits.length) {
                abortCheck(signal);
                const index = cursor++, hit = hits[index];
                const candidates = byTable.get(hit.Table) || [];
                const result = { ...hit, candidates, targets: [], text: '', name: '', status: 'unresolved', field: '' };
                // A current text hit cannot establish membership in a two-version additions report.
                // Retain the candidate and its coverage reason, but never invent an exact jump.
                result.comparisonCandidates = candidates.flatMap(module => {
                    const definition = window.AKESearchIndex[module]?.versionComparison;
                    return definition?.tables.includes(hit.Table)
                        ? [{ module, entryId: definition.entryId, reason: definition.coverage }] : [];
                });
                const parts = pathParts(hit.Path, hit.Table);
                try {
                    if (!parts) result.status = 'unsupportedPath';
                    else {
                        const source = await table(hit.Table);
                        const row = own(source, parts[0]) ? source[parts[0]] : undefined;
                        let value = atPath(source, parts);
                        // Some indexers point at the nested text member rather than its reference object.
                        if (value !== undefined && parts.at(-1) === 'text') value = atPath(source, parts.slice(0, -1));
                        result.field = parts[1]; result.name = title(row);
                        const referenceId = value && typeof value === 'object' ? value.id : undefined;
                        if (value === undefined || (referenceId !== undefined && String(referenceId) !== hit.Id)) result.status = 'versionMismatch';
                        else {
                            result.text = window.AKEV3.text(value);
                            if (hit.Table === 'CashShopGoodsTable' || hit.Table === 'CashShopHintTextTable') {
                                result.cashGoods = await cashVisibility(parts[0]);
                            }
                            result.targets = await targetsFor(hit, row, parts, context);
                            if (result.targets.length) result.status = 'resolved';
                        }
                    }
                } catch (error) {
                    abortCheck(signal);
                    result.status = 'loadFailed';
                    diagnostics.issues.push({ ...hit, message: error.message });
                }
                if (!result.text) {
                    try { result.text = await fallbackText(hit.Id); }
                    catch (error) { diagnostics.issues.push({ ...hit, message: error.message }); result.status = 'loadFailed'; }
                }
                abortCheck(signal);
                results[index] = result;
                onProgress?.(++completed, hits.length);
            }
        }
        await Promise.all(Array.from({ length: Math.min(4, hits.length) }, worker));
        abortCheck(signal);
        diagnostics.byStatus = results.reduce((counts, result) => {
            counts[result.status] = (counts[result.status] || 0) + 1; return counts;
        }, {});
        diagnostics.unresolved = results.filter(result => !result.targets.length).map(result => ({
            Table: result.Table, Path: result.Path, Id: result.Id, status: result.status, candidates: result.candidates,
            comparisonCandidates: result.comparisonCandidates
        }));
        diagnostics.missingModuleDefinitions = [...visible].filter(id => !window.AKESearchIndex[id]);
        return { results, diagnostics };
    }
    window.AKESearchData = { search, contextKey };
}
