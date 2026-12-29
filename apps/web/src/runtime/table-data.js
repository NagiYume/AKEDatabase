import { activityView, bundles, characterView, enemyView, equipStats, itemView, patchView, period, stageView, tagsFor, weaponView } from './version-views.js';
import { changeTypes, compareChanges, configurationEnabled, configurationChanges, recordChanges } from './version-changes.js';
import initAkeDataLoader from './ake-data-loader.js';
import { weeklyShopTimeId } from './shop-rotation.js';
import { gachaTrialActivity, loadGachaRecords } from './gacha-periods.js';
import { cnRange, cnTimestamp, formatCnTime } from './game-time.js';
import { enemyDropRelations } from './enemy-drop-data.js';
import { equipmentSuitIds, factoryItemEntries } from './item-entry-links.js';

export default function initialize() {
    if (window.AKEV3) return;

    const TABLE_ROOT = '/public/TableCfg/';
    if (!window.akeDataLoader) initAkeDataLoader();
    const { loadJson, loadTable: table, loadTables: tables, preloadI18n: loadI18n } = window.akeDataLoader;
    const tableDiagnostics = new Map();
    const itemT = window.akeI18n.scope('modules.item');
    const dungeonT = window.akeI18n.scope('modules.dungeon');
    // TextTable keys: stable, humidty, acid, and xiranite factory environments.
    const FACTORY_ENVIRONMENT_TEXT_IDS = {
        1: '4749896721646405651',
        2: '2583412103900909986',
        3: '8325730894015926297',
        4: '3873336576577928485'
    };
    // Explicit display exceptions; FactoryEnvDisplayTable has no text/color fields.
    const FACTORY_ENVIRONMENT_COLORS = { 1: '#32c0ff', 2: '#ffffff', 3: '#ffba00', 4: '#1ec89a' };

    function factoryEnvironment(value, environments, i18n) {
        const gasEnv = Number(value || 0);
        if (!gasEnv) return null;
        const row = environments?.[String(gasEnv)];
        const id = Number(row?.GenEnv ?? gasEnv);
        const textId = FACTORY_ENVIRONMENT_TEXT_IDS[id];
        return {
            id,
            name: (textId && (i18n?.localized?.[textId] || i18n?.chinese?.[textId])) || `gasEnv ${id}`,
            color: FACTORY_ENVIRONMENT_COLORS[id] || '#ffffff',
            icon: row?.EnvIconAtlas || '',
            unmapped: !textId
        };
    }

    function equipmentRecipeVariants(formulaId, row, chains) {
        if (!row.outcomeEquipId) return [];
        return (chains?.[String(row.level)]?.chainList || []).map((chain, index) => {
            const inputs = (chain.costItemId || []).map((id, i) => ({ id: String(id), count: Number(chain.costItemNum?.[i] || 0) }))
                .filter(entry => entry.count > 0);
            if (chain.costGoldId && Number(chain.costGoldNum) > 0) {
                inputs.unshift({ id: String(chain.costGoldId), count: Number(chain.costGoldNum) });
            }
            return { recipeId: `${formulaId}:${chain.chainId ?? index}`, chainId: chain.chainId ?? index + 1,
                inputs, outputs: [{ id: String(row.outcomeEquipId), count: 1 }] };
        });
    }

    const POINT_TOKEN_ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const POINT_TOKEN_MOD = 1n << 36n;
    const POINT_TOKEN_MULTIPLIER = 25214903917n;
    const POINT_TOKEN_OFFSET = 11n;
    const POINT_TOKEN_LENGTH = 7;
    function encodePointIdToken(pointId) {
        const value = String(pointId ?? '');
        if (!/^\d+$/.test(value)) return null;
        const id = BigInt(value);
        if (id < 0n || id >= POINT_TOKEN_MOD) return null;
        let remaining = (id * POINT_TOKEN_MULTIPLIER + POINT_TOKEN_OFFSET) % POINT_TOKEN_MOD;
        let encoded = '';
        do {
            encoded = POINT_TOKEN_ALPHABET[Number(remaining % 62n)] + encoded;
            remaining /= 62n;
        } while (remaining > 0n);
        return encoded.padStart(POINT_TOKEN_LENGTH, '0');
    }

    function pointShareUrl(pointId) {
        const token = encodePointIdToken(pointId);
        return token ? `https://oem.re/${token}` : '';
    }

    function equipTemplateRewardParts(rewardId) {
        const match = String(rewardId || '').match(/^reward_eco_([a-z0-9_-]+)_int_(\d+)$/i);
        return match ? { sceneId: match[1], localId: match[2] } : null;
    }

    async function equipTemplatePointId(rewardId) {
        const parts = equipTemplateRewardParts(rewardId);
        if (!parts) return null;
        const localId = BigInt(parts.localId);
        if (localId >= 100000000n) return null;
        const url = `/public/Json/LevelData/${parts.sceneId}/${parts.sceneId}_lv_data.json`;
        const payload = await loadJson(url, { priority: 'dependency' });
        const levelIdNum = String(payload?.levelIdNum ?? '');
        if (payload?.sceneId !== parts.sceneId || !/^\d+$/.test(levelIdNum)) return null;
        const pointId = BigInt(levelIdNum) * 100000000n + localId;
        return pointId < POINT_TOKEN_MOD ? pointId.toString() : null;
    }

    function versionTableUrl(name, version) {
        if (!version) return `${TABLE_ROOT}${name}.json`;
        const state = window.akeDataSource?.getState?.();
        const baseUrl = state?.debugLocal ? state.defaultBaseUrl : state?.baseUrl;
        if (!baseUrl) throw new Error('数据源尚未准备完成');
        return new URL(`/${version.tableCfgPath}/${name}.json`, `${baseUrl}/`).href;
    }

    async function loadTextMaps(suffix, { version, reportMissing, akeProgress } = {}) {
        if (akeProgress !== false) window.akeDataCache?.setProgressNotice?.(window.akeI18n?.t(
            'common.firstLoadTextTableHint', null, '首次加载需要加载文本映射表，可能速度较慢'
        ));
        const load = language => loadJson(versionTableUrl(`I18nTextTable_${language}`, version), {
            priority: akeProgress === false ? 'prefetch' : 'foreground', hydrate: false, reportMissing, akeProgress
        }).catch(error => {
            if (error?.name === 'AbortError') throw error;
            return null;
        });
        try {
            const local = load(suffix);
            const [localized, chinese] = await Promise.all([local, suffix === 'CN' ? local : load('CN')]);
            return { localized: localized || {}, chinese: chinese || {}, incomplete: !localized || !chinese };
        } finally {
            if (akeProgress !== false) window.akeDataCache?.setProgressNotice?.('');
        }
    }

    async function loadTableInternal({ name, version, options, cacheKey, language }) {
        const info = { name, version: version?.id || 'current' };
        const raw = loadJson(versionTableUrl(name, version), {
            priority: options.priority || 'foreground', reportMissing: false, akeProgress: options.akeProgress
        })
            .then(data => {
                if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error(`Table ${name}: expected an object`);
                tableDiagnostics.set(cacheKey, { ...info, state: 'loaded', count: Object.keys(data).length });
                return data;
            }).catch(error => {
                const missing = options.optional === true && error.status === 404;
                tableDiagnostics.set(cacheKey, { ...info, state: missing ? 'optional-missing' : 'error', message: error.message });
                if (missing) return {};
                throw error;
            });
        if (options.hydrate === false) return raw;
        const [data, i18n] = await Promise.all([raw, loadI18n({ language, version, reportMissing: options.reportMissing, akeProgress: options.akeProgress })]);
        const result = hydrate(structuredClone(data), i18n);
        if (version && i18n.incomplete) throw new Error('Historical text unavailable');
        if (i18n.incomplete) Object.defineProperty(result, '__akeIncompleteText', { value: true });
        return result;
    }

    function hydrate(value, i18n, seen) {
        if (!value || typeof value !== 'object') return value;
        seen = seen || new WeakSet();
        if (seen.has(value)) return value;
        seen.add(value);
        if (!Array.isArray(value) && Object.prototype.hasOwnProperty.call(value, 'id') &&
            Object.prototype.hasOwnProperty.call(value, 'text') && !value.text) {
            value.text = i18n.localized?.[String(value.id)] || i18n.chinese?.[String(value.id)] || '';
        }
        Object.values(value).forEach(child => hydrate(child, i18n, seen));
        return value;
    }

    function pick(source, keys) {
        const result = {};
        (keys || []).forEach(key => { if (source && source[key] !== undefined) result[key] = source[key]; });
        return result;
    }

    function valuesBy(source, field, expected) {
        return Object.fromEntries(Object.entries(source || {}).filter(([, row]) => row && row[field] === expected));
    }


    function text(ref, fallback) {
        if (typeof ref === 'string') return ref;
        return ref?.text || fallback || '';
    }

    function foresightMaterialIds(stages) {
        return Object.values(stages || {}).flatMap(stage => Object.entries(stage || {})
            .filter(([key]) => /Ids$/.test(key))
            .flatMap(([, ids]) => (Array.isArray(ids) ? ids : String(ids || '').split(/\s+/)).filter(Boolean).map(String)));
    }

    function listValue(value) {
        return (Array.isArray(value) ? value : String(value || '').split(/\s+/)).filter(item => item !== '' && item != null);
    }

    function addMaterialTotals(totals, items) {
        (items || []).forEach(item => {
            const id = String(item?.id || '');
            const count = Number(item?.count || 0);
            if (id && count > 0) totals.set(id, (totals.get(id) || 0) + count);
        });
    }

    function stageMaterialItems(stage) {
        const totals = new Map();
        Object.entries(stage || {}).filter(([key]) => /Ids$/.test(key)).forEach(([key, rawIds]) => {
            const ids = listValue(rawIds);
            const counts = listValue(stage[key.replace(/Ids$/, 'Cnt')]);
            ids.forEach((id, index) => addMaterialTotals(totals, [{ id, count: counts[index] }]));
        });
        return Array.from(totals, ([id, count]) => ({ id, count }));
    }

    function buildCharacterTrainingMaterials(growth, stages, levelCosts, expItems, foresight) {
        const stageRows = Object.values(stages || {}).sort((a, b) => Number(a.sortWeight || a.stageId) - Number(b.sortWeight || b.stageId));
        const suppliedStages = foresight?.stageMaterials || {};
        if (Object.keys(suppliedStages).length) {
            return Object.entries(suppliedStages).map(([stageId, values]) => ({
                stageId, name: text(stageRows.find(row => String(row.stageId) === String(stageId))?.name),
                items: stageMaterialItems(values)
            }));
        }
        const groups = Object.values(growth.skillGroupMap || {}).sort((a, b) => {
            const order = { 0: 0, 1: 1, 3: 2, 2: 3 };
            return (order[a.skillGroupType] ?? a.skillGroupType) - (order[b.skillGroupType] ?? b.skillGroupType);
        });
        return stageRows.map(stage => {
            const totals = new Map();
            Object.values(growth.charBreakCostMap || {}).filter(node => node.nodeType === 1 && Number(node.breakStage) <= Number(stage.breakStage))
                .forEach(node => addMaterialTotals(totals, node.requiredItem));
            const targetLevels = stage.skillLevel || [];
            (growth.skillLevelUp || []).filter(entry => {
                const groupIndex = groups.findIndex(group => group.skillGroupId === entry.skillGroupId);
                return groupIndex >= 0 && Number(entry.level) <= Number(targetLevels[groupIndex] || 0);
            }).forEach(entry => {
                addMaterialTotals(totals, entry.itemBundle);
                addMaterialTotals(totals, [{ id: 'item_gold', count: entry.goldCost }]);
            });
            const levelExpByType = new Map();
            Object.entries(levelCosts || {}).filter(([level]) => Number(level) < Number(stage.level)).forEach(([level, cost]) => {
                const type = Number(level) > 60 ? 2 : 0;
                levelExpByType.set(type, (levelExpByType.get(type) || 0) + Number(cost.exp || 0));
                addMaterialTotals(totals, [{ id: 'item_gold', count: cost.gold }]);
            });
            levelExpByType.forEach((exp, type) => {
                const candidates = Object.entries(expItems || {}).filter(([, row]) => Number(row.expType) === type && Number(row.expGain) > 0)
                    .sort((a, b) => Number(a[1].expGain) - Number(b[1].expGain));
                const [itemId, item] = candidates[0] || [];
                if (itemId) addMaterialTotals(totals, [{ id: itemId, count: Math.ceil(exp / Number(item.expGain)) }]);
            });
            return { stageId: String(stage.stageId), name: text(stage.name), items: Array.from(totals, ([id, count]) => ({ id, count })) };
        });
    }

    function buildWeaponTrainingMaterials(weapon, breakthrough, upgradeSum, expItems, foresight, stages) {
        const stageRows = Object.values(stages || {}).sort((a, b) => Number(a.sortWeight || a.stageId) - Number(b.sortWeight || b.stageId));
        const suppliedStages = foresight?.stageMaterials || {};
        if (Object.keys(suppliedStages).length) {
            return Object.entries(suppliedStages).map(([stageId, values]) => ({
                stageId, name: text(stageRows.find(row => String(row.stageId) === String(stageId))?.name),
                items: stageMaterialItems(values)
            }));
        }
        const breakRows = breakthrough?.[weapon.breakthroughTemplateId]?.list || [];
        const levelRows = upgradeSum?.[weapon.levelTemplateId]?.list || [];
        const expItem = Object.entries(expItems || {}).filter(([, row]) => row.expItemId && Number(row.itemExp) > 0)
            .sort((a, b) => Number(a[1].itemExp) - Number(b[1].itemExp))[0];
        return stageRows.map(stage => {
            const totals = new Map();
            const levelRow = levelRows.find(row => Number(row.weaponLv) === Number(stage.weaponLevel));
            if (levelRow && expItem) addMaterialTotals(totals, [{ id: expItem[1].expItemId, count: Math.ceil(Number(levelRow.lvUpExpSum || 0) / Number(expItem[1].itemExp)) }]);
            addMaterialTotals(totals, [{ id: 'item_gold', count: levelRow?.lvUpGoldSum || 0 }]);
            breakRows.forEach((row, index) => {
                if (index === 0 || index > Number(stage.breakStage)) return;
                addMaterialTotals(totals, row.breakItemList);
                addMaterialTotals(totals, [{ id: 'item_gold', count: row.breakthroughGold }]);
            });
            return { stageId: String(stage.stageId), name: text(stage.name), items: Array.from(totals, ([id, count]) => ({ id, count })) };
        });
    }

    function compareId(a, b) {
        const aId = a.charId || a.weaponId || a.templateId || a.suitID || a.itemId || a.activityId || a.categoryId || a.gameId || a.id || '';
        const bId = b.charId || b.weaponId || b.templateId || b.suitID || b.itemId || b.activityId || b.categoryId || b.gameId || b.id || '';
        return String(aId).localeCompare(String(bId), 'en');
    }

    function byRarityThenId(a, b) {
        return (b.rarity || 0) - (a.rarity || 0) || compareId(a, b);
    }

    function assignPriority(rows) {
        return rows.map((row, index) => ({ ...row, priority: index + 1 }));
    }

    function characterGiftRewardIds(charId) {
        const operatorId = String(charId || '').replace(/^chr_\d+_/, '');
        if (!operatorId) return [];
        return [1, 2, 3].map(stage => `reward_gift_${operatorId}_${stage}`);
    }

    function previewMaterials(row) {
        return Object.values(row.stageMaterials || {}).map(stageMaterialItems);
    }

    function manifestId(module, row) {
        const fields = {
            character: 'charId', weapon: 'weaponId', enemy: 'templateId', equip: 'suitID', item: 'itemId',
            dungeon: 'templateId', monument: 'templateId', achievement: 'categoryId', activity: 'activityId', cc: 'gameId'
        };
        return String(row?.[fields[module]] || '');
    }

    const versionDiffEntries = new Map();

    function showModifiedVersionChanges() {
        return window.akeData?.getConfig?.()?.showVersionChanges === true;
    }

    function publicManifestRow(row) {
        const { __snapshot, __group, __entities, __config, ...publicRow } = row;
        return publicRow;
    }

    async function compareManifest(module) {
        const build = adapters[module][0];
        const comparison = window.akeDataSource?.getState?.()?.comparison;
        const technical = configurationEnabled();
        const modified = showModifiedVersionChanges();
        const added = comparison?.showAdded !== false;
        const enabled = comparison?.baseline && (modified || added);
        const list = (version, extended) => module === 'dungeon' ? build(version) : build(version, extended);
        const currentRequest = list(undefined, enabled && modified);
        // Start the baseline after queuing current tables. Observe its failure even
        // when the current snapshot fails first or turns out to be incomplete.
        const baselineRequest = enabled
            ? list(comparison.baseline, modified).then(rows => ({ rows }), error => ({ error }))
            : null;
        let current;
        try {
            current = await currentRequest;
        } catch (error) {
            if (!enabled || !modified) throw error;
            console.warn('Extended comparison data unavailable', module, error);
            return { rows: (await list()).map(publicManifestRow), failed: true };
        }
        const fallback = () => ({ rows: current.map(publicManifestRow), entries: new Map() });
        if (!baselineRequest || window.akeMissingData?.hasMissing()) return fallback();
        try {
            const baseline = await baselineRequest;
            if (baseline.error) throw baseline.error;
            const previous = baseline.rows;
            if (window.akeMissingData?.hasMissing() || (!previous.length && current.length)) throw new Error('Incomplete comparison');
            const byId = new Map(previous.map(row => [manifestId(module, row), row]));
            const grouped = module === 'equip' || module === 'achievement';
            const existing = grouped && new Set(previous.flatMap(row => Object.keys(row.__entities)));
            const entries = new Map();
            const rows = current.map(row => {
                const id = manifestId(module, row);
                const old = byId.get(id);
                byId.delete(id);
                const published = old?.isForesight && !row.isForesight;
                const newIds = grouped && added ? Object.keys(row.__entities).filter(key => !existing.has(key)) : [];
                const isNew = added && (!old || published || newIds.length > 0);
                let changes = [];
                let configuration;
                if (modified && old && !published) {
                    if (grouped) {
                        // New children get their own badge. Changes to siblings must still reach the detail.
                        const comparable = Object.fromEntries(Object.entries(row.__entities).filter(([key]) => existing.has(key)));
                        changes = recordChanges({ group: old.__group, entries: old.__entities }, { group: row.__group, entries: comparable }, module);
                    } else if (!row.isForesight) {
                        changes = recordChanges(old.__snapshot, row.__snapshot, module);
                    }
                    if (technical && old.__config && row.__config) {
                        const before = old.__config();
                        const after = row.__config();
                        if (configurationChanges(before, after, true).length) {
                            if (!changes.length && !isNew) changes.push({ kind: 'configuration' });
                            configuration = { before, after };
                        }
                    }
                }
                const result = publicManifestRow(row);
                if (!isNew && !changes.length) return result;
                if (newIds.length) result[module === 'equip' ? 'addedEquipIds' : 'addedAchievementIds'] = newIds;
                result.changeTypes = changeTypes(isNew || changes.some(change => change.kind === 'variantAdded'),
                    changes.some(change => change.kind !== 'variantAdded'));
                result.changeType = result.changeTypes[0];
                if (grouped) result.modifiedEntityIds = [...new Set(changes.map(change => change.entityId).filter(Boolean))];
                result.changeBaseVersion = comparison.baseline.id;
                entries.set(id, { ...result, changes, configuration, previous: old && publicManifestRow(old) });
                return result;
            });
            rows.sort(compareChanges);
            return { rows: assignPriority(rows), entries };
        } catch (error) {
            console.warn('Version comparison failed', module, error);
            return { ...fallback(), failed: true };
        }
    }

    async function manifestWithVersionDiff(module) {
        const result = await compareManifest(module);
        if (result.failed) {
            versionDiffEntries.delete(module);
            window.showToast?.(window.akeI18n.t('versionDiff.failed'), 'warning');
        } else versionDiffEntries.set(module, result.entries);
        return result.rows;
    }

    async function detailWithVersionDiff(module, id) {
        const buildDetail = adapters[module][1];
        const comparison = window.akeDataSource?.getState?.()?.comparison;
        if (!comparison?.baseline || window.akeMissingData?.hasMissing()) return buildDetail(id);
        if (!versionDiffEntries.has(module)) await manifestWithVersionDiff(module);
        const entry = versionDiffEntries.get(module)?.get(String(id));
        const attachAddedEntityIds = current => {
            if (entry?.modifiedEntityIds?.length) current.__versionModifiedEntityIds = entry.modifiedEntityIds;
            if (module === 'equip' && entry?.addedEquipIds?.length) {
                current.__versionAddedEquipIds = [...entry.addedEquipIds];
            }
            if (module === 'achievement' && entry?.addedAchievementIds?.length) {
                current.__versionAddedAchievementIds = [...entry.addedAchievementIds];
            }
            return current;
        };
        if (!showModifiedVersionChanges() || (!entry?.changes.length && !entry?.configuration)) {
            return attachAddedEntityIds(await buildDetail(id));
        }
        const currentRequest = buildDetail(id);
        try {
            const [current, baseline] = await Promise.all([currentRequest, buildDetail(id, comparison.baseline)]);
            if (window.akeMissingData?.hasMissing()) return current;
            const configuration = configurationEnabled() && entry.configuration;
            current.__versionDiff = { baseVersion: comparison.baseline.id, baseline, changes: entry.changes.length ? entry.changes : [{ kind: 'configuration' }], previous: entry.previous,
                configuration: configuration ? configurationChanges(configuration.before, configuration.after) : [] };
            return attachAddedEntityIds(current);
        } catch (error) {
            console.warn(`无法计算 ${module}/${id} 的字段差异`, error);
            window.showToast?.(window.akeI18n.t('versionDiff.failed'), 'warning');
            return attachAddedEntityIds(await currentRequest.catch(() => buildDetail(id)));
        }
    }

    const ENEMY_RARITY_BY_DISPLAY_TYPE = { 0: 2, 3: 3, 1: 4, 4: 5, 2: 6 };

    function dungeonRarity(row) {
        if (row.gameCategory === 'dungeon_highdifficulty') return 6;
        if (row.gameCategory === 'dungeon_bossrush') return row.dungeonCategory === 3 ? 5 : 3;
        if (row.gameCategory === 'dungeon_ss') return 4;
        if (['dungeon_actmonster', 'dungeon_challenge', 'dungeon_resource', 'dungeon_weeklyraid'].includes(row.gameCategory)) return 3;
        if (['dungeon_char', 'dungeon_chartutorial', 'dungeon_contract', 'dungeon_train', 'dungeon_worldlevel',
            'dungeon_wuling_A', 'dungeon_wuling_B'].includes(row.gameCategory)) return 2;
        return 1;
    }

    function icon(kind, id, iconId) {
        const paths = {
            character: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/charroundicon/icon_round_${id}.png`,
            weapon: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${iconId || id}.png`,
            enemy: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/monstericonbig/${id}.png`,
            item: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${iconId || id}.png`,
            equip: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${iconId || id}.png`
        };
        return paths[kind] || '';
    }

    // Queue comparison-only inputs alongside the directory, through the same bounded loader.
    function comparisonTables(extended, version, names) {
        return extended ? tables(names.map(name => ({ name, version }))) : [];
    }

    async function characterManifest(version, extended) {
        const [chars, growth, maps, rewards, weaponRecommendations, shipChars, shipSkills, foresightGrowth, foresightRecommendations, schedules,
            [patches, potentials, effects, items, professions]] = await Promise.all([
            table('CharacterTable', version), table('CharGrowthTable', version), loadMaps(), table('RewardTable', version),
            table('CharWpnRecommendTable', version), table('SpaceshipCharSkillTable', version), table('SpaceshipSkillTable', version),
            optionalForesightTable('ForesightCharGrowthTable', version), optionalForesightTable('ForesightCharWpnRecommendTable', version),
            characterSchedules(version),
            comparisonTables(extended, version, ['SkillPatchTable', 'CharacterPotentialTable', 'PotentialTalentEffectTable', 'ItemTable', 'CharProfessionTable'])
        ]);
        const rows = Object.entries(chars).map(([charId, row], index) => {
            const grow = growth[charId] || {};
            const potential = potentials?.[charId];
            const logisticsSkills = Object.values((shipChars[charId]?.skillList || []).reduce((groups, entry) => {
                const skill = shipSkills[entry.skillId];
                if (!skill) return groups;
                const key = String(entry.skillIndex ?? skill.sortId ?? entry.skillId);
                const current = groups[key];
                if (!current || Number(skill.level || 0) > Number(current.level || 0)) {
                    groups[key] = {
                        level: skill.level || 0,
                        name: text(skill.talentName, text(skill.name, entry.skillId)),
                        desc: text(skill.desc),
                        roomType: skill.roomType,
                        icon: skill.icon ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/spaceship/spaceshipskillicon/${skill.icon}.png` : ''
                    };
                }
                return groups;
            }, {})).slice(0, 2);
            return {
                charId, name: text(row.name, charId), rarity: row.rarity,
                charType: maps.char_type_map?.[grow.charTypeId] || grow.charTypeId,
                charTypeId: grow.charTypeId,
                profession: maps.profession_id_map?.[String(grow.profession)] || grow.profession,
                professionId: grow.profession,
                weapontype: maps.weapon_id_map?.[String(grow.weaponType)] || grow.weaponType,
                weaponTypeId: grow.weaponType,
                mainAttrType: row.mainAttrType, subAttrType: row.subAttrType ?? grow.subAttrType,
                charBattleTag: grow.charBattleTag || [], logisticsSkills,
                icon: icon('character', charId),
                sourceOrder: index, hidden: false,
                __config: () => ({
                    CharacterTable: row, CharGrowthTable: grow, CharacterPotentialTable: potential, ItemTable: items?.[charId],
                    CharProfessionTable: professions?.[row.profession], CharWpnRecommendTable: weaponRecommendations[charId],
                    SpaceshipCharSkillTable: shipChars[charId], RewardTable: pick(rewards, characterGiftRewardIds(charId)),
                    SkillPatchTable: pick(patches, Object.values(grow.skillGroupMap || {}).flatMap(group =>
                        [group.skillGroupId, ...(group.skillIdList || [])])),
                    PotentialTalentEffectTable: pick(effects, [
                        ...Object.values(grow.talentNodeMap || {}).map(node => node.passiveSkillNodeInfo?.talentEffectId),
                        ...(potential?.potentialUnlockBundle || []).map(node => node.potentialEffectId)
                    ])
                }),
                __snapshot: extended && {
                    ...characterView(row, grow, patches, potential, effects, schedules.get(charId), items?.[charId]?.desc,
                        professions?.[row.profession]?.desc, logisticsSkills, maps),
                    gifts: characterGiftRewardIds(charId).map(id => bundles(rewards[id]?.itemBundles)),
                    recommendations: [weaponRecommendations[charId]?.weaponIds1 || [], weaponRecommendations[charId]?.weaponIds2 || []]
                }
            };
        });
        const foresightRows = Object.entries(foresightGrowth).filter(([charId]) => !chars[charId] && !growth[charId]).map(([charId, row], index) => {
            const recommendation = foresightRecommendations[charId]?.weaponIds || row.weaponIds || [];
            return {
                charId, name: text(row.name, window.akeI18n.t('modules.character.foresight.unnamed', null, '未命名角色')),
                rarity: row.rarity,
                charType: maps.char_type_map?.[row.charTypeId] || row.charTypeId,
                charTypeId: row.charTypeId,
                profession: maps.profession_id_map?.[String(row.profession)] || row.profession,
                professionId: row.profession,
                weapontype: maps.weapon_id_map?.[String(row.weaponType)] || row.weaponType,
                weaponTypeId: row.weaponType,
                mainAttrType: row.mainAttrType, subAttrType: row.subAttrType,
                charBattleTag: row.charBattleTag || [], logisticsSkills: [],
                icon: icon('character', charId),
                sourceOrder: rows.length + index, hidden: false, isForesight: true,
                __config: () => ({ ForesightCharGrowthTable: row, ForesightCharWpnRecommendTable: foresightRecommendations[charId] }),
                __snapshot: extended && { name: text(row.name), rarity: row.rarity, type: row.charTypeId, profession: row.profession,
                    weapon: row.weaponType, main: row.mainAttrType, sub: row.subAttrType, tags: row.charBattleTag || [],
                    recommendations: recommendation, materials: previewMaterials(row) }
            };
        });
        return assignPriority([...rows, ...foresightRows].sort((a, b) => Number(Boolean(b.isForesight)) - Number(Boolean(a.isForesight)) || byRarityThenId(a, b)));
    }

    async function characterTrialPeriods(version) {
        const [trials, activities, dungeons, times] = await Promise.all([
            table('ActivityCharTrial', version, { optional: true }), table('ActivityTable', version, { optional: true }),
            table('DungeonTable', version, { optional: true }), table('TimeRangeTable', version, { optional: true })
        ]);
        return Object.values(trials).map(trial => {
            const activity = activities[trial.activityId];
            const dungeon = dungeons[trial.dungeonId];
            return {
                activityId: trial.activityId, characterId: dungeon?.relatedCharId, rewardId: trial.rewardId, equipRewardId: trial.equipRewardId,
                name: text(dungeon?.dungeonName) || text(activity?.name),
                ...cnRange(times, activity?.timeId)
            };
        }).filter(period => period.open || period.close);
    }

    async function characterSchedules(version) {
        const [trials, pools, jumps, gifts, activities, times] = await Promise.all([
            characterTrialPeriods(version), table('GachaCharPoolTable', version, { optional: true }),
            table('SystemJumpTable', version, { optional: true }), table('ActivityCharacterGiftConfigTable', version, { optional: true }),
            table('ActivityTable', version, { optional: true }), table('TimeRangeTable', version, { optional: true })
        ]);
        const schedules = new Map();
        const scheduleFor = charId => {
            if (!schedules.has(charId)) schedules.set(charId, { pools: [], trials: [], gifts: [] });
            return schedules.get(charId);
        };
        for (const trial of trials) {
            if (trial.characterId) scheduleFor(trial.characterId).trials.push(trial);
        }
        for (const pool of Object.values(pools)) {
            const activity = gachaTrialActivity(pool, jumps, activities);
            for (const charId of pool.upCharIds || []) {
                const schedule = scheduleFor(charId);
                schedule.pools.push({ id: pool.id, name: text(pool.name) });
                if (!activity || schedule.trials.some(trial => trial.activityId === activity.id)) continue;
                const range = cnRange(times, activity.timeId);
                if (range.open || range.close) schedule.trials.push({ activityId: activity.id, ...range });
            }
        }
        for (const gift of Object.values(gifts)) {
            const activity = activities[gift.activityId];
            if (gift.characterId && activity) {
                scheduleFor(gift.characterId).gifts.push({ activityId: activity.id, name: text(activity.name), ...cnRange(times, activity.timeId) });
            }
        }
        return schedules;
    }

    async function characterDetail(id, version) {
        const [chars, growth, potentials, talentEffects, skills, shipChars, shipSkills, items, professions, rewards,
            weaponRecommendations, responsiveDialogs, audioDialogs, dialogTexts, aiBarkTexts, foresightGrowth,
            foresightRecommendations, foresightStages, foresightWeapons, levelCosts, expItems, schedules] = await Promise.all([
            table('CharacterTable', version), table('CharGrowthTable', version), table('CharacterPotentialTable', version),
            table('PotentialTalentEffectTable', version), table('SkillPatchTable', version), table('SpaceshipCharSkillTable', version),
            table('SpaceshipSkillTable', version), table('ItemTable', version), table('CharProfessionTable', version),
            table('RewardTable', version), table('CharWpnRecommendTable', version), table('ResponsiveDialog', version),
            table('AudioDialog', version), table('DialogTextTable', version), table('AIBarkText', version),
            optionalForesightTable('ForesightCharGrowthTable', version), optionalForesightTable('ForesightCharWpnRecommendTable', version),
            optionalForesightTable('ForesightGrowthStageTable', version),
            optionalForesightTable('ForesightWeaponTable', version),
            table('CharLevelUpTable', version), table('ExpItemDataMap', version), characterSchedules(version)
        ]);
        const char = chars[id] || {};
        const grow = growth[id] || {};
        const foresightCharacter = !chars[id] && !growth[id] ? foresightGrowth[id] || null : null;
        const foresightCharacterData = foresightGrowth[id] || null;
        const foresightWeaponIds = foresightRecommendations[id]?.weaponIds || foresightCharacter?.weaponIds || [];
        const talentIds = Object.values(grow.talentNodeMap || {}).map(n => n.passiveSkillNodeInfo?.talentEffectId).filter(Boolean);
        const potential = potentials[id] || {};
        const potentialIds = (potential.potentialUnlockBundle || []).map(p => p.potentialEffectId).filter(Boolean);
        const skillIds = new Set();
        Object.values(grow.skillGroupMap || {}).forEach(group => {
            (group.skillIdList || []).forEach(skillId => skillIds.add(skillId));
            if (group.skillGroupId) skillIds.add(group.skillGroupId);
        });
        potentialIds.forEach(skillId => skillIds.add(skillId));
        const shipRow = shipChars[id] || {};
        const shipIds = (shipRow.skillList || []).map(s => s.skillId);
        const itemIds = new Set([id, 'item_gold']);
        Object.values(grow.talentNodeMap || {}).forEach(n => (n.requiredItem || []).forEach(item => itemIds.add(item.id)));
        (potential.potentialUnlockBundle || []).forEach(p => (p.itemIds || []).forEach(itemId => itemIds.add(itemId)));
        (grow.skillLevelUp || []).forEach(level => (level.itemBundle || []).forEach(item => itemIds.add(item.id)));
        foresightMaterialIds(foresightCharacter?.stageMaterials).forEach(itemId => itemIds.add(itemId));
        (foresightCharacter?.weaponIds || []).forEach(itemId => itemIds.add(itemId));
        (foresightRecommendations[id]?.weaponIds || []).forEach(itemId => itemIds.add(itemId));
        const trainingMaterials = buildCharacterTrainingMaterials(grow, foresightStages, levelCosts, expItems, foresightCharacterData);
        trainingMaterials.forEach(stage => stage.items.forEach(item => itemIds.add(item.id)));
        const giftRewardIds = characterGiftRewardIds(id);
        const giftRewards = pick(rewards, giftRewardIds);
        Object.values(giftRewards).forEach(reward => {
            [...(reward.itemBundles || []), ...(reward.probItemBundles || [])].forEach(bundle => {
                if (bundle?.id) itemIds.add(bundle.id);
            });
        });
        Object.values(weaponRecommendations[id] || {}).forEach(ids => {
            (Array.isArray(ids) ? ids : []).forEach(itemId => itemIds.add(itemId));
        });
        const normalizeVoiceId = value => String(value || '').split('/').pop().replace(/\.wem$/i, '').toLowerCase();
        const profileVoiceIds = new Set((char.profileVoice || []).map(row => normalizeVoiceId(row.voId)).filter(Boolean));
        const textByAudioOverride = Object.values(dialogTexts || {}).reduce((map, row) => {
            const value = row?.dialogText?.text || '';
            if (row?.audioOverride && value) map[row.audioOverride] = value;
            return map;
        }, {});
        const specialVoices = [];
        const seenSpecial = new Set();
        Object.values(responsiveDialogs || {}).forEach(dialog => Object.entries(dialog?.speakers || {}).forEach(([speakerKey, speaker]) => {
            const speakerId = String(speaker?.speakerChannel || speakerKey || '');
            if (speakerId && speakerId !== id && !speakerId.includes(id)) return;
            Object.entries(speaker?.triggers || {}).forEach(([trigger, triggerData]) => {
                (triggerData?.response || []).forEach(responseId => {
                    const key = String(responseId);
                    if (!key) return;
                    const audio = audioDialogs?.[key] || audioDialogs?.[responseId];
                    if (!audio?.path) return;
                    const fileName = audio.path.split('/').pop()?.replace(/\.wem$/i, '') || key;
                    const voId = fileName || audio.overrideWwiseEvent || key;
                    const normalizedVoId = normalizeVoiceId(voId);
                    if (!normalizedVoId || profileVoiceIds.has(normalizedVoId) || seenSpecial.has(normalizedVoId)) return;
                    seenSpecial.add(normalizedVoId);
                    specialVoices.push({ voId, responseId: key, trigger, category: trigger.split('_')[0] || 'other', path: audio.path,
                        text: textByAudioOverride[fileName] || textByAudioOverride[audio.overrideWwiseEvent]
                            || aiBarkTexts?.[key]?.barkText?.text || '' });
                });
            });
        }));
        specialVoices.sort((a, b) => a.category.localeCompare(b.category) || a.trigger.localeCompare(b.trigger) || a.voId.localeCompare(b.voId));
        return {
            charId: id, charactertable: char, chargrowthtable: grow, characterpotentialtable: potential,
            trialPeriods: schedules.get(id)?.trials || [], featuredPools: schedules.get(id)?.pools || [], giftPeriods: schedules.get(id)?.gifts || [],
            potentialtalenteffecttable: pick(talentEffects, talentIds.concat(potentialIds)),
            skillpatchtable: pick(skills, Array.from(skillIds)), spaceshipcharskilltable: shipRow,
            spaceshipskilltable: pick(shipSkills, shipIds), itemtable: items[id] || {}, costitemtable: pick(items, Array.from(itemIds)),
            charprofessiontable: professions[char.profession] || {}, giftrewardtable: giftRewards,
            charwpnrecommendtable: weaponRecommendations[id] || {}, specialvoicetable: specialVoices,
            foresightchartable: foresightCharacter,
            trainingmaterials: trainingMaterials,
            foresightweaponids: foresightWeaponIds,
            foresightweaponnametable: pick(foresightWeapons, foresightWeaponIds),
            foresightgrowthstagetable: foresightStages
        };
    }

    async function weaponManifest(version, extended) {
        const [weapons, items, tags, gems, foresightWeapons, foresightWishlists, [patches, breaks, upgrades]] = await Promise.all([
            table('WeaponBasicTable', version), table('ItemTable', version), table('GemTagKeyToWeaponTable', version), table('GemTable', version),
            optionalForesightTable('ForesightWeaponTable', version), optionalForesightTable('ForesightWeaponGemwishlistTable', version),
            comparisonTables(extended, version, ['SkillPatchTable', 'WeaponBreakThroughTemplateTable', 'WeaponUpgradeTemplateTable'])
        ]);
        const weaponTagMeta = Object.values(gems || {}).reduce((map, gem) => {
            if (gem?.tagId) map[gem.tagId] = { label: text(gem.tagName) || window.akeI18n.t('modules.weapon.unknown'), dimension: Number(gem.termType), sort: Number(gem.sortOrder || 0) };
            return map;
        }, {});
        const rows = Object.entries(weapons).map(([weaponId, row], index) => {
            const item = items[weaponId] || {};
            const weaponTags = Object.entries(tags || {}).filter(([, tag]) => (tag.list || []).includes(weaponId)).map(([tagId]) => tagId);
            return { weaponId, name: text(item.name, weaponId), rarity: row.rarity, weaponType: row.weaponType,
                weaponTags, weaponTagMeta,
                icon: icon('weapon', weaponId, item.iconId), sourceOrder: index, hidden: false,
                __config: () => ({ WeaponBasicTable: row, ItemTable: item, SkillPatchTable: pick(patches, row.weaponSkillList),
                    WeaponBreakThroughTemplateTable: breaks?.[row.breakthroughTemplateId], WeaponUpgradeTemplateTable: upgrades?.[row.levelTemplateId] }),
                __snapshot: extended && weaponView(row, item, tagsFor(weaponTags, weaponTagMeta), patches,
                    breaks[row.breakthroughTemplateId], upgrades[row.levelTemplateId]) };
        });
        // Temporary user-confirmed Chinese name until the preview tables supply it.
        const consumeName = ['CN', 'TC'].includes(window.akeI18n.getLanguageInfo().table) ? '不息' : '';
        const foresightRows = Object.entries(foresightWeapons).filter(([weaponId]) => !weapons[weaponId]).map(([weaponId, row], index) => {
            const item = items[weaponId] || {};
            const wishlist = foresightWishlists[weaponId] || {};
            const weaponTags = [...new Set([...(wishlist.gemTagIds || []), ...(row.gemTagIds || [])].filter(Boolean))];
            const previewMeta = { ...weaponTagMeta };
            // Preview slots follow termType order even before GemTable lists the new tag.
            weaponTags.forEach(tagId => {
                if (Object.hasOwn(previewMeta, tagId)) return;
                const slots = row.gemTagIds?.includes(tagId) ? row.gemTagIds : wishlist.gemTagIds;
                previewMeta[tagId] = {
                    label: (tagId === 'consume' && consumeName) || window.akeI18n.t('modules.weapon.foresight.newTag'),
                    dimension: slots.indexOf(tagId), sort: Number.MAX_SAFE_INTEGER, pending: true
                };
            });
            const wishlistNames = wishlist.skNames || wishlist.skillNames || [];
            const skillSource = row.skNames?.length ? row : wishlist;
            const previewSkillNames = (skillSource.skNames || wishlistNames).map((ref, slot) => {
                const name = text(ref);
                const skillId = skillSource.skIds?.[slot];
                if (!consumeName || skillId !== 'sk_wpn_sword_0028' || (name && name !== '未知')) return name;
                const alternate = text(wishlistNames[wishlist.skIds?.indexOf(skillId)]);
                return alternate && alternate !== '未知' ? alternate : consumeName;
            });
            return {
                weaponId, name: text(item.name, text(row.name, window.akeI18n.t('modules.weapon.foresight.unnamed', null, '未命名武器'))),
                rarity: row.rarity, weaponType: row.wpnType,
                weaponTags, weaponTagMeta: previewMeta, previewSkillNames,
                icon: icon('weapon', weaponId, item.iconId || row.iconId), sourceOrder: rows.length + index,
                hidden: false, isForesight: true,
                __config: () => ({ ForesightWeaponTable: row, ForesightWeaponGemwishlistTable: wishlist, ItemTable: item }),
                __snapshot: extended && { name: text(item.name, text(row.name)), rarity: row.rarity, type: row.wpnType,
                    icon: item.iconId || row.iconId, tags: tagsFor(weaponTags, previewMeta),
                    skills: previewSkillNames,
                    materials: previewMaterials(row) }
            };
        });
        return assignPriority([...rows, ...foresightRows].sort((a, b) => Number(Boolean(b.isForesight)) - Number(Boolean(a.isForesight)) || byRarityThenId(a, b)));
    }

    async function weaponDetail(id, version) {
        const [weapons, items, skills, breakthrough, upgrade, upgradeSum, talents, foresightWeapons,
            foresightWishlists, foresightStages, weaponExpItems, goods, rewards, weaponPools, times] = await Promise.all([
            table('WeaponBasicTable', version), table('ItemTable', version), table('SkillPatchTable', version), table('WeaponBreakThroughTemplateTable', version),
            table('WeaponUpgradeTemplateTable', version), table('WeaponUpgradeTemplateSumTable', version), table('WeaponTalentTemplateTable', version),
            optionalForesightTable('ForesightWeaponTable', version), optionalForesightTable('ForesightWeaponGemwishlistTable', version),
            optionalForesightTable('ForesightGrowthStageTable', version),
            table('WeaponExpItemTable', version), table('ShopGoodsTable', version), table('RewardTable', version),
            table('GachaWeaponPoolTable', version), table('TimeRangeTable', version)
        ]);
        const weapon = weapons[id] || {};
        const foresightWeapon = !weapons[id] ? foresightWeapons[id] || null : null;
        const foresightWeaponData = foresightWeapons[id] || null;
        const bt = breakthrough[weapon.breakthroughTemplateId];
        const materialIds = (bt?.list || []).flatMap(row => (row.breakItemList || []).map(item => item.id));
        foresightMaterialIds(foresightWeapon?.stageMaterials).forEach(itemId => materialIds.push(itemId));
        const trainingMaterials = buildWeaponTrainingMaterials(weapon, breakthrough, upgradeSum, weaponExpItems, foresightWeaponData, foresightStages);
        trainingMaterials.forEach(stage => stage.items.forEach(item => materialIds.push(item.id)));
        const wishlist = foresightWishlists[id] || {};
        const exchangePeriods = Object.values(goods).filter(row =>
            (rewards[row.rewardId]?.itemBundles || []).some(bundle => bundle.id === id && bundle.count > 0)
        ).map(row => ({ kind: 'exchange', ...cnRange(times, weeklyShopTimeId(row)) }));
        const featuredPeriods = Object.values(weaponPools).filter(pool => pool.upWeaponIds?.includes(id) && pool.clientTopTimeId)
            .map(pool => ({ kind: 'featured', name: text(pool.name), ...cnRange(times, pool.clientTopTimeId) }));
        const weaponPeriods = exchangePeriods.concat(featuredPeriods).filter(period => period.open || period.close)
            .sort((a, b) => cnTimestamp(a.open || a.close) - cnTimestamp(b.open || b.close));
        return { weaponId: id, weaponbasictable: weapon, itemtable: pick(items, [id].concat(materialIds)), trainingmaterials: trainingMaterials, weaponPeriods,
            skillpatchtable: pick(skills, weapon.weaponSkillList || []), weaponbreakthroughtemplatetable: pick(breakthrough, [weapon.breakthroughTemplateId]),
            weaponupgradetemplatetable: pick(upgrade, [weapon.levelTemplateId]), weaponupgradetemplatesumtable: pick(upgradeSum, [weapon.levelTemplateId]),
            weapontalenttemplatetable: pick(talents, [weapon.talentTemplateId]),
            foresightweapontable: foresightWeapon,
            foresightweaponwishlisttable: foresightWeapon ? wishlist : {},
            foresightgrowthstagetable: foresightStages };
    }

    async function enemyFactionIndex(version) {
        const [groups, entries, entryData] = await Promise.all([
            table('WikiGroupTable', version, { optional: true }),
            table('WikiEntryTable', version, { optional: true, hydrate: false }),
            table('WikiEntryDataTable', version, { optional: true, hydrate: false })
        ]).catch(error => {
            console.warn('敌人图鉴分组暂不可用', error);
            return [{}, {}, {}];
        });
        const monsterGroups = groups.wiki_type_monster?.list;
        if (!Array.isArray(monsterGroups) || !Object.keys(entries).length || !Object.keys(entryData).length) return null;

        const byTemplate = new Map();
        const unresolved = [];
        monsterGroups.forEach((group, order) => {
            const id = group.groupId;
            const entryIds = entries[id]?.list;
            if (!Array.isArray(entryIds)) {
                unresolved.push({ groupId: id, reason: 'Missing enemy wiki group entries' });
                return;
            }
            const faction = { id, name: text(group.groupName), order };
            for (const entryId of entryIds) {
                const templateId = entryData[entryId]?.refMonsterTemplateId;
                if (!templateId) {
                    unresolved.push({ groupId: id, entryId, reason: 'Missing enemy template reference' });
                    continue;
                }
                if (!byTemplate.has(templateId)) byTemplate.set(templateId, []);
                const factions = byTemplate.get(templateId);
                if (!factions.includes(faction)) factions.push(faction);
            }
        });
        return { byTemplate, unresolved };
    }

    async function enemyManifest(version, extended) {
        const [display, enemies, types, factionIndex, [attrs, abilities]] = await Promise.all([
            table('EnemyTemplateDisplayInfoTable', version), table('EnemyTable', version), table('DisplayEnemyTypeTable', version),
            enemyFactionIndex(version),
            comparisonTables(extended, version, ['EnemyAttributeTemplateTable', 'EnemyAbilityDescTable'])
        ]);
        const variants = new Map();
        for (const [id, row] of Object.entries(enemies)) {
            if (!variants.has(row.templateId)) variants.set(row.templateId, {});
            variants.get(row.templateId)[id] = row;
        }
        const rows = Object.entries(display).map(([templateId, row], index) => ({ templateId, name: text(row.name, templateId),
            rarity: ENEMY_RARITY_BY_DISPLAY_TYPE[row.displayType] || 1, icon: icon('enemy', templateId),
            displayType: row.displayType, displayTypeName: text(types[row.displayType]?.name), variantCount: Object.keys(variants.get(templateId) || {}).length, sourceOrder: index, hidden: false,
            factions: factionIndex ? factionIndex.byTemplate.get(templateId) || [] : null,
            __config: () => ({ EnemyTemplateDisplayInfoTable: row, EnemyTable: variants.get(templateId),
                EnemyAttributeTemplateTable: pick(attrs, [templateId, ...Object.values(variants.get(templateId) || {}).map(entry => entry.attrTemplateId)]),
                EnemyAbilityDescTable: pick(abilities, row.abilityDescIds), DisplayEnemyTypeTable: types[row.displayType] }),
            __snapshot: extended && enemyView(row, types[row.displayType], variants.get(templateId), attrs, abilities, templateId) }));
        return assignPriority(rows.sort(byRarityThenId));
    }

    async function enemyDetail(id, version) {
        const [display, enemies, attrs, abilities, types, distributions, drops, items, jumps, pointGroups, pointStages, factionIndex,
            { energyPointFromJump, energyPointStages }] = await Promise.all([
            table('EnemyTemplateDisplayInfoTable', version), table('EnemyTable', version), table('EnemyAttributeTemplateTable', version),
            table('EnemyAbilityDescTable', version), table('DisplayEnemyTypeTable', version), table('DistributionInfoTable', version),
            table('WikiEnemyDropTable', version, { optional: true }), table('ItemTable', version),
            table('SystemJumpTable', version), table('WorldEnergyPointGroupTable', version, { optional: true }),
            table('WorldEnergyPointTable', version, { optional: true }), enemyFactionIndex(version),
            import('./energy-point-data.js')
        ]);
        const info = display[id] || {};
        const variants = valuesBy(enemies, 'templateId', id);
        const attrIds = new Set([id]);
        Object.values(variants).forEach(row => attrIds.add(row.attrTemplateId));
        const dropIds = [...new Set(enemyDropRelations(enemies, drops)
            .filter(relation => relation.templateId === id).map(relation => relation.itemId))];
        const distributionRows = pick(distributions, info.distributionIds || []);
        const linkedPoints = new Set();
        const sources = Object.values(distributionRows).map(row => {
            const pointId = energyPointFromJump(jumps[row.jumpId], pointGroups);
            if (pointId) linkedPoints.add(pointId);
            return { areaName: row.areaName, pointId };
        });
        for (const [pointId, group] of Object.entries(pointGroups)) {
            if (linkedPoints.has(pointId)) continue;
            const stages = energyPointStages(pointId, group, pointStages);
            if (!stages.some(stage => stage.enemyIds?.some(enemyId => (enemies[enemyId]?.templateId || enemyId) === id))) continue;
            sources.push({ pointId, areaName: stages.at(-1)?.gameName || group.gameGroupName });
        }
        return { templateId: id, enemytemplatedisplayinfotable: info, enemytable: variants,
            enemyattributetemplatetable: pick(attrs, Array.from(attrIds)), enemyabilitydesctable: pick(abilities, info.abilityDescIds || []),
            displayenemytypetable: types[info.displayType] || {}, enemySources: sources, dropIds, dropItems: pick(items, dropIds),
            factions: factionIndex ? factionIndex.byTemplate.get(id) || [] : null };
    }

    async function equipManifest(version, extended) {
        const [suits, equips, items, attributeFilters, attributeShows, patches] = await Promise.all([
            table('EquipSuitTable', version), table('EquipTable', version), table('ItemTable', version), table('AttributeFilterTable', version),
            table('AttributeShowConfigTable', version), extended ? table('SkillPatchTable', version) : {}
        ]);
        const attributeNames = {};
        Object.entries(attributeShows || {}).forEach(([attrType, group]) => (group.list || []).forEach(entry => {
            if (entry.name?.text) attributeNames[`${entry.attributeModifier}:${attrType}:`] = entry.name.text;
        }));
        Object.values(attributeFilters || {}).forEach(group => (group.list || []).forEach(entry => {
            if (!entry.name?.text) return;
            const key = `${entry.attributeModifier}:${entry.attributeType}:${entry.compositeAttr || ''}`;
            attributeNames[key] = entry.name.text;
            if (entry.compositeAttr) attributeNames[entry.compositeAttr] = entry.name.text;
        }));
        const rows = Object.entries(suits);
        const unsuited = Object.keys(equips).filter(id => !rows.some(([, suit]) => (suit.equipList || []).includes(id)));
        if (unsuited.length) rows.unshift(['suit_none', { equipList: unsuited, list: [] }]);
        const manifestRows = rows.map(([suitID, row], index) => {
            const equipIds = row.equipList || [];
            const highestId = (row.equipList || []).reduce((bestId, itemId) => {
                if (!bestId) return itemId;
                return (items[itemId]?.rarity || 0) > (items[bestId]?.rarity || 0) ? itemId : bestId;
            }, '');
            const highest = items[highestId] || {};
            return { suitID, name: text(row.list?.[0]?.suitName, suitID === 'suit_none' ? window.akeI18n?.t('modules.equip.independentEquipment') : suitID), rarity: highest.rarity || 1,
                icon: icon('equip', highestId, highest.iconId), equipCount: (row.equipList || []).length, isIndependentGroup: suitID === 'suit_none',
                equipmentIndex: equipIds.map(itemId => { const equip = equips[itemId] || {}; const item = items[itemId] || {}; return { itemId, name: text(item.name, itemId), rarity: item.rarity || 0, icon: icon('equip', itemId, item.iconId), partType: equip.partType,
                    minWearLv: equip.minWearLv, domainId: equip.domainId || '', displayBaseAttrModifier: equip.displayBaseAttrModifier || {}, displayAttrModifiers: equip.displayAttrModifiers || [], attributeNames }; }), sourceOrder: index, hidden: false,
                __config: () => ({ EquipSuitTable: row, EquipTable: pick(equips, equipIds), ItemTable: pick(items, equipIds),
                    SkillPatchTable: pick(patches, (row.list || []).map(entry => entry.skillID)) }),
                __group: extended && { name: text(row.list?.[0]?.suitName),
                    skills: patchView(patches, (row.list || []).map(entry => entry.skillID)) },
                __entities: Object.fromEntries(equipIds.map(itemId => {
                    const equip = equips[itemId] || {};
                    const item = items[itemId] || {};
                    return [itemId, extended && {
                        name: text(item.name), rarity: item.rarity, icon: item.iconId, decoDesc: text(item.decoDesc),
                        part: equip.partType, level: equip.minWearLv, main: equipStats(equip.displayBaseAttrModifier),
                        stats: (equip.displayAttrModifiers || []).filter(entry => entry.attrIndex > 0).map(equipStats)
                    }];
                })) };
        });
        return assignPriority(manifestRows.sort(byRarityThenId));
    }

    async function equipDetail(id, version) {
        const [suits, equips, items, skills, formulas, reverse, formulaChains, packs, packFormulas, costs, guarantees, constants, tech,
            rewards, shopGoods, shops, channels, adventureLevels, trialPeriods] = await Promise.all([
            table('EquipSuitTable', version), table('EquipTable', version), table('ItemTable', version), table('SkillPatchTable', version), table('EquipFormulaTable', version),
            table('EquipFormulaReverseTable', version), table('EquipFormulaChainTable', version), table('EquipPackTable', version), table('EquipPackFormulaTable', version), table('EquipEnhanceCostTable', version),
            table('EquipEnhanceGuaranteeTimesRuleTable', version), table('EquipConst', version), table('EquipTechConst', version),
            table('RewardTable', version), table('ShopGoodsTable', version), table('ShopTable', version), table('ShopChannelDevelopmentTable', version), table('AdventureLevelTable', version),
            characterTrialPeriods(version)
        ]);
        let suit = suits[id];
        if (!suit && id === 'suit_none') {
            const assigned = new Set(Object.values(suits).flatMap(row => row.equipList || []));
            suit = { equipList: Object.keys(equips).filter(itemId => !assigned.has(itemId)), list: [] };
        }
        suit = suit || { equipList: [], list: [] };
        const equipRows = pick(equips, suit.equipList || []);
        const formulaIds = (suit.equipList || []).map(itemId => reverse[itemId]).filter(Boolean);
        const formulaLevels = formulaIds.map(formulaId => formulas[formulaId]?.level).filter(Boolean);
        const formulaChainRows = pick(formulaChains, formulaLevels);
        const materialIds = Object.values(formulaChainRows).flatMap(row => (row.chainList || []).flatMap(chain =>
            [chain.costGoldId].concat(chain.costItemId || []).filter(Boolean)));
        const skillIds = (suit.list || []).map(row => row.skillID).filter(Boolean);
        const packIds = formulaIds.map(formulaId => formulas[formulaId]?.packId).filter(Boolean);
        const rewardBundles = reward => [...(reward?.itemBundles || []), ...(reward?.probItemBundles || [])];
        const rewardIdsByItem = itemId => Object.entries(rewards).filter(([, reward]) =>
            rewardBundles(reward).some(bundle => bundle.id === itemId && Number(bundle.count || 0) > 0)).map(([rewardId]) => rewardId);
        const goodsByReward = rewardId => Object.values(shopGoods).filter(goods => goods.rewardId === rewardId);
        const shopName = shopId => text(shops[shopId]?.shopName, shopId);
        const rewardSource = rewardId => {
            const goods = goodsByReward(rewardId);
            if (goods.length) return { kind: 'shop', ids: goods.map(row => row.goodsId), names: goods.map(row => shopName(row.shopId)) };
            const levels = Object.values(adventureLevels).filter(row => row.rewardId === rewardId);
            if (levels.length) return { kind: 'permission', ids: levels.map(row => String(row.level)), names: levels.map(row => `权限等阶 ${row.level}`) };
            if (rewardId.startsWith('reward_mission_')) return { kind: 'mission', ids: [], names: [] };
            if (rewardId.startsWith('reward_activity_')) return { kind: 'activity', ids: [], names: [] };
            if (rewardId.startsWith('reward_eco_')) return { kind: 'map', ids: [], names: [] };
            return { kind: 'reward', ids: [], names: [] };
        };
        const acquisitionRows = {};
        (suit.equipList || []).forEach(equipId => {
            const formulaId = reverse[equipId] || '';
            const formula = formulas[formulaId] || {};
            const unlockType = Number(formula.unlockType || 0);
            const unlockKey = formula.unlockKey || '';
            const templateRewardIds = formulaId ? rewardIdsByItem(formulaId) : [];
            let templateSource = { kind: 'default', level: null, channelId: '', channelName: '', goodsId: '', shopId: '', shopName: '', rewardIds: templateRewardIds };
            if (unlockType === 1) {
                templateSource = { ...templateSource, kind: 'permission', level: Number(formula.unlockValue || 0) };
            } else if (unlockType === 2) {
                const rewardIds = unlockKey ? [unlockKey] : templateRewardIds;
                templateSource = { ...templateSource, kind: 'map', rewardIds };
            } else if (unlockType === 3) {
                const channel = channels[unlockKey] || {};
                const rewardGoods = templateRewardIds.flatMap(rewardId => goodsByReward(rewardId));
                const rewardGoodsIds = rewardGoods.map(goods => goods.goodsId);
                const matchedLevels = Object.entries(channel.channelLevelMap || {}).filter(([, levelRow]) =>
                    (levelRow.newGoodsList || []).some(goodsId => rewardGoodsIds.includes(goodsId))).map(([level]) => Number(level));
                const matchedGoods = rewardGoods.filter(goods => Object.values(channel.channelLevelMap || {}).some(levelRow =>
                    (levelRow.newGoodsList || []).includes(goods.goodsId)));
                templateSource = { ...templateSource, kind: 'channel', channelId: unlockKey,
                    channelName: text(channel.channelName, channel.levelId || unlockKey),
                    level: matchedLevels.length ? Math.min(...matchedLevels) : null,
                    goodsIds: matchedGoods.map(goods => goods.goodsId),
                    shopIds: [...new Set(matchedGoods.map(goods => goods.shopId).filter(Boolean))] };
            } else if (unlockType === 4) {
                const goods = shopGoods[unlockKey] || {};
                templateSource = { ...templateSource, kind: 'shop', goodsId: unlockKey, shopId: goods.shopId || '',
                    shopName: shopName(goods.shopId), rewardIds: goods.rewardId ? [goods.rewardId] : templateRewardIds };
            } else if (unlockType !== 0) {
                templateSource = { ...templateSource, kind: 'unknown' };
            }
            const directSources = rewardIdsByItem(equipId).map(rewardId => {
                const reward = rewards[rewardId];
                const bundle = rewardBundles(reward).find(row => row.id === equipId && Number(row.count || 0) > 0);
                const trials = trialPeriods.filter(trial => trial.equipRewardId === rewardId || trial.rewardId === rewardId)
                    .map(trial => ({ name: trial.name, open: trial.open, close: trial.close, preview: trial.equipRewardId === rewardId }));
                return { rewardId, count: Number(bundle?.count || 0), preset: equipId.includes('_preset_') || rewardId.includes('chartrial'), trials, ...rewardSource(rewardId) };
            });
            acquisitionRows[equipId] = { formulaId, unlockType, unlockKey, unlockValue: formula.unlockValue, templateSource, directSources };
        });
        return { suitId: id, equipsuittable: suit, equiptable: equipRows, itemtable: pick(items, (suit.equipList || []).concat(materialIds)),
            skillpatchtable: pick(skills, skillIds), equipformulatable: pick(formulas, formulaIds), equipformulareversetable: pick(reverse, suit.equipList || []),
            equipformulachaintable: formulaChainRows, equippacktable: pick(packs, packIds), equippackformulatable: pick(packFormulas, packIds), equipenhancecosttable: costs,
            equipenhanceguaranteetimesruletable: guarantees, equipconst: constants, equiptechconst: tech, equipacquisitiontable: acquisitionRows };
    }

    function itemPeriods(item, gift, times) {
        const popular = gift?.isPopular && gift.finishPopularTimeId ? cnRange(times, gift.finishPopularTimeId) : null;
        if (popular && gift.isShowPopularFinishTime === false) popular.close = '';
        return {
            unownedVisible: !item.notObtainShow && item.notObtainShowTimeId ? cnRange(times, item.notObtainShowTimeId) : null,
            giftPopular: popular
        };
    }

    async function itemManifest(version, extended) {
        const [items, itemTypes, showingTypes, gifts, times, [use, equip]] = await Promise.all([
            table('ItemTable', version), table('ItemTypeTable', version), table('ItemShowingTypeTable', version),
            table('GiftItemTable', version, { optional: true }), table('TimeRangeTable', version, { optional: true }),
            comparisonTables(extended, version, ['UseItemTable', 'EquipItemTable'])
        ]);
        const rows = Object.entries(items).map(([itemId, row], index) => {
            const type = row.type;
            const itemType = itemTypes[type];
            return { itemId, name: text(row.name, itemId), rarity: row.rarity, type, categoryId: `type:${type}`,
                categoryName: text(itemType?.name, itemT('typeFallback', { type })), categoryOrder: Number(type),
                icon: icon('item', itemId, row.iconId), sourceOrder: index, hidden: false,
                __config: () => ({ ItemTable: row, ItemTypeTable: itemType, ItemShowingTypeTable: showingTypes[row.showingType],
                    GiftItemTable: gifts[itemId], UseItemTable: use?.[itemId], EquipItemTable: equip?.[itemId],
                    TimeRangeTable: pick(times, [row.notObtainShowTimeId, gifts[itemId]?.finishPopularTimeId]) }),
                __snapshot: extended && itemView(row, itemType, showingTypes[row.showingType],
                    itemPeriods(row, gifts[itemId], times), use[itemId], equip[itemId]) };
        });
        return assignPriority(rows.sort(byRarityThenId));
    }

    async function itemRecipes(version) {
        const { RECIPE_TABLES, normalizeRecipes } = await import('./recipe-data.js');
        const recipeTables = await Promise.all(RECIPE_TABLES.map(name => table(name, version)));
        return { RECIPE_TABLES, normalizeRecipes, recipeTables };
    }

    async function itemDetail(id, version) {
        const [recipes, types, jumps, composites, showing, useItems, equipItems, i18n, cardTopics, gifts, times,
            factoryItems, buildingItems, buildingsByItem, drops, enemies, enemyDisplay, equipment, suits, weapons, batteries] = await Promise.all([
            itemRecipes(version), table('ItemTypeTable', version),
            table('SystemJumpTable', version), table('ItemIconCompositeTable', version), table('ItemShowingTypeTable', version),
            table('UseItemTable', version), table('EquipItemTable', version), loadI18n({ version }),
            table('BusinessCardTopicTable', version, { optional: true }), table('GiftItemTable', version, { optional: true }),
            table('TimeRangeTable', version, { optional: true }), table('FactoryItemTable', version, { optional: true }),
            table('FactoryBuildingItemReverseTable', version, { optional: true }), table('FactoryBuildingItemTable', version, { optional: true }),
            table('WikiEnemyDropTable', version, { optional: true }), table('EnemyTable', version),
            table('EnemyTemplateDisplayInfoTable', version),
            table('EquipTable', version, { optional: true, hydrate: false }),
            table('EquipSuitTable', version, { optional: true }),
            table('WeaponBasicTable', version, { optional: true, hydrate: false }),
            table('FactoryBatteryItemTable', version, { optional: true, hydrate: false })
        ]);
        const { RECIPE_TABLES, normalizeRecipes, recipeTables } = recipes;
        const items = recipeTables[0];
        const item = items[id] || {};
        const recipeRows = normalizeRecipes(recipeTables, i18n).filter(recipe =>
            recipe.inputs.some(entry => entry.id === id) || recipe.outputs.some(entry => entry.id === id)
        ).map(recipe => {
            const facilityItem = buildingItems[recipe.facilityId]?.itemId;
            return { ...recipe, facilityItem: items[facilityItem] ? facilityItem : null };
        });
        const industrial = !!(factoryItems[id] || buildingsByItem[id]);
        const recipeItemIds = new Set(recipeRows.flatMap(row => row.inputs.concat(row.outputs).map(entry => entry.id)));
        const businessCardTopicIds = Object.entries(cardTopics)
            .filter(([, topic]) => topic.itemId === id)
            .sort(([, a], [, b]) => (a.sort ?? Infinity) - (b.sort ?? Infinity))
            .map(([topicId]) => topicId);
        const dropEnemyIds = [...new Set(enemyDropRelations(enemies, drops)
            .filter(relation => relation.itemId === id).map(relation => relation.templateId))];
        const buildings = recipeTables[RECIPE_TABLES.indexOf('FactoryBuildingTable')];
        const fuels = recipeTables[RECIPE_TABLES.indexOf('FactoryFuelItemTable')];
        const facilityEntries = factoryItemEntries(id, buildingsByItem, buildings, batteries, fuels);
        const equipTargets = Object.hasOwn(equipment, id) && Object.keys(suits).length ? equipmentSuitIds(id, suits) : [];
        const relatedEntries = [
            ...equipTargets.map(suitId => ({ plugin: 'v3_equip', id: suitId, kind: 'equipment',
                name: text(suits[suitId]?.list?.[0]?.suitName) })),
            ...(Object.hasOwn(weapons, id) ? [{ plugin: 'v3_weapon', id, kind: 'weapon' }] : []),
            ...facilityEntries.map(entry => ({ ...entry, plugin: 'factory', name: text(entry.name) }))
        ];
        return { itemId: id, itemtable: item, itemtypetable: types[item.type] || {}, systemjumptable: pick(jumps, item.obtainWayIds || []),
            businessCardTopicIds, relatedEntries, dropEnemyIds, dropEnemies: pick(enemyDisplay, dropEnemyIds),
            industrial, periods: itemPeriods(item, gifts[id], times),
            itemiconcompositetable: composites[item.iconCompositeId], itemshowingtypetable: showing[item.showingType],
            useitemtable: useItems[id], equipitemtable: equipItems[id], craftrecipes: recipeRows,
            craftitemtable: pick(items, Array.from(recipeItemIds)) };
    }

    async function dungeonSchedules(version) {
        const [activities, multiStages, times, entrances, states, puzzles, bosses, bossGames] = await Promise.all([
            table('ActivityTable', version), table('ActivityConditionalMultiStageTable', version), table('TimeRangeTable', version),
            ...['ActivityDungeonTable', 'ActivityDungeonState', 'ActivityGameEntranceGameTable', 'HighDifficultyBossGroupTable', 'HighDifficultyBossGameTable']
                .map(name => table(name, version, { optional: true }))
        ]);
        const schedules = {};
        const add = (id, schedule) => {
            if (!id || (!schedule.open && !schedule.close && schedule.hours === undefined)) return;
            (schedules[id] ||= []).push(schedule);
        };
        const explicitStages = new Map();
        for (const [activityId, entrance] of Object.entries(entrances)) {
            const stages = multiStages[activityId]?.stageList || {};
            const activity = activities[activityId] || {};
            for (const game of Object.values(entrance.gameMap || {})) {
                const open = cnRange(times, stages[game.gameUnlockStage]?.timeId).open;
                const stageClose = cnRange(times, stages[game.gameCloseStage]?.timeId).open;
                const activityClose = game.gameCloseOnActivityEnd ? cnRange(times, activity.timeId).close : '';
                const close = [stageClose, activityClose].filter(value => Number.isFinite(cnTimestamp(value)))
                    .sort((a, b) => cnTimestamp(a) - cnTimestamp(b))[0] || '';
                add(game.gameId, { open, close, name: text(activity.name) });
                if (!explicitStages.has(game.gameId)) explicitStages.set(game.gameId, new Set());
                explicitStages.get(game.gameId).add(game.gameUnlockStage);
            }
        }
        const stagesById = new Map();
        for (const [activityId, multi] of Object.entries(multiStages)) {
            for (const stage of Object.values(multi.stageList || {})) stagesById.set(stage.stageId, { stage, activityId });
        }
        for (const [id, state] of Object.entries(states)) {
            if (explicitStages.get(id)?.has(state.activityStage)) continue;
            const ref = stagesById.get(state.activityStage);
            if (ref) add(id, { open: cnRange(times, ref.stage.timeId).open, name: text(activities[ref.activityId]?.name) });
        }
        for (const puzzle of Object.values(puzzles)) {
            for (const game of puzzle.gameList || []) {
                if (Number.isFinite(game.timeOffset)) add(game.gameId, { hours: game.timeOffset });
            }
        }
        for (const [groupId, boss] of Object.entries(bosses)) {
            const range = cnRange(times, boss.openTimeId);
            for (const game of bossGames[groupId]?.gameList || []) add(game.gameId, { ...range, name: text(boss.bossName) });
        }
        return schedules;
    }

    async function dungeonManifest(version, includeSeries = () => true, module = 'dungeon') {
        const [series, dungeons, schedules, periods] = await Promise.all([
            table('DungeonSeriesTable', version), table('DungeonTable', version), module === 'dungeon' ? dungeonSchedules(version) : {},
            module === 'dungeon' ? monumentPeriodData(version) : null
        ]);
        const categoryNames = {
            dungeon_highdifficulty: 'highDifficulty', dungeon_bossrush: 'bossRush', dungeon_ss: 'protocolSpace',
            dungeon_actmonster: 'eventCombat', dungeon_challenge: 'challenge', dungeon_resource: 'resource',
            dungeon_weeklyraid: 'weeklyRaid', dungeon_char: 'characterMission', dungeon_chartutorial: 'characterTutorial',
            dungeon_contract: 'contingencyContract', dungeon_train: 'training', dungeon_worldlevel: 'worldLevel',
            dungeon_wuling_A: 'wulingA', dungeon_wuling_B: 'wulingB', dungeon_puzzle: 'mystery',
            dungeon_roguelike: 'protocolDivergence'
        };
        const rows = Object.entries(series).filter(([templateId, row]) => row.gameCategory && includeSeries(row, templateId)).map(([templateId, row], index) => ({
            templateId,
            name: text(row.name, (row.includeDungeonIds || []).length === 1
                ? text(dungeons[row.includeDungeonIds[0]]?.dungeonName, templateId) : templateId),
            rewardPeriod: periods?.seriesTimes.get(templateId),
            rarity: dungeonRarity(row),
            gameCategory: row.gameCategory, gameCategoryName: dungeonT(`categories.${categoryNames[row.gameCategory] || 'other'}`),
            categoryOrder: dungeonRarity(row) * -1, dungeonCount: (row.includeDungeonIds || []).length,
            image: row.dungeonPicPath ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/dungeon/${row.dungeonPicPath}_bg.png` : '', sourceOrder: index, hidden: false,
            __config: () => ({ DungeonSeriesTable: row, DungeonTable: pick(dungeons, row.includeDungeonIds) }),
            __snapshot: stageView(row, dungeons, schedules, periods?.seriesTimes.get(templateId))
        }));
        return assignPriority(rows.sort(byRarityThenId));
    }

    async function monumentPeriodData(version) {
        const [activities, multiStages, stageConditions, gameSeries, times, dungeons, highDifficulty] = await Promise.all([
            table('ActivityTable', version), table('ActivityConditionalMultiStageTable', version),
            table('ActivityConditionalMultiStageCompleteConditionTable', version, { optional: true }),
            table('HighDifficultyGameIdToSeriesIdTable', version, { optional: true }), table('TimeRangeTable', version), table('DungeonTable', version),
            table('HighDifficultySeriesTable', version, { optional: true })
        ]);
        const seriesTimes = new Map();
        const taskPhasesBySeries = new Map();
        const unmappedStages = [];
        const taskTargets = [];
        Object.entries(activities).filter(([, activity]) => activity.panelId === 'ActivityHighDifficulty').forEach(([activityId, activity]) => {
            const stageList = multiStages[activityId]?.stageList || {};
            const activitySeries = new Set();
            const phases = new Map();
            Object.values(stageList).forEach(stage => {
                const stageRange = cnRange(times, stage.timeId);
                if (stageRange.open) phases.set(stageRange.open, (phases.get(stageRange.open) || 0) + 1);
                const conditionRows = stageConditions[stage.stageId]?.conditionList || [];
                const targets = conditionRows.flatMap(condition => condition.parameters || [])
                    .flatMap(parameter => parameter.valueStringList || []);
                const seriesIds = new Set(targets.map(key => gameSeries[key]?.seriesId || dungeons[key]?.dungeonSeriesId
                    || (highDifficulty[key] ? key : '')).filter(Boolean));
                if (!seriesIds.size) {
                    unmappedStages.push(stage.stageId);
                    return;
                }
                const activityRange = cnRange(times, activity.timeId);
                const openTime = stageRange.open || activityRange.open;
                const closeTime = activityRange.close;
                const openValue = cnTimestamp(openTime);
                const closeValue = cnTimestamp(closeTime);
                taskTargets.push({ timeId: stage.timeId, targets });
                seriesIds.forEach(seriesId => {
                    activitySeries.add(seriesId);
                    if (!seriesTimes.has(seriesId)) seriesTimes.set(seriesId, { openValue: null, closeValue: null, openTime: '', closeTime: '' });
                    const period = seriesTimes.get(seriesId);
                    if (Number.isFinite(openValue) && (period.openValue === null || openValue < period.openValue)) {
                        period.openValue = openValue; period.openTime = openTime;
                    }
                    if (Number.isFinite(closeValue) && (period.closeValue === null || closeValue > period.closeValue)) {
                        period.closeValue = closeValue; period.closeTime = closeTime;
                    }
                });
            });
            if (phases.size > 1) {
                const batches = [...phases].sort(([a], [b]) => cnTimestamp(a) - cnTimestamp(b))
                    .map(([open, taskCount]) => ({ open, taskCount }));
                for (const id of activitySeries) {
                    const entries = taskPhasesBySeries.get(id) || [];
                    entries.push({ activityId, batches });
                    taskPhasesBySeries.set(id, entries);
                }
            }
        });
        return { seriesTimes, unmappedStages, taskTargets, taskPhasesBySeries };
    }

    function monumentGroups(series, highDifficulty) {
        const groups = new Map();
        for (const id of Object.keys(series).sort()) {
            if (series[id].gameCategory !== 'dungeon_highdifficulty') continue;
            const key = highDifficulty[id]?.hdId || id;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(id);
        }
        return groups;
    }

    async function monumentManifest(version) {
        const [rows, periods, series, highDifficulty, bosses, games, times] = await Promise.all([
            dungeonManifest(version, row => row.gameCategory === 'dungeon_highdifficulty', 'monument'),
            monumentPeriodData(version), table('DungeonSeriesTable', version), table('HighDifficultySeriesTable', version),
            table('HighDifficultyBossGroupTable', version, { optional: true }),
            table('HighDifficultyBossGameTable', version, { optional: true }), table('TimeRangeTable', version)
        ]);
        const byId = new Map(rows.map(row => [row.templateId, row]));
        return Array.from(monumentGroups(series, highDifficulty), ([hdId, seriesIds]) => {
            const row = byId.get(seriesIds[0]);
            const ranges = seriesIds.map(id => periods.seriesTimes.get(id)).filter(Boolean);
            const start = ranges.filter(r => r.openValue !== null).sort((a, b) => a.openValue - b.openValue)[0];
            const end = ranges.filter(r => r.closeValue !== null).sort((a, b) => b.closeValue - a.closeValue)[0];
            const bossGroups = Object.entries(bosses).filter(([, boss]) => boss.hdId === hdId)
                .sort(([, a], [, b]) => a.sortId - b.sortId).map(([id, boss]) => {
                    const range = cnRange(times, boss.openTimeId);
                    const dungeonIds = [...(games[id]?.gameList || [])].sort((a, b) => a.sortId - b.sortId).map(game => game.gameId);
                    const targets = new Set([...dungeonIds, ...seriesIds.filter(key => series[key].includeDungeonIds?.some(gameId => dungeonIds.includes(gameId)))]);
                    return { name: text(boss.bossName), openTime: range.open, closeTime: range.close,
                        taskCount: periods.taskTargets.filter(stage => stage.timeId === boss.openTimeId && stage.targets.some(key => targets.has(key))).length,
                        dungeonIds };
                });
            const poster = highDifficulty[row.templateId]?.bgImg;
            const rewardPhases = bossGroups.length ? [] : [...new Map(seriesIds.flatMap(id =>
                (periods.taskPhasesBySeries.get(id) || []).map(event => [event.activityId, event.batches]))).values()].flat();
            return { ...row, seriesIds, bossGroups, rewardPhases,
                dungeonCount: new Set(seriesIds.flatMap(id => series[id].includeDungeonIds || [])).size,
                image: poster ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/activity/${poster}.png` : row.image,
                openTime: start?.openTime || '', closeTime: end?.closeTime || '',
                __config: () => ({ series: Object.fromEntries(seriesIds.map(id => [id, byId.get(id).__config()])),
                    HighDifficultySeriesTable: pick(highDifficulty, seriesIds), HighDifficultyBossGroupTable: valuesBy(bosses, 'hdId', hdId) }),
                __snapshot: { entries: Object.fromEntries(seriesIds.map(id => [id, byId.get(id).__snapshot])), poster,
                    bossGroups: bossGroups.map(boss => [boss.name, period(boss), boss.taskCount]),
                    rewardPhases: rewardPhases.map(batch => [batch.taskCount, formatCnTime(batch.open)]) } };
        });
    }

    async function monumentDetail(id, version) {
        const [series, highDifficulty] = await Promise.all([table('DungeonSeriesTable', version), table('HighDifficultySeriesTable', version)]);
        const ids = monumentGroups(series, highDifficulty).get(highDifficulty[id]?.hdId || id) || [id];
        return dungeonDetail(ids[0], version, { seriesIds: ids, includeSchedules: false });
    }

    async function dungeonDetail(id, version, { seriesIds = [id], includeSchedules = true, gameId } = {}) {
        const [series, dungeons, rewards, items, enemies, display, attrs, schedules, { loadDungeonCombat }] = await Promise.all([
            table('DungeonSeriesTable', version), table('DungeonTable', version), table('RewardTable', version), table('ItemTable', version),
            table('EnemyTable', version), table('EnemyTemplateDisplayInfoTable', version), table('EnemyAttributeTemplateTable', version),
            includeSchedules ? dungeonSchedules(version) : {}, import('./dungeon-combat-data.js')
        ]);
        const ids = [...new Set(seriesIds.flatMap(key => series[key]?.includeDungeonIds || []))];
        const includeDungeonIds = gameId == null ? ids : ids.filter(key => key === gameId);
        const seriesRow = { ...series[id], includeDungeonIds };
        const dungeonRows = pick(dungeons, includeDungeonIds);
        const combat = await loadDungeonCombat(Object.values(dungeonRows));
        const rewardIds = new Set();
        for (const row of Object.values(dungeonRows)) {
            for (const key of ['rewardId', 'firstPassRewardId', 'extraRewardId', 'customRewardId', 'hunterModeRewardId']) {
                if (row[key]) rewardIds.add(row[key]);
            }
        }
        const rewardRows = pick(rewards, Array.from(rewardIds));
        const itemIds = Object.values(rewardRows).flatMap(row => [
            ...(row.itemBundles || []),
            ...(row.probItemBundles || [])
        ].map(bundle => bundle.id));
        const itemRows = pick(items, itemIds);
        for (const [dungeonId, row] of Object.entries(dungeonRows)) {
            const runtime = combat.get(dungeonId);
            const spawners = runtime?.spawners || {};
            const scriptEnemies = runtime?.scriptEnemies || [];
            const levelEnemies = runtime?.levelDataEnemies || [];
            const enemyIds = new Set(row.enemyIds || []);
            for (const config of Object.values(spawners)) {
                for (const enemy of config.enemyLibrary || []) enemyIds.add(enemy.enemyId);
            }
            for (const enemy of [...levelEnemies, ...scriptEnemies]) enemyIds.add(enemy.enemyId);
            const enemyTable = pick(enemies, [...enemyIds]);
            const instances = Object.values(enemyTable);
            dungeonRows[dungeonId] = {
                ...row, enemyTable, rewardTable: rewardRows, itemTable: itemRows,
                enemyTemplateDisplayInfoTable: pick(display, instances.map(enemy => enemy.templateId)),
                enemyAttributeTemplateTable: pick(attrs, instances.map(enemy => enemy.attrTemplateId)),
                LevelData: runtime?.mainLevelData ? { [`${runtime.sceneId}_lv_data`]: runtime.mainLevelData } : {},
                SpawnerConfig: spawners, ScriptBuffsBySpawner: runtime?.scriptBuffs || {},
                LevelDataEnemies: levelEnemies, LevelScriptEnemies: scriptEnemies,
                contractScript: gameId != null ? runtime?.contractScript : undefined,
                trainingCandidate: Boolean(runtime?.trainingCandidate),
                combatIncomplete: Boolean(runtime?.incomplete), sceneScoped: Boolean(runtime?.sceneScoped)
            };
        }
        return { dungeonSeriesId: id, dungeonseriestable: seriesRow, dungeontable: dungeonRows, schedules: pick(schedules, Object.keys(dungeonRows)) };
    }

    async function achievementPeriods(version) {
        const [times, links, activities, series, bosses] = await Promise.all([
            table('TimeRangeTable', version, { optional: true }), table('ActivityAchievementDataTable', version, { optional: true }),
            table('ActivityTable', version, { optional: true }), table('HighDifficultySeriesTable', version, { optional: true }),
            table('HighDifficultyBossGroupTable', version, { optional: true })
        ]);
        const eventsByAchievement = new Map();
        for (const [id, link] of Object.entries(links)) {
            const event = activities[id];
            if (!link.achievementId || !event) continue;
            const events = eventsByAchievement.get(link.achievementId) || [];
            events.push({ id, name: event.name, ...cnRange(times, event.timeId) });
            eventsByAchievement.set(link.achievementId, events);
        }
        const monumentsByAchievement = new Map();
        for (const [seriesId, entry] of Object.entries(series)) {
            if (!entry.achieveId) continue;
            const monuments = monumentsByAchievement.get(entry.achieveId) || new Map();
            if (!monuments.has(entry.hdId || seriesId)) {
                const groups = Object.values(bosses).filter(boss => entry.hdId && boss.hdId === entry.hdId)
                    .sort((a, b) => a.sortId - b.sortId)
                    .map(boss => ({ name: text(boss.bossName), ...cnRange(times, boss.openTimeId) }));
                monuments.set(entry.hdId || seriesId, { seriesId, name: text(entry.name), groups });
            }
            monumentsByAchievement.set(entry.achieveId, monuments);
        }
        return (id, achievement) => ({
            unownedVisible: achievement.displayTimeId ? cnRange(times, achievement.displayTimeId) : null,
            events: eventsByAchievement.get(id) || [],
            monuments: Array.from(monumentsByAchievement.get(id)?.values() || [])
        });
    }

    function achievementTimes({ unownedVisible, events, monuments }) {
        return { visible: period(unownedVisible), events: events.map(event => [text(event.name), period(event)]),
            monuments: monuments.map(entry => [entry.name, entry.groups.map(group => [group.name, period(group)])]) };
    }

    async function achievementManifest(version) {
        const [types, achievements, periodsFor] = await Promise.all([table('AchievementTypeTable', version), table('AchievementTable', version), achievementPeriods(version)]);
        const rows = Object.entries(types).map(([categoryId, row]) => {
            const groupIds = new Set((row.achievementGroupData || []).map(group => group.groupId));
            const entries = Object.entries(achievements).filter(([, achievement]) => groupIds.has(achievement.groupId));
            const first = entries[0];
            const firstLevel = first ? Object.values(first[1].levelInfos || {})[0] : null;
            const entities = Object.fromEntries(entries.map(([achievementId, achievement]) => [achievementId, {
                name: text(achievement.name),
                groupName: text(row.achievementGroupData.find(group => group.groupId === achievement.groupId)?.groupName),
                canBeUpgraded: Boolean(achievement.canBeUpgraded),
                canBePlated: Boolean(achievement.canBePlated),
                applyRareEffect: Boolean(achievement.applyRareEffect),
                periods: achievementTimes(periodsFor(achievementId, achievement)),
                plateConditions: (achievement.canBePlated && achievement.plateConditions || []).map(condition => ({ desc: text(condition.desc), progress: condition.progressToCompare })),
                levels: Object.values(achievement.levelInfos || {}).map(level => ({
                    achieveLevel: level.achieveLevel,
                    completeDesc: text(level.completeDesc),
                    conditions: (level.conditions || []).map(condition => ({ desc: text(condition.desc), progress: condition.progressToCompare }))
                }))
            }]));
            return { categoryId, name: text(row.categoryName, categoryId), achievementCount: entries.length,
                groupCount: groupIds.size, platedCount: entries.filter(([, achievement]) => achievement.canBePlated).length,
                icon: first && firstLevel ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/medaliconbig/${first[0]}_lv${String(firstLevel.achieveLevel).padStart(2, '0')}.png` : '', categoryPriority: row.categoryPriority, hidden: false,
                __config: () => ({ AchievementTypeTable: row, AchievementTable: Object.fromEntries(entries) }),
                __group: {
                    categoryName: text(row.categoryName),
                    hidden: row.noObtainCanView === false
                },
                __entities: entities };
        });
        rows.sort((a, b) => (a.categoryPriority || 999) - (b.categoryPriority || 999) || compareId(a, b));
        return assignPriority(rows);
    }

    async function achievementDetail(id, version) {
        const [types, achievements, periodsFor] = await Promise.all([table('AchievementTypeTable', version), table('AchievementTable', version), achievementPeriods(version)]);
        const category = types[id] || {};
        const groupNames = Object.fromEntries((category.achievementGroupData || []).map(group => [group.groupId, text(group.groupName, 'default')]));
        const group = {};
        Object.entries(achievements).forEach(([achieveId, row]) => {
            if (!(row.groupId in groupNames)) return;
            const groupName = groupNames[row.groupId] || 'default';
            if (!group[groupName]) group[groupName] = {};
            const levels = Object.values(row.levelInfos || {}).sort((a, b) => Number(a.achieveLevel || 0) - Number(b.achieveLevel || 0));
            const platingLevel = levels[levels.length - 1]?.achieveLevel;
            group[groupName][achieveId] = { name: text(row.name, achieveId), order: row.order, canBeUpgraded: row.canBeUpgraded,
                canBePlated: row.canBePlated, applyRareEffect: row.applyRareEffect, noObtainCanView: category.noObtainCanView,
                ...periodsFor(achieveId, row),
                level: levels.map(level => ({ level: level.achieveLevel,
                    icon: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/medaliconbig/${achieveId}_lv${String(level.achieveLevel).padStart(2, '0')}.png`,
                    desc: text(level.completeDesc), conditions: (level.conditions || []).map(cond => text(cond.desc)),
                    progressToCompare: (level.conditions || []).map(cond => cond.progressToCompare) })),
                plating: row.canBePlated && platingLevel !== undefined ? {
                    icon: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/medaliconbig/${achieveId}_lv${String(platingLevel).padStart(2, '0')}_plating.png`,
                    conditions: (row.plateConditions || []).map(condition => text(condition.desc)),
                    progressToCompare: (row.plateConditions || []).map(condition => condition.progressToCompare)
                } : null };
        });
        return { categoryId: id, categoryName: text(category.categoryName, id), group };
    }

    function activityRewardItem(id, count, items) {
        const item = items[id] || {};
        return { id, count, name: text(item.name), picpath: icon('item', id, item.iconId), rarity: item.rarity };
    }

    function rewardsToView(rewardId, rewards, items) {
        return (rewards[rewardId]?.itemBundles || []).map(({ id, count }) => activityRewardItem(id, count, items));
    }

    // These tables join on activity ID, independently of the game's panel implementation.
    const ACTIVITY_DETAIL_TABLES = {
        conditionalStages: 'ActivityConditionalMultiStageTable',
        checkins: 'CheckInRewardTable',
        levelRewards: 'ActivityLevelRewardsTable',
        taskRewards: 'ActivityConditionalMultiStageTaskConfigTable',
        stageMilestones: 'ActivityConditionalMultiStageMilestoneTable',
        popups: 'ActivityPushPopupTable',
        racingMilestones: 'ActivityRacingDungeonMilestoneTable',
        weeklyMilestones: 'ActivityWeeklyTaskMileStoneTable',
        reflowRewards: 'ActivityReflowTable',
        charTrials: 'ActivityCharTrial',
        benefits: 'ActivityBenefitsTable'
    };

    function activityTags(ids, tags) {
        return (ids || []).map(tagId => {
            const tag = tags[tagId];
            return { tagId, name: text(tag?.name), bgColor: tag?.bgColor };
        });
    }

    function activityScheduleRow(activityId, row, range) {
        return {
            activityId, name: text(row.name), rawType: row.type,
            openTime: range.open, closeTime: range.close,
            tabImg: row.tabImg ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/activity/${row.tabImg}.png` : ''
        };
    }

    // The home page needs only current schedules, independently of change tracking.
    async function activitySchedule(signal) {
        const options = { signal, strict: true, reportMissing: false, akeProgress: false };
        const [activities, times] = await Promise.all([
            table('ActivityTable', undefined, options),
            table('TimeRangeTable', undefined, { ...options, hydrate: false })
        ]);
        if (activities.__akeIncompleteText) throw new Error('Incomplete activity names');
        return Object.entries(activities).map(([id, row]) => activityScheduleRow(id, row, cnRange(times, row.timeId)));
    }

    async function activityManifest(version, extended) {
        const [activities, tags, times, [instructions, rewards]] = await Promise.all([
            table('ActivityTable', version), table('ActivityTagTable', version),
            table('TimeRangeTable', version), comparisonTables(extended, version, ['InstructionBook', 'RewardTable'])
        ]);
        const now = Date.now();
        const rows = Object.entries(activities).map(([activityId, row], index) => {
            const range = cnRange(times, row.timeId);
            const open = cnTimestamp(range.open);
            const close = cnTimestamp(range.close);
            const statusOrder = open > now ? 1 : close <= now ? 2 : Number.isFinite(close) ? 0 : 3;
            return { ...activityScheduleRow(activityId, row, range),
                tags: activityTags(row.tagIds, tags),
                statusOrder, sourceOrder: row.sortId ?? index, hidden: false,
                __config: () => ({ ActivityTable: row, ActivityTagTable: pick(tags, row.tagIds),
                    TimeRangeTable: pick(times, [row.timeId, row.recommendTime]), InstructionBook: instructions?.[row.instructionId],
                    RewardTable: rewards?.[row.rewardId] }),
                __snapshot: extended && activityView(row, activityTags(row.tagIds, tags), range, cnRange(times, row.recommendTime),
                    instructions[row.instructionId], rewards[row.rewardId]) };
        });
        rows.sort((a, b) => a.statusOrder - b.statusOrder || a.sourceOrder - b.sourceOrder || compareId(a, b));
        return assignPriority(rows);
    }

    async function activityDetail(id, version) {
        const [activities, tags, times] = await Promise.all([
            table('ActivityTable', version), table('ActivityTagTable', version), table('TimeRangeTable', version)
        ]);
        const row = activities[id] || {};
        const panelId = row.panelId || '';
        const detailTables = {};
        const detailLoads = [];
        const loadDetailTable = (key, tableName, optional = false) => {
            detailLoads.push(table(tableName, version, { optional }).then(value => { detailTables[key] = value; }));
        };

        if (row.instructionId) loadDetailTable('instructions', 'InstructionBook');
        Object.entries(ACTIVITY_DETAIL_TABLES).forEach(([key, name]) => loadDetailTable(key, name, true));
        if (id === 'dungeon_fighting') {
            loadDetailTable('fightingStages', 'ActivityDungeonFightingStageTable');
            loadDetailTable('dungeons', 'DungeonTable');
        }
        if (panelId === 'ActivityArknightsBirth') loadDetailTable('birthStages', 'ActivityArknightsBirthMultiStageTable');
        if (panelId === 'ActivityWonderBuild') loadDetailTable('wonder', 'WonderBuildConst', true);
        await Promise.all(detailLoads);

        const period = cnRange(times, row.timeId);
        const schedules = [];
        function addSchedule(kind, timeId, title = '') {
            const range = cnRange(times, timeId);
            if (range.open || range.close) schedules.push({ kind, title, ...range });
        }
        addSchedule('recommended', row.recommendTime);
        const boostId = detailTables.wonder?.accelerateTimeId;
        if (boostId) {
            const boost = cnRange(times, boostId);
            if ((!period.open || !boost.close || cnTimestamp(boost.close) > cnTimestamp(period.open)) &&
                (!period.close || !boost.open || cnTimestamp(boost.open) < cnTimestamp(period.close))) {
                addSchedule('boost', boostId);
            }
        }
        Object.values(detailTables.popups || {}).filter(popup => popup.activityId === id && popup.isEnable)
            .sort((a, b) => cnTimestamp(cnRange(times, a.timeId).open) - cnTimestamp(cnRange(times, b.timeId).open))
            .forEach(popup => {
                addSchedule(popup.isPreview ? 'preview' : 'notice', popup.timeId, text(popup.title));
                addSchedule('announced', popup.previewCountdownTimeId, text(popup.title));
            });

        const rewardIds = new Set();
        const addRewardId = rewardId => { if (rewardId) rewardIds.add(rewardId); };
        addRewardId(row.rewardId);

        const stageRows = new Map();
        Object.entries(detailTables.conditionalStages?.[id]?.stageList || {}).forEach(([stageId, stage]) => {
            addRewardId(stage.rewardId);
            stageRows.set(stageId, { stage });
        });
        if (id === 'dungeon_fighting') {
            Object.entries(detailTables.fightingStages || {}).forEach(([stageId, stage]) => {
                const dungeon = detailTables.dungeons?.[stage.levelId] || {};
                addRewardId(dungeon.rewardId);
                stageRows.set(stageId, { ...stageRows.get(stageId), dungeon });
            });
        }

        const rewardGroupRows = [];
        const addRewardGroup = group => {
            addRewardId(group.rewardId);
            rewardGroupRows.push(group);
        };

        (detailTables.checkins?.[id]?.stageList || []).forEach((stage, index) => addRewardGroup({
            id: `checkin-${stage.day ?? index + 1}`, kind: 'checkin', day: stage.day ?? index + 1,
            title: text(stage.rewardName), keyReward: stage.isKeyReward === true, sortId: 1000 + (stage.day ?? index + 1),
            rewardId: stage.rewardId
        }));
        (detailTables.levelRewards?.[id]?.stageList || []).forEach((stage, index) => addRewardGroup({
            id: stage.stageStrId || `level-${index + 1}`, kind: 'level', index: stage.stageId ?? index + 1,
            desc: text(stage.conditions?.[0]?.desc), sortId: 1000 + (stage.stageId ?? index + 1), rewardId: stage.rewardId
        }));
        Object.values(detailTables.taskRewards?.[id]?.TaskConfigMap || {}).forEach((task, index) => addRewardGroup({
            id: task.taskId || `task-${index + 1}`, kind: 'task', index: task.sortId ?? index + 1, title: text(task.desc),
            sortId: 2000 + (task.sortId ?? index + 1), rewardId: task.rewardId,
            range: cnRange(times, task.unlockTimeId)
        }));
        Object.values(detailTables.stageMilestones?.[id]?.mileStones || {}).sort((a, b) => a.score - b.score).forEach((milestone, index) => addRewardGroup({
            id: milestone.milestoneId, kind: 'milestone', score: milestone.score,
            sortId: 3000 + index, rewardId: milestone.rewardId, range: cnRange(times, milestone.timeId)
        }));
        Object.values(detailTables.racingMilestones?.[id]?.milestoneMap || {}).forEach((milestone, index) => addRewardGroup({
            id: `racing-${milestone.nodeId ?? index + 1}`, kind: 'milestone', score: milestone.completeScore,
            sortId: 3000 + (milestone.nodeId ?? index + 1), rewardId: milestone.rewardId
        }));
        Object.values(detailTables.weeklyMilestones?.[id]?.mileStones || {}).forEach((milestone, index) => addRewardGroup({
            id: `weekly-${milestone.score ?? index + 1}`, kind: 'milestone', score: milestone.score,
            sortId: 1000 + (milestone.score ?? index + 1), rewardId: milestone.rewardId
        }));

        const reflow = detailTables.reflowRewards?.[id];
        if (reflow?.reflowCfg?.oneTimeRewardId) addRewardGroup({
            id: 'reflow-one-time', kind: 'reflowOneTime', sortId: 0, rewardId: reflow.reflowCfg.oneTimeRewardId
        });
        Object.values(reflow?.questionnaires || {}).forEach((questionnaire, index) => addRewardGroup({
            id: questionnaire.questionnaireTriggerId || `questionnaire-${index + 1}`, kind: 'questionnaire',
            index: questionnaire.sortId ?? index + 1, title: text(questionnaire.title),
            sortId: 3000 + (questionnaire.sortId ?? index + 1), rewardId: questionnaire.rewardId
        }));
        Object.values(reflow?.stages || {}).forEach((stage, index) => addRewardGroup({
            id: stage.milestoneStageId || `reflow-stage-${index + 1}`, kind: 'milestone', score: stage.pointRequired,
            sortId: 4000 + index, rewardId: stage.rewardId
        }));

        Object.entries(detailTables.charTrials || {}).filter(([, trial]) => trial.activityId === id).forEach(([trialId, trial], index) => addRewardGroup({
            id: trialId, kind: 'trial', index: index + 1, desc: text(trial.desc), sortId: 1000 + (trial.sortId ?? index + 1),
            rewardId: trial.rewardId, relatedCharId: trial.relatedCharId
        }));
        Object.entries(detailTables.birthStages || {}).forEach(([stageId, stage], index) => {
            if (!stage.rewardItemId || stage.isVisible === false) return;
            addRewardGroup({ id: stageId, kind: 'phase', index: index + 1, sortId: 1000 + index, rewardId: stage.rewardItemId });
        });
        (detailTables.benefits?.[id]?.stageList || []).forEach((benefit, index) => rewardGroupRows.push({
            id: benefit.benefitId || `benefit-${index + 1}`, kind: 'benefit', index: index + 1,
            title: text(benefit.title), desc: [text(benefit.desc), text(benefit.bigRewardStatement)].filter(Boolean).join('\n'),
            sortId: 1000 + (benefit.sortId ?? index + 1),
            directItemIds: [benefit.bigRewardId, ...(benefit.rewardIdList || [])]
        }));

        const needsItems = rewardIds.size > 0 || rewardGroupRows.some(group => group.directItemIds?.length);
        const [rewards, items] = await Promise.all([
            rewardIds.size > 0 ? table('RewardTable', version) : Promise.resolve({}),
            needsItems ? table('ItemTable', version) : Promise.resolve({})
        ]);

        const instruction = detailTables.instructions?.[row.instructionId] || null;
        const stageList = {};
        stageRows.forEach(({ stage, dungeon }, stageId) => {
            const range = cnRange(times, stage?.timeId);
            stageList[stageId] = {
                name: text(dungeon?.dungeonName) || text(stage?.name) || text(stage?.phaseName),
                desc: text(dungeon?.dungeonDesc) || text(stage?.desc) || text(stage?.phaseDesc),
                sortId: stage?.sortId ?? dungeon?.sortId, dungeonSeriesId: dungeon?.dungeonSeriesId,
                range, calendar: cnRange(times, stage?.showTimeId),
                rewarddetail: rewardsToView(dungeon?.rewardId || stage?.rewardId, rewards, items)
            };
        });
        const rewardGroups = rewardGroupRows.map(group => {
            const { rewardId, directItemIds, ...view } = group;
            const rewarddetail = directItemIds
                ? [...new Set(directItemIds.filter(Boolean))].map(itemId => activityRewardItem(itemId, null, items))
                : rewardsToView(rewardId, rewards, items);
            return { ...view, rewarddetail };
        }).filter(group => group.rewarddetail.length > 0 || group.range?.open || group.range?.close)
            .sort((a, b) => (a.sortId || 0) - (b.sortId || 0));

        return { id, name: text(row.name), desc: text(row.desc), conditions: (row.conditions || []).map(condition => text(condition.desc)),
            rewarddetail: rewardsToView(row.rewardId, rewards, items), sortId: row.sortId, tabImg: row.tabImg, tabImgColor: row.tabImgColor,
            tags: activityTags(row.tagIds, tags), rawType: row.type,
            instruction: instruction ? {
                id: row.instructionId,
                title: text(instruction.title),
                content: text(instruction.content)
            } : null,
            period, schedules, stageList, rewardGroups };
    }

    function ccSchedule(row, activity, stageConfigs, taskConfigs, times) {
        const stages = Object.values(stageConfigs[row.activityId]?.stageList || {}).sort((a, b) => a.sortId - b.sortId);
        const stageTimes = Object.fromEntries(stages.map(stage => [stage.stageId, {
            name: text(stage.phaseName) || text(stage.name) || text(stage.phaseDesc),
            range: cnRange(times, stage.timeId),
            calendar: stage.showTimeId ? cnRange(times, stage.showTimeId) : null
        }]));
        const tasks = Object.values(taskConfigs[row.activityId]?.TaskConfigMap || {});
        const taskTimes = Object.fromEntries(tasks.filter(task => task.unlockTimeId)
            .map(task => [task.taskId, cnRange(times, task.unlockTimeId)]));
        return {
            activityTime: cnRange(times, activity.timeId), stageTimes, taskTimes,
            challengeEnd: stageTimes[row.gameplayEndStageId]?.range?.open || ''
        };
    }

    async function ccManifest(version, extended) {
        const [activityCc, activities, dungeons, contracts, times, stages, tasks, tags] = await Promise.all([
            table('ActivityContingencyContractTable', version), table('ActivityTable', version), table('DungeonTable', version),
            table('ContingencyContractTable', version), table('TimeRangeTable', version),
            table('ActivityConditionalMultiStageTable', version), table('ActivityConditionalMultiStageTaskConfigTable', version),
            extended ? table('CcTagTable', version) : {}
        ]);
        const now = Date.now();
        const rows = Object.values(activityCc).map((row, index) => {
            const activity = activities[row.activityId] || {};
            const dungeon = dungeons[row.gameId] || {};
            const schedule = ccSchedule(row, activity, stages, tasks, times);
            const range = schedule.activityTime;
            const open = cnTimestamp(range.open);
            const close = cnTimestamp(range.close);
            const statusOrder = open > now ? 1 : close <= now ? 2 : Number.isFinite(open) || Number.isFinite(close) ? 0 : 3;
            const groups = Object.values(contracts[row.gameId]?.contractGroupMap || {});
            const contractCount = groups.reduce((sum, group) => sum + Object.keys(group.contractMap || {}).length, 0);
            return { gameId: row.gameId, activityId: row.activityId, name: text(activity.name, row.gameId),
                image: activity.tabImg ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/activity/${activity.tabImg}.png` : '',
                openTime: range.open, closeTime: range.close, statusOrder,
                dungeonName: text(dungeon.dungeonName), contractGroupCount: groups.length, contractCount,
                dungeonSeriesId: dungeon.dungeonSeriesId || '',
                sourceOrder: index, hidden: false,
                __config: () => ({ ActivityContingencyContractTable: row, ActivityTable: activity, DungeonTable: dungeon,
                    ContingencyContractTable: contracts[row.gameId], ActivityConditionalMultiStageTable: stages[row.activityId],
                    ActivityConditionalMultiStageTaskConfigTable: tasks[row.activityId], TimeRangeTable: times[activity.timeId],
                    CcTagTable: pick(tags, groups.flatMap(group => Object.values(group.contractMap || {}).map(tag => tag.tagId))) }),
                __snapshot: extended && {
                    name: text(activity.name), image: activity.tabImg, dungeonName: text(dungeon.dungeonName),
                    time: period(range), endTime: formatCnTime(schedule.challengeEnd),
                    schedule: Object.values(schedule.stageTimes).map(stage => [stage.name, period(stage.range), period(stage.calendar)]),
                    taskTimes: Object.values(schedule.taskTimes).map(period),
                    groups: groups.map(group => Object.values(group.contractMap || {}).map(tag => {
                        const info = tags[tag.tagId] || {};
                        return { name: text(info.name), desc: text(info.desc), icon: info.icon, suffix: info.romanNumSuffix,
                            score: info.score ?? 0, unlockTime: formatCnTime(schedule.stageTimes[tag.unlockActivityStage]?.range.open),
                            key: Boolean(tag.keyId), locked: Boolean(tag.lockIds?.length) };
                    }))
                } };
        });
        rows.sort((a, b) => a.sourceOrder - b.sourceOrder || compareId(a, b));
        return assignPriority(rows);
    }

    async function ccDetail(id, version) {
        const [activityCc, contracts, tags, tips, locks, levels, rewards, items, taskGroups, tasks, shopGroups, shops, goods, activities, stages, times] = await Promise.all([
            table('ActivityContingencyContractTable', version), table('ContingencyContractTable', version), table('CcTagTable', version), table('CcTagTipTable', version),
            table('ContingencyContractKeyLockTable', version), table('ContingencyContractLevelTable', version), table('RewardTable', version), table('ItemTable', version),
            table('ActivityContingencyContractTaskGroupTable', version), table('ActivityConditionalMultiStageTaskConfigTable', version),
            table('ShopGroupTable', version), table('ShopTable', version), table('ShopGoodsTable', version),
            table('ActivityTable', version), table('ActivityConditionalMultiStageTable', version), table('TimeRangeTable', version)
        ]);
        const activity = Object.values(activityCc).find(row => row.gameId === id) || {};
        return { gameId: id, schedule: ccSchedule(activity, activities[activity.activityId] || {}, stages, tasks, times),
            activitycontingencycontracttable: activity, contingencycontracttable: contracts[id] || {}, cctagtable: tags,
            cctagtiptable: tips, contingencycontractkeylocktable: locks, contingencycontractleveltable: levels[id] || {},
            rewardtable: rewards, itemtable: items, activitycontingencycontracttaskgrouptable: taskGroups,
            activityconditionalmultistagetaskconfigtable: tasks, shopgrouptable: shopGroups[activity.shopGroupId] || {}, shoptable: shops, shopgoodstable: goods };
    }

    const adapters = {
        character: [characterManifest, characterDetail], weapon: [weaponManifest, weaponDetail], enemy: [enemyManifest, enemyDetail],
        equip: [equipManifest, equipDetail], item: [itemManifest, itemDetail], dungeon: [dungeonManifest, dungeonDetail],
        monument: [monumentManifest, monumentDetail],
        achievement: [achievementManifest, achievementDetail], activity: [activityManifest, activityDetail], cc: [ccManifest, ccDetail]
    };

    function loadMaps() {
        return window.akeLoadMaps();
    }


    async function optionalForesightTable(name, version) {
        try {
            return await table(name, version, { optional: true });
        } catch (error) {
            console.warn(`可选补充数据表 ${name} 暂不可用，继续使用已有数据。`, error);
            return {};
        }
    }

    // Explicitly invoked by maintainers; never run during normal module loading.
    async function auditCoverage(modules = [...Object.keys(adapters), 'gacha']) {
        const sources = { character: 'CharacterTable', weapon: 'WeaponBasicTable', enemy: 'EnemyTemplateDisplayInfoTable',
            equip: 'EquipTable', item: 'ItemTable', dungeon: 'DungeonSeriesTable', monument: 'DungeonSeriesTable', achievement: 'AchievementTypeTable',
            activity: 'ActivityTable', cc: 'ActivityContingencyContractTable', gacha: ['GachaCharPoolTable', 'GachaWeaponPoolTable'] };
        const report = { generatedAt: new Date().toISOString(), dataSource: window.akeDataSource?.getState?.(), modules: {}, tables: [] };
        for (const module of modules) {
            if (module !== 'gacha' && !adapters[module]) throw new Error(`Unknown module: ${module}`);
            try {
                if (module === 'gacha') {
                    const pools = await loadGachaRecords(tables);
                    report.modules.gacha = {
                        source: sources.gacha,
                        includedCount: pools.length,
                        missingPeriods: pools.filter(pool => !pool.run).map(pool => pool.poolId),
                        partialPeriods: pools.filter(pool => pool.run && !pool.run.open).map(pool => pool.poolId),
                        longTerm: pools.filter(pool => pool.run?.longTerm).map(pool => pool.poolId),
                        missingShopGoods: pools.filter(pool => pool.type === 'weapon' && !pool.shopEntries.length).map(pool => pool.poolId),
                        missingPoolContents: pools.filter(pool => pool.number && !pool.members?.length).map(pool => pool.poolId),
                        incompleteRewards: pools.flatMap(pool => pool.poolRewards
                            .filter(step => step.kind === 'unknown' || !step.items.length || step.items.some(item => !item.id || !item.icon))
                            .map(step => ({ pool: pool.poolId, kind: step.kind, reward: step.rewardId }))),
                        offRate: pools.flatMap(pool => pool.offRate.map(item => ({
                            pool: pool.poolId, character: item.character.id, firstUp: item.sourceId, step: item.step
                        }))),
                        ambiguous: pools.filter(pool => pool.ambiguous).map(pool => pool.poolId),
                        links: pools.flatMap(pool => pool.links.map(link => ({
                            charPool: link.poolId, character: link.character.id, weaponPool: pool.poolId, weapon: link.weapon.id
                        }))),
                        unpairedWeapons: pools.filter(pool => pool.type === 'weapon' && !pool.links.length).map(pool => pool.poolId)
                    };
                    continue;
                }
                const source = await table(sources[module]);
                const rows = await adapters[module][0]();
                const included = new Set(module === 'equip'
                    ? rows.flatMap(row => (row.equipmentIndex || []).map(item => item.itemId))
                    : rows.flatMap(row => row.seriesIds || [manifestId(module, row)]));
                const expectedEntries = Object.entries(source).filter(([, row]) => module !== 'monument' || row.gameCategory === 'dungeon_highdifficulty');
                const expected = expectedEntries.map(([id, row]) => module === 'cc' ? String(row.gameId) : id);
                const excluded = module === 'dungeon'
                    ? Object.entries(source).filter(([, row]) => !row.gameCategory).map(([id]) => ({ id, reason: 'Missing gameCategory in DungeonSeriesTable' }))
                    : module === 'monument'
                        ? Object.entries(source).filter(([, row]) => row.gameCategory !== 'dungeon_highdifficulty').map(([id, row]) => ({ id, gameCategory: row.gameCategory || '', reason: 'Not dungeon_highdifficulty' }))
                        : [];
                const excludedIds = new Set(excluded.map(row => row.id));
                const missing = expected.filter(id => !included.has(id) && !excludedIds.has(id));
                const extra = [...included].filter(id => !expected.includes(id));
                const result = { source: sources[module], sourceCount: expected.length, includedCount: included.size, excluded, missing, extra };
                if (module === 'weapon') {
                    result.pendingGemTags = rows.filter(row => row.isForesight).flatMap(row =>
                        row.weaponTags.filter(id => row.weaponTagMeta[id]?.pending).map(tagId => ({
                            weaponId: row.weaponId, tagId, dimension: row.weaponTagMeta[tagId].dimension, reason: 'Missing GemTable tagId'
                        })));
                }
                if (module === 'enemy') {
                    const factionIndex = await enemyFactionIndex();
                    result.factions = factionIndex ? {
                        unassignedTemplates: expected.filter(id => !factionIndex.byTemplate.has(id)),
                        missingTemplates: [...factionIndex.byTemplate.keys()].filter(id => !Object.hasOwn(source, id)),
                        unresolved: factionIndex.unresolved
                    } : { state: 'unavailable' };
                }
                if (module === 'monument') {
                    const periodData = await monumentPeriodData();
                    const highDifficultySeries = await table('HighDifficultySeriesTable');
                    result.periodRelations = {
                        mappedSeriesCount: periodData.seriesTimes.size,
                        missingSeriesPeriods: expected.filter(id => !periodData.seriesTimes.has(id)),
                        stageCountWithoutSeriesMapping: periodData.unmappedStages.length,
                        unmappedStages: periodData.unmappedStages
                    };
                    result.coverRelations = {
                        source: 'HighDifficultySeriesTable.bgImg',
                        missingSeriesCovers: expected.filter(id => !highDifficultySeries[id]?.bgImg)
                    };
                }
                if (module === 'activity') {
                    const stages = await table('ActivityConditionalMultiStageTable', undefined, { optional: true });
                    result.stages = [];
                    for (const [id, row] of Object.entries(stages)) {
                        const ids = Object.keys(row.stageList || {});
                        if (!source[id]) {
                            result.stages.push({ id, sourceCount: ids.length, missing: ids, reason: 'Missing ActivityTable record' });
                            continue;
                        }
                        const detail = await activityDetail(id);
                        result.stages.push({ id, panelId: source[id].panelId, sourceCount: ids.length,
                            includedCount: ids.filter(stageId => detail.stageList[stageId]).length,
                            missing: ids.filter(stageId => !detail.stageList[stageId]) });
                    }
                }
                if (module === 'item') {
                    const [formulas, chains] = await Promise.all([table('EquipFormulaTable'), table('EquipFormulaChainTable')]);
                    result.brokenRecipeReferences = Object.entries(formulas).flatMap(([id, row]) => {
                        const issues = [];
                        if (!chains[row.level]?.chainList?.length) issues.push({ id, field: 'level', target: row.level, reason: 'Missing recipe chain' });
                        if (!source[row.outcomeEquipId]) issues.push({ id, field: 'outcomeEquipId', target: row.outcomeEquipId, reason: 'Missing item' });
                        equipmentRecipeVariants(id, row, chains).forEach(variant => variant.inputs.forEach(input => {
                            if (!source[input.id]) issues.push({ id: variant.recipeId, field: 'inputs', target: input.id, reason: 'Missing item' });
                        }));
                        return issues;
                    });
                }
                report.modules[module] = result;
            } catch (error) {
                report.modules[module] = { source: sources[module], state: 'error', message: error.message };
            }
        }
        report.tables = [...tableDiagnostics.values()];
        return report;
    }

    window.akeDataLoader.registerTableLoader(loadTableInternal);
    window.akeDataLoader.registerI18nLoader(loadTextMaps);

    window.AKEV3 = {
        async manifest(module) {
            return structuredClone(await manifestWithVersionDiff(module));
        },
        async detail(module, id) {
            return structuredClone(await detailWithVersionDiff(module, id));
        },
        async dungeonSeries(id, gameId) {
            return structuredClone(await dungeonDetail(id, undefined, { gameId, includeSchedules: gameId == null }));
        },
        preloadTextTable: () => loadI18n(),
        table,
        tables,
        text,
        icon,
        activitySchedule,
        factoryEnvironment,
        equipmentRecipeVariants,
        auditCoverage,
        getTableDiagnostics: () => [...tableDiagnostics.values()].map(row => ({ ...row })),
        pointShareUrl,
        async equipTemplateShareUrl(rewardIds) {
            for (const rewardId of rewardIds || []) {
                const url = pointShareUrl(await equipTemplatePointId(rewardId));
                if (url) return url;
            }
            return '';
        }
    };
}
