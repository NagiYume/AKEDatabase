import { cnTimestamp } from './game-time.js';

const t = (key, params) => window.akeI18n.t('modules.activity.' + key, params);
const unit = (key, count) => window.akeI18n.t('common.time.' + key, { count });

export function activityName(activity) {
    return activity?.name || (window.akeData?.getConfig().showHidden ? activity?.activityId || '' : t('unnamedActivity'));
}

export function activityStatus(open, close, now) {
    if (now < open) return 'upcoming';
    if (now >= close) return 'closed';
    if (Number.isFinite(close)) return 'active';
    return Number.isFinite(open) ? 'permanent' : 'unknown';
}

export function getActivityStatus(openTime, closeTime) {
    const status = activityStatus(cnTimestamp(openTime), cnTimestamp(closeTime), Date.now());
    return { text: status === 'unknown' ? '—' : t('statuses.' + status), class: 'status-' + status };
}

export function getCountdownText(targetTime, isEnd = false, now = Date.now()) {
    const diff = cnTimestamp(targetTime) - Math.floor(now / 1000) * 1000;
    if (!Number.isFinite(diff)) return '';
    if (diff <= 0) return t(isEnd ? 'countdown.ended' : 'countdown.started');
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor(diff / 3600000) % 24;
    const minutes = Math.floor(diff / 60000) % 60;
    const parts = [];
    if (days) parts.push(unit('days', days));
    if (days || hours) parts.push(unit('hours', hours));
    if (diff < 60000) parts.push(unit('seconds', Math.ceil(diff / 1000)));
    else parts.push(unit('minutes', minutes));
    const duration = parts.join(t('countdown.unitSeparator'));
    return t(isEnd ? 'countdown.untilEnd' : 'countdown.untilStart', { duration });
}
