import { cnRange, cnTimestamp } from './game-time.js'

const t = (key, fallback) => window.akeI18n?.t(`modules.misc.taskPeriods.${key}`, null, fallback) || fallback

export function rangeState(open, close) {
    const start = cnTimestamp(open)
    const end = cnTimestamp(close)
    if (!Number.isFinite(start) && !Number.isFinite(end)) return t('unknown', '时间未知')
    if (Date.now() < start) return t('upcoming', '尚未开放')
    if (Date.now() >= end) return t('closed', '已结束')
    return t('active', '进行中')
}

export function showTaskPeriods(context, meta, ids, activities, times, render) {
    const periods = [...new Set(ids)].map(id => {
        const activity = activities?.[id]
        const range = cnRange(times, activity?.timeId)
        return { id, activity, start: cnTimestamp(range.open), end: cnTimestamp(range.close) }
    }).sort((a, b) => (a.start || 0) - (b.start || 0))
    if (!periods.length) {
        meta.textContent = t('empty', '没有活动期数')
        return false
    }
    const now = Date.now()
    const selected = periods.find(row => row.id === context.routeId)
        || periods.findLast(row => row.start <= now && (!Number.isFinite(row.end) || now < row.end))
        || periods.find(row => row.start > now) || periods.at(-1)
    if (periods.length > 1) {
        const label = document.createElement('label')
        label.textContent = t('edition', '活动期数')
        const select = document.createElement('select')
        periods.forEach(({ id, activity }) => {
            const option = document.createElement('option')
            option.value = id
            option.textContent = context.text(activity?.name) || t('untitled', '未命名活动')
            select.append(option)
        })
        select.value = selected.id
        label.append(select)
        meta.before(label)
        context.on(select, 'change', () => {
            context.navigate(select.value)
            render(select.value)
        })
    }
    render(selected.id)
    return true
}
