import { gameTextHtml } from './game-text.js'

// Compare records before rendering. Arrays without a unique business key (e.g. levels)
// keep their source order. Never use a translated name as an identity.
const identityFields = ['key', 'skillGroupId', 'achievementId', 'stageId', 'achieveLevel', 'itemId', 'id', 'level', 'weaponLv']
function keyedPair(before, after) {
    const rows = [...before, ...after]
    if (!rows.length || !rows.every(row => row && typeof row === 'object')) return
    const key = identityFields.find(field => rows.every(row => ['number', 'string'].includes(typeof row[field]) && row[field] !== '') &&
        [before, after].every(list => new Set(list.map(row => String(row[field]))).size === list.length))
    if (key) return [before, after].map(list => Object.fromEntries(list.map(row => [row[key], row])))
}

function category(path, before, after, localized) {
    if (localized) return 'text'
    const field = path.join('.')
    if (/name|title|profile|content|text|records|voice/i.test(field)) return 'text'
    if (/time|period|schedule|\.open$|\.close$/i.test(field)) return 'time'
    if (/reward|bundle|material|cost|gift|drop/i.test(field)) return 'reward'
    if (/tags|recommendations|weapon$|role$|type$|groupName|\.id$/i.test(field)) return 'relation'
    if (/skill|potential|talent|blackboard|effect|modifier/i.test(field)) return 'effect'
    if (/desc|conditions/i.test(field) && typeof (after ?? before) === 'string') return 'text'
    if (/growth|stats/i.test(field) || typeof (after ?? before) === 'number') return 'number'
    return 'other'
}

export function recordChanges(previous, current) {
    const changes = []
    const path = []
    function walk(before, after) {
        if (before === after) return
        const localized = [before, after].every(v => v == null || (typeof v === 'object' && 'text' in v && 'id' in v)) &&
            (before != null || after != null)
        if (localized) {
            before = before?.text ?? ''
            after = after?.text ?? ''
            if (before === after) return
        } else if ((before && typeof before === 'object') || (after && typeof after === 'object')) {
            const left = before ?? (Array.isArray(after) ? [] : {})
            const right = after ?? (Array.isArray(before) ? [] : {})
            if (typeof left === 'object' && typeof right === 'object') {
                const [a,b] = (Array.isArray(left) && Array.isArray(right) && keyedPair(left, right)) || [left, right]
                for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
                    path.push(key)
                    walk(Object.hasOwn(a, key) ? a[key] : undefined, Object.hasOwn(b, key) ? b[key] : undefined)
                    path.pop()
                }
                return
            }
            // Schema change. Do not expose an object dump in the public UI.
            changes.push({ kind: 'other' })
            return
        }
        const kind = category(path, before, after, localized)
        changes.push({ kind })
    }
    walk(previous, current)
    return changes
}

// Preserve original formatting, but ignore changes confined to tooltip metadata.
function displayHtml(value) {
    return String(value).replace(/<span class="raw-value-tip"[^>]*>([^<]*)<\/span>/g, '$1').replace(/\s(?:data-[\w-]+|title|aria-label)="[^"]*"/g, '')
}
function mark(oldHtml, newHtml) {
    return '<span class="ake-version-value">' +
        (oldHtml === '' ? '' : '<del>' + oldHtml + '</del>') +
        (newHtml === '' ? '' : '<ins>' + newHtml + '</ins>') + '</span>'
}

// Preserve intact value tips and tags. Only split plain text when all surrounding
// copy matches, otherwise keep the two formatted fragments whole.
function numericParts(html) {
    const parts = String(html).split(/(<span class="raw-value-tip"[^>]*>[^<]*<\/span>|<[^>]*>|&(?:#\w+|\w+);)/g)
    return parts.flatMap((part, index) => {
        if (index % 2) return [{ html: part, value: part.startsWith('<span class="raw-value-tip"') }]
        return part.split(/([+-]?\d+(?:\.\d+)?%?)/g).map((html, i) => ({ html, value: Boolean(i % 2) }))
    })
}

export function changedHtml(oldHtml, newHtml) {
    if (oldHtml == null || oldHtml === newHtml || displayHtml(oldHtml) === displayHtml(newHtml)) return newHtml
    const left = numericParts(oldHtml)
    const right = numericParts(newHtml)
    if (left.length !== right.length || right.some(({ html, value }, i) =>
        value !== left[i].value || (!value && html !== left[i].html))) return mark(oldHtml, newHtml)
    return right.map(({ html, value }, i) =>
        value && displayHtml(left[i].html) !== displayHtml(html) ? mark(left[i].html, html) : html
    ).join('')
}

export function fieldHtml(previous, current, format) {
    const next = format(current)
    return previous === undefined || previous === current ? next : changedHtml(format(previous), next)
}

export function changedTitle(previous, current) {
    if (!previous || previous === current) return current
    return window.AKEUI.fragment(fieldHtml(previous, current, gameTextHtml))
}

export const changeLabel = key => window.akeI18n.t('versionDiff.' + key)
export const changeModules = ['character', 'weapon', 'enemy', 'equip', 'item', 'dungeon', 'monument', 'achievement', 'activity', 'cc']
export const changeRoute = module => module === 'monument' ? module : 'v3_' + module
