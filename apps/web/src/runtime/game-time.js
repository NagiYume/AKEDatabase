// TimeRangeTable slot zero uses the China server clock.
const CN_OFFSET_MS = 8 * 60 * 60 * 1000;

export function cnRange(times, id) {
    const row = id && times?.[id]?.timeRangeList?.[0];
    return { open: row?.openTime || '', close: row?.closeTime || '' };
}

export function cnTimestamp(value) {
    if (value instanceof Date) return value.getTime();
    if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
    const match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(value || '').trim());
    if (!match) return NaN;
    const [year, month, day, hour, minute, second = 0] = match.slice(1).map(part => Number(part || 0));
    if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return NaN;
    const wallTime = Date.UTC(year, month - 1, day, hour, minute, second);
    return new Date(wallTime).getUTCDate() === day ? wallTime - CN_OFFSET_MS : NaN;
}

export function formatCnTime(value) {
    const timestamp = cnTimestamp(value);
    if (!Number.isFinite(timestamp)) return '';
    return new Date(timestamp + CN_OFFSET_MS).toISOString().slice(0, 16).replace('T', ' ');
}

export function formatCnRangeParts(open, close) {
    const start = formatCnTime(open);
    const end = formatCnTime(close);
    if (start && end) return [start, `– ${end}`];
    if (start) return [window.akeI18n.t('gameTime.from', { time: start }, `${start} 起`)];
    if (end) return [window.akeI18n.t('gameTime.until', { time: end }, `截至 ${end}`)];
    return [];
}

export function formatCnRange(open, close) {
    return formatCnRangeParts(open, close).join(' ');
}
