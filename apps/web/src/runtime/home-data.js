import { gamePlainText } from './game-text.js'

const sprites = '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/'
const sources = {
    character: ['CharGrowthTable', 'ForesightCharGrowthTable'],
    weapon: ['WeaponBasicTable', 'ForesightWeaponTable'],
    equip: ['EquipTable'],
    activity: ['ActivityTable']
}
export const homeKinds = Object.keys(sources)

// Only entity keys are compared. Item names/icons and suit routes come from the current version.
export async function homeAdditions(kind, baseline, signal) {
    const [main, preview] = sources[kind]
    const load = async (name, version, hydrate = !version) => {
        const rows = await window.AKEV3.table(name, version, {
            hydrate, signal, optional: name === preview, priority: 'prefetch',
            strict: true, reportMissing: false, akeProgress: false
        })
        if (rows.__akeIncompleteText || (name === main && !Object.keys(rows).length)) {
            throw new Error('Incomplete home data: ' + name)
        }
        return rows
    }
    const [current, upcoming, previous, previousUpcoming] = await Promise.all([
        load(main, undefined, kind === 'character' || kind === 'activity'),
        preview ? load(preview) : {},
        load(main, baseline), preview ? load(preview, baseline) : {}
    ])
    const ids = [...new Set([...Object.keys(current), ...Object.keys(upcoming)])]
        // Match compareManifest: a preview becoming playable is a release, shown once.
        .filter(id => !Object.hasOwn(previous, id) && (Object.hasOwn(current, id) || !Object.hasOwn(previousUpcoming, id)))
    if (!ids.length) return []

    const [items, suits] = await Promise.all([
        kind === 'weapon' || kind === 'equip' ? load('ItemTable') : {},
        kind === 'equip' ? load('EquipSuitTable', undefined, false) : {}
    ])
    const suitByPiece = new Map()
    for (const [id, suit] of Object.entries(suits)) {
        for (const piece of suit.equipList || []) suitByPiece.set(piece, id)
    }
    const plain = value => gamePlainText(window.AKEV3.text(value)).trim()
    return ids.map(id => {
        const row = current[id] || upcoming[id]
        const item = items[id]
        const entryId = kind === 'equip' ? suitByPiece.get(id) || 'suit_none' : id
        const title = plain(item?.name) || plain(row.name)
        const name = title && title !== id ? title : window.akeI18n.t('dashboard.unnamed', { kind: window.akeI18n.t('dashboard.' + kind) })
        const icon = kind === 'activity'
            ? (row.tabImg ? sprites + 'activity/' + row.tabImg + '.png' : '')
            : window.AKEV3.icon(kind, id, item?.iconId || row.iconId)
        return {
            kind, id, moduleId: 'v3_' + kind, entryId, name, icon,
            preview: !Object.hasOwn(current, id),
            released: Object.hasOwn(previousUpcoming, id),
            rarity: row.rarity || item?.rarity,
            order: row.sortId ?? 0
        }
    }).sort((a, b) => Number(a.preview) - Number(b.preview)
        || (b.rarity || 0) - (a.rarity || 0) || b.order - a.order)
}

function historyKey() {
    const state = window.akeDataSource.getState()
    if (!state?.selected) return ''
    const config = window.akeData.getConfig()
    return ['akedata-history', state.baseUrl, state.selected.id, config.language, Number(config.showHidden)].join(':')
}

export function homeHistory() {
    const key = historyKey()
    if (!key) return []
    try {
        const list = JSON.parse(window.akeStorage.get(key, '[]'))
        return list.filter(row => typeof row?.moduleId === 'string' && typeof row.entryId === 'string'
            && typeof row.name === 'string' && Number.isFinite(row.time)
            && (!row.icon || (typeof row.icon === 'string' && row.icon.startsWith('/public/images/')))).slice(0, 40)
    } catch { return [] }
}

export function clearHistory() {
    const key = historyKey()
    if (key) window.akeStorage.remove(key)
}

export function recordVisit(moduleId, entryId, name, image) {
    const key = historyKey()
    if (!key || !name || name === entryId) return
    const icon = image?.match(/\/public\/images\/[^?#]+/)?.[0] || ''
    const rest = homeHistory().filter(row => row.moduleId !== moduleId || row.entryId !== entryId)
    window.akeStorage.set(key, JSON.stringify([{ moduleId, entryId, name, icon, time: Date.now() }, ...rest.slice(0, 39)]))
}
