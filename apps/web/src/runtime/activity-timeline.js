import { activityName, getActivityStatus } from './activity-schedule.js';
import { gamePlainText, gameTextHtml } from './game-text.js';
import { cnTimestamp, formatCnRange } from './game-time.js';

const t = (key, params, fallback) => window.akeI18n.t('modules.activity.' + key, params, fallback);

const TIMELINE_DAY_MS = 24 * 60 * 60 * 1000;
const TIMELINE_DAY_WIDTH = 28;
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

export function hideTimelineTooltip() {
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

function timelineLocale() {
    const language = window.akeData?.getLanguage?.() || 'CH';
    return { CH: 'zh-CN', TC: 'zh-TW', JP: 'ja-JP', KR: 'ko-KR', EN: 'en-US' }[language] || 'en-US';
}

function wrapTimeline(viewport, label, alignViewport) {
    viewport.tabIndex = 0;
    viewport.setAttribute('role', 'region');
    viewport.setAttribute('aria-label', label);
    viewport.addEventListener('scroll', hideTimelineTooltip, { passive: true });
    const ui = window.AKEUI;
    const section = ui.element('details', 'ake-ui-details activity-timeline');
    section.open = !window.matchMedia('(max-width: 800px)').matches;
    const summary = ui.element('summary', null, ui.element('span', null, label));
    summary.appendChild(ui.icon('disclosure'));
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

export function renderActivityTimeline(items, onSelect) {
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
    viewport.className = 'activity-timeline__viewport ake-ui-scroll-y';
    viewport.style.setProperty('--timeline-days', dayCount);
    viewport.style.setProperty('--timeline-day-width', `${TIMELINE_DAY_WIDTH}px`);
    const canvas = document.createElement('div');
    canvas.className = 'activity-timeline__canvas activity-timeline__canvas--daily';

    const axis = document.createElement('div');
    axis.className = 'activity-timeline__axis';
    let month;
    for (let index = 0; index < dayCount; index += 1) {
        const date = new Date(rangeStart.getTime() + index * TIMELINE_DAY_MS + 8 * 60 * 60 * 1000);
        const first = index === 0 || date.getUTCDate() === 1;
        if (first) {
            month = document.createElement('div');
            month.className = 'activity-timeline__month';
            month.style.gridColumnStart = index + 1;
            const label = document.createElement('strong');
            label.textContent = String(date.getUTCMonth() + 1);
            month.appendChild(label);
            axis.appendChild(month);
        }
        month.style.gridColumnEnd = index + 2;
        const tick = document.createElement('time');
        tick.className = 'activity-timeline__tick';
        tick.dateTime = date.toISOString().slice(0, 10);
        tick.textContent = String(date.getUTCDate()).padStart(2, '0');
        if (first) tick.classList.add('is-month-start');
        if (index === Math.floor(todayOffset)) tick.setAttribute('aria-current', 'date');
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
        const bar = document.createElement('a');
        bar.href = window.__akeRouter.entryUrl('v3_activity', item.activityId);
        bar.dataset.akeLocalSelect = 'true';
        const typeIndex = Math.abs(Number(item.rawType) || 0) % 5;
        const status = getActivityStatus(item.openTime, item.closeTime);
        bar.className = `activity-timeline__bar activity-timeline__bar--type-${typeIndex} ${status.class}`;
        bar.style.left = `calc(${offsetDays} * var(--timeline-day-width))`;
        bar.style.width = `calc(${visibleDurationDays} * var(--timeline-day-width))`;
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
            onSelect(item);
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
    return wrapTimeline(viewport, t('overview.timeline'), () => {
        if (todayOffset >= 0 && todayOffset < dayCount) {
            viewport.scrollLeft = Math.max(0, todayOffset / dayCount * canvas.clientWidth - viewport.clientWidth * 0.3);
        }
    });
}
