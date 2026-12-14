import { cnRange } from './game-time.js';
import { rangeState, showTaskPeriods, taskDateRange } from './misc-task-periods.js';
import { renderTaskRewards } from './misc-task-rewards.js';

export default function createController(context) {
    'use strict';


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

                if (!section || !content || !meta) return;
                if (!table) {
                    content.innerHTML = '<section class="ake-ui-state" role="alert"><h3>数据接口不可用</h3><p>未找到 AKEV3 TableCfg 读取接口。</p></section>';
                    return;
                }

                try {
                    const [activities, racingActivities, stages, taskConfigs, conditions, milestones, rewards, items, times] = await Promise.all([
                        table('ActivityTable'),
                        table('ActivityRacingDungeonTable'),
                        table('ActivityConditionalMultiStageTable'),
                        table('ActivityConditionalMultiStageTaskConfigTable'),
                        table('ActivityConditionalMultiStageTaskCompleteConditionTable'),
                        table('ActivityRacingDungeonMilestoneTable'),
                        table('RewardTable'),
                        table('ItemTable'),
                        table('TimeRangeTable')
                    ]);
                    if (inactive()) return;

                    const ui = window.AKEUI;
                    const rewardContext = { rewards, items, text, showHidden };

                    function conditionView(task) {
                        if (!showHidden) return '';
                        const rows = (task.completeConditionId || []).map(id => conditions?.[id]).filter(Boolean);
                        if (!rows.length) return `<p class="misc-condition-missing">条件配置不可用：${(task.completeConditionId || []).map(id => `<code>${escape(id)}</code>`).join('、') || '未引用条件'}</p>`;
                        const labels = {
                            4513: '累计交互', 5942: '单次探索残块', 5943: '单个房间残块', 5944: '指定房间或通路', 14002: '单个通路残块'
                        };
                        return `<ul class="misc-condition-list">${rows.map(condition => {
                            const values = (condition.parameters || []).flatMap(parameter => parameter?.valueStringList || []).filter(Boolean);
                            return `<li><span>${escape(labels[condition.conditionType] || `条件类型 ${condition.conditionType}`)}</span><strong>目标 ${escape(Number(condition.progressToCompare || 0).toLocaleString('zh-CN'))}</strong>${values.length ? `<small>${values.map(value => `<code>${escape(value)}</code>`).join(' ')}</small>` : ''}</li>`;
                        }).join('')}</ul>`;
                    }

                    const racingById = new Map(Object.entries(racingActivities || {}).map(([key, row]) => [row?.activityId || key, row]));
                    const interval = range => taskDateRange(range.open, range.close)
                        || ui.element('span', null, window.akeI18n.t('modules.misc.taskPeriods.unknown', null, '时间未知'));

                    function renderPeriod(activityId) {
                        const activity = activities?.[activityId];
                        const gameId = racingById.get(activityId)?.gameId;
                        const taskMap = taskConfigs?.[activityId]?.TaskConfigMap;
                        const tasks = Object.values(taskMap || {}).sort((a, b) => (a.sortId ?? 0) - (b.sortId ?? 0) || String(a.taskId).localeCompare(String(b.taskId)));
                        const activityRange = cnRange(times, activity?.timeId);
                        meta.replaceChildren(ui.metaGrid([
                            { label: '活动', value: text(activity?.name, '根脉奇境') },
                            { label: '状态', value: rangeState(activityRange.open, activityRange.close) },
                            { label: window.akeI18n.t('gameTime.zone'), value: interval(activityRange) },
                            { label: '任务数量', value: `${tasks.length} 项` },
                            { label: '玩法 ID', value: showHidden && gameId ? ui.element('code', null, gameId) : null }
                        ]));

                        const warnings = [];
                        if (!activity) warnings.push('ActivityTable 中缺少活动主记录。');
                        if (!stages?.[activityId]?.stageList) warnings.push('本活动的阶段记录不可用，将按任务释出时间分组。');
                        if (!Object.keys(conditions || {}).length) warnings.push('任务条件表不可用，无法解释房间、通路与残块目标。');
                        if (!milestones?.[activityId]?.milestoneMap) warnings.push('本活动的根脉历程里程碑记录不可用。');
                        if (!Object.keys(rewards || {}).length) warnings.push('奖励表不可用，奖励详情无法解析。');
                        if (!Object.keys(items || {}).length) warnings.push('物品表不可用，奖励物品无法解析名称。');
                        if (!Object.keys(times || {}).length) warnings.push('时间表不可用，无法判断阶段状态。');

                        const stageList = stages?.[activityId]?.stageList || {};
                        const stageByTime = new Map(Object.values(stageList).map(stage => [stage.timeId, stage]));
                        const phaseIds = Array.from(new Set(tasks.map(task => task.unlockTimeId || 'unknown')));
                        const phases = phaseIds.map((timeId, index) => {
                            const stage = stageByTime.get(timeId) || {};
                            return {
                                stageId: stage.stageId || Object.keys(stageList).find(id => stageList[id]?.timeId === timeId) || '',
                                sortId: stage.sortId ?? index + 1,
                                ...cnRange(times, timeId),
                                tasks: tasks.filter(task => (task.unlockTimeId || 'unknown') === timeId)
                            };
                        }).sort((a, b) => a.sortId - b.sortId);

                        const milestoneMap = milestones?.[activityId]?.milestoneMap || {};
                        const milestoneRows = Object.values(milestoneMap).sort((a, b) => (a.completeScore ?? 0) - (b.completeScore ?? 0));
                        function milestoneView(node) {
                            const stage = stageList[node.unlockStageId];
                            const nodeRange = cnRange(times, stage?.timeId);
                            const stageLabel = stage?.sortId != null
                                ? window.akeI18n.t('modules.cc.schedule.stage', { number: stage.sortId }) : '';
                            const badges = node.isBig ? [{ label: window.akeI18n.t('modules.misc.racingDungeonTasks.importantMilestone', null, '重要节点'), tone: 'accent' }] : [];
                            const subtitle = document.createDocumentFragment();
                            if (stageLabel) subtitle.append(stageLabel, ' · ');
                            subtitle.append(interval(nodeRange));
                            return ui.card({
                                density: 'compact',
                                attributes: { 'data-card-kind': 'racing-milestone' },
                                header: {
                                    title: `${Number(node.completeScore || 0).toLocaleString('zh-CN')} 积分`,
                                    subtitle,
                                    id: showHidden ? node.unlockStageId || '未绑定阶段' : undefined,
                                    badges
                                },
                                footer: renderTaskRewards(node.rewardId, rewardContext)
                            }).outerHTML;
                        }

                        const milestoneHtml = milestoneRows.length ? `<section class="ake-ui-section" aria-labelledby="racing-milestones">
                            <header class="ake-ui-section__header">
                                <h3 class="ake-ui-section__title" id="racing-milestones">根脉历程</h3>
                                <span class="ake-ui-section__meta">${milestoneRows.length} 档</span>
                            </header>
                            <div class="ake-ui-card-grid" data-size="regular">${milestoneRows.map(milestoneView).join('')}</div>
                        </section>` : ui.stateView({
                            density: 'compact', title: '根脉历程不可用',
                            message: Object.keys(milestones || {}).length ? '本活动没有里程碑记录。' : '里程碑配置未能加载。'
                        }).outerHTML;

                        const emptyTasks = tasks.length ? '' : Object.keys(taskConfigs || {}).length
                            ? '<section class="ake-ui-state" role="status"><h3>本期没有奇境任务</h3><p>当前活动没有可展示的任务。</p></section>'
                            : '<section class="ake-ui-state" role="alert"><h3>任务配置表不可用</h3><p>任务配置数据未能加载。</p></section>';
                        const phasesHtml = phases.map((phase, index) => `<section class="ake-ui-section" aria-labelledby="racing-phase-${index}">
                            <header class="ake-ui-section__header misc-stage-header">
                                <h3 class="ake-ui-section__title" id="racing-phase-${index}">阶段 ${escape(phase.sortId)}</h3>
                                <div class="misc-stage-date misc-task-status__time">${interval(phase).outerHTML}${showHidden && phase.stageId ? ` <code>${escape(phase.stageId)}</code>` : ''}</div>
                                <span class="ake-ui-section__meta">${phase.tasks.length} 项 · ${escape(rangeState(phase.open, phase.close))}</span>
                            </header>
                            <div class="ake-ui-card-grid" data-size="regular">${phase.tasks.map(task => `
                                <article class="ake-ui-card" data-card-kind="misc-task">
                                    <header class="ake-ui-card__header">
                                        <h4 class="ake-ui-card__title">${rich(text(task.desc, showHidden ? task.taskId : '任务描述不可用'))}</h4>
                                        ${showHidden ? `<span class="misc-task-order">${escape(task.sortId ?? '')}</span>` : ''}
                                    </header>
                                    ${conditionView(task)}
                                    <footer class="ake-ui-card__footer">
                                        ${showHidden ? `<code>${escape(task.taskId)}</code>` : ''}
                                        ${renderTaskRewards(task.rewardId, rewardContext).outerHTML}
                                    </footer>
                                </article>`).join('')}</div>
                        </section>`).join('');
                        const warningHtml = warnings.length ? `<aside class="misc-data-warning" role="note"><h3>部分数据不可用</h3><ul>${warnings.map(warning => `<li>${escape(warning)}</li>`).join('')}</ul></aside>` : '';
                        content.innerHTML = warningHtml + emptyTasks + phasesHtml + milestoneHtml;
                    }

                    if (!showTaskPeriods(context, meta, [...racingById.keys()], activities, times, renderPeriod)) {
                        content.replaceChildren();
                    }
                } catch (error) {
                    if (inactive()) return;
                    console.error('奇境任务加载失败', error);
                    meta.textContent = '根脉奇境';
                    content.innerHTML = `<section class="ake-ui-state" role="alert"><h3>奇境任务加载失败</h3><p>${escape(error?.message || error)}</p></section>`;
                }
            },
            destroy() {
                disposed = true;
            }
        };
    }

}
