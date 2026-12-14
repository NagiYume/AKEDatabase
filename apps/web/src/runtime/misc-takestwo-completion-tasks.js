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
                    const [activities, stages, stageConditions, taskConfigs, taskConditions, dungeons, rewards, items, times, activityDungeons, raidMap] = await Promise.all([
                        table('ActivityTable'),
                        table('ActivityConditionalMultiStageTable'),
                        table('ActivityConditionalMultiStageCompleteConditionTable'),
                        table('ActivityConditionalMultiStageTaskConfigTable'),
                        table('ActivityConditionalMultiStageTaskCompleteConditionTable'),
                        table('DungeonTable'),
                        table('RewardTable'),
                        table('ItemTable'),
                        table('TimeRangeTable'),
                        table('ActivityDungeonTable'),
                        table('DungeonNormal2RaidTable')
                    ]);
                    if (inactive()) return;

                    const label = (key, fallback, params) => window.akeI18n.t(`modules.misc.takestwoCompletionTasks.${key}`, params, fallback);
                    const ui = window.AKEUI;
                    const rewardContext = { rewards, items, text, showHidden };
                    const interval = range => taskDateRange(range.open, range.close);
                    const periodIds = Object.values(activities || {}).filter(activity => activity.type === 41).map(activity => activity.id);

                    function renderPeriod(periodId) {
                        const activity = activities[periodId];
                        const activityRange = cnRange(times, activity.timeId);
                        const taskRows = Object.values(taskConfigs?.[periodId]?.TaskConfigMap || {}).sort((a, b) => a.sortId - b.sortId);
                        const taskConditionsFor = task => (task.completeConditionId || []).map(id => taskConditions?.[id]).filter(Boolean);
                        const referencedDungeons = conditions => conditions.flatMap(row => (row.parameters || []).flatMap(parameter => parameter.valueStringList || [])).filter(id => dungeons?.[id]);
                        const completionTasks = taskRows.map(task => {
                            const rows = taskConditionsFor(task);
                            return { ...task, condition: rows[0], target: rows[0]?.progressToCompare, dungeonIds: referencedDungeons(rows), time: interval(cnRange(times, task.unlockTimeId)) };
                        });
                        const stageList = stages?.[periodId]?.stageList || {};
                        const stageDetails = Object.values(stageList).sort((a, b) => a.sortId - b.sortId);
                        const stageByDungeon = new Map();
                        for (const stage of stageDetails) {
                            const ids = referencedDungeons(stageConditions?.[stage.stageId]?.conditionList || []);
                            for (const id of ids) stageByDungeon.set(id, stage);
                        }
                        const gameMap = activityDungeons?.[periodId]?.gameMap || {};
                        const games = Object.values(gameMap).sort((a, b) => a.lv - b.lv);
                        const activeDungeons = new Set([...games.map(game => game.gameId), ...completionTasks.flatMap(task => task.dungeonIds), ...stageByDungeon.keys()]);
                        const hardIds = new Set(Object.values(raidMap || {}));
                        const normalDungeonIds = [...activeDungeons].filter(id => !hardIds.has(id));

                        const stageName = stage => text(stage?.phaseName) || text(stage?.name) || label('stageNumber', '阶段 {number}', { number: stage.sortId });
                        const field = (key, fallback, value) => ({ label: label(key, fallback), value });
                        meta.replaceChildren(ui.metaGrid([
                            field('activity', '活动', text(activity.name)),
                            field('state', '状态', rangeState(activityRange.open, activityRange.close)),
                            field('tasks', '任务数量', taskRows.length),
                            field('activityTime', '活动时间（国服）', interval(activityRange))
                        ]));

                        function dungeonAvailability(id) {
                            const game = gameMap[id];
                            const stage = stageList[game?.gameUnlockStage] || stageByDungeon.get(id);
                            const opening = cnRange(times, stage?.timeId);
                            const closing = cnRange(times, stageList[game?.gameCloseStage]?.timeId);
                            const open = opening.open || (!game?.gameUnlockStage && game ? activityRange.open : '');
                            const close = closing.open || (game?.gameCloseOnActivityEnd ? activityRange.close : !game ? opening.close : '');
                            return { stage, open, close };
                        }

                        function dungeonName(id, index) {
                            const dungeon = dungeons?.[id] || {};
                            return text(dungeon.dungeonName || dungeon.name, showHidden ? id : `赛事项目 ${index + 1}`);
                        }

                        const eventGrid = normalDungeonIds.map((id, index) => {
                            const normal = dungeonAvailability(id);
                            const hardId = raidMap?.[id];
                            const hard = activeDungeons.has(hardId) ? dungeonAvailability(hardId) : null;
                            const normalTime = interval(normal);
                            const hardTime = hard ? interval(hard) : null;
                            return ui.card({
                                density: 'compact',
                                attributes: { 'data-card-kind': 'tournament-event' },
                                header: { title: dungeonName(id, index), id: showHidden ? id : undefined },
                                metaOptions: { columns: 1 },
                                meta: [
                                    field('openingStage', '开放阶段', normal.stage ? stageName(normal.stage) : ''),
                                    field('state', '状态', normalTime ? rangeState(normal.open, normal.close) : ''),
                                    field('eventTime', '赛事时间（国服）', normalTime),
                                    field('hard', '全功率模式', hard ? label('available', '有') : label('none', '无')),
                                    field('hardTime', '全功率时间（国服）', hardTime?.textContent !== normalTime?.textContent ? hardTime : null)
                                ]
                            }).outerHTML;
                        }).join('');

                        const thresholdCards = completionTasks.map(task => {
                            const subtitle = document.createDocumentFragment();
                            if (task.time) subtitle.append(label('taskTime', '任务时间（国服）'), ' · ', task.time);
                            const diagnostics = showHidden ? [
                                { label: '普通关卡完成数', value: task.target == null ? '未能解析' : `${task.target} / ${normalDungeonIds.length}` },
                                task.condition
                                    ? { label: '条件类型', value: task.condition.conditionType }
                                    : { label: '条件配置不可用', value: (task.completeConditionId || []).join('、') }
                            ] : [];
                            return ui.card({
                                density: 'compact',
                                header: {
                                    title: ui.fragment(rich(text(task.desc, showHidden ? task.taskId : '任务描述不可用'))),
                                    subtitle: task.time ? subtitle : null,
                                    id: showHidden ? task.taskId : undefined,
                                    badges: showHidden && task.sortId != null ? [{ label: String(task.sortId) }] : []
                                },
                                meta: diagnostics,
                                metaOptions: { columns: 1 },
                                footer: renderTaskRewards(task.rewardId, rewardContext)
                            }).outerHTML;
                        }).join('');
                        const thresholdHtml = completionTasks.length ? `
                            <section class="ake-ui-section" aria-labelledby="takestwo-thresholds">
                                <header class="ake-ui-section__header"><h3 class="ake-ui-section__title" id="takestwo-thresholds">完成度奖励节点</h3></header>
                                <div class="ake-ui-card-grid" data-size="regular">${thresholdCards}</div>
                            </section>` : ui.stateView({ density: 'compact', title: '没有完成度奖励节点', message: '活动任务配置为空。' }).outerHTML;

                        const stagesHtml = stageDetails.length ? `<section class="ake-ui-section" aria-labelledby="takestwo-stages">
                            <header class="ake-ui-section__header"><h3 class="ake-ui-section__title" id="takestwo-stages">${escape(label('stages', '开放阶段'))}</h3></header>
                            <ol class="ake-ui-list">${stageDetails.map(stage => {
                            const range = cnRange(times, stage.timeId);
                            const description = text(stage.phaseDesc) || text(stage.desc);
                            return `<li><strong>${escape(stageName(stage))}</strong> ${interval(range)?.outerHTML || ''}${description ? `<p>${rich(description)}</p>` : ''}${showHidden ? ` <code>${escape(stage.stageId)}</code>` : ''}</li>`;
                        }).join('')}</ol></section>` : '';
                        const eventsLabel = escape(label('events', '赛事项目'));
                        const jumps = `<nav class="tournament-jumps" aria-labelledby="takestwoCompletionTasksTitle">
                            <a class="ake-ui-button ake-ui-button--secondary" href="#takestwo-events">${eventsLabel}</a>
                            ${completionTasks.length ? '<a class="ake-ui-button ake-ui-button--secondary" href="#takestwo-thresholds">完成度奖励节点</a>' : ''}
                        </nav>`;
                        content.innerHTML = `${jumps}${stagesHtml}<section class="ake-ui-section" aria-labelledby="takestwo-events">
                            <header class="ake-ui-section__header">
                                <h3 class="ake-ui-section__title" id="takestwo-events">${eventsLabel}</h3>
                                <span class="ake-ui-section__meta">${normalDungeonIds.length}</span>
                            </header>
                            <div class="ake-ui-card-grid" data-size="regular">${eventGrid}</div>
                        </section>${thresholdHtml}`;
                    }

                    if (!showTaskPeriods(context, meta, periodIds, activities, times, renderPeriod)) content.replaceChildren();
                } catch (error) {
                    if (inactive()) return;
                    console.error('竞技大会完成度任务加载失败', error);
                    meta.textContent = '';
                    content.innerHTML = `<section class="ake-ui-state" role="alert"><h3>竞技大会完成度加载失败</h3><p>${escape(error?.message || error)}</p></section>`;
                }
            },
            destroy() {
                disposed = true;
            }
        };
    }

}
