import { cnRange, cnTimestamp, formatCnTime } from './game-time.js';
import { mountTaskPeriodPicker, taskDateRange } from './misc-task-periods.js';
import { renderTaskRewards } from './misc-task-rewards.js';

export default function createController(context) {
    'use strict';

    const tr = window.akeI18n.scope('modules.cc.schedule');

    return mount(context);

    async function mount(initialContext) {
        let disposed = false;

        function fallbackEscape(value) {
            return String(value ?? '').replace(/[&<>"']/g, char => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
            })[char]);
        }

        function rangeState(range) {
            const now = Date.now();
            const open = cnTimestamp(range.open);
            const close = cnTimestamp(range.close);
            if (now < open) return tr('upcoming');
            if (now >= close) return tr('ended');
            return Number.isFinite(open) || Number.isFinite(close) ? tr('active') : tr('unavailable');
        }

        return {
            async mount(root, mountContext) {
                const context = mountContext || initialContext || {};
                const section = root || context.root;
                const content = section?.querySelector?.('[data-role="content"]');
                const meta = section?.querySelector?.('[data-role="activity-meta"]');
                const escape = context.escapeHtml || fallbackEscape;
                const rich = value => context.parseText ? context.parseText(String(value || '')) : escape(value);
                const table = context.table || window.AKEV3?.table;
                const text = context.text || window.AKEV3?.text || ((ref, fallback) => ref?.text || fallback || '');
                const inactive = () => disposed || context.signal?.aborted;
                const showHidden = window.akeData?.getConfig?.().showHidden === true;
                const ui = window.AKEUI;

                if (!section || !content || !meta) return;
                if (!table) {
                    content.replaceChildren(ui.stateView({ state: 'error', title: '数据接口不可用', message: '未找到 AKEV3 TableCfg 读取接口。' }));
                    return;
                }

                try {
                    const [activities, activityContracts, groupTable, taskConfigs, conditions, rewards, items, times, contracts, stageConfigs] = await Promise.all([
                        table('ActivityTable'),
                        table('ActivityContingencyContractTable'),
                        table('ActivityContingencyContractTaskGroupTable'),
                        table('ActivityConditionalMultiStageTaskConfigTable'),
                        table('ActivityConditionalMultiStageTaskCompleteConditionTable'),
                        table('RewardTable'),
                        table('ItemTable'),
                        table('TimeRangeTable'),
                        table('ContingencyContractTable'),
                        table('ActivityConditionalMultiStageTable')
                    ]);
                    if (inactive()) return;

                    const periods = Object.values(activityContracts || {}).filter(row => row.activityId);
                    const periodStart = row => cnTimestamp(cnRange(times, activities?.[row.activityId]?.timeId).open);
                    periods.sort((a, b) => (periodStart(b) || 0) - (periodStart(a) || 0));
                    if (!periods.length) {
                        meta.textContent = '危机合约';
                        content.replaceChildren(ui.stateView({ message: tr('noPeriods') }));
                        return;
                    }

                    function renderPeriod(activityContract) {
                        const { activityId, gameId } = activityContract;
                        const activity = activities?.[activityId];
                        const taskMap = taskConfigs?.[activityId]?.TaskConfigMap;
                        if (!taskMap || !Object.keys(taskMap).length) {
                            const missing = !Object.keys(taskConfigs || {}).length;
                            content.replaceChildren(ui.stateView({
                                state: missing ? 'error' : 'empty',
                                title: missing ? '任务配置表不可用' : '本期没有合约任务',
                                message: missing ? '任务配置数据未能加载。' : '当前活动没有可展示的任务。'
                            }));
                            meta.innerHTML = context.parseText(activity ? text(activity.name, '危机合约') : '危机合约');
                            return;
                        }

                        const tasks = Object.values(taskMap).sort((a, b) => (a.sortId ?? 0) - (b.sortId ?? 0) || String(a.taskId).localeCompare(String(b.taskId)));
                        const activityRange = cnRange(times, activity?.timeId);
                        const endStage = stageConfigs?.[activityId]?.stageList?.[activityContract.gameplayEndStageId];
                        const challenge = { open: activityRange.open, close: cnRange(times, endStage?.timeId).open };
                        const interval = range => taskDateRange(range.open, range.close) || tr('unavailable');
                        meta.replaceChildren(ui.metaGrid([
                            { label: '活动', value: text(activity?.name, '危机合约') },
                            { label: tr('challengeStatus'), value: rangeState(challenge) },
                            { label: tr('challengePeriod'), value: interval(challenge) },
                            { label: '活动入口', value: rangeState(activityRange) },
                            { label: '入口开放期', value: interval(activityRange) },
                            { label: '任务数量', value: `${tasks.length} 项` },
                            { label: '玩法 ID', value: showHidden && gameId ? ui.element('code', null, gameId) : '' }
                        ], { layout: 'auto' }));

                        const warnings = [];
                        if (!activity) warnings.push('ActivityTable 中缺少活动主记录。');
                        if (!activityContract.gameId) warnings.push('活动与合约玩法的映射记录不可用。');
                        if (!Object.keys(groupTable || {}).length) warnings.push('任务组表不可用，将按任务组 ID 使用默认分组名。');
                        if (!Object.keys(conditions || {}).length) warnings.push('任务条件表不可用，无法显示指标总计和累计目标。');
                        if (!Object.keys(rewards || {}).length) warnings.push('奖励表不可用，奖励详情无法解析。');
                        if (!Object.keys(items || {}).length) warnings.push('物品表不可用，奖励物品无法解析名称。');
                        if (!Object.keys(times || {}).length) warnings.push('时间表不可用，无法显示周期任务释出时间。');
                        if (!contracts?.[gameId]) warnings.push('合约指标表不可用，任务描述仍可正常展示。');

                        function conditionView(task) {
                            if (!showHidden) return '';
                            const rows = (task.completeConditionId || []).map(id => conditions?.[id]).filter(Boolean);
                            if (!rows.length) return `<p class="misc-condition-missing">条件配置不可用：${(task.completeConditionId || []).map(id => `<code>${escape(id)}</code>`).join('、') || '未引用条件'}</p>`;
                            const labels = { 5919: '累计完成合约任务', 5920: '指定指标组合', 5930: '最高指标总计', 6511: '累计获得活动货币' };
                            return `<ul class="misc-condition-list">${rows.map(condition => {
                                const values = (condition.parameters || []).flatMap(parameter => parameter?.valueStringList || []).filter(Boolean);
                                return `<li><span>${escape(labels[condition.conditionType] || `条件类型 ${condition.conditionType}`)}</span><strong>目标 ${escape(Number(condition.progressToCompare || 0).toLocaleString('zh-CN'))}</strong>${values.length ? `<small>${values.map(value => `<code>${escape(value)}</code>`).join(' ')}</small>` : ''}</li>`;
                            }).join('')}</ul>`;
                        }

                        function releaseView(task) {
                            if (!task.unlockTimeId) {
                                const time = formatCnTime(activityRange.open);
                                return time ? tr('unlock', { time }) : tr('unavailable');
                            }
                            const range = cnRange(times, task.unlockTimeId);
                            if (!range.open && !range.close) return showHidden ? `释出时间不可用 · ${task.unlockTimeId}` : '释出时间不可用';
                            const caption = document.createDocumentFragment();
                            caption.append(`${rangeState(range)} · `, interval(range));
                            return caption;
                        }

                        const groupIds = Array.from(new Set(tasks.map(task => task.taskGroupId || 'ungrouped')));
                        const fallbackGroupNames = ['周期任务', '指标总计', '累计纪念'];
                        const groups = groupIds.map((groupId, index) => {
                            const group = groupTable?.[groupId] || {};
                            const suffix = Number(String(groupId).match(/_(\d+)$/)?.[1]);
                            return {
                                sortId: group.sortId ?? suffix ?? index,
                                name: text(group.name, fallbackGroupNames[(suffix || index + 1) - 1] || `任务组 ${index + 1}`),
                                canUpdate: group.canUpdate === true,
                                tasks: tasks.filter(task => (task.taskGroupId || 'ungrouped') === groupId)
                            };
                        }).sort((a, b) => a.sortId - b.sortId);

                        content.innerHTML = warnings.length ? `<aside class="misc-data-warning" role="note"><h3>部分数据不可用</h3><ul>${warnings.map(warning => `<li>${escape(warning)}</li>`).join('')}</ul></aside>` : '';
                        const rewardContext = { rewards, items, text, showHidden };
                        for (const group of groups) {
                            const grid = ui.element('div', 'ake-ui-card-grid');
                            grid.dataset.size = 'regular';
                            for (const task of group.tasks) {
                                grid.append(ui.card({
                                    header: {
                                        title: ui.fragment(rich(text(task.desc, showHidden ? task.taskId : '任务描述不可用'))),
                                        subtitle: releaseView(task),
                                        id: showHidden ? task.taskId : '',
                                        badges: showHidden && task.sortId != null ? [{ label: String(task.sortId), tone: 'muted' }] : []
                                    },
                                    sections: showHidden ? [{ content: ui.fragment(conditionView(task)) }] : [],
                                    footer: renderTaskRewards(task.rewardId, rewardContext)
                                }));
                            }
                            const groupInfo = `${group.tasks.length} 项${group.canUpdate ? ' · 分批释出' : ''}`;
                            content.append(ui.section({ title: group.name, meta: groupInfo, content: grid }));
                        }
                    }

                    const initial = periods.find(row => row.activityId === context.routeId || row.gameId === context.routeId)
                        || periods.find(row => periodStart(row) <= Date.now()) || periods[periods.length - 1];
                    const options = periods.map(({ activityId }) => ({ id: activityId, label: text(activities?.[activityId]?.name, '危机合约') }));
                    mountTaskPeriodPicker(context, meta, options, initial.activityId, id => {
                        const selected = periods.find(row => row.activityId === id);
                        if (!selected || inactive()) return;
                        context.navigate?.(id);
                        renderPeriod(selected);
                    }, tr('period'));
                    renderPeriod(initial);
                } catch (error) {
                    if (inactive()) return;
                    console.error('合约任务加载失败', error);
                    meta.textContent = '危机合约';
                    content.replaceChildren(ui.stateView({ state: 'error', title: '合约任务加载失败', message: String(error?.message || error) }));
                }
            },
            destroy() {
                disposed = true;
            }
        };
    }

}
