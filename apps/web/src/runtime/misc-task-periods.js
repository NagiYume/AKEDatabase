import { cnRange, cnTimestamp, formatCnRangeParts } from './game-time.js'

const t = (key, fallback) => window.akeI18n?.t(`modules.misc.taskPeriods.${key}`, null, fallback) || fallback

export function taskDateRange(open, close) {
    const parts = formatCnRangeParts(open, close)
    if (!parts.length) return null
    const ui = window.AKEUI
    const range = ui.element('span', 'misc-task-date-range')
    parts.forEach((part, index) => {
        if (index) range.append(' ')
        range.append(ui.element('span', null, part))
    })
    return range
}

export function rangeState(open, close) {
    const start = cnTimestamp(open)
    const end = cnTimestamp(close)
    if (!Number.isFinite(start) && !Number.isFinite(end)) return t('unknown', '时间未知')
    if (Date.now() < start) return t('upcoming', '尚未开放')
    if (Date.now() >= end) return t('closed', '已结束')
    return t('active', '进行中')
}

export function mountTaskPeriodPicker(context, meta, options, selectedId, onSelect, title = t('edition', '活动期数')) {
    if (options.length < 2) return
    const ui = window.AKEUI
    const toolbar = ui.element('div', 'ake-ui-toolbar misc-task-period-toolbar')
    const label = ui.element('label', null, title)
    const select = ui.element('select', 'ake-ui-control ake-ui-control--select')
    select.id = `${context.id}-period`
    label.htmlFor = select.id
    options.forEach(({ id, label }) => select.add(new Option(label, id)))
    select.value = selectedId
    toolbar.append(label, select)
    meta.before(toolbar)
    ui.refreshSelect(select)
    context.on(select, 'change', () => onSelect(select.value))
    context.addCleanup?.(() => toolbar.remove())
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
    const options = periods.map(({ id, activity }) => ({ id, label: context.text(activity?.name) || t('untitled', '未命名活动') }))
    mountTaskPeriodPicker(context, meta, options, selected.id, id => {
        context.navigate(id)
        render(id)
    })
    render(selected.id)
    return true
}
