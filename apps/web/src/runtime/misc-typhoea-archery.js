import { cnRange, cnTimestamp } from './game-time.js';
import { taskDateRange } from './misc-task-periods.js';
import { renderTaskRewards } from './misc-task-rewards.js';

export default function createController(context) {
    'use strict';

    return mount(context);

    async function mount(initialContext) {
        let disposed = false;

        return {
            async mount(root, mountContext) {
                const context = mountContext || initialContext || {};
                const section = root || context.root;
                const content = section?.querySelector?.('[data-role="content"]');
                const meta = section?.querySelector?.('[data-role="meta"]');
                const escape = context.escapeHtml || (value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]));
                const rich = value => context.parseText ? context.parseText(String(value || '')) : escape(value);
                const text = (ref, fallback = '') => window.AKEV3?.text?.(ref, fallback) || fallback || '';
                const t = (key, params, fallback) => window.akeI18n?.t?.(`modules.typhoeaArchery.${key}`, params, fallback) || fallback || key;
                const showHidden = window.akeData?.getConfig?.().showHidden === true;
                const table = context.table || window.AKEV3?.table;
                const loadTable = name => table?.(name, undefined, { optional: true }) || Promise.resolve({});
                const inactive = () => disposed || context.signal?.aborted;
                const formatNumber = value => Number.isInteger(Number(value)) ? String(Number(value)) : Number(value || 0).toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
                const itemIcon = (id, items) => {
                    const iconId = items?.[id]?.iconId || (showHidden ? id : '');
                    return iconId ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${encodeURIComponent(iconId)}.png` : '';
                };
                const ui = window.AKEUI;

                if (!section || !content || !meta) return;
                if (!table) {
                    content.replaceChildren(ui.stateView({ state: 'error', message: t('apiMissing', null, '未找到 AKEV3 TableCfg 读取接口。') }));
                    return;
                }

                function chipView(ids, chips, items) {
                    if (!ids?.length) return null;
                    const list = ui.element('div', 'ake-ui-material__items');
                    for (const id of ids) {
                        const chip = chips?.[id] || {};
                        const itemId = chip.portableDeviceId || '';
                        const name = text(chip.chipName, showHidden ? id : t('unnamedChip', null, '未命名芯片'));
                        const item = ui.materialItem({ name, icon: itemId ? itemIcon(itemId, items) : '' });
                        list.append(ui.entryLink({ plugin: 'v3_item', id: itemId, label: name, content: item }) || item);
                    }
                    return list;
                }

                try {
                    const [constants, levels, daily, rankMap, groups, simulations, chips, affixes, combinations, domains, rewards, items, activities, times] = await Promise.all([
                        loadTable('TyphoeaArcheryConst'),
                        loadTable('TyphoeaArcheryLevelTable'),
                        loadTable('TyphoeaArcheryDailyTrainTable'),
                        loadTable('TyphoeaArcheryDailyLevelId2RankId'),
                        loadTable('TyphoeaArcherySimulateTrainGroupTable'),
                        loadTable('TyphoeaArcherySimulateTrainTable'),
                        loadTable('TyphoeaArcheryChipTable'),
                        loadTable('TyphoeaShootingRangeAffixTable'),
                        loadTable('TyphoeaShootingRangeAffixCombinationTable'),
                        loadTable('DomainDataTable'),
                        loadTable('RewardTable'),
                        loadTable('ItemTable'),
                        loadTable('ActivityTable'),
                        loadTable('TimeRangeTable')
                    ]);
                    if (inactive()) return;

                    const domainId = constants?.shootingRangeDomainId || '';
                    const domain = domains?.[domainId] || {};
                    const domainName = text(domain.domainName, showHidden ? domainId || '-' : t('unknownRegion', null, '未知地区'));
                    const levelRows = Object.values(levels || {}).sort((a, b) => Number(a.level || 0) - Number(b.level || 0));
                    const dailyIds = [...new Set([...Object.keys(daily || {}), ...Object.keys(rankMap || {})])];
                    const dailyRows = dailyIds.map(id => {
                        const row = daily?.[id] || {};
                        return { id, name: text(row.levelName, showHidden ? id : t('unnamedTraining', null, '未命名训练')), unlockLevel: row.unlockLevel, rankId: rankMap?.[id] || '' };
                    }).sort((a, b) => Number(a.unlockLevel || 0) - Number(b.unlockLevel || 0) || a.id.localeCompare(b.id));
                    const simulationRows = Object.values(simulations || {}).sort((a, b) => String(a.simLevelGroupId).localeCompare(String(b.simLevelGroupId)) || Number(a.sortId || 0) - Number(b.sortId || 0));
                    const simulationGroups = groups || {};
                    const affixRows = Object.values(affixes || {}).sort((a, b) => String(a.affixId).localeCompare(String(b.affixId)));
                    const combinationRows = Object.values(combinations || {}).sort((a, b) => String(a.affixCombinationId).localeCompare(String(b.affixCombinationId)));

                    const domainLink = ui.entryLink({ plugin: 'region', id: domainId, label: domainName }) || domainName;
                    const limitedId = constants?.shootingRangeLimitedActivityId;
                    const limited = activities?.[limitedId];
                    const schedule = Object.entries(activities || {})
                        .filter(([id, activity]) => id === limitedId || (limited?.panelId && limited.detailJumpId
                            && activity.panelId === limited.panelId && activity.detailJumpId === limited.detailJumpId))
                        .map(([id, activity]) => ({ id, ...cnRange(times, activity.timeId) }))
                        .filter(row => row.open || row.close)
                        .sort((a, b) => cnTimestamp(a.open || a.close) - cnTimestamp(b.open || b.close))
                        .map(row => {
                            const label = t(row.id === limitedId ? 'limitedTasks' : row.close ? 'eventWindow' : 'permanentRange');
                            const date = taskDateRange(row.open, row.close);
                            const value = date && ui.entryLink({ plugin: 'v3_activity', id: row.id, label: date.textContent, content: date });
                            return { label, value: value || date };
                        });
                    meta.replaceChildren(ui.metaGrid([
                        { label: t('region'), value: domainLink },
                        { label: t('levelCount'), value: t('levelsCount', { count: levelRows.length }) },
                        ...schedule,
                        { label: t('mapLevel'), value: showHidden ? ui.element('code', null, constants?.shootingRangeLevelId || '-') : '' }
                    ], { layout: 'auto' }));

                    const warnings = [];
                    if (!domainId) warnings.push(showHidden ? t('missingConst') : t('missingConstPublic', null, '靶场所属地区配置不可用。'));
                    if (!levelRows.length) warnings.push(t('missingLevels'));
                    if (!Object.keys(rewards || {}).length) warnings.push(t('missingRewards'));
                    if (!Object.keys(items || {}).length) warnings.push(t('missingItems'));

                    const richText = value => ui.fragment(rich(value));
                    const idColumn = showHidden ? [t('id')] : [];
                    const technicalId = id => showHidden ? [id] : [];
                    const tableSection = (key, columns, rows) => ui.section({
                        title: t(key),
                        content: rows.length ? ui.dataTable({ columns, rows }) : ui.stateView({ message: t('empty') })
                    });
                    const rewardContext = { rewards, items, text, showHidden };
                    const simulationGrid = ui.element('div', 'ake-ui-card-grid');
                    simulationGrid.dataset.size = 'wide';
                    for (const row of simulationRows) {
                        const groupName = text(simulationGroups[row.simLevelGroupId]?.simLevelGroupName, showHidden ? row.simLevelGroupId || '' : '');
                        const simulationName = text(row.levelName, showHidden ? row.simLevelId || row.gameId || '-' : t('unnamedSimulation', null, '未命名训练'));
                        const simulationMeta = [groupName, row.unlockLevel == null ? '' : `Lv.${row.unlockLevel}`].filter(Boolean).join(' · ');
                        const description = ui.element('div', 'ake-ui-list');
                        description.append(
                            ui.element('div', null, richText(text(row.levelDesc, '-'))),
                            ui.element('div', null, richText(text(row.levelTargetDesc, '-')))
                        );
                        const lockedChips = chipView(row.Lockedchips, chips, items);
                        if (lockedChips) description.append(lockedChips);
                        simulationGrid.append(ui.card({
                            header: { title: simulationName, subtitle: simulationMeta },
                            sections: [{ content: description }],
                            footer: renderTaskRewards(row.levelReward, rewardContext)
                        }));
                    }

                    const chipRows = Object.values(chips || {}).sort((a, b) => String(a.chipId).localeCompare(String(b.chipId)));
                    content.innerHTML = warnings.length ? `<aside class="misc-data-warning" role="note"><h3>${escape(t('warningTitle'))}</h3><ul>${warnings.map(warning => `<li>${escape(warning)}</li>`).join('')}</ul></aside>` : '';
                    content.append(
                        tableSection('levelEffects', [t('level'), t('effect'), t('unlockCondition')], levelRows.map(row => [
                            `Lv.${formatNumber(row.level)}`, richText(text(row.levelTitle, '-')),
                            ui.fragment(`${rich(text(row.upgradeLevelDesc, '-'))}<br>${rich(text(row.upgradeQuestDesc, showHidden ? row.upgradeQuestId || '-' : t('unlockConditionUnavailable', null, '解锁条件不可用')))}`)
                        ])),
                        tableSection('daily', [...idColumn, t('training'), t('unlockLevel'), ...(showHidden ? [t('rank')] : [])], dailyRows.map(row => [
                            ...technicalId(row.id), row.name, row.unlockLevel == null ? '-' : `Lv.${row.unlockLevel}`,
                            ...(showHidden ? [row.rankId || '-'] : [])
                        ])),
                        ui.section({
                            title: t('simulation'),
                            content: simulationRows.length ? simulationGrid : ui.stateView({ message: t('emptySimulation') })
                        }),
                        tableSection('chips', [...idColumn, t('name'), t('description')], chipRows.map(row => [
                            ...technicalId(row.chipId), text(row.chipName, showHidden ? row.chipId : t('unnamedChip', null, '未命名芯片')),
                            richText(text(row.chipDesc, '-'))
                        ])),
                        tableSection('affix', [...idColumn, t('description')], affixRows.map(row => [
                            ...technicalId(row.affixId), richText(text(row.affixDesc, showHidden ? row.affixId : t('unknownAffix', null, '词缀说明不可用')))
                        ])),
                        tableSection('combinations', [...idColumn, t('affixes')], combinationRows.map(row => {
                            const affixesCell = ui.element('div');
                            for (const id of row.affixIds || []) {
                                const description = text(affixes?.[id]?.affixDesc, showHidden ? id : t('unknownAffix', null, '词缀说明不可用'));
                                affixesCell.append(ui.element('div', null, ui.fragment(`${showHidden ? `${escape(id)}：` : ''}${rich(description)}`)));
                            }
                            return [...technicalId(row.affixCombinationId), affixesCell];
                        }))
                    );
                } catch (error) {
                    if (inactive()) return;
                    console.error('提弗洛斯的靶场数据加载失败', error);
                    meta.textContent = t('title');
                    content.replaceChildren(ui.stateView({ state: 'error', message: t('loadFailed', { message: error?.message || error }) }));
                }
            },
            destroy() {
                disposed = true;
            }
        };
    }

}
