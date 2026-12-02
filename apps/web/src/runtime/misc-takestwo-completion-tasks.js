import { cnRange, formatCnRange } from './game-time.js';
import { rangeState, showTaskPeriods } from './misc-task-periods.js';

export default function createController(context) {
    'use strict';

    const MODULE_ID = 'takestwo_completion_tasks';
    return mount(context);

    async function mount(initialContext) {
        let disposed = false;

        function fallbackEscape(value) {
            return String(value ?? '').replace(/[&<>"']/g, char => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
            })[char]);
        }

        function rootFor(root, context) {
            const candidate = root || context?.root;
            if (!candidate) return null;
            if (candidate.matches?.(`[data-misc-module="${MODULE_ID}"]`)) return candidate;
            return candidate.querySelector?.(`[data-misc-module="${MODULE_ID}"]`) || candidate;
        }

        return {
            async mount(root, mountContext) {
                const context = mountContext || initialContext || {};
                const section = rootFor(root, context);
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
                    const interval = range => escape(formatCnRange(range.open, range.close));
                    const periodIds = Object.values(activities || {}).filter(activity => activity.type === 41).map(activity => activity.id);

                    function rewardView(rewardId) {
                        if (!rewardId) return '<p class="misc-reward-empty">无直接奖励</p>';
                        const reward = rewards?.[rewardId];
                        if (!reward) return `<p class="misc-reward-empty">奖励配置不可用${showHidden ? `：<code>${escape(rewardId)}</code>` : ''}</p>`;
                        const bundles = [
                            ...(reward.itemBundles || []).map(bundle => ({ ...bundle, probabilistic: false })),
                            ...(reward.probItemBundles || []).map(bundle => ({ ...bundle, probabilistic: true }))
                        ];
                        return bundles.length ? `<ul class="misc-reward-list" aria-label="任务奖励">${bundles.map(bundle => {
                            const item = items?.[bundle.id] || {};
                            const name = text(item.name, showHidden ? bundle.id : '未命名物品');
                            const icon = item.iconId ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${encodeURIComponent(item.iconId)}.png` : '';
                            return `<li>${window.AKEUI.entryLinkHtml({ plugin: 'v3_item', id: bundle.id, label: name, contentHtml: `${icon ? `<img class="misc-reward-icon" src="${escape(icon)}" alt="" loading="lazy">` : ''}<span>${escape(name)}</span><strong>×${escape(bundle.count ?? '?')}</strong>${bundle.probabilistic ? '<small>概率奖励</small>' : ''}` })}</li>`;
                        }).join('')}</ul>` : '<p class="misc-reward-empty">奖励包为空</p>';
                    }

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
                        const field = (title, html) => html ? `<div><dt>${escape(title)}</dt><dd>${html}</dd></div>` : '';
                        meta.innerHTML = `<dl class="misc-meta-list">${field(label('activity', '活动'), escape(text(activity.name)))}${field(label('state', '状态'), escape(rangeState(activityRange.open, activityRange.close)))}${field(label('activityTime', '活动时间（国服）'), interval(activityRange))}${field(label('tasks', '任务数量'), String(taskRows.length))}</dl>`;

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
                            const hardTime = hard ? interval(hard) : '';
                            const hardText = hard ? escape(label('available', '有')) : escape(label('none', '无'));
                            return `<li><article class="ake-ui-card" data-card-kind="misc-event"><header class="ake-ui-card__header"><span class="misc-task-order">${index + 1}</span><div><h4 class="ake-ui-card__title">${escape(dungeonName(id, index))}</h4>${showHidden ? `<code>${escape(id)}</code>` : ''}</div></header><dl>
                                ${field(label('openingStage', '开放阶段'), normal.stage ? escape(stageName(normal.stage)) : '')}
                                ${field(label('state', '状态'), normalTime && escape(rangeState(normal.open, normal.close)))}
                                ${field(label('eventTime', '赛事时间（国服）'), normalTime)}
                                ${field(label('hard', '全功率模式'), hardText)}
                                ${field(label('hardTime', '全功率时间（国服）'), hardTime !== normalTime && hardTime)}
                            </dl></article></li>`;
                        }).join('');

                        const thresholdHtml = completionTasks.length ? `<section class="ake-ui-section" data-section-kind="misc-completion" aria-labelledby="takestwo-thresholds"><header class="ake-ui-section__header"><h3 class="ake-ui-section__title" id="takestwo-thresholds">完成度奖励节点</h3></header><ol class="misc-completion-track">${completionTasks.map(task => `<li><article class="ake-ui-card" data-card-kind="misc-task"><header class="ake-ui-card__header">${showHidden ? `<span class="misc-task-order">${escape(task.sortId ?? '')}</span>` : ''}<div><h4 class="ake-ui-card__title">${rich(text(task.desc, showHidden ? task.taskId : '任务描述不可用'))}</h4>${showHidden ? `<p>${task.target ? `完成 ${escape(task.target)} / ${escape(normalDungeonIds.length)} 个普通关卡` : '完成目标未能解析'}</p>` : ''}</div></header>${showHidden ? (task.condition ? `<ul class="misc-condition-list"><li><span>不同普通关卡完成数</span><strong>目标 ${escape(task.target)}</strong><small>条件类型 ${escape(task.condition.conditionType)}</small></li></ul>` : `<p class="misc-condition-missing">条件配置不可用：${(task.completeConditionId || []).map(id => `<code>${escape(id)}</code>`).join('、')}</p>`) : ''}<footer class="ake-ui-card__footer">${showHidden ? `<code>${escape(task.taskId)}</code>` : ''}${task.time ? `<p>${escape(label('taskTime', '任务时间（国服）'))} ${task.time}</p>` : ''}${rewardView(task.rewardId)}</footer></article></li>`).join('')}</ol></section>` : '<section class="ake-ui-state" role="status"><h3>没有完成度奖励节点</h3><p>活动任务配置为空。</p></section>';

                        const stagesHtml = stageDetails.length ? `<section class="misc-event-section"><h3>${escape(label('stages', '开放阶段'))}</h3><ol>${stageDetails.map(stage => {
                            const range = cnRange(times, stage.timeId);
                            const description = text(stage.phaseDesc) || text(stage.desc);
                            return `<li><strong>${escape(stageName(stage))}</strong> ${interval(range)}${description ? `<p>${rich(description)}</p>` : ''}${showHidden ? ` <code>${escape(stage.stageId)}</code>` : ''}</li>`;
                        }).join('')}</ol></section>` : '';
                        content.innerHTML = `${stagesHtml}<section class="misc-event-section" aria-labelledby="takestwo-events"><h3 id="takestwo-events">${escape(label('events', '赛事项目'))} <small>${normalDungeonIds.length}</small></h3><ol class="misc-event-grid">${eventGrid}</ol></section>${thresholdHtml}`;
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
