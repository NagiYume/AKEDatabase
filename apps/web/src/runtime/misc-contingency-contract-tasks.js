import { cnRange, cnTimestamp, formatCnRange, formatCnTime } from './game-time.js';

export default function createController(context) {
    'use strict';

    const MODULE_ID = 'contingency_contract_tasks';
    const tr = window.akeI18n.scope('modules.cc.schedule');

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
                        content.innerHTML = `<p class="ake-ui-state">${escape(tr('noPeriods'))}</p>`;
                        return;
                    }

                    function renderPeriod(activityContract) {
                        const { activityId, gameId } = activityContract;
                        const activity = activities?.[activityId];
                        const taskMap = taskConfigs?.[activityId]?.TaskConfigMap;
                        if (!taskMap || !Object.keys(taskMap).length) {
                            const missing = !Object.keys(taskConfigs || {}).length;
                            content.innerHTML = `<section class="ake-ui-state" role="${missing ? 'alert' : 'status'}"><h3>${missing ? '任务配置表不可用' : '本期没有合约任务'}</h3><p>${missing ? '任务配置数据未能加载。' : '当前活动没有可展示的任务。'}</p></section>`;
                            meta.textContent = activity ? text(activity.name, '危机合约') : '危机合约';
                            return;
                        }

                        const tasks = Object.values(taskMap).sort((a, b) => (a.sortId ?? 0) - (b.sortId ?? 0) || String(a.taskId).localeCompare(String(b.taskId)));
                        const activityRange = cnRange(times, activity?.timeId);
                        const endStage = stageConfigs?.[activityId]?.stageList?.[activityContract.gameplayEndStageId];
                        const challenge = { open: activityRange.open, close: cnRange(times, endStage?.timeId).open };
                        const interval = range => escape(formatCnRange(range.open, range.close) || tr('unavailable'));
                        meta.innerHTML = `<dl class="misc-meta-list"><div><dt>活动</dt><dd>${escape(text(activity?.name, '危机合约'))}</dd></div><div><dt>${escape(tr('challengeStatus'))}</dt><dd>${escape(rangeState(challenge))}</dd></div><div><dt>${escape(tr('challengePeriod'))}</dt><dd>${interval(challenge)}</dd></div><div><dt>活动入口</dt><dd>${escape(rangeState(activityRange))}</dd></div><div><dt>入口开放期</dt><dd>${interval(activityRange)}</dd></div><div><dt>任务数量</dt><dd>${escape(tasks.length)} 项</dd></div>${showHidden ? `<div><dt>玩法 ID</dt><dd><code>${escape(gameId)}</code></dd></div>` : ''}</dl>`;

                        const warnings = [];
                        if (!activity) warnings.push('ActivityTable 中缺少活动主记录。');
                        if (!activityContract.gameId) warnings.push('活动与合约玩法的映射记录不可用。');
                        if (!Object.keys(groupTable || {}).length) warnings.push('任务组表不可用，将按任务组 ID 使用默认分组名。');
                        if (!Object.keys(conditions || {}).length) warnings.push('任务条件表不可用，无法显示指标总计和累计目标。');
                        if (!Object.keys(rewards || {}).length) warnings.push('奖励表不可用，奖励详情无法解析。');
                        if (!Object.keys(items || {}).length) warnings.push('物品表不可用，奖励物品无法解析名称。');
                        if (!Object.keys(times || {}).length) warnings.push('时间表不可用，无法显示周期任务释出时间。');
                        if (!contracts?.[gameId]) warnings.push('合约指标表不可用，任务描述仍可正常展示。');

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
                                return `<span class="misc-release-state">${escape(time ? tr('unlock', { time }) : tr('unavailable'))}</span>`;
                            }
                            const range = cnRange(times, task.unlockTimeId);
                            if (!range.open && !range.close) return `<span class="misc-release-state">释出时间不可用${showHidden && task.unlockTimeId ? ` <code>${escape(task.unlockTimeId)}</code>` : ''}</span>`;
                            return `<span class="misc-release-state">${escape(rangeState(range))} · ${interval(range)}</span>`;
                        }

                        const groupIds = Array.from(new Set(tasks.map(task => task.taskGroupId || 'ungrouped')));
                        const fallbackGroupNames = ['周期任务', '指标总计', '累计纪念'];
                        const groups = groupIds.map((groupId, index) => {
                            const group = groupTable?.[groupId] || {};
                            const suffix = Number(String(groupId).match(/_(\d+)$/)?.[1]);
                            return {
                                groupId,
                                sortId: group.sortId ?? suffix ?? index,
                                name: text(group.name, fallbackGroupNames[(suffix || index + 1) - 1] || `任务组 ${index + 1}`),
                                canUpdate: group.canUpdate === true,
                                tasks: tasks.filter(task => (task.taskGroupId || 'ungrouped') === groupId)
                            };
                        }).sort((a, b) => a.sortId - b.sortId);

                        content.innerHTML = `${warnings.length ? `<aside class="misc-data-warning" role="note"><h3>部分数据不可用</h3><ul>${warnings.map(warning => `<li>${escape(warning)}</li>`).join('')}</ul></aside>` : ''}${groups.map((group, groupIndex) => `<section class="ake-ui-section" data-section-kind="misc-task-group" aria-labelledby="contract-group-${groupIndex}"><header class="ake-ui-section__header"><h3 class="ake-ui-section__title" id="contract-group-${groupIndex}">${escape(group.name)} <small>${escape(group.tasks.length)} 项${group.canUpdate ? ' · 分批释出' : ''}</small></h3></header><div class="ake-ui-card-grid" data-size="regular">${group.tasks.map(task => `<article class="ake-ui-card" data-card-kind="misc-task"><header class="ake-ui-card__header">${showHidden ? `<span class="misc-task-order">${escape(task.sortId ?? '')}</span>` : ''}<div><h4 class="ake-ui-card__title">${rich(text(task.desc, showHidden ? task.taskId : '任务描述不可用'))}</h4>${releaseView(task)}</div></header>${conditionView(task)}<footer class="ake-ui-card__footer">${showHidden ? `<code>${escape(task.taskId)}</code>` : ''}${rewardView(task.rewardId)}</footer></article>`).join('')}</div></section>`).join('')}`;
                    }

                    const initial = periods.find(row => row.activityId === context.routeId || row.gameId === context.routeId)
                        || periods.find(row => periodStart(row) <= Date.now()) || periods[periods.length - 1];
                    if (periods.length > 1) {
                        const picker = document.createElement('label');
                        picker.className = 'ake-ui-field';
                        picker.textContent = tr('period');
                        const select = document.createElement('select');
                        select.className = 'ake-ui-select';
                        for (const period of periods) {
                            select.add(new Option(text(activities?.[period.activityId]?.name, '危机合约'), period.activityId));
                        }
                        select.value = initial.activityId;
                        picker.append(select);
                        meta.before(picker);
                        const change = () => {
                            const selected = periods.find(row => row.activityId === select.value);
                            if (!selected || inactive()) return;
                            context.navigate?.(selected.activityId);
                            renderPeriod(selected);
                        };
                        select.addEventListener('change', change);
                        context.addCleanup?.(() => { select.removeEventListener('change', change); picker.remove(); });
                    }
                    renderPeriod(initial);
                } catch (error) {
                    if (inactive()) return;
                    console.error('合约任务加载失败', error);
                    meta.textContent = '危机合约';
                    content.innerHTML = `<section class="ake-ui-state" role="alert"><h3>合约任务加载失败</h3><p>${escape(error?.message || error)}</p></section>`;
                }
            },
            destroy() {
                disposed = true;
            }
        };
    }

}
