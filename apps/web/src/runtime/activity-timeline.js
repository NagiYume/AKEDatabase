import { activityName, getActivityStatus } from './activity-schedule.js';
import { gamePlainText, gameTextHtml } from './game-text.js';
import { cnTimestamp, formatCnRange } from './game-time.js';
import { bindTimelinePan } from './timeline-pan.js';

const t = (key, params, fallback) => window.akeI18n.t('modules.activity.' + key, params, fallback);

const TIMELINE_DAY_MS = 24 * 60 * 60 * 1000;
const TIMELINE_DAY_WIDTH = 28;
// Some launch activities have pre-release configuration dates. Clip only the drawn bars.
const LAUNCH_DAY = cnTimestamp('2026/1/22 00:00:00');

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

function timelineLocale() {
    const language = window.akeData?.getLanguage?.() || 'CH';
    return { CH: 'zh-CN', TC: 'zh-TW', JP: 'ja-JP', KR: 'ko-KR', EN: 'en-US' }[language] || 'en-US';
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

function createAxis(dayCount, todayOffset) {
    const axis = document.createElement('div');
    axis.className = 'activity-timeline__axis';
    let month;
    for (let index = 0; index < dayCount; index += 1) {
        const date = new Date(LAUNCH_DAY + index * TIMELINE_DAY_MS + 8 * 60 * 60 * 1000);
        const first = index === 0 || date.getUTCDate() === 1;
        if (first) {
            month = document.createElement('div');
            month.className = 'activity-timeline__month';
            month.style.gridColumnStart = index + 1;
            const label = document.createElement('strong');
            label.textContent = date.toISOString().slice(0, 7);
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
    return axis;
}

function createBar({ item, start, end }, onSelect) {
    const offsetDays = (start - LAUNCH_DAY) / TIMELINE_DAY_MS;
    const durationDays = (end - start) / TIMELINE_DAY_MS;
    const bar = document.createElement('a');
    bar.href = window.__akeRouter.entryUrl('v3_activity', item.activityId);
    bar.dataset.akeLocalSelect = 'true';
    const typeIndex = Math.abs(Number(item.rawType) || 0) % 5;
    const status = getActivityStatus(item.openTime, item.closeTime);
    bar.className = `activity-timeline__bar activity-timeline__bar--type-${typeIndex} ${status.class}`;
    bar.style.left = `calc(${offsetDays} * var(--timeline-day-width))`;
    bar.style.width = `calc(${durationDays} * var(--timeline-day-width))`;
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
    return bar;
}

function timelineRange(items, now) {
    const entries = [];
    let last = now;
    for (const item of items) {
        const open = cnTimestamp(item.openTime);
        const close = cnTimestamp(item.closeTime);
        if (!Number.isFinite(open) && !Number.isFinite(close)) continue;
        const start = Number.isFinite(open) ? Math.max(LAUNCH_DAY, open) : LAUNCH_DAY;
        const end = Number.isFinite(close) ? close : Infinity;
        if (end <= start) continue;
        last = Math.max(last, Number.isFinite(close) ? close : start);
        entries.push({ item, start, end });
    }
    const dayCount = Math.floor((last - LAUNCH_DAY) / TIMELINE_DAY_MS) + 1;
    const locale = timelineLocale();
    entries.sort((a, b) => a.start - b.start || a.end - b.end || String(a.item.name).localeCompare(String(b.item.name), locale));
    return { entries, dayCount };
}

export function renderActivityTimeline(heading, items, onSelect) {
    const now = Date.now();
    const { entries, dayCount } = timelineRange(items, now);
    if (!heading || !entries.length) return;

    const ui = window.AKEUI;
    const label = t('overview.timeline');
    const section = ui.element('details', 'ake-ui-details activity-timeline');
    section.open = !window.matchMedia('(max-width: 800px)').matches;
    const summary = ui.element('summary', null, ui.element('span', null, label));
    summary.appendChild(ui.icon('disclosure'));
    const toolbar = ui.element('div', 'activity-timeline__toolbar');
    const today = ui.element('button', 'ake-ui-button', t('overview.today'));
    today.type = 'button';
    toolbar.append(ui.element('small', null, t('overview.panHint')), today);

    const viewport = ui.element('div', 'activity-timeline__viewport');
    viewport.tabIndex = 0;
    viewport.setAttribute('role', 'region');
    viewport.setAttribute('aria-label', label);
    viewport.style.setProperty('--timeline-days', dayCount);
    viewport.style.setProperty('--timeline-day-width', `${TIMELINE_DAY_WIDTH}px`);
    const canvas = ui.element('div', 'activity-timeline__canvas');
    const todayOffset = (now - LAUNCH_DAY) / TIMELINE_DAY_MS;
    canvas.appendChild(createAxis(dayCount, todayOffset));
    const marker = ui.element('div', 'activity-timeline__today');
    marker.style.setProperty('--today-offset', todayOffset);
    canvas.appendChild(marker);

    const limitedRows = ui.element('div');
    canvas.appendChild(limitedRows);
    const permanent = ui.element('details', 'activity-timeline__permanent');
    const permanentLabel = ui.element('span');
    const caption = ui.element('span');
    permanentLabel.append(ui.icon('disclosure'), caption);
    permanent.appendChild(ui.element('summary', null, permanentLabel));
    permanent.open = entries.every(entry => !Number.isFinite(entry.end));
    canvas.appendChild(permanent);
    viewport.appendChild(canvas);
    section.append(summary, toolbar, viewport);
    heading.after(section);

    // Reserve the sorted row order, then create each link only when its dates first enter view.
    const rangeEnd = LAUNCH_DAY + dayCount * TIMELINE_DAY_MS;
    for (const entry of entries) {
        const limited = Number.isFinite(entry.end);
        entry.row = ui.element('div', 'activity-timeline__row');
        entry.visible = false;
        entry.row.setAttribute('inert', '');
        (limited ? limitedRows : permanent).appendChild(entry.row);
    }
    const permanentName = t('statuses.permanent');
    // While the visible edges stay between the same event boundaries, only scroll the canvas.
    let lowerBound = 0, upperBound = 0;
    function updateRows(x, span, scale, force = false) {
        if (!force && x > lowerBound && x < upperBound) return;
        lowerBound = -Infinity;
        upperBound = Infinity;
        let total = 0;
        for (const entry of entries) {
            const enter = (entry.start - LAUNCH_DAY) / scale - span;
            const exit = (entry.end - LAUNCH_DAY) / scale;
            const visible = x > enter && x < exit;
            if (x <= enter) upperBound = Math.min(upperBound, enter);
            else if (x >= exit) lowerBound = Math.max(lowerBound, exit);
            else {
                lowerBound = Math.max(lowerBound, enter);
                upperBound = Math.min(upperBound, exit);
                if (!Number.isFinite(entry.end)) total++;
            }
            if (entry.visible === visible) continue;
            if (visible && !entry.row.firstChild) {
                entry.row.appendChild(createBar({ ...entry, end: Math.min(entry.end, rangeEnd) }, onSelect));
            }
            entry.visible = visible;
            entry.row.toggleAttribute('inert', !visible);
        }
        const title = `${permanentName} (${total})`;
        if (caption.textContent !== title) {
            caption.textContent = title;
            permanent.toggleAttribute('inert', total === 0);
        }
    }

    const width = () => viewport.clientWidth;
    const left = () => viewport.scrollLeft;
    const maxLeft = () => Math.max(0, canvas.clientWidth - width());
    // Filtered results may have a gap around today. Start on the nearest matching interval.
    let center = null;
    for (const { start, end } of entries) {
        const nearest = Math.max(start, Math.min(now, end));
        if (nearest === now) {
            center = null;
            break;
        }
        if (center === null || Math.abs(nearest - now) < Math.abs(center - now)) center = nearest;
    }
    let lastLeft = 0;
    function panTo(x) {
        viewport.scrollLeft = x;
    }
    const pan = bindTimelinePan(viewport, { left, width, maxLeft, panTo, draggable: '.activity-timeline__bar' });
    function align() {
        if (!section.open || !width()) return;
        pan.stopWheel();
        const scale = (rangeEnd - LAUNCH_DAY) / canvas.clientWidth;
        const span = width();
        viewport.classList.remove('is-panning');
        panTo(((center ?? now) - LAUNCH_DAY) / scale - span / 2);
        lastLeft = left();
        updateRows(lastLeft, span, scale, true);
    }
    viewport.addEventListener('scroll', () => {
        hideTimelineTooltip();
        const span = width();
        if (!section.open || !span || left() === lastLeft) return;
        lastLeft = left();
        const scale = (rangeEnd - LAUNCH_DAY) / canvas.clientWidth;
        center = LAUNCH_DAY + (lastLeft + span / 2) * scale;
        viewport.classList.add('is-panning');
        updateRows(lastLeft, span, scale);
    }, { passive: true });
    today.addEventListener('click', () => {
        center = null;
        viewport.scrollTop = 0;
        align();
    });
    section.addEventListener('toggle', () => {
        if (section.open) align();
        else {
            pan.stopWheel();
            hideTimelineTooltip();
        }
    });
    let measuredWidth = 0;
    const observer = new ResizeObserver(() => {
        if (width() === measuredWidth) return;
        measuredWidth = width();
        align();
    });
    observer.observe(viewport);
    align();
    return () => {
        observer.disconnect();
        pan.dispose();
        hideTimelineTooltip();
    };
}
