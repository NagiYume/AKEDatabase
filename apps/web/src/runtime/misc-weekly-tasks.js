import { cnRange, cnTimestamp, formatCnRange, formatCnTime } from './game-time.js';

export default function createController(context) {
    'use strict';

    const MODULE_ID = 'weekly_tasks';
    const ACTIVITY_ID = 'activity_weekly_task_1';
    const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

    return mount(context);

    async function mount(context) {
        const root = context.root;
        const t = (key, params, fallback) => window.akeI18n?.t(`modules.misc.weeklyTasks.${key}`, params, fallback) || fallback || key;
        const status = root.querySelector('#miscWeeklyStatus');
        const select = root.querySelector('#miscWeeklySelect');
        const previous = root.querySelector('#miscWeeklyPrevious');
        const next = root.querySelector('#miscWeeklyNext');
        const current = root.querySelector('#miscWeeklyCurrent');
        const milestonesRoot = root.querySelector('#miscWeeklyMilestones');
        const tasksRoot = root.querySelector('#miscWeeklyTasks');
        const countRoot = root.querySelector('#miscWeeklyCount');
        let selectedWeek = 1;
        let maximumWeek = 1;
        let openedAt = NaN;
        let closedAt = NaN;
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
            return close > open ? formatCnRange(open, close) : '';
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
            if (!bundles.length) return `<span class="misc-task-chip">${escape(showHidden() && rewardId ? rewardId : t(rewardId ? 'rewardUnavailable' : 'noReward', null, rewardId ? '奖励配置不可用' : '无奖励'))}</span>`;
            return bundles.map(bundle => {
                const item = items[bundle.id] || {};
                const name = text(item.name, showHidden() ? bundle.id : t('unnamedItem', null, '未命名物品'));
                const icon = item.iconId || (showHidden() ? bundle.id : '');
                return window.AKEUI.entryLinkHtml({ plugin: 'v3_item', id: bundle.id, label: name, className: 'misc-reward', title: showHidden() ? bundle.id : '', contentHtml: `${icon ? `<img src="/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${escape(icon)}.png" alt="">` : ''}<span>${escape(name)}</span><b>x${Number(bundle.count || 0).toLocaleString()}</b>` });
            }).join('');
        }

        function displayTarget(task) {
            const value = Number(task.progressToCompare || 0) * Number(task.displayFactor == null ? 1 : task.displayFactor);
            return Number.isInteger(value) ? value.toLocaleString() : value.toLocaleString(undefined, { maximumFractionDigits: 3 });
        }

        function taskDescription(task) {
            const target = displayTarget(task);
            const raw = text(task.desc, showHidden() ? task.taskId : t('unnamedTask', null, '任务描述不可用'));
            let used = false;
            const formatted = raw.replace(/%[-+0-9.]*[dfs]/g, () => {
                if (used) return target;
                used = true;
                return target;
            });
            return context.parseText(formatted || (showHidden() ? task.taskId : t('unnamedTask', null, '任务描述不可用')));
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
                ${activityRange ? `<span class="misc-task-status__time">${escape(t('activityPeriod', { time: activityRange }, `活动时段 ${activityRange}`))} · ${escape(window.akeI18n.t('gameTime.zone'))}</span>` : ''}
                ${reset ? `<span class="misc-task-status__time">${escape(reset)}</span>` : ''}`;
        }

        function renderMilestones() {
            const entries = Object.entries(milestoneRow.mileStones || {}).sort((a, b) => Number(a[1].score || 0) - Number(b[1].score || 0));
            milestonesRoot.innerHTML = entries.length ? entries.map(([id, milestone]) => `
                <article class="misc-milestone"${showHidden() ? ` title="${escape(id)}"` : ''}>
                    <span class="misc-milestone__score">${escape(t('points', { count: milestone.score }, `${milestone.score} 分`))}</span>
                    <div class="misc-task-rewards">${renderReward(milestone.rewardId)}</div>
                </article>`).join('') : `<div class="misc-task-empty">${escape(t('noMilestones', null, '没有里程碑配置'))}</div>`;
        }

        function renderTasks() {
            const rows = weeklyRows.filter(task => Number((String(task.taskId).match(/^week(\d+)_/) || [])[1]) === selectedWeek)
                .sort((a, b) => Number(a.sortId || 0) - Number(b.sortId || 0));
            const totalScore = rows.reduce((sum, task) => sum + Number(task.score || 0), 0);
            countRoot.textContent = t('taskCount', { count: rows.length, score: totalScore }, `${rows.length} 项 · 可得 ${totalScore} 分`);
            const selectedRange = weekRange(selectedWeek);
            if (selectedRange) {
                countRoot.textContent += ` · ${selectedRange}`;
            }
            if (!rows.length) {
                tasksRoot.innerHTML = `<div class="ake-ui-state" data-state="empty" data-density="compact">${escape(t('noTasks', null, '该周没有任务配置'))}</div>`;
                return;
            }
            tasksRoot.innerHTML = rows.map(task => `
                <article class="ake-ui-card ${Number(task.score || 0) >= 5 ? 'is-featured' : ''}" data-card-kind="misc-task"${showHidden() ? ` data-task-id="${escape(task.taskId)}"` : ''}>
                    <div class="ake-ui-card__badges">
                        <span class="ake-ui-badge">${escape(t('points', { count: task.score }, `${task.score} 分`))}</span>
                        ${showHidden() ? `<span>${escape(task.taskId)}</span>` : ''}
                    </div>
                    <div class="ake-ui-card__body">${taskDescription(task)}</div>
                    <footer class="ake-ui-card__footer">
                        <span>${escape(t('target', { value: displayTarget(task) }, `目标 ${displayTarget(task)}`))}</span>
                        ${showHidden() && task.jumpId ? `<code>${escape(task.jumpId)}</code>` : ''}
                    </footer>
                </article>`).join('');
        }

        function setSelectedWeek(week, navigate) {
            selectedWeek = Math.min(maximumWeek, Math.max(1, Number(week) || 1));
            select.value = String(selectedWeek);
            previous.disabled = selectedWeek <= 1;
            next.disabled = selectedWeek >= maximumWeek;
            renderTasks();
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
            weeklyRows = Object.values(tasks || {}).filter(row => row.activityId === ACTIVITY_ID);
            milestoneRow = milestones?.[ACTIVITY_ID] || {};
            rewards = rewardTable || {};
            items = itemTable || {};
            maximumWeek = Math.max(1, ...weeklyRows.map(row => Number((String(row.taskId).match(/^week(\d+)_/) || [])[1]) || 0));
            const activity = activities?.[ACTIVITY_ID] || {};
            const range = cnRange(timeRanges, activity.timeId);
            openedAt = cnTimestamp(range.open);
            closedAt = cnTimestamp(range.close);
            select.innerHTML = Array.from({ length: maximumWeek }, (_, index) => `<option value="${index + 1}">${escape(t('weekOption', { week: index + 1 }, `第 ${index + 1} 周`))}</option>`).join('');
            const deepLinkWeek = Number((String(context.routeId || '').match(/^week(\d+)$/) || [])[1]);
            setSelectedWeek(deepLinkWeek || weekAt(Date.now()), false);
            renderMilestones();
            updateStatus();
            context.setInterval(updateStatus, 60000);
            context.on(select, 'change', () => setSelectedWeek(select.value, true));
            context.on(previous, 'click', () => setSelectedWeek(selectedWeek - 1, true));
            context.on(next, 'click', () => setSelectedWeek(selectedWeek + 1, true));
            context.on(current, 'click', () => setSelectedWeek(weekAt(Date.now()), true));
        } catch (error) {
            if (!context.signal.aborted) tasksRoot.innerHTML = `<div class="misc-task-error">${escape(t('loadFailed', { message: error.message }, `读取失败：${error.message}`))}</div>`;
        }

        return {};
    }

}
