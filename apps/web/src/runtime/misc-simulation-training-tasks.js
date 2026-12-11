import { cnRange } from './game-time.js';
import { rangeState, taskDateRange } from './misc-task-periods.js';
import { renderTaskRewards } from './misc-task-rewards.js';

export default function createController(context) {
    'use strict';

    const t = (key, fallback) => window.akeI18n.t(`modules.misc.simulationTrainingTasks.${key}`, null, fallback);


    return mount(context);

    async function mount(initialContext) {
        let disposed = false;

        function fallbackEscape(value) {
            return String(value ?? '').replace(/[&<>"']/g, char => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
            })[char]);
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
                    const [activities, taskConfigs, conditions, rewards, items, times, constants] = await Promise.all([
                        table('ActivityTable'),
                        table('ActivityConditionalMultiStageTaskConfigTable'),
                        table('ActivityConditionalMultiStageTaskCompleteConditionTable'),
                        table('RewardTable'),
                        table('ItemTable'),
                        table('TimeRangeTable'),
                        table('SimulationTrainingConst')
                    ]);
                    if (inactive()) return;

                    const activityId = constants?.simulationTrainingLimitedActivityId || 'activity_simulation_training_1';
                    const activity = activities?.[activityId];
                    const taskMap = taskConfigs?.[activityId]?.TaskConfigMap;
                    const range = cnRange(times, activity?.timeId);
                    const activityName = text(activity?.name, '演武集算');
                    const periodFor = id => {
                        const { open, close } = cnRange(times, id);
                        return taskDateRange(open, close);
                    };
                    const playLimit = Number(constants?.playTimesLimit);
                    const rotation = Number(constants?.rotationInterval);
                    const overview = ui.metaGrid([
                        { label: '活动', value: activityName },
                        { label: t('limitedStatus', '限时活动状态'), value: rangeState(range.open, range.close) },
                        { label: t('timeZone', '时区'), value: window.akeI18n.t('gameTime.zone') },
                        { label: '任务数量', value: `${Object.keys(taskMap || {}).length} 项` },
                        { label: '奖励演算次数', value: Number.isFinite(playLimit) ? `每日 ${playLimit} 次` : '' },
                        { label: '铭牌轮换间隔', value: Number.isFinite(rotation) ? rotation : '' }
                    ], { columns: 3 });
                    const schedule = ui.metaGrid([
                        { label: t('limitedPeriod', '限时活动'), value: periodFor(activity?.timeId) },
                        { label: t('modePeriod', '玩法开放'), value: periodFor(constants?.startTimeId) },
                        { label: t('unlimitedPeriod', '无限模式开放'), value: periodFor(constants?.unlimitedModeOpenTimeId) }
                    ], { layout: 'auto' });
                    meta.replaceChildren(overview);
                    if (schedule) {
                        schedule.classList.add('misc-activity-meta__schedule');
                        meta.append(schedule);
                    }
                    if (!taskMap || !Object.keys(taskMap).length) {
                        const missing = !Object.keys(taskConfigs || {}).length;
                        content.replaceChildren(ui.stateView({
                            state: missing ? 'error' : 'empty',
                            title: missing ? '任务配置表不可用' : '本期没有演武集算任务',
                            message: missing ? '任务配置数据未能加载。' : '当前活动没有可展示的任务。'
                        }));
                        return;
                    }

                    const warnings = [];
                    if (!activity) warnings.push('活动信息不可用。');
                    if (!Object.keys(conditions || {}).length) warnings.push('任务条件表不可用，无法解释进度统计来源。');
                    if (!Object.keys(rewards || {}).length) warnings.push('RewardTable 不可用，奖励详情无法解析。');
                    if (!Object.keys(items || {}).length) warnings.push('ItemTable 不可用，奖励物品无法解析名称。');
                    if (!Object.keys(times || {}).length) warnings.push(t('missingTime', '活动时间不可用。'));

                    function taskPeriod(task) {
                        const value = task.unlockTimeId && periodFor(task.unlockTimeId);
                        if (!value) return '';
                        const parts = document.createDocumentFragment();
                        parts.append(t('taskPeriod', '任务开放'), ' · ', value);
                        return parts;
                    }

                    function conditionView(task) {
                        if (!showHidden) return '';
                        const rows = (task.completeConditionId || []).map(id => conditions?.[id]).filter(Boolean);
                        if (!rows.length) return `<p class="misc-condition-missing">条件配置不可用：${(task.completeConditionId || []).map(id => `<code>${escape(id)}</code>`).join('、') || '未引用条件'}</p>`;
                        return `<ul class="misc-condition-list">${rows.map(condition => {
                            const values = (condition.parameters || []).flatMap(parameter => parameter?.valueStringList || []).filter(Boolean);
                            const labels = {
                                4513: '玩法统计', 6071: '演武伤害统计', 6509: '数据溢出统计', 6511: '物品累计获取'
                            };
                            return `<li><span>${escape(labels[condition.conditionType] || `条件类型 ${condition.conditionType}`)}</span><strong>目标 ${escape(Number(condition.progressToCompare || 0).toLocaleString('zh-CN'))}</strong>${values.length ? `<small>${values.map(value => `<code>${escape(value)}</code>`).join(' ')}</small>` : ''}</li>`;
                        }).join('')}</ul>`;
                    }

                    function category(task) {
                        const desc = text(task.desc, task.taskId);
                        if (desc.includes('单局')) return '单局收益';
                        if (desc.includes('伤害')) return '累计伤害';
                        if (desc.includes('数据溢出')) return '数据溢出';
                        if (desc.includes('自由演算')) return '自由演算';
                        if (desc.includes('奖励演算')) return '奖励演算';
                        return '累计收益';
                    }

                    const tasks = Object.values(taskMap).sort((a, b) => (a.sortId ?? 0) - (b.sortId ?? 0) || String(a.taskId).localeCompare(String(b.taskId)));
                    const grouped = new Map();
                    tasks.forEach(task => {
                        const name = category(task);
                        if (!grouped.has(name)) grouped.set(name, []);
                        grouped.get(name).push(task);
                    });
                    const order = ['单局收益', '累计收益', '奖励演算', '自由演算', '数据溢出', '累计伤害'];
                    content.innerHTML = warnings.length ? `<aside class="misc-data-warning" role="note"><h3>部分数据不可用</h3><ul>${warnings.map(warning => `<li>${escape(warning)}</li>`).join('')}</ul></aside>` : '';
                    const rewardContext = { rewards, items, text, showHidden };
                    for (const name of order.filter(name => grouped.has(name))) {
                        const tasks = grouped.get(name);
                        const grid = ui.element('div', 'ake-ui-card-grid');
                        grid.dataset.size = 'regular';
                        for (const task of tasks) {
                            grid.append(ui.card({
                                header: {
                                    title: ui.fragment(rich(text(task.desc, showHidden ? task.taskId : '任务描述不可用'))),
                                    subtitle: taskPeriod(task),
                                    id: showHidden ? task.taskId : '',
                                    badges: showHidden && task.sortId != null ? [{ label: String(task.sortId), tone: 'muted' }] : []
                                },
                                sections: showHidden ? [{ content: ui.fragment(conditionView(task)) }] : [],
                                footer: renderTaskRewards(task.rewardId, rewardContext)
                            }));
                        }
                        content.append(ui.section({ title: name, meta: `${tasks.length} 项`, content: grid }));
                    }
                } catch (error) {
                    if (inactive()) return;
                    console.error('演武集算任务加载失败', error);
                    meta.textContent = '演武集算';
                    content.replaceChildren(ui.stateView({ state: 'error', title: '演武集算任务加载失败', message: String(error?.message || error) }));
                }
            },
            destroy() {
                disposed = true;
            }
        };
    }

}
