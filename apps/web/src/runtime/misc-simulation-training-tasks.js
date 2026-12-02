import { cnRange, formatCnRange } from './game-time.js';
import { rangeState } from './misc-task-periods.js';

export default function createController(context) {
    'use strict';

    const MODULE_ID = 'simulation_training_tasks';
    const t = (key, fallback) => window.akeI18n.t(`modules.misc.simulationTrainingTasks.${key}`, null, fallback);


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
                    const periodText = id => {
                        const { open, close } = cnRange(times, id);
                        return formatCnRange(open, close);
                    };
                    function periodRow(key, label, id) {
                        const value = periodText(id);
                        return value ? `<div><dt>${escape(t(key, label))}</dt><dd>${escape(value)}</dd></div>` : '';
                    }
                    const playLimit = Number(constants?.playTimesLimit);
                    const rotation = Number(constants?.rotationInterval);
                    meta.innerHTML = `<dl class="misc-meta-list">
                        <div><dt>活动</dt><dd>${escape(activityName)}</dd></div>
                        <div><dt>${escape(t('limitedStatus', '限时活动状态'))}</dt><dd>${escape(rangeState(range.open, range.close))}</dd></div>
                        ${periodRow('limitedPeriod', '限时活动', activity?.timeId)}
                        ${periodRow('modePeriod', '玩法开放', constants?.startTimeId)}
                        ${periodRow('unlimitedPeriod', '无限模式开放', constants?.unlimitedModeOpenTimeId)}
                        <div><dt>${escape(t('timeZone', '时区'))}</dt><dd>${escape(window.akeI18n.t('gameTime.zone'))}</dd></div>
                        <div><dt>任务数量</dt><dd>${escape(Object.keys(taskMap || {}).length)} 项</dd></div>
                        ${Number.isFinite(playLimit) ? `<div><dt>奖励演算次数</dt><dd>每日 ${escape(playLimit)} 次</dd></div>` : ''}
                        ${Number.isFinite(rotation) ? `<div><dt>铭牌轮换间隔</dt><dd>${escape(rotation)}</dd></div>` : ''}
                    </dl>`;
                    if (!taskMap || !Object.keys(taskMap).length) {
                        const missing = !Object.keys(taskConfigs || {}).length;
                        content.innerHTML = `<section class="ake-ui-state" role="${missing ? 'alert' : 'status'}"><h3>${missing ? '任务配置表不可用' : '本期没有演武集算任务'}</h3><p>${missing ? '任务配置数据未能加载。' : '当前活动没有可展示的任务。'}</p></section>`;
                        return;
                    }

                    const warnings = [];
                    if (!activity) warnings.push('活动信息不可用。');
                    if (!Object.keys(conditions || {}).length) warnings.push('任务条件表不可用，无法解释进度统计来源。');
                    if (!Object.keys(rewards || {}).length) warnings.push('RewardTable 不可用，奖励详情无法解析。');
                    if (!Object.keys(items || {}).length) warnings.push('ItemTable 不可用，奖励物品无法解析名称。');
                    if (!Object.keys(times || {}).length) warnings.push(t('missingTime', '活动时间不可用。'));

                    function rewardView(rewardId) {
                        if (!rewardId) return '<p class="misc-reward-empty">无直接奖励</p>';
                        const reward = rewards?.[rewardId];
                        if (!reward) return `<p class="misc-reward-empty">奖励配置不可用${showHidden ? `：<code>${escape(rewardId)}</code>` : ''}</p>`;
                        const bundles = [
                            ...(reward.itemBundles || []).map(bundle => ({ ...bundle, probabilistic: false })),
                            ...(reward.probItemBundles || []).map(bundle => ({ ...bundle, probabilistic: true }))
                        ];
                        if (!bundles.length) return '<p class="misc-reward-empty">奖励包为空</p>';
                        return `<ul class="misc-reward-list" aria-label="任务奖励">${bundles.map(bundle => {
                            const item = items?.[bundle.id] || {};
                            const name = text(item.name, showHidden ? bundle.id : '未命名物品');
                            const icon = item.iconId ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${encodeURIComponent(item.iconId)}.png` : '';
                            return `<li>${window.AKEUI.entryLinkHtml({ plugin: 'v3_item', id: bundle.id, label: name, contentHtml: `${icon ? `<img class="misc-reward-icon" src="${escape(icon)}" alt="" loading="lazy">` : ''}<span>${escape(name)}</span><strong>×${escape(bundle.count ?? '?')}</strong>${bundle.probabilistic ? '<small>概率奖励</small>' : ''}` })}</li>`;
                        }).join('')}</ul>`;
                    }

                    function taskPeriod(task) {
                        const value = task.unlockTimeId && periodText(task.unlockTimeId);
                        return value ? `<p>${escape(t('taskPeriod', '任务开放'))} · ${escape(value)}</p>` : '';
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
                    content.innerHTML = `${warnings.length ? `<aside class="misc-data-warning" role="note"><h3>部分数据不可用</h3><ul>${warnings.map(warning => `<li>${escape(warning)}</li>`).join('')}</ul></aside>` : ''}${order.filter(name => grouped.has(name)).map(name => `<section class="ake-ui-section" data-section-kind="misc-task-group" aria-labelledby="simulation-${escape(name)}"><header class="ake-ui-section__header"><h3 class="ake-ui-section__title" id="simulation-${escape(name)}">${escape(name)} <small>${escape(grouped.get(name).length)} 项</small></h3></header><div class="ake-ui-card-grid" data-size="regular">${grouped.get(name).map(task => `<article class="ake-ui-card" data-card-kind="misc-task"><header class="ake-ui-card__header">${showHidden ? `<span class="misc-task-order">${escape(task.sortId ?? '')}</span>` : ''}<h4 class="ake-ui-card__title">${rich(text(task.desc, showHidden ? task.taskId : '任务描述不可用'))}</h4></header>${taskPeriod(task)}${conditionView(task)}<footer class="ake-ui-card__footer">${showHidden ? `<code>${escape(task.taskId)}</code>` : ''}${rewardView(task.rewardId)}</footer></article>`).join('')}</div></section>`).join('')}`;
                } catch (error) {
                    if (inactive()) return;
                    console.error('演武集算任务加载失败', error);
                    meta.textContent = '演武集算';
                    content.innerHTML = `<section class="ake-ui-state" role="alert"><h3>演武集算任务加载失败</h3><p>${escape(error?.message || error)}</p></section>`;
                }
            },
            destroy() {
                disposed = true;
            }
        };
    }

}
