import { changeTypes } from './version-changes.js';
import { blockAttribute, compareRowChanges, pageChanges, paint, selectLabel, showChanges, taskBadge, taskRank } from './section-changes.js';
import { passLevels, passName, passRewards } from './play-views.js';
import { cnRange, cnTimestamp } from './game-time.js';
import { taskDateRange } from './misc-task-periods.js';

export default function createController(context) {
    'use strict';

    const LABEL_TIME_IDS = Object.freeze({
        bp_task_label_return_01: 'time_bp_return_1'
    });
    const TRACK_REWARD_FIELDS = passRewards;
    const TRACK_FALLBACK_NAMES = Object.freeze({
        0: '基础配给',
        1: '源石配给',
        2: '协议定制'
    });

    return mount(context);

    async function mount(context) {
        const root = context.root;
        const ui = window.AKEUI;
        const t = (key, params, fallback) => window.akeI18n?.t(`modules.misc.protocolPassTasks.${key}`, params, fallback) || fallback || key;
        const escape = context.escapeHtml;
        const text = (value, fallback) => context.text(value, fallback) || fallback || '';
        const seasonSelect = root.querySelector('#miscPassSeason');
        const searchInput = root.querySelector('#miscPassSearch');
        const statusRoot = root.querySelector('#miscPassStatus');
        const labelsRoot = root.querySelector('#miscPassLabels');
        const timelineRoot = root.querySelector('#miscPassTimeline');
        const tasksRoot = root.querySelector('#miscPassTasks');
        const countRoot = root.querySelector('#miscPassCount');
        const levelDetails = root.querySelector('#miscPassLevels');
        const levelContent = levelDetails.querySelector('#miscPassLevelContent');
        levelDetails.querySelector('summary').append(ui.icon('disclosure'));
        if (window.matchMedia('(max-width: 560px)').matches) levelDetails.open = false;
        const page = seasonSelect.closest('[data-ake-module="protocol_pass_tasks"]');
        let changes = new Map();
        let diff;
        let tables;
        let selectedSeason = '';
        let selectedCategory = '';
        let selectedWeek = '';
        let query = '';
        let renderedRewardSeason;

        function showHidden() {
            return window.akeData?.getConfig?.().showHidden === true;
        }

        function rangeFor(timeId) {
            return cnRange(tables.timeRanges, timeId);
        }

        function labelTime(labelId, seasonRange) {
            const timeId = LABEL_TIME_IDS[labelId] || `time_${String(labelId).replace('_task_', '_')}`;
            const label = rangeFor(timeId);
            const starts = [label.open, seasonRange.open].map(cnTimestamp).filter(Number.isFinite);
            const ends = [label.close, seasonRange.close].map(cnTimestamp).filter(Number.isFinite);
            return {
                open: starts.length ? Math.max(...starts) : null,
                close: ends.length ? Math.min(...ends) : null,
                hasLabelRange: Boolean(label.open || label.close)
            };
        }

        function stateFor(range) {
            const now = Date.now();
            if (!range.open && !range.close) return 'unknown';
            if (now < cnTimestamp(range.open)) return 'upcoming';
            if (now >= cnTimestamp(range.close)) return 'closed';
            return 'active';
        }

        function stateLabel(state) {
            if (state === 'unknown') return t('unknownTime', null, '时间未知');
            return state === 'upcoming' ? t('upcoming', null, '尚未开放') : state === 'closed' ? t('closed', null, '已结束') : t('active', null, '开放中');
        }

        function statusBadge(state) {
            return { label: stateLabel(state), tone: state === 'active' ? 'accent' : 'muted' };
        }

        function rewardBundles(rewardId) {
            const reward = tables.rewards?.[rewardId] || {};
            return [...(reward.itemBundles || []), ...(reward.probItemBundles || [])];
        }

        function renderRewardId(rewardId) {
            if (!rewardId) return ui.badge({ label: t('noReward', null, '无奖励'), tone: 'muted' });
            const bundles = rewardBundles(rewardId);
            if (!bundles.length) {
                return showHidden()
                    ? ui.element('code', null, rewardId)
                    : ui.badge({ label: t('rewardUnavailable', null, '奖励配置不可用'), tone: 'muted' });
            }
            const list = ui.element('div', 'ake-ui-material__items');
            for (const bundle of bundles) {
                const item = tables.items?.[bundle.id] || {};
                const name = text(item.name, showHidden() && bundle.id ? bundle.id : t('unnamedItem', null, '未命名物品'));
                const icon = item.iconId || (showHidden() ? bundle.id : '');
                const content = ui.materialItem({
                    variant: 'compact',
                    rarity: item.rarity,
                    name,
                    icon: icon ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${encodeURIComponent(icon)}.png` : '',
                    count: Number(bundle.count || 0).toLocaleString()
                });
                list.append(ui.entryLink({ plugin: 'v3_item', id: bundle.id, label: name, content }) || content);
            }
            return list;
        }

        function rewardTracks() {
            const byType = new Map(Object.values(tables.tracks || {}).map(track => [Number(track.trackType), track]));
            return Object.entries(TRACK_REWARD_FIELDS).map(([type, rewardField]) => {
                const numericType = Number(type);
                const track = byType.get(numericType) || {};
                return {
                    rewardField,
                    name: text(track.name, TRACK_FALLBACK_NAMES[numericType])
                };
            });
        }

        function seasonGroups(seasonId) {
            return Object.values(tables.groups || {}).filter(group => String(group.groupId || '').startsWith(`${seasonId}_`));
        }

        function parentLabelMap() {
            return Object.fromEntries(Object.entries(tables.subLabelMap || {}).map(([subId, row]) => [subId, row.parentLabelId]));
        }

        function categoriesFor(seasonId) {
            const parents = parentLabelMap();
            const groups = seasonGroups(seasonId);
            const seen = new Map();
            groups.forEach(group => {
                const categoryId = parents[group.labelId] || group.labelId;
                if (!seen.has(categoryId)) {
                    const label = tables.labels?.[categoryId] || {};
                    seen.set(categoryId, { id: categoryId, label, sortId: Number(label.sortId ?? group.sortId ?? 999) });
                }
            });
            return [...seen.values()].sort((a, b) => a.sortId - b.sortId || a.id.localeCompare(b.id));
        }

        function tasksForCategory(seasonId, categoryId) {
            const parents = parentLabelMap();
            const groupIds = new Set(seasonGroups(seasonId)
                .filter(group => (parents[group.labelId] || group.labelId) === categoryId)
                .map(group => group.groupId));
            return Object.values(tables.tasks || {}).filter(task => groupIds.has(task.groupId));
        }

        function formattedTaskName(task) {
            return passName(task, tables.conditions, showHidden() ? task.taskId : t('unnamedTask', null, '任务描述不可用'));
        }

        function renderStatus() {
            const season = tables.seasons?.[selectedSeason] || {};
            const range = rangeFor(`time_${selectedSeason}`);
            const state = stateFor(range);
            const period = ui.element('span', 'misc-task-status__time');
            const dates = taskDateRange(range.open, range.close);
            period.append(diff?.fields.has('period') ? ui.fragment(paint(diff, 'period', escape(dates?.textContent || ''), escape))
                : dates || t('unknownTime', null, '时间未知'), ' · ', window.akeI18n.t('gameTime.zone'));
            statusRoot.replaceChildren(
                ui.badge(statusBadge(state)),
                period,
                ui.badge({ label: ui.fragment(paint(diff, 'max', escape(t('maxLevel', { level: season.maxLevel || 0 })), level => escape(t('maxLevel', { level })))) })
            );
        }

        function categoryChanges(category) {
            const types = tasksForCategory(selectedSeason, category.id).map(task => diff?.tasks.get(String(task.taskId)));
            return { changeTypes: changeTypes(types.includes('added'), types.includes('modified')) };
        }

        function renderTabs(categories) {
            labelsRoot.replaceChildren();
            if (!categories.length) return;
            labelsRoot.append(ui.tabs({
                role: 'group',
                variant: 'underline',
                label: t('taskCategory', null, '任务类别'),
                items: categories.map(category => ({
                    label: selectLabel(category.diff,
                        text(category.label.name, t('taskCategory', null, '任务类别'))),
                    active: category.id === selectedCategory,
                    attributes: { 'data-category-id': category.id }
                }))
            }));
        }

        function weekButton({ title, period, state, id }) {
            const label = document.createDocumentFragment();
            label.append(ui.element('b', null, ui.fragment(context.parseText(title))));
            if (state) label.append(ui.badge(statusBadge(state)));
            if (period) label.append(ui.element('small', null, period));
            return ui.filterButton({ label, attributes: { 'data-week-label': id, 'data-ake-filter-value': id }, pressed: selectedWeek === id });
        }

        function renderTimeline() {
            const seasonRange = rangeFor(`time_${selectedSeason}`);
            const parents = parentLabelMap();
            const labels = seasonGroups(selectedSeason)
                .filter(group => (parents[group.labelId] || group.labelId) === selectedCategory)
                .map(group => tables.labels?.[group.labelId] || { labelId: group.labelId, name: group.name })
                .filter((label, index, rows) => rows.findIndex(other => other.labelId === label.labelId) === index)
                .sort((a, b) => Number(a.sortId || 0) - Number(b.sortId || 0));
            if (!labels.length) {
                selectedWeek = '';
                timelineRoot.replaceChildren();
                return;
            }
            if (selectedWeek && !labels.some(label => label.labelId === selectedWeek)) selectedWeek = '';
            const weeks = labels.map((label, index) => {
                const range = labelTime(label.labelId, seasonRange);
                const state = stateFor(range);
                const date = taskDateRange(range.open, range.close);
                const period = date && (range.hasLabelRange ? date : t('seasonPeriod', { time: date.textContent }, `赛季时段 ${date.textContent}`));
                const fallback = labels.length === 1 ? t('taskCategory', null, '任务类别') : t('week', { week: index + 1 }, `第 ${index + 1} 周`);
                return { title: text(label.name, fallback), period, state, id: label.labelId };
            });
            if (weeks.length === 1) {
                const { title, period, state } = weeks[0];
                timelineRoot.replaceChildren(ui.card({ density: 'compact', header: { title, subtitle: period, badges: [statusBadge(state)] } }));
                return;
            }
            timelineRoot.replaceChildren(weekButton({ title: t('allWeeks', null, '全部周次'), id: '' }), ...weeks.map(weekButton));
            timelineRoot.scrollLeft = 0;
        }

        function renderTasks() {
            const seasonRange = rangeFor(`time_${selectedSeason}`);
            const lowerQuery = query.trim().toLocaleLowerCase();
            const rows = tasksForCategory(selectedSeason, selectedCategory)
                .filter(task => !selectedWeek || tables.groups?.[task.groupId]?.labelId === selectedWeek)
                .filter(task => !lowerQuery || window.AKEModuleSearch.matches(`${formattedTaskName(task)}${showHidden() ? ` ${task.taskId}` : ''}`, lowerQuery))
                .sort((a, b) => taskRank(diff, a) - taskRank(diff, b) || Number(a.sortId || 0) - Number(b.sortId || 0));
            countRoot.textContent = t('taskCount', { count: rows.length }, `${rows.length} 项`);
            if (!rows.length) {
                ui.setState(tasksRoot, { density: 'compact', message: t('noTasks', null, '没有匹配的任务') });
                return;
            }
            tasksRoot.innerHTML = rows.map(task => {
                const group = tables.groups?.[task.groupId] || {};
                const label = tables.labels?.[group.labelId] || {};
                const key = 'task/' + task.taskId + '/';
                const mark = (name, html, format) => paint(diff, key + name, html, format);
                const exp = value => '+' + Number(value).toLocaleString() + ' EXP';
                const release = labelTime(label.labelId || group.labelId, seasonRange);
                const releaseState = stateFor(release);
                const conditions = (task.conditionIds || []).map(id => ({ id, target: tables.conditions?.[id]?.progressToCompare }));
                return `<article class="ake-ui-card" data-ake-component="card" data-density="regular"${blockAttribute(diff, key)}${showHidden() ? ` data-task-id="${escape(task.taskId)}"` : ''}>
                  <div class="ake-ui-card__content">
                    <div class="ake-ui-card__badges">
                        ${taskBadge(diff, task)}
                        ${ui.badge(statusBadge(releaseState)).outerHTML}
                        ${ui.badge({ label: ui.fragment(mark('exp', exp(task.addexp || 0), exp)) }).outerHTML}
                    </div>
                    <h4 class="ake-ui-card__title">${mark('name', context.parseText(formattedTaskName(task)), value => context.parseText(value))}</h4>
                    ${showHidden() && conditions.length ? `<div class="ake-ui-card__badges">${conditions.map(condition => {
                        const value = Number(condition.target || 0).toLocaleString();
                        return ui.badge({ label: t('conditionTarget', { value }, `目标 ${value}`), title: condition.id }).outerHTML;
                    }).join('')}</div>` : ''}
                    <footer class="ake-ui-card__footer">
                        ${ui.filterBadge('miscPassTimeline', group.labelId, { label: ui.fragment(mark('label', escape(text(label.name, t('taskCategory', null, '任务类别'))), escape)) }).outerHTML}
                        <span>${mark('op', escape(t('operationType', { type: task.opType })), escape)}</span>
                        <span>${mark('gate', task.defaultEnable ? '' : escape(t('conditionGated')), escape)}</span>
                    </footer>
                  </div>
                </article>`;
            }).join('');
        }

        function renderLevels() {
            const season = tables.seasons?.[selectedSeason] || {};
            const levels = passLevels(season, tables.levels, tables.overrideLevels);
            const tracks = rewardTracks();
            if (!levels.length) {
                levelContent.replaceChildren(ui.stateView({ density: 'compact', message: t('noLevels', null, '没有等级配置') }));
                return;
            }
            const columns = ui.element('div', 'misc-pass-reward-tracks');
            columns.append(...tracks.map(track => ui.element('span', null, track.name)));
            const header = ui.progressionRow({
                className: 'misc-pass-level-heading',
                attributes: { 'aria-hidden': 'true' },
                stage: t('levelColumn', null, '等级'),
                content: columns
            });
            const rows = levels.map(level => {
                const key = 'level/' + level.level + '/';
                const exp = value => Number(value).toLocaleString() + ' EXP';
                const label = level.isRecurring
                    ? t('recurringLevel', { level: level.level }, `${level.level}+ 循环`)
                    : t('level', { level: level.level }, `等级 ${level.level}`);
                const stage = document.createDocumentFragment();
                stage.append(ui.element('b', null, label), ui.element('small', null, ui.fragment(paint(diff, key + 'exp', exp(level.levelExp || 0), exp))));
                if (level.isMilestone || diff?.fields.has(key + 'milestone')) stage.append(ui.badge({
                    label: ui.fragment(paint(diff, key + 'milestone', level.isMilestone ? escape(t('milestone')) : '', escape)), tone: 'accent'
                }));
                const content = ui.element('div', 'misc-pass-reward-tracks');
                for (const track of tracks) {
                    const cell = ui.element('div', 'misc-pass-reward-track');
                    cell.setAttribute('role', 'group');
                    cell.setAttribute('aria-label', track.name);
                    const name = ui.element('strong', 'misc-pass-reward-track__name', track.name);
                    name.setAttribute('aria-hidden', 'true');
                    const reward = renderRewardId(level[track.rewardField]);
                    cell.append(name, diff?.fields.has(key + track.rewardField)
                        ? ui.fragment(paint(diff, key + track.rewardField, reward.outerHTML)) : reward);
                    content.append(cell);
                }
                return { element: 'article', stage, content };
            });
            levelContent.replaceChildren(ui.progressionList({ rows: [header, ...rows] }));
        }

        function renderSeason() {
            diff = changes.get(selectedSeason);
            const categories = categoriesFor(selectedSeason);
            if (diff?.tasks.size) {
                for (const category of categories) category.diff = categoryChanges(category);
                categories.sort(compareRowChanges);
            }
            selectedCategory = categories.some(category => category.id === selectedCategory) ? selectedCategory : categories[0]?.id || '';
            renderStatus();
            renderTabs(categories);
            renderTimeline();
            renderTasks();
            if (renderedRewardSeason !== selectedSeason) {
                levelContent.replaceChildren();
                renderedRewardSeason = undefined;
            }
            renderLevelsWhenOpen();
            tasksRoot.toggleAttribute('data-version-block', diff?.wholeAdded);
            levelDetails.toggleAttribute('data-version-block', diff?.wholeAdded);
            showChanges(page, diff);
        }

        function renderLevelsWhenOpen() {
            if ((!levelDetails.open && !diff?.fields.size) || renderedRewardSeason === selectedSeason) return;
            renderLevels();
            renderedRewardSeason = selectedSeason;
        }

        try {
            const names = ['BattlePassSeasonTable', 'BattlePassTaskLabelTable', 'BattlePassTaskSubLabelMapTable', 'BattlePassTaskGroupTable', 'BattlePassTaskTable', 'BattlePassConditionTable', 'BattlePassLevelTable', 'BattlePassOverrideLevelTable', 'BattlePassTrackTable', 'TimeRangeTable', 'RewardTable', 'ItemTable'];
            const values = await Promise.all(names.map(name => context.table(name)));
            if (context.signal.aborted) return;
            tables = Object.fromEntries(names.map((name, index) => [name, values[index] || {}]));
            changes = await pageChanges('protocol_pass_tasks', tables);
            if (context.signal.aborted) return;
            tables = {
                seasons: tables.BattlePassSeasonTable, labels: tables.BattlePassTaskLabelTable,
                subLabelMap: tables.BattlePassTaskSubLabelMapTable,
                groups: tables.BattlePassTaskGroupTable, tasks: tables.BattlePassTaskTable,
                conditions: tables.BattlePassConditionTable, levels: tables.BattlePassLevelTable,
                overrideLevels: tables.BattlePassOverrideLevelTable, tracks: tables.BattlePassTrackTable,
                timeRanges: tables.TimeRangeTable, rewards: tables.RewardTable, items: tables.ItemTable
            };
            const seasons = Object.values(tables.seasons).sort((a, b) => String(a.id).localeCompare(String(b.id)));
            if (!seasons.length) throw new Error(t('missingSeasonTable', null, '通行证赛季表为空'));
            const active = seasons.find(season => stateFor(rangeFor(`time_${season.id}`)) === 'active');
            const deepLinkSeason = seasons.find(season => season.id === context.routeId);
            selectedSeason = (deepLinkSeason || active || seasons[seasons.length - 1]).id;
            seasonSelect.innerHTML = seasons.map((season, index) => ({ season, index, diff: changes.get(season.id) }))
                .sort(compareRowChanges)
                .map(({ season, index, diff }) => `<option value="${index}">${escape(selectLabel(diff, text(season.name, showHidden() ? season.id : t('seasonNumber', { number: index + 1 }))))}</option>`).join('');
            seasonSelect.value = String(Math.max(0, seasons.findIndex(season => season.id === selectedSeason)));
            seasonSelect.disabled = false;
            ui.refreshSelect(seasonSelect);
            searchInput.placeholder = showHidden() ? t('searchPlaceholder', null, '任务名称或 ID') : t('searchNamePlaceholder', null, '任务名称');
            renderSeason();
            context.on(levelDetails, 'toggle', renderLevelsWhenOpen);
            context.on(seasonSelect, 'change', () => {
                selectedSeason = seasons[Number(seasonSelect.value)]?.id || selectedSeason;
                selectedCategory = '';
                selectedWeek = '';
                context.navigate(selectedSeason);
                renderSeason();
            });
            context.on(labelsRoot, 'click', event => {
                const button = event.target.closest('button[data-category-id]');
                if (!button || button.dataset.categoryId === selectedCategory) return;
                selectedCategory = button.dataset.categoryId;
                selectedWeek = '';
                for (const option of labelsRoot.querySelectorAll('button[data-category-id]')) {
                    ui.setFilterButtonPressed(option, option === button);
                }
                renderTimeline();
                renderTasks();
                showChanges(page, diff);
            });
            context.on(timelineRoot, 'click', event => {
                const button = event.target.closest('button[data-week-label]');
                if (!button) return;
                selectedWeek = button.dataset.weekLabel === selectedWeek ? '' : button.dataset.weekLabel;
                for (const option of timelineRoot.querySelectorAll('button[data-week-label]')) {
                    ui.setFilterButtonPressed(option, option.dataset.weekLabel === selectedWeek);
                }
                renderTasks();
                showChanges(page, diff);
            });
            context.on(searchInput, 'input', () => {
                query = searchInput.value;
                renderTasks();
                showChanges(page, diff);
            });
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
