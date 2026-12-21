import { cnTimestamp, formatCnTime } from './game-time.js';

const DAY = 86400000;

export function contains(pool, time) {
    return pool.start <= time && time < pool.end;
}

export function sortedPeriods(records) {
    return records.map(row => ({
        ...row,
        start: row.run?.open ? cnTimestamp(row.run.open) : Infinity,
        end: row.run?.close ? cnTimestamp(row.run.close) : Infinity
    })).sort((a, b) => a.start - b.start || a.poolId.localeCompare(b.poolId));
}

export function prepareCalendar(records) {
    const sorted = sortedPeriods(records);
    for (const row of sorted) row.weapons = [];
    const byId = new Map(sorted.filter(row => row.type === 'character').map(row => [row.poolId, row]));
    const entries = new Map();
    for (const row of sorted) {
        const parent = row.type === 'weapon' && row.links.length ? byId.get(row.links[0].poolId) : null;
        entries.set(row.entryId, { row, group: parent || row });
        parent?.weapons.push(row);
    }
    const groups = sorted.filter(row => entries.get(row.entryId).group === row);
    const banners = groups.filter(row => row.type === 'character' && Number.isFinite(row.start));
    const rows = [];
    for (const pool of banners) {
        pool.lineup = pool.targets.map(character => {
            const row = {
                pool, character,
                weapons: pool.weapons.filter(w => w.links.some(link => link.character.id === character.id)),
                blocks: [{ pool, kind: pool.number ? 'up' : 'extra' }]
            };
            rows.push(row);
            return { row, step: 0 };
        });
        for (const { sourceId, character, step } of pool.offRate) {
            const row = byId.get(sourceId)?.lineup?.find(item => item.row.character.id === character.id)?.row;
            if (!row) continue;
            row.blocks.push({ pool, kind: 'off', step });
            pool.lineup.push({ row, step });
        }
        pool.lineup.sort((a, b) => a.step - b.step);
    }
    return { groups, banners, rows, entries };
}

export function waitingOperators(banners, now) {
    const active = new Set();
    const latest = new Map();
    for (const pool of banners) {
        if (contains(pool, now)) {
            for (const { row } of pool.lineup) active.add(row.character.id);
        }
        if (pool.end > now) continue;
        for (const character of pool.targets) {
            const previous = latest.get(character.id);
            if (!previous || previous.pool.end < pool.end) {
                latest.set(character.id, { character, pool, days: Math.floor((now - pool.end) / DAY) });
            }
        }
    }
    return [...latest.values()].filter(row => !active.has(row.character.id))
        .sort((a, b) => b.days - a.days || a.pool.end - b.pool.end);
}

function calendarMonths(start, end) {
    const months = [];
    let month = cnTimestamp(formatCnTime(start).slice(0, 7) + '-01 00:00');
    while (month < end) {
        const [year, number] = formatCnTime(month).slice(0, 7).split('-').map(Number);
        const next = Date.UTC(year, number, 1) - 8 * 3600000;
        if (Math.min(next, end) - Math.max(start, month) >= 5 * DAY) months.push({ start: month, end: next, number, year });
        month = next;
    }
    return months;
}

// Group labels by server day without losing the exact time of each opening and closing.
function calendarTicks(pools, now, position, width) {
    const days = new Map();
    function dayAt(time) {
        const day = formatCnTime(time).slice(0, 10);
        if (!days.has(day)) days.set(day, { day, time, events: [], today: false });
        return days.get(day);
    }
    for (const pool of pools) {
        for (const kind of ['start', 'end']) {
            const time = pool[kind];
            if (Number.isFinite(time)) dayAt(time).events.push({ pool, time, kind });
        }
    }
    const today = dayAt(now);
    today.today = true;
    today.time = now;
    const ticks = [...days.values()].sort((a, b) => a.time - b.time);
    for (const tick of ticks) {
        tick.events.sort((a, b) => a.time - b.time);
        if (!tick.today) tick.time = tick.events[0].time;
        tick.x = position(tick.time) * width;
        tick.from = Math.min(tick.x, position(tick.events[0]?.time ?? now) * width);
        tick.to = Math.max(tick.x, position(tick.events.at(-1)?.time ?? now) * width);
    }
    return ticks;
}

// Keep the time guides at the exact event positions. Only the text moves to fit the viewport.
function fitDates(labels, start, end) {
    if (!labels.length) return;
    const width = labels.reduce((sum, label) => sum + label.width, 0);
    const gap = Math.min(3, Math.max(0, (end - start - width) / Math.max(1, labels.length - 1)));
    const scale = Math.min(1, (end - start) / width);
    let cursor = start;
    for (const label of labels) {
        label.scale = scale;
        label.left = Math.max(label.left, cursor);
        cursor = label.left + label.width * scale + gap;
    }
    cursor = end;
    for (let i = labels.length - 1; i >= 0; i--) {
        const label = labels[i];
        label.left = Math.min(label.left, cursor - label.width * scale);
        cursor = label.left - gap;
    }
}

export function positionDates(labels, left, available) {
    const right = left + available;
    const today = labels.find(label => label.today);
    for (const label of labels) {
        label.left = Math.max(left, Math.min(right - label.width, label.x - label.width / 2));
        label.hidden = false;
        label.scale = 1;
    }
    if (!today) return fitDates(labels, left, right);
    const before = [], after = [];
    for (const label of labels) {
        if (label === today) continue;
        if (label.left + label.width <= today.left) before.push(label);
        else if (label.left >= today.left + today.width) after.push(label);
        else label.hidden = true;
    }
    fitDates(before, left, today.left);
    fitDates(after, today.left + today.width, right);
}

// Equal chartered columns still need a time coordinate for overlapping reruns and weapons.
function periodScale(periods, start, end) {
    const segments = [];
    let cursor = start, units = 0;
    function add(until, size) {
        if (until <= cursor) return;
        segments.push({ start: cursor, end: until, offset: units, size });
        cursor = until;
        units += size;
    }
    for (const [index, pool] of periods.entries()) {
        const next = periods[index + 1]?.start ?? end;
        if (pool.start > cursor) add(pool.start, .6);
        add(next - pool.end >= 2 * DAY ? pool.end : next, 1);
    }
    add(end, .6);
    return {
        units,
        timeAt(fraction) {
            const x = fraction * units;
            const part = segments.find(segment => x < segment.offset + segment.size);
            return part ? part.start + (x - part.offset) / part.size * (part.end - part.start) : end;
        },
        position(time) {
            if (time <= start) return 0;
            if (time >= end) return 1;
            const part = segments.find(segment => time < segment.end);
            return (part.offset + part.size * (time - part.start) / (part.end - part.start)) / units;
        }
    };
}

export function calendarView(model, now, byDate, available) {
    const banners = model.banners.filter(pool => pool.start <= now);
    if (!banners.length) return null;
    const pools = banners.concat(banners.flatMap(pool => pool.weapons.filter(weapon => weapon.start <= now)));
    const start = Math.min(...pools.map(pool => pool.start));
    const tomorrow = cnTimestamp(formatCnTime(now).slice(0, 10) + ' 00:00') + DAY;
    // Keep the known end of ongoing banners, but never insert a future banner.
    const end = Math.max(tomorrow, ...pools.map(pool => Number.isFinite(pool.end) ? pool.end : 0));
    const periods = banners.filter(pool => pool.number);
    const scale = byDate ? null : periodScale(periods, start, end);
    const position = scale?.position ?? (time => Math.max(0, Math.min(1, (time - start) / (end - start))));
    const timeAt = scale?.timeAt ?? (fraction => start + fraction * (end - start));
    const spans = new Map();
    function span(pool) {
        if (!spans.has(pool)) spans.set(pool, [position(pool.start), position(pool.end)]);
        return spans.get(pool);
    }
    const width = Math.max(available, Math.round(scale
        ? scale.units * Math.max(124, available / 5)
        : (end - start) / DAY * Math.max(6, available / 120)));
    const lanes = [];
    for (const pool of banners) {
        if (pool.number) continue;
        let lane = lanes.find(items => items.at(-1).end <= pool.start);
        if (!lane) lanes.push(lane = []);
        lane.push(pool);
    }
    const gaps = [];
    let cursor = start;
    for (const pool of periods) {
        if (pool.start - cursor >= 2 * DAY) gaps.push({ start: cursor, end: pool.start });
        cursor = Math.max(cursor, pool.end);
    }
    if (end - cursor >= 2 * DAY) gaps.push({ start: cursor, end });
    const rows = model.rows.filter(row => row.pool.start <= now).map(row => {
        const weapons = row.weapons.filter(weapon => weapon.start <= now);
        return {
            ...row, weapons,
            blocks: row.blocks.filter(block => block.pool.start <= now),
            lines: weapons.map(weapon => ({ weapon, bounds: span(weapon) }))
        };
    });
    const months = byDate ? calendarMonths(start, end) : [];
    const ticks = byDate ? calendarTicks(pools, now, position, width) : [];
    // Only rebuild the visible lists when an edge crosses the viewport. Between edges the browser just scrolls.
    const changes = new Set([0]);
    function mark([from, to]) {
        changes.add(Math.floor(from * width - available) + 1);
        changes.add(Math.ceil(to * width));
    }
    for (const pool of [...banners, ...gaps, ...months]) mark(span(pool));
    for (const row of rows) for (const line of row.lines) mark(line.bounds);
    for (const tick of ticks) {
        changes.add(Math.ceil(tick.from - available));
        changes.add(Math.floor(tick.to) + 1);
    }
    const boundaries = [...changes].sort((a, b) => b - a);
    return { start, end, width, periods, rows, lanes, gaps, position, timeAt, span, months, ticks, boundaries };
}

// Keep positions in the full track's coordinate system. Removing a row never changes scrollLeft.
export function visibleCalendar(view, scrollLeft, available) {
    const right = scrollLeft + available;
    const intersects = ([from, to]) => from * view.width < right && to * view.width > scrollLeft;
    const visible = pool => intersects(view.span(pool));
    const rows = view.rows.filter(row => visible(row.pool)).map(row => ({
        ...row,
        blocks: row.blocks.filter(block => visible(block.pool)),
        lines: row.lines.filter(line => intersects(line.bounds))
    }));
    return {
        rows,
        periods: view.periods.filter(visible),
        lanes: view.lanes.map((lane, index) => ({ index, pools: lane.filter(visible) }))
            .filter(lane => lane.pools.length),
        gaps: view.gaps.filter(visible),
        months: view.months.filter(visible),
        ticks: view.ticks.filter(tick => tick.from <= right && tick.to >= scrollLeft)
    };
}
