import { changedTitle, fieldHtml } from './version-changes.js';
import { gamePlainText, gameTextHtml } from './game-text.js';
import { closeDirectoryDrawer } from './directory-drawer.js'
import { cnRange, cnTimestamp, formatCnRange, formatCnRangeParts } from './game-time.js'

export default function initialize() {
        let pendingRouteId = window.__deepLinkId;
        window.__deepLinkId = null;
        const t = window.akeI18n.scope('modules.activity');
        const commonT = window.akeI18n.scope('common');
        let allActivities = [];
        let rawAllActivities = [];
        let activeActivityId = null;
        const listeners = new AbortController();
        const narrowLayout = window.matchMedia('(max-width: 800px)');
        let manifestRequest = 0;
        let detailRequest = 0;
        let searchTerm = '';
        let selectedTagIds = new Set();
        let selectedStatus = null;
        let gachaMode = false;
        let gachaButton;

        const IMAGE_BASE_PATH = '/public/images/';

        function getCurrentShowHidden() {
            return window.akeData?.getConfig().showHidden ?? false;
        }

        function activityName(activity) {
            return activity?.name || (getCurrentShowHidden() ? activity?.activityId || '' : t('unnamedActivity'));
        }

        function parseText(text) {
            return window.parseText(text, IMAGE_BASE_PATH);
        }

        function setGachaMode(active) {
            gachaMode = active;
            gachaButton?.setAttribute('aria-pressed', String(active));
        }

        async function renderGachaRecords() {
            const detail = document.getElementById('activityDetail');
            const list = document.getElementById('activityList');
            if (!detail || !window.AKEV3?.table) return;
            const request = ++detailRequest;
            setGachaMode(true);
            closeDirectoryDrawer(list);
            hideTimelineTooltip();
            detail.scrollTop = 0;
            detail.innerHTML = `<div class="ake-ui-state" data-state="loading">${t('loading')}</div>`;
            try {
                const [chars, weapons, times, jumps, activities] = await Promise.all([
                    window.AKEV3.table('GachaCharPoolTable'), window.AKEV3.table('GachaWeaponPoolTable'), window.AKEV3.table('TimeRangeTable'),
                    window.AKEV3.table('SystemJumpTable', undefined, { optional: true }), window.AKEV3.table('ActivityTable')
                ]);
                if (request !== detailRequest || !detail.isConnected) return;
                const records = [];
                const add = (type, poolId, row, kind, timeId) => {
                    records.push({ type, poolId, kind, name: row.name?.text || (getCurrentShowHidden() ? poolId : t('unnamedPool')), ...cnRange(times, timeId) });
                };
                Object.entries(chars || {}).forEach(([id, row]) => {
                    const jump = jumps[row.trialActivityJumpId];
                    let trialId;
                    if (jump?.phaseId === 'ActivityCenter' && jump.phaseArgs) {
                        try { trialId = JSON.parse(jump.phaseArgs).activityId; } catch { /* No usable activity link. */ }
                    }
                    add(t('gacha.character'), id, row, t('periods.trial'), activities[trialId]?.timeId);
                });
                Object.entries(weapons || {}).forEach(([id, row]) => add(t('gacha.weapon'), id, row, t('periods.featured'), row.clientTopTimeId));
                records.sort((a, b) => (cnTimestamp(a.open) || Infinity) - (cnTimestamp(b.open) || Infinity) || a.poolId.localeCompare(b.poolId));
                detail.innerHTML = `
                    <article class="ake-ui-detail" data-detail-kind="gacha">
                        <section class="ake-ui-section">
                            <div class="ake-ui-section__header"><h2 class="ake-ui-section__title" id="activity-gacha-heading">${t('gachaRecords')}</h2></div>
                            <div class="ake-ui-table-shell" role="region" aria-labelledby="activity-gacha-heading" tabindex="0">
                                <table class="ake-ui-table">
                                    <thead><tr><th>${t('gacha.type')}</th><th>${t('gacha.pool')}</th><th>${t('periods.schedule')}</th></tr></thead>
                                    <tbody>${records.map(renderGachaRecord).join('')}</tbody>
                                </table>
                            </div>
                        </section>
                    </article>`;
                const heading = detail.querySelector('.ake-ui-section__header');
                heading.appendChild(gachaBackButton());
                const timeline = renderGachaTimeline(records);
                if (timeline) heading.after(timeline);
            } catch (error) {
                if (request !== detailRequest || !detail.isConnected) return;
                window.AKEUI.setState(detail, { state: 'error', message: t('loadFailed', { message: error.message }), action: gachaBackButton() });
            }
        }

        function renderGachaRecord(row) {
            const period = formatCnRangeParts(row.open, row.close);
            const schedule = period.length
                ? `<span class="activity-gacha-period-kind">${row.kind}</span><span class="activity-gacha-period">${period.map(value => `<span>${value}</span>`).join(' ')}</span>`
                : '—';
            return `<tr>
                <td>${row.type}</td>
                <td>${parseText(row.name)}<span class="activity-gacha-type">${row.type}</span></td>
                <td>${schedule}</td>
            </tr>`;
        }

        function gachaBackButton() {
            const back = window.AKEUI.element('button', 'ake-ui-button ake-ui-button--secondary activity-gacha-control', t('overview.title'));
            back.type = 'button';
            back.addEventListener('click', showActivityOverview);
            return back;
        }

        function showActivityOverview() {
            clearActivitySelection();
            renderActivityList();
        }

        function clearActivitySelection() {
            activeActivityId = null;
            window.__akeRouter?.updateUrl('v3_activity');
        }

        function getActivityStatus(openTime, closeTime) {
            const now = Date.now();
            const open = cnTimestamp(openTime);
            const close = cnTimestamp(closeTime);
            if (now < open) return { text: t('statuses.upcoming'), class: 'status-upcoming' };
            if (now >= close) return { text: t('statuses.closed'), class: 'status-closed' };
            if (!Number.isFinite(close) && Number.isFinite(open)) return { text: t('statuses.permanent'), class: 'status-permanent' };
            if (!Number.isFinite(open) && !Number.isFinite(close)) return { text: '—', class: 'status-unknown' };
            return { text: t('statuses.active'), class: 'status-active' };
        }

        function getCountdownText(targetTimeStr, isEnd = false) {
            if (!targetTimeStr) return '';
            const target = cnTimestamp(targetTimeStr);
            const now = Date.now();
            if (isNaN(target)) return '';
            const diff = target - now;
            if (diff <= 0) return isEnd ? t('countdown.ended') : t('countdown.started');
            const days = Math.floor(diff / (1000 * 60 * 60 * 24));
            const hours = Math.floor((diff % (86400000)) / (1000 * 60 * 60));
            const minutes = Math.floor((diff % (3600000)) / (1000 * 60));
            const parts = [];
            if (days > 0) parts.push(commonT('time.days', { count: days }));
            if (hours > 0 || days > 0) parts.push(commonT('time.hours', { count: hours }));
            parts.push(commonT('time.minutes', { count: minutes }));
            const duration = parts.join(t('countdown.unitSeparator'));
            return isEnd ? t('countdown.untilEnd', { duration }) : t('countdown.untilStart', { duration });
        }

        function filterActivities(activities) {
            return activities.filter(act => {
                if (searchTerm) {
                    const term = searchTerm.toLowerCase();
                    const nameMatch = act.name && window.AKEModuleSearch.matches(act.name, term);
                    const idMatch = act.activityId && window.AKEModuleSearch.matches(act.activityId, term);
                    if (!nameMatch && !idMatch) return false;
                }
                if (selectedTagIds.size > 0 && !(act.tags || []).some(tag => selectedTagIds.has(tag.tagId))) return false;
                if (selectedStatus) {
                    const status = getActivityStatus(act.openTime, act.closeTime);
                    if (status.class !== selectedStatus) return false;
                }
                return true;
            });
        }

        function updateFilterSummary() {
            const filterPanel = document.getElementById('activityFilterBar');
            const count = selectedTagIds.size + (selectedStatus ? 1 : 0);
            window.AKEUI?.updateFilterPanel(filterPanel, {
                summary: count ? commonT('filterCount', { count }) : commonT('filter')
            });
        }

        function resetFilters() {
            searchTerm = '';
            const searchInput = document.getElementById('activitySearchInput');
            if (searchInput) searchInput.value = '';
            selectedTagIds.clear();
            selectedStatus = null;
        }

        function activityTagPresentation(tag) {
            const label = tag.name || (getCurrentShowHidden() ? tag.tagId : t('unnamedTag'));
            if (!/^[\da-f]{6}$/i.test(tag.bgColor || '')) return { label };
            const backgroundColor = `#${tag.bgColor}`;
            const [red, green, blue] = tag.bgColor.match(/../g).map(channel => parseInt(channel, 16));
            const color = 0.299 * red + 0.587 * green + 0.114 * blue >= 128 ? '#111' : '#fff';
            return { label, attributes: { style: `background-color:${backgroundColor};color:${color}` } };
        }

        function generateTypeButtons() {
            const container = document.getElementById('activityTypeFilter');
            if (!container) return;
            const tags = new Map();
            allActivities.forEach(activity => (activity.tags || []).forEach(tag => {
                if (!tags.has(tag.tagId)) tags.set(tag.tagId, tag);
            }));
            container.innerHTML = '';
            tags.forEach(tag => {
                const { label, attributes } = activityTagPresentation(tag);
                const btn = window.AKEUI.filterButton({
                    label,
                    pressed: selectedTagIds.has(tag.tagId),
                    attributes: { ...attributes, 'data-ake-filter-value': tag.tagId },
                    onChange: pressed => {
                        pressed ? selectedTagIds.add(tag.tagId) : selectedTagIds.delete(tag.tagId);
                        updateFilterSummary();
                        renderActivityList();
                    }
                });
                container.appendChild(btn);
            });
            updateFilterSummary();
        }

        function generateStatusButtons() {
            const container = document.getElementById('activityStatusFilter');
            if (!container) return;
            const statuses = [
                { value: null, label: commonT('all') },
                { value: 'status-active', label: t('statuses.active') },
                { value: 'status-upcoming', label: t('statuses.upcoming') },
                { value: 'status-closed', label: t('statuses.closed') },
                { value: 'status-permanent', label: t('statuses.permanent') }
            ];
            container.innerHTML = '';
            statuses.forEach(s => {
                const btn = window.AKEUI.filterButton({
                    label: s.label,
                    pressed: selectedStatus === s.value,
                    mode: 'single',
                    attributes: { 'data-ake-filter-value': s.value ?? '' },
                    onChange: () => {
                        selectedStatus = s.value;
                        updateFilterSummary();
                        renderActivityList();
                    }
                });
                container.appendChild(btn);
            });
            updateFilterSummary();
        }

        const TIMELINE_DAY_MS = 24 * 60 * 60 * 1000;
        const TIMELINE_DAY_WIDTH = 28;
        const TIMELINE_WEEK_MS = 7 * TIMELINE_DAY_MS;
        const GACHA_TIMELINE_WEEK_WIDTH = 20;
        const TIMELINE_PAST_DAYS = 14;
        const TIMELINE_FUTURE_DAYS = 90;

        function getTimelineTooltip() {
            let tooltip = document.getElementById('activityTimelineTooltip');
            if (tooltip) return tooltip;
            tooltip = document.createElement('div');
            tooltip.id = 'activityTimelineTooltip';
            tooltip.className = 'activity-timeline-tooltip';
            tooltip.hidden = true;
            document.body.appendChild(tooltip);
            return tooltip;
        }

        function positionTimelineTooltip(tooltip, x, y) {
            const gap = 12;
            const maxLeft = window.innerWidth - tooltip.offsetWidth - 8;
            const maxTop = window.innerHeight - tooltip.offsetHeight - 8;
            tooltip.style.left = `${Math.max(8, Math.min(x + gap, maxLeft))}px`;
            tooltip.style.top = `${Math.max(8, Math.min(y + gap, maxTop))}px`;
        }

        function showTimelineTooltip(item, x, y) {
            const tooltip = getTimelineTooltip();
            tooltip.replaceChildren(window.AKEUI.fragment(gameTextHtml(`${activityName(item)}\n${item.periodLabel || t('periods.open')} · ${formatCnRange(item.openTime, item.closeTime)}`)));
            tooltip.hidden = false;
            positionTimelineTooltip(tooltip, x, y);
        }

        function hideTimelineTooltip() {
            const tooltip = document.getElementById('activityTimelineTooltip');
            if (tooltip) tooltip.hidden = true;
        }

        function parseActivityTime(value) {
            if (!value) return null;
            const date = new Date(cnTimestamp(value));
            return Number.isNaN(date.getTime()) ? null : date;
        }

        function startOfDay(value) {
            const offset = 8 * 60 * 60 * 1000;
            return new Date(Math.floor((Number(value) + offset) / TIMELINE_DAY_MS) * TIMELINE_DAY_MS - offset);
        }

        function startOfWeek(value) {
            const date = startOfDay(value);
            const weekday = new Date(date.getTime() + 8 * 60 * 60 * 1000).getUTCDay();
            return new Date(date.getTime() - (weekday + 6) % 7 * TIMELINE_DAY_MS);
        }

        function timelineLocale() {
            const language = window.akeData?.getLanguage?.() || 'CH';
            return { CH: 'zh-CN', TC: 'zh-TW', JP: 'ja-JP', KR: 'ko-KR', EN: 'en-US' }[language] || 'en-US';
        }

        function wrapTimeline(viewport, label, alignViewport) {
            const ui = window.AKEUI;
            const section = ui.element('details', 'ake-ui-details activity-timeline');
            section.open = !narrowLayout.matches;
            const summary = ui.element('summary', null, ui.element('span', null, label));
            summary.appendChild(ui.icon('disclosure'));
            viewport.tabIndex = 0;
            viewport.setAttribute('role', 'region');
            viewport.setAttribute('aria-label', label);
            viewport.addEventListener('scroll', hideTimelineTooltip, { passive: true });
            section.append(summary, viewport);
            if (alignViewport) {
                if (section.open) requestAnimationFrame(alignViewport);
                else section.addEventListener('toggle', () => {
                    if (section.open) alignViewport();
                }, { once: true });
            }
            return section;
        }

        function attachTimelineTooltip(bar, item) {
            bar.addEventListener('pointerenter', event => {
                if (event.pointerType !== 'touch') showTimelineTooltip(item, event.clientX, event.clientY);
            });
            bar.addEventListener('pointermove', event => {
                if (event.pointerType !== 'touch') positionTimelineTooltip(getTimelineTooltip(), event.clientX, event.clientY);
            });
            bar.addEventListener('pointerleave', hideTimelineTooltip);
        }

        function renderGachaTimeline(records) {
            const timed = records.map(record => ({
                record,
                open: parseActivityTime(record.open),
                close: parseActivityTime(record.close)
            })).filter(entry => entry.open && entry.close && entry.close > entry.open);
            if (!timed.length) return null;
            const rangeStart = startOfWeek(Math.min(...timed.map(entry => entry.open.getTime())));
            const rangeEnd = new Date(startOfWeek(Math.max(...timed.map(entry => entry.close.getTime()))).getTime() + TIMELINE_WEEK_MS);
            const weekCount = Math.max(1, Math.ceil((rangeEnd - rangeStart) / TIMELINE_WEEK_MS));
            const viewport = document.createElement('div');
            viewport.className = 'activity-timeline__viewport';
            viewport.style.setProperty('--timeline-days', weekCount);
            viewport.style.setProperty('--timeline-day-width', `${GACHA_TIMELINE_WEEK_WIDTH}px`);
            const canvas = document.createElement('div');
            canvas.className = 'activity-timeline__canvas';
            const axis = document.createElement('div');
            axis.className = 'activity-timeline__axis';
            const locale = timelineLocale();
            let previousMonth = -1;
            let previousYear = -1;
            for (let index = 0; index < weekCount; index += 1) {
                const date = new Date(rangeStart.getTime() + index * TIMELINE_WEEK_MS + 8 * 60 * 60 * 1000);
                const tick = document.createElement('div');
                tick.className = 'activity-timeline__tick';
                const isNewMonth = index === 0 || date.getUTCMonth() !== previousMonth;
                const isNewYear = index === 0 || date.getUTCFullYear() !== previousYear;
                if (isNewMonth) tick.classList.add('is-month-start');
                tick.textContent = new Intl.DateTimeFormat(locale, {
                    timeZone: 'UTC', year: isNewYear ? '2-digit' : undefined,
                    month: isNewMonth ? 'numeric' : undefined,
                    day: '2-digit'
                }).format(date);
                previousMonth = date.getUTCMonth();
                previousYear = date.getUTCFullYear();
                axis.appendChild(tick);
            }
            canvas.appendChild(axis);
            timed.sort((a, b) => a.open - b.open || a.close - b.close).forEach(({ record, open, close }) => {
                const row = document.createElement('div');
                row.className = 'activity-timeline__row';
                const bar = document.createElement('div');
                const offsetWeeks = (open - rangeStart) / TIMELINE_WEEK_MS;
                const durationWeeks = Math.max(1 / 7, (close - open) / TIMELINE_WEEK_MS);
                const typeIndex = record.type === t('gacha.weapon', null, '武库寻访') ? 1 : 0;
                bar.className = `activity-timeline__bar activity-timeline__bar--type-${typeIndex}`;
                bar.style.left = `${offsetWeeks * GACHA_TIMELINE_WEEK_WIDTH}px`;
                bar.style.width = `${durationWeeks * GACHA_TIMELINE_WEEK_WIDTH}px`;
                const title = document.createElement('span');
                title.className = 'activity-timeline__bar-title';
                title.replaceChildren(window.AKEUI.fragment(gameTextHtml(`${record.name} · ${record.kind}`)));
                bar.appendChild(title);
                const tooltipItem = { name: record.name, activityId: record.poolId, openTime: record.open, closeTime: record.close, periodLabel: record.kind };
                attachTimelineTooltip(bar, tooltipItem);
                row.appendChild(bar);
                canvas.appendChild(row);
            });
            viewport.appendChild(canvas);
            return wrapTimeline(viewport, t('gacha.timeline', null, '寻访时间轴'));
        }

        function renderActivityTimeline(items, container) {
            const now = new Date();
            const windowStart = startOfDay(now.getTime() - TIMELINE_PAST_DAYS * TIMELINE_DAY_MS);
            const windowEnd = startOfDay(now.getTime() + (TIMELINE_FUTURE_DAYS + 1) * TIMELINE_DAY_MS);

            const scheduledItems = items.map(item => {
                const start = parseActivityTime(item.openTime);
                const end = parseActivityTime(item.closeTime);
                const open = start || (end && end > windowStart ? windowStart : null);
                return { item, open, close: end };
            });
            const limitedItems = scheduledItems.filter(entry => entry.open && entry.close && entry.close > entry.open);
            const permanentItems = scheduledItems.filter(entry => entry.open && !entry.close);
            let visibleItems = limitedItems.filter(entry => entry.close > windowStart && entry.open < windowEnd);
            const recentPermanentItems = permanentItems.filter(entry => entry.open >= windowStart && entry.open < windowEnd);
            if (!visibleItems.length && !recentPermanentItems.length) {
                visibleItems = limitedItems.sort((a, b) => b.close - a.close).slice(0, 12);
            }
            if (!visibleItems.length && !recentPermanentItems.length) return;

            let rangeStart = windowStart;
            let rangeEnd = windowEnd;
            if (visibleItems.length) {
                const earliestOpen = Math.min(...visibleItems.map(entry => entry.open.getTime()));
                const latestClose = Math.max(...visibleItems.map(entry => entry.close.getTime()));
                const intersects = earliestOpen < windowEnd && latestClose > windowStart;
                rangeStart = startOfDay(intersects ? Math.max(earliestOpen, windowStart.getTime()) : earliestOpen);
                rangeEnd = startOfDay((intersects ? Math.min(latestClose, windowEnd.getTime()) : latestClose) + TIMELINE_DAY_MS);
            }
            visibleItems.push(...permanentItems
                .filter(entry => entry.open >= rangeStart && entry.open < rangeEnd)
                .map(entry => ({ ...entry, close: rangeEnd })));

            visibleItems.sort((a, b) => a.open - b.open || a.close - b.close || String(a.item.name).localeCompare(String(b.item.name), timelineLocale()));
            const dayCount = Math.max(1, Math.ceil((rangeEnd - rangeStart) / TIMELINE_DAY_MS));
            const todayOffset = (now - rangeStart) / TIMELINE_DAY_MS;

            const viewport = document.createElement('div');
            viewport.className = 'activity-timeline__viewport';
            viewport.style.setProperty('--timeline-days', dayCount);
            viewport.style.setProperty('--timeline-day-width', `${TIMELINE_DAY_WIDTH}px`);
            const canvas = document.createElement('div');
            canvas.className = 'activity-timeline__canvas';

            const axis = document.createElement('div');
            axis.className = 'activity-timeline__axis';
            const locale = timelineLocale();
            for (let index = 0; index < dayCount; index += 1) {
                const date = new Date(rangeStart.getTime() + index * TIMELINE_DAY_MS + 8 * 60 * 60 * 1000);
                const tick = document.createElement('div');
                tick.className = 'activity-timeline__tick';
                if (date.getUTCDate() === 1 || index === 0) tick.classList.add('is-month-start');
                if (index === Math.floor(todayOffset)) tick.setAttribute('aria-current', 'date');
                tick.textContent = new Intl.DateTimeFormat(locale, {
                    timeZone: 'UTC', month: date.getUTCDate() === 1 || index === 0 ? 'numeric' : undefined,
                    day: '2-digit'
                }).format(date);
                axis.appendChild(tick);
            }
            canvas.appendChild(axis);

            visibleItems.forEach(({ item, open, close }) => {
                const row = document.createElement('div');
                row.className = 'activity-timeline__row';
                const clippedOpen = Math.max(open.getTime(), rangeStart.getTime());
                const clippedClose = Math.min(close.getTime(), rangeEnd.getTime());
                const offsetDays = Math.max(0, (clippedOpen - rangeStart) / TIMELINE_DAY_MS);
                const durationDays = Math.max(0, (clippedClose - clippedOpen) / TIMELINE_DAY_MS);
                const visibleDurationDays = Math.min(durationDays, dayCount - offsetDays);
                const bar = document.createElement('button');
                bar.type = 'button';
                const typeIndex = Math.abs(Number(item.rawType) || 0) % 5;
                const status = getActivityStatus(item.openTime, item.closeTime);
                bar.className = `activity-timeline__bar activity-timeline__bar--type-${typeIndex} ${status.class}`;
                bar.style.left = `${offsetDays * TIMELINE_DAY_WIDTH}px`;
                bar.style.width = `${visibleDurationDays * TIMELINE_DAY_WIDTH}px`;
                const title = document.createElement('span');
                title.className = 'activity-timeline__bar-title';
                title.replaceChildren(window.AKEUI.fragment(gameTextHtml(activityName(item))));
                bar.appendChild(title);
                if (item.tabImg) {
                    const image = document.createElement('img');
                    image.className = 'activity-timeline__bar-icon';
                    image.src = item.tabImg;
                    image.alt = '';
                    image.loading = 'lazy';
                    bar.appendChild(image);
                }
                bar.setAttribute('aria-label', `${gamePlainText(activityName(item))} · ${formatCnRange(item.openTime, item.closeTime)}`);
                attachTimelineTooltip(bar, item);
                bar.addEventListener('focus', () => {
                    if (!bar.matches(':focus-visible')) return;
                    const rect = bar.getBoundingClientRect();
                    showTimelineTooltip(item, rect.left + Math.min(rect.width, 160), rect.bottom);
                });
                bar.addEventListener('blur', hideTimelineTooltip);
                bar.addEventListener('click', () => {
                    hideTimelineTooltip();
                    activeActivityId = item.activityId;
                    renderActivityList();
                });
                row.appendChild(bar);
                canvas.appendChild(row);
            });

            if (todayOffset >= 0 && todayOffset < dayCount) {
                const marker = document.createElement('div');
                marker.className = 'activity-timeline__today';
                marker.style.setProperty('--today-offset', todayOffset);
                canvas.appendChild(marker);
            }

            viewport.appendChild(canvas);
            const section = wrapTimeline(viewport, t('overview.timeline'), () => {
                if (todayOffset >= 0 && todayOffset < dayCount) {
                    viewport.scrollLeft = Math.max(0, todayOffset * TIMELINE_DAY_WIDTH - viewport.clientWidth * 0.3);
                }
            });
            container.querySelector('.ake-overview-heading[data-level="page"]')?.after(section);
        }

        function renderActivityOverview(items, container) {
            const statusOrder = { 'status-active': 0, 'status-upcoming': 1, 'status-closed': 2, 'status-permanent': 3, 'status-unknown': 4 };
            window.AKEModuleOverview.render(container, {
                title: t('overview.title'), description: `${t('overview.description')} · ${window.akeI18n.t('gameTime.zone')}`,
                variant: 'landscape',
                group: item => { const status = getActivityStatus(item.openTime, item.closeTime); return { id: status.class, name: status.text, order: statusOrder[status.class] }; },
                onReset: () => { activeActivityId = null; },
                afterRender: () => renderActivityTimeline(items, container),
                onSelect: item => { activeActivityId = item.activityId; renderActivityList(); },
                sidebarSelector: item => `.ake-ui-directory__item[data-activity-id="${CSS.escape(item.activityId)}"]`,
                items: items.map(item => {
                    const status = getActivityStatus(item.openTime, item.closeTime);
                    const outlines = { 'status-active': 'status-active', 'status-upcoming': 'status-upcoming', 'status-closed': 'status-closed' };
                    return { ...item, id: item.activityId, name: activityName(item), image: item.tabImg, fallback: t('overview.fallback'), outline: outlines[status.class],
                        tags: (item.tags || []).map(activityTagPresentation),
                        period: formatCnRangeParts(item.openTime, item.closeTime) };
                })
            });
        }

        function createActivityDirectoryItem(activity, options = {}) {
            const status = getActivityStatus(activity.openTime, activity.closeTime);
            const statusKey = status.class.replace('status-', '');
            const item = window.AKEUI.directoryItem({
                layout: 'entity',
                title: activityName(activity),
                shortcutId: activity.activityId,
                id: getCurrentShowHidden() ? activity.activityId : '',
                background: activity.tabImg ? {
                    src: activity.tabImg,
                    alt: '',
                    className: 'activity-item__background'
                } : null,
                meta: [{ label: status.text, kind: `status-${statusKey}` }],
                accent: { type: 'status', value: statusKey },
                active: options.active,
                attributes: {
                    'data-activity-id': activity.activityId
                },
                onSelect: options.onSelect
            });
            window.AKEModuleOverview?.markVersionChange(item, activity);
            return item;
        }

        function renderActivityList() {
            const container = document.getElementById('activityList');
            const detailContainer = document.getElementById('activityDetail');
            if (!container || !detailContainer) return;
            setGachaMode(false);
            hideTimelineTooltip();

            const filtered = filterActivities(allActivities);
            container.innerHTML = '';
            if (filtered.length === 0) {
                detailRequest++;
                window.AKEUI.setState(container, { state: 'empty', message: t('noMatches') });
                window.AKEUI.setState(detailContainer, { state: 'empty', message: t('noMatches') });
                if (activeActivityId) clearActivitySelection();
                detailContainer.scrollTop = 0;
                return;
            }

            filtered.forEach((act, index) => {
                const item = createActivityDirectoryItem(act, {
                    active: act.activityId === activeActivityId
                        || (index === 0 && !activeActivityId && !window.AKEModuleOverview?.isActive('activity')),
                    onSelect: () => {
                        setGachaMode(false);
                        closeDirectoryDrawer(container);
                        window.AKEUI.setDirectoryItemActive(container, item);
                        activeActivityId = act.activityId;
                        if (window.__akeRouter) window.__akeRouter.updateUrl('activity', act.activityId);
                        loadActivityDetail(act, detailContainer);
                    }
                });

                container.appendChild(item);
            });

            if (pendingRouteId) {
                const deepItem = filtered.find(c => c.activityId === pendingRouteId);
                if (deepItem) {
                    activeActivityId = deepItem.activityId;
                } else {
                    const existsInRaw = rawAllActivities.some(c => c.activityId === pendingRouteId);
                    if (window.__akeRouter && window.__akeRouter.onDeepLinkNotFound) {
                        window.__akeRouter.onDeepLinkNotFound(pendingRouteId, existsInRaw);
                    }
                }
                pendingRouteId = null;
            }
            const activeExists = filtered.some(a => a.activityId === activeActivityId);
            if (!activeExists && filtered.length > 0) {
                if (window.AKEModuleOverview?.isActive('activity')) {
                    detailRequest++;
                    if (activeActivityId) clearActivitySelection();
                    renderActivityOverview(filtered, detailContainer);
                    detailContainer.scrollTop = 0;
                    return;
                }
                activeActivityId = filtered[0].activityId;
                const firstItem = container.querySelector('.ake-ui-directory__item');
                if (firstItem) window.AKEUI.setDirectoryItemActive(container, firstItem);
                if (window.__akeRouter) window.__akeRouter.updateUrl('activity', activeActivityId);
                loadActivityDetail(filtered[0], detailContainer);
            } else if (activeExists) {
                const activeAct = filtered.find(a => a.activityId === activeActivityId);
                if (activeAct) {
                    const activeItem = container.querySelector(`.ake-ui-directory__item[data-activity-id="${CSS.escape(activeActivityId)}"]`);
                    if (activeItem) window.AKEUI.setDirectoryItemActive(container, activeItem);
                    if (window.__akeRouter) window.__akeRouter.updateUrl('activity', activeActivityId);
                    loadActivityDetail(activeAct, detailContainer);
                }
            }
        }

        async function loadActivityDetail(activity, container) {
            if (!container) return;
            const request = ++detailRequest;
            hideTimelineTooltip();
            container.scrollTop = 0;
            container.innerHTML = `<div class="ake-ui-state" data-state="loading">${t('loading')}</div>`;
            try {
                const data = await window.AKEV3.detail('activity', activity.activityId);
                if (request !== detailRequest || !container.isConnected) return;
                container.innerHTML = renderDetail(data, activity);
                window.AKEModuleOverview?.renderVersionDiff(container, data);
                window.AKEUI.updateDetailChapters(container);
            } catch (err) {
                if (request !== detailRequest || !container.isConnected) return;
                container.innerHTML = `<div class="ake-ui-state" data-state="error">${t('loadFailed', { message: err.message })}</div>`;
            }
        }

        function renderRewards(rewardList, previous) {
            if (!rewardList || rewardList.length === 0) return `<p>${t('rewards.none')}</p>`;
            let html = '<div class="ake-ui-item-list">';
            rewardList.forEach(reward => {
                const name = reward.name || (getCurrentShowHidden() ? reward.id : t('unnamedItem'));
                const item = window.AKEUI.materialItem({
                    variant: 'compact',
                    className: 'ake-ui-item',
                    element: reward.id ? 'a' : 'span',
                    icon: reward.picpath || '',
                    rarity: reward.rarity,
                    name,
                    count: reward.count,
                    attributes: reward.id ? window.__akeRouter?.entryAttributes?.('v3_item', reward.id, name)
                        || { href: `/?plugin=v3_item&id=${encodeURIComponent(reward.id)}` } : {}
                });
                const count = item?.querySelector('.ake-ui-material__item-count');
                const old = previous?.find(entry => entry.id === reward.id);
                if (count && old?.count != null) count.innerHTML = fieldHtml(old.count, reward.count, value => '×' + Number(value));
                if (item) html += item.outerHTML;
            });
            html += '</div>';
            return html;
        }

        function detailCard({ kind, title, description, meta, rewards, badge, route }) {
            const card = window.AKEUI.card({
                header: { title, badges: badge ? [{ label: badge }] : [] },
                footer: window.AKEUI.fragment(`<div class="stage-rewards">${renderRewards(rewards || [])}</div>`),
                attributes: { 'data-card-kind': kind, 'data-density': 'regular' }
            });
            const content = card.querySelector('.ake-ui-card__content');
            const footer = card.querySelector('.ake-ui-card__footer');
            const heading = card.querySelector('.ake-ui-card__title');
            const titleContent = window.AKEUI.fragment(parseText(title));
            heading.replaceChildren(route?.id
                ? window.AKEUI.entryLink({ plugin: route.plugin, id: route.id, label: title, content: titleContent })
                : titleContent);
            if (description) content.insertBefore(window.AKEUI.element('div', 'ake-ui-card__body', window.AKEUI.fragment(parseText(description))), footer);
            if (meta) content.insertBefore(window.AKEUI.element('div', 'ake-ui-card__meta', meta), footer);
            return card.outerHTML;
        }

        function rewardGroupTitle(group, index) {
            if (group.title) return group.title;
            const titles = {
                checkin: () => t('rewards.day', { day: group.day ?? index + 1 }),
                level: () => t('rewards.level', { level: group.index ?? index + 1 }),
                task: () => t('rewards.task', { index: group.index ?? index + 1 }),
                milestone: () => t('rewards.milestoneScore', { score: group.score }),
                reflowOneTime: () => t('rewards.oneTime'),
                questionnaire: () => t('rewards.questionnaire', { index: group.index ?? index + 1 }),
                trial: () => t('rewards.trial', { index: group.index ?? index + 1 }),
                phase: () => t('rewards.phase', { index: group.index ?? index + 1 }),
                benefit: () => t('rewards.benefit', { index: group.index ?? index + 1 })
            };
            return (titles[group.kind] || titles.task)();
        }

        function windowText(range, period) {
            if (!range?.open && !range?.close) return '';
            const open = !range.open || cnTimestamp(period?.open) > cnTimestamp(range.open) ? period?.open : range.open;
            const close = !range.close || cnTimestamp(period?.close) < cnTimestamp(range.close) ? period?.close : range.close;
            return formatCnRange(open, close);
        }

        function renderRewardGroups(groups, period) {
            if (!groups || groups.length === 0) return '';
            let html = `<section class="ake-ui-section" id="activity-reward-details"><header class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('sections.rewardDetails')}</h3></header><div class="ake-ui-card-grid" data-size="regular">`;
            groups.forEach((group, index) => {
                html += detailCard({ kind: 'activity-reward', title: rewardGroupTitle(group, index), description: group.desc,
                    meta: windowText(group.range, period), rewards: group.rewarddetail, badge: group.keyReward ? t('rewards.keyReward') : '',
                    route: group.relatedCharId ? { plugin: 'v3_character', id: group.relatedCharId } : null });
            });
            html += '</div></section>';
            return html;
        }

        function renderStages(stageList, period) {
            if (!stageList || Object.keys(stageList).length === 0) return '';
            let html = `<section class="ake-ui-section" id="activity-stages"><header class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('sections.stages')}</h3></header>`;
            const stages = Object.entries(stageList);
            stages.sort(([, a], [, b]) => (a.sortId || 0) - (b.sortId || 0));
            const batches = new Map();
            stages.forEach(([stageId, stage], index) => {
                const stamp = cnTimestamp(stage.range?.open);
                if (!batches.has(stamp)) batches.set(stamp, []);
                batches.get(stamp).push({ stageId, stage, index });
            });
            const split = batches.size > 1 && !batches.has(NaN) && [...batches.values()].some(rows => rows.length > 1);
            const groups = split ? [...batches].sort(([a], [b]) => a - b).map(([, rows]) => rows)
                : [stages.map(([stageId, stage], index) => ({ stageId, stage, index }))];
            groups.forEach((rows, groupIndex) => {
                if (split) html += `<h4 class="ake-ui-section__title">${t('rewards.phase', { index: groupIndex + 1 })}</h4>`;
                html += '<div class="ake-ui-card-grid" data-size="regular">';
                rows.forEach(({ stageId, stage, index }) => {
                    const info = [windowText(stage.range, period)];
                    const calendar = windowText(stage.calendar);
                    if (calendar) info.push(`${t('periods.calendar')} · ${calendar}`);
                    html += detailCard({ kind: 'activity-stage', title: stage.name || (getCurrentShowHidden() ? stageId : t('stageNumber', { index: index + 1 })),
                        description: stage.desc, meta: info.filter(Boolean).join(' ｜ '), rewards: stage.rewarddetail,
                        route: stage.dungeonSeriesId ? { plugin: 'v3_dungeon', id: stage.dungeonSeriesId } : null });
                });
                html += '</div>';
            });
            return html + '</section>';
        }

        function renderDetail(data, activity) {
            const period = data.period || { open: activity.openTime, close: activity.closeTime };
            const status = getActivityStatus(period.open, period.close);

            let countdownHtml = '';
            if (status.class === 'status-upcoming' && period.open) {
                countdownHtml = `<span>${getCountdownText(period.open, false)}</span>`;
            } else if (status.class === 'status-active' && period.close) {
                countdownHtml = `<span>${getCountdownText(period.close, true)}</span>`;
            }

            let conditionsHtml = '';
            if (data.conditions && data.conditions.length) {
                conditionsHtml = `<section class="ake-ui-section" id="activity-conditions"><div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('sections.conditions')}</h3></div><ul class="ake-ui-list">${data.conditions.map(c => `<li>${parseText(c)}</li>`).join('')}</ul></section>`;
            }

            let instructionHtml = '';
            if (data.instruction?.content) {
                const instructionTitle = data.instruction.title || t('sections.instructions');
                instructionHtml = `<section class="ake-ui-section" id="activity-instructions"><header class="ake-ui-section__header"><h3 class="ake-ui-section__title">${parseText(instructionTitle)}</h3></header><div class="ake-ui-section__body">${fieldHtml(data.__versionDiff?.baseline.instruction?.content, data.instruction.content, parseText)}</div></section>`;
            }

            let rewardsHtml = '';
            if (data.rewarddetail && data.rewarddetail.length) {
                rewardsHtml = `<section class="ake-ui-section" id="activity-rewards"><div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('rewards.activity')}</h3></div>${renderRewards(data.rewarddetail, data.__versionDiff?.baseline.rewarddetail)}</section>`;
            }

            const stagesHtml = renderStages(data.stageList, period);
            const rewardGroupsHtml = renderRewardGroups(data.rewardGroups, period);
            const schedulesHtml = data.schedules?.length
                ? `<section class="ake-ui-section" id="activity-schedule"><header class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('periods.schedule')}</h3></header><ul class="ake-ui-list">${data.schedules.map(entry =>
                    `<li>${t('periods.' + entry.kind)} · ${formatCnRange(entry.open, entry.close)}${entry.title ? ` · ${parseText(entry.title)}` : ''}</li>`
                ).join('')}</ul></section>` : '';
            const tagsHtml = (data.tags || []).length
                ? data.tags.map(tag => window.AKEUI.filterBadge('activityTypeFilter', tag.tagId, activityTagPresentation(tag)).outerHTML).join('')
                : '';
            const detailHeader = window.AKEUI.detailHeader({
                title: changedTitle(data.__versionDiff?.previous?.name, data.name || activityName(activity)),
                badges: [window.AKEUI.filterBadge('activityStatusFilter', status.class, {
                    label: status.text,
                    attributes: {
                        'data-accent': 'status',
                        'data-accent-value': status.class.replace('status-', '')
                    }
                })],
                content: window.AKEUI.fragment(`
                    <div class="ake-ui-detail-meta">
                        <span>${t('periods.open')} · ${fieldHtml(data.__versionDiff?.baseline.period, period, entry => formatCnRange(entry.open, entry.close) || '—')} · ${window.akeI18n.t('gameTime.zone')}</span>
                        ${countdownHtml}
                    </div>
                    ${tagsHtml ? `<div class="ake-ui-detail-badges">${tagsHtml}</div>` : ''}
                    ${data.desc ? `<div class="ake-ui-detail-subtitle">${fieldHtml(data.__versionDiff?.baseline.desc, data.desc, parseText)}</div>` : ''}
                `)
            });
            const chapters = window.AKEUI.detailChapters(t('title'), [
                [schedulesHtml, 'activity-schedule', t('periods.schedule')],
                [instructionHtml, 'activity-instructions', t('sections.instructions')],
                [conditionsHtml, 'activity-conditions', t('sections.conditions')],
                [rewardsHtml, 'activity-rewards', t('rewards.activity')],
                [rewardGroupsHtml, 'activity-reward-details', t('sections.rewardDetails')],
                [stagesHtml, 'activity-stages', t('sections.stages')]
            ]);

            return `
                <div class="ake-ui-detail" data-detail-kind="activity">
                    ${detailHeader?.outerHTML || ''}
                    ${chapters?.outerHTML || ''}
                    ${schedulesHtml}
                    ${instructionHtml}
                    ${conditionsHtml}
                    ${rewardsHtml}
                    ${rewardGroupsHtml}
                    ${stagesHtml}
                </div>
            `;
        }

        async function refreshModule() {
            const list = document.getElementById('activityList');
            const detail = document.getElementById('activityDetail');
            if (!list || !detail) return;
            const request = ++manifestRequest;
            try {
                const activities = await window.AKEV3.manifest('activity');
                if (request !== manifestRequest || !list.isConnected) return;
                rawAllActivities = activities;
                allActivities = (getCurrentShowHidden() ? activities.slice() : activities.filter(activity => !activity.hidden))
                    .sort((a, b) => (a.priority || 999) - (b.priority || 999));
            } catch (error) {
                if (request !== manifestRequest || !list.isConnected || gachaMode) return;
                detailRequest++;
                window.AKEUI.setState(detail, { state: 'error', message: t('loadFailed', { message: error.message }) });
                return;
            }
            generateTypeButtons();
            generateStatusButtons();
            if (!gachaMode) renderActivityList();
        }

        async function initModule() {
            if (window.configLoaded) await window.configLoaded;
            if (listeners.signal.aborted) return;
            const listenerOptions = { signal: listeners.signal };
            gachaButton = window.AKEUI.element('button', 'ake-ui-button ake-ui-button--secondary activity-gacha-control', t('gachaRecords'));
            gachaButton.type = 'button';
            gachaButton.setAttribute('aria-pressed', 'false');
            gachaButton.addEventListener('click', () => {
                if (gachaMode) {
                    closeDirectoryDrawer(gachaButton);
                    showActivityOverview();
                } else renderGachaRecords();
            }, listenerOptions);
            document.querySelector('#activitySearchInput')?.parentElement?.insertAdjacentElement('afterend', gachaButton);

            window.addEventListener('globalConfigChanged', () => {
                detailRequest++;
                setGachaMode(false);
                resetFilters();
                refreshModule();
            }, listenerOptions);

            document.getElementById('activitySearchInput')?.addEventListener('input', (e) => {
                searchTerm = e.target.value;
                renderActivityList();
            }, listenerOptions);

            const detail = document.getElementById('activityDetail');
            detail?.addEventListener('click', event => {
                const badge = event.target.closest('button:is([data-ake-filter-group="activityTypeFilter"], [data-ake-filter-group="activityStatusFilter"])');
                // AKEUI applies the filter when the click reaches the document.
                if (badge) clearActivitySelection();
            }, listenerOptions);
            window.AKEUI.trackDetailChapters(detail);
            await refreshModule();
        }

        window.__akeRouter?.registerDirectoryEntrySelector('v3_activity', id => allActivities.find(entry => entry.activityId === id), entry => {
            if (!filterActivities([entry]).length) {
                resetFilters();
                generateTypeButtons();
                generateStatusButtons();
            }
            activeActivityId = entry.activityId;
            closeDirectoryDrawer(document.getElementById('activityList'));
            renderActivityList();
        }, initModule());
        return () => {
            listeners.abort();
            document.getElementById('activityTimelineTooltip')?.remove();
        };
    }
