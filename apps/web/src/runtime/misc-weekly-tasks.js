import { WEEKLY_ACTIVITY as ACTIVITY_ID, weeklyTarget as displayTarget } from './play-views.js';
import { blockAttribute, compareRowChanges, pageChanges, paint, selectLabel, showChanges, taskBadge, taskRank } from './section-changes.js';
import { cnRange, cnTimestamp, formatCnRange, formatCnTime } from './game-time.js';
import { taskDateRange } from './misc-task-periods.js';

export default function createController(context) {
    'use strict';

    const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

    return mount(context);

    async function mount(context) {
        const root = context.root;
        const ui = window.AKEUI;
        const t = (key, params, fallback) => window.akeI18n?.t(`modules.misc.weeklyTasks.${key}`, params, fallback) || fallback || key;
        const status = root.querySelector('#miscWeeklyStatus');
        const select = root.querySelector('#miscWeeklySelect');
        const previous = root.querySelector('#miscWeeklyPrevious');
        const next = root.querySelector('#miscWeeklyNext');
        const current = root.querySelector('#miscWeeklyCurrent');
        const milestonesRoot = root.querySelector('#miscWeeklyMilestones');
        const tasksRoot = root.querySelector('#miscWeeklyTasks');
        const countRoot = root.querySelector('#miscWeeklyCount');
        previous.replaceChildren(ui.icon('chevron-left'));
        next.replaceChildren(ui.icon('chevron-right'));
        let selectedWeek = 1;
        let maximumWeek = 1;
        let openedAt = NaN;
        let closedAt = NaN;
        let changes = new Map();
        let diff;
        let weeklyRows = [];
        let milestoneRow = {};
        let rewards = {};
        let items = {};

        const escape = context.escapeHtml;
        const text = (value, fallback) => context.text(value, fallback) || fallback || '';

        function showHidden() {
            return window.akeData?.getConfig?.().showHidden === true;
        }

        function weekAt(now) {
            return Math.floor((now - openedAt) / WEEK_MS) + 1;
        }

        function weekRange(week) {
            const open = openedAt + (week - 1) * WEEK_MS;
            const close = Math.min(open + WEEK_MS, Number.isFinite(closedAt) ? closedAt : Infinity);
            return close > open ? taskDateRange(open, close) : null;
        }

        function formatDuration(milliseconds) {
            const minutes = Math.max(1, Math.ceil(milliseconds / 60000));
            const days = Math.floor(minutes / 1440);
            const hours = Math.floor((minutes % 1440) / 60);
            const mins = minutes % 60;
            return [days ? t('durationDays', { count: days }, `${days}天`) : '', hours ? t('durationHours', { count: hours }, `${hours}小时`) : '', (!days && mins) ? t('durationMinutes', { count: mins }, `${mins}分`) : ''].filter(Boolean).join(' ');
        }

        function rewardBundles(rewardId) {
            const reward = rewards[rewardId] || {};
            return [...(reward.itemBundles || []), ...(reward.probItemBundles || [])];
        }

        function renderReward(rewardId) {
            const bundles = rewardBundles(rewardId);
            if (!bundles.length) {
                const label = showHidden() && rewardId ? rewardId : t(rewardId ? 'rewardUnavailable' : 'noReward', null, rewardId ? '奖励配置不可用' : '无奖励');
                return ui.badge(label);
            }
            const list = ui.element('div', 'ake-ui-material__items ake-ui-material__items--stacked');
            for (const bundle of bundles) {
                const item = items[bundle.id] || {};
                const name = text(item.name, showHidden() && bundle.id ? bundle.id : t('unnamedItem', null, '未命名物品'));
                const icon = item.iconId || (showHidden() ? bundle.id : '');
                const content = ui.materialItem({
                    variant: 'compact',
                    rarity: item.rarity,
                    name,
                    icon: icon ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${encodeURIComponent(icon)}.png` : '',
                    count: Number(bundle.count || 0).toLocaleString()
                });
                list.append(ui.entryLink({ plugin: 'v3_item', id: bundle.id, label: name, title: showHidden() ? bundle.id : '', content }) || content);
            }
            return list;
        }

        function pointsLabel(score) {
            return t('points', { count: score }, `${score} 分`);
        }

        function taskDescription(task) {
            const target = displayTarget(task);
            const raw = text(task.desc, showHidden() ? task.taskId : t('unnamedTask', null, '任务描述不可用'));
            const formatted = raw.replace(/%[-+0-9.]*[dfs]/g, () => target);
            return paint(diff, 'task/' + task.taskId + '/name', context.parseText(formatted), value => context.parseText(value));
        }

        function updateStatus() {
            const now = Date.now();
            const currentWeek = weekAt(now);
            const beforeOpen = now < openedAt;
            const ended = now >= closedAt;
            current.disabled = !Number.isFinite(currentWeek) || beforeOpen || ended || currentWeek > maximumWeek;
            let state = '';
            let reset = '';
            if (ended) {
                state = t('ended', null, '已结束');
            } else if (beforeOpen) {
                state = t('notStarted', null, '尚未开放');
            } else if (!current.disabled) {
                state = t('activeWeek', { week: currentWeek }, `当前第 ${currentWeek} 周`);
                const nextReset = openedAt + currentWeek * WEEK_MS;
                if (currentWeek < maximumWeek && (!Number.isFinite(closedAt) || nextReset < closedAt)) {
                    const time = formatCnTime(nextReset);
                    reset = t('nextReset', { time, remaining: formatDuration(nextReset - now) }, `${time} 切换`);
                }
            }
            const activityRange = formatCnRange(openedAt, closedAt);
            status.innerHTML = `
                ${state ? `<span class="misc-task-chip ${ended ? 'is-closed' : beforeOpen ? 'is-upcoming' : 'is-active'}">${escape(state)}</span>` : ''}
                ${activityRange ? `<span class="misc-task-status__time">${paint(changes.get('milestones'), 'period', escape(t('activityPeriod', { time: activityRange })), time => escape(t('activityPeriod', { time })))} · ${escape(window.akeI18n.t('gameTime.zone'))}</span>` : ''}
                ${reset ? `<span class="misc-task-status__time">${escape(reset)}</span>` : ''}`;
        }

        function renderMilestones() {
            const entries = Object.entries(milestoneRow.mileStones || {}).sort((a, b) => Number(a[1].score || 0) - Number(b[1].score || 0));
            if (!entries.length) {
                milestonesRoot.replaceChildren(ui.stateView({ density: 'compact', message: t('noMilestones', null, '没有里程碑配置') }));
                return;
            }
            milestonesRoot.replaceChildren(...entries.map(([id, milestone]) => ui.card({
                density: 'compact',
                attributes: { title: showHidden() ? id : undefined },
                header: { title: ui.fragment(paint(changes.get('milestones'), id + '/score', escape(pointsLabel(milestone.score)), value => escape(pointsLabel(value)))) },
                sections: [{ element: 'div', content: ui.fragment(paint(changes.get('milestones'), id + '/reward', renderReward(milestone.rewardId).outerHTML)) }]
            })));
        }

        function renderTasks() {
            const rows = weeklyRows.filter(task => Number((String(task.taskId).match(/^week(\d+)_/) || [])[1]) === selectedWeek)
                .sort((a, b) => taskRank(diff, a) - taskRank(diff, b) || Number(a.sortId || 0) - Number(b.sortId || 0));
            const totalScore = rows.reduce((sum, task) => sum + Number(task.score || 0), 0);
            const summary = t('taskCount', { count: rows.length, score: totalScore }, `${rows.length} 项 · 可得 ${totalScore} 分`);
            const selectedRange = weekRange(selectedWeek);
            countRoot.replaceChildren(summary);
            if (selectedRange) countRoot.append(' ', selectedRange);
            if (!rows.length) {
                ui.setState(tasksRoot, { density: 'compact', message: t('noTasks', null, '该周没有任务配置') });
                return;
            }
            tasksRoot.innerHTML = rows.map(task => `
                <article class="ake-ui-card" data-card-kind="misc-task"${blockAttribute(diff, 'task/' + task.taskId + '/')}${showHidden() ? ` data-task-id="${escape(task.taskId)}"` : ''}>
                    <div class="ake-ui-card__badges">
                        ${taskBadge(diff, task)}
                        ${ui.badge({ label: ui.fragment(paint(diff, 'task/' + task.taskId + '/score', escape(pointsLabel(task.score)), value => escape(pointsLabel(value)))), tone: Number(task.score || 0) >= 5 ? 'accent' : undefined }).outerHTML}
                    </div>
                    <div class="ake-ui-card__body">${taskDescription(task)}</div>
                    <footer class="ake-ui-card__footer">
                        <span>${paint(diff, 'task/' + task.taskId + '/target', escape(t('target', { value: displayTarget(task) })), value => escape(t('target', { value })))}</span>
                        ${showHidden() ? `<code>${escape(task.taskId)}</code>` : ''}
                        ${showHidden() && task.jumpId ? `<code>${escape(task.jumpId)}</code>` : ''}
                    </footer>
                </article>`).join('');
        }

        function setSelectedWeek(week, navigate) {
            selectedWeek = Math.min(maximumWeek, Math.max(1, Number(week) || 1));
            select.value = String(selectedWeek);
            window.AKEUI.refreshSelect(select);
            previous.disabled = selectedWeek <= 1;
            next.disabled = selectedWeek >= maximumWeek;
            diff = changes.get('week' + selectedWeek);
            renderTasks();
            tasksRoot.toggleAttribute('data-version-block', diff?.wholeAdded);
            const common = changes.get('milestones');
            const combined = diff && common ? {
                ...diff, fields: new Map([...diff.fields, ...common.fields]), changes: [...diff.changes, ...common.changes],
                configuration: [...diff.configuration, ...common.configuration]
            } : diff || common;
            showChanges(select.closest('[data-ake-module="weekly_tasks"]'), combined);
            if (navigate) context.navigate(`week${selectedWeek}`);
        }

        try {
            const [tasks, milestones, activities, timeRanges, rewardTable, itemTable] = await Promise.all([
                context.table('ActivityWeeklyTaskTable'),
                context.table('ActivityWeeklyTaskMileStoneTable'),
                context.table('ActivityTable'),
                context.table('TimeRangeTable'),
                context.table('RewardTable'),
                context.table('ItemTable')
            ]);
            if (context.signal.aborted) return;
            changes = await pageChanges('weekly_tasks', {
                ActivityWeeklyTaskTable: tasks, ActivityWeeklyTaskMileStoneTable: milestones, ActivityTable: activities,
                TimeRangeTable: timeRanges, RewardTable: rewardTable, ItemTable: itemTable
            });
            if (context.signal.aborted) return;
            weeklyRows = Object.values(tasks || {}).filter(row => row.activityId === ACTIVITY_ID);
            milestoneRow = milestones?.[ACTIVITY_ID] || {};
            rewards = rewardTable || {};
            items = itemTable || {};
            maximumWeek = Math.max(1, ...weeklyRows.map(row => Number((String(row.taskId).match(/^week(\d+)_/) || [])[1]) || 0));
            const activity = activities?.[ACTIVITY_ID] || {};
            const range = cnRange(timeRanges, activity.timeId);
            openedAt = cnTimestamp(range.open);
            closedAt = cnTimestamp(range.close);
            select.innerHTML = Array.from({ length: maximumWeek }, (_, i) => ({ week: i + 1, diff: changes.get('week' + (i + 1)) }))
                .sort(compareRowChanges)
                .map(({ week, diff }) => `<option value="${week}">${escape(selectLabel(diff, t('weekOption', { week })))}</option>`).join('');
            select.disabled = false;
            const deepLinkWeek = Number((String(context.routeId || '').match(/^week(\d+)$/) || [])[1]);
            renderMilestones();
            updateStatus();
            setSelectedWeek(deepLinkWeek || weekAt(Date.now()), false);
            context.setInterval(updateStatus, 60000);
            context.on(select, 'change', () => setSelectedWeek(select.value, true));
            context.on(previous, 'click', () => setSelectedWeek(selectedWeek - 1, true));
            context.on(next, 'click', () => setSelectedWeek(selectedWeek + 1, true));
            context.on(current, 'click', () => setSelectedWeek(weekAt(Date.now()), true));
        } catch (error) {
            if (!context.signal.aborted) {
                ui.setState(tasksRoot, {
                    state: 'error',
                    density: 'compact',
                    message: t('loadFailed', { message: error.message }, `读取失败：${error.message}`)
                });
            }
        }

        return {};
    }

}
