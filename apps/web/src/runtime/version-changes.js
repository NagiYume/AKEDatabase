import { gameTextHtml } from './game-text.js'

export function configurationEnabled(config = window.akeData?.getConfig?.()) {
    return config?.showHidden === true && config.showConfigurationChanges === true
}

// A new child and an edit to an existing child are independent. Keep both
// labels in display order, without treating every newly populated field as a new entry.
export function changeTypes(added, modified) {
    return [...(added ? ['added'] : []), ...(modified ? ['modified'] : [])]
}

export function entityChanges(addedIds, modifiedIds) {
    const states = new Map()
    for (const id of modifiedIds || []) states.set(id, { changeType: 'modified' })
    for (const id of addedIds || []) states.set(id, { changeType: 'added' })
    return id => states.get(id)
}

export function changeRank(row) {
    const type = row?.changeTypes?.[0] || row?.changeType
    return type === 'added' ? 0 : type === 'modified' ? 1 : 2
}

export const compareChanges = (a, b) => changeRank(a) - changeRank(b)
export const compareRowChanges = (a, b) => compareChanges(a.diff, b.diff)

export function changeAttributes(diff) {
    const [first, second] = diff?.changeTypes || [diff?.changeType]
    if (!first) return {}
    return {
        'data-ake-change': first, 'data-ake-change-label': changeLabel(first),
        ...(second ? { 'data-ake-change-secondary': changeLabel(second) } : {})
    }
}

export function renderSecondaryChange(node) {
    node.querySelector(':scope > .ake-secondary-change')?.remove()
    if (!node.dataset.akeChangeSecondary) return
    const badge = document.createElement('span')
    badge.className = 'ake-secondary-change'
    badge.textContent = node.dataset.akeChangeSecondary
    node.append(badge)
}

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

// Only count fields that have an inline renderer in the corresponding detail.
// Technical changes use a separate, opt-in comparison of associated table rows.
function inlineField(module, path, before, after) {
    const [key, child] = path
    if (path.at(-1) === 'key') return false
    const paired = before != null && after != null
    switch (module) {
    case 'item': return ['name','desc','decoDesc','maxStack','backpack','storage','periods','effects'].includes(key)
    case 'weapon': return ['name','desc','decoDesc','storyText'].includes(key)
        || (key === 'growth' && path.at(-1) === 'baseAtk' || key === 'skills' && path.at(-1) === 'effect')
            && paired
    case 'character': return ['name','castNames'].includes(key)
        || ['profile','profession','records','voice','growth'].includes(key) && paired && after !== ''
        || key === 'skills' && (path[2] === 'desc' || path[2] === 'levels') && paired
        || ['potentials','talents'].includes(key) && path.at(-1) === 'effect' && paired
    case 'enemy': return ['name','desc','skills'].includes(key)
        || key === 'variants' && (path[2] === 'modifiers' || path[2] === 'stats' && after != null)
    case 'equip': return paired && after !== '' && (key === 'group' ? child === 'name' || path.at(-1) === 'effect'
        : ['level','decoDesc'].includes(path[2]) || ['main','stats'].includes(path[2]) && path.some(key => key === 'value' || key === 'enhanced'))
    case 'achievement': return paired && (key === 'group' ? child === 'categoryName'
        : key === 'entries' && ['name','completeDesc','desc','progress'].includes(path.at(-1)))
    case 'activity': return ['name','time'].includes(key) || key === 'desc' && Boolean(after) || key === 'instruction' && child === '1' && paired
        || key === 'rewards' && path.at(-1) === 'count' && paired
    case 'cc': return key === 'time'
    case 'monument': return key === 'entries' && inlineField('dungeon', path.slice(2), before, after)
    case 'dungeon': return key === 'desc' && Boolean(after) || key === 'stages' && paired && ['name','level','desc','featureDesc','main','extra','recommended','stamina'].includes(path[2])
    default: return false
    }
}

export function recordChanges(previous, current, module) {
    const changes = []
    const path = []
    function walk(before, after) {
        if (before === after) return
        if (module === 'enemy' && path[0] === 'variants' && path[2] === 'stats' && path.length === 4 && (!before || !after)) {
            if (after) changes.push({ kind: 'number', entityId: path[1] })
            return
        }
        if (module === 'enemy' && path[0] === 'variants' && path.length === 2 && (!before || !after)) {
            if (after) changes.push({ kind: 'variantAdded' })
            else changes.push({ kind: 'variantRemoved' })
            return
        }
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
            if (inlineField(module, path, before, after)) changes.push({ kind: 'other' })
            return
        }
        if (!inlineField(module, path, before, after)) return
        const kind = category(path, before, after, localized)
        changes.push(path[0] === 'entries' || path[0] === 'variants' ? { kind, entityId: path[1] } : { kind })
    }
    walk(previous, current)
    return changes
}

// Configuration is scoped to one entry. Keep added/removed records together,
// and only materialize the complete list when the detail is opened.
export function configurationChanges(previous, current, firstOnly = false) {
    const changes = []
    const path = []
    function visit(before, after) {
        if (before === after) return
        if (before && after && typeof before === 'object' && typeof after === 'object' &&
            Array.isArray(before) === Array.isArray(after)) {
            for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
                path.push(key)
                visit(Object.hasOwn(before, key) ? before[key] : undefined, Object.hasOwn(after, key) ? after[key] : undefined)
                path.pop()
                if (firstOnly && changes.length) break
            }
        } else {
            changes.push({ path: path.join(' › '), before, after })
        }
    }
    visit(previous, current)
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

// Treat formatted amounts and entities as units. Segment the rest into graphemes
// so insertions never split emoji, combining marks or a surrogate pair.
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null
function textUnits(value) {
    return value.split(/(&(?:#\w+|\w+);|[+-]?\d+(?:,\d{3})*(?:\.\d+)?%?)/g).flatMap((part, i) =>
        i % 2 ? [part] : segmenter ? Array.from(segmenter.segment(part), item => item.segment) : Array.from(part))
}

function inlineText(before, after) {
    if (before === after) return after
    if (!before || !after) return mark(before, after)
    const a = textUnits(before), b = textUnits(after)
    let start = 0, endA = a.length, endB = b.length
    while (start < endA && start < endB && a[start] === b[start]) start++
    while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB-- }
    const prefix = a.slice(0, start).join(''), suffix = a.slice(endA).join('')
    const n = endA - start, m = endB - start
    // Limit work for entirely rewritten long passages, keeping shared ends intact.
    if (!n || !m || n * m > 250000) {
        return prefix + mark(a.slice(start, endA).join(''), b.slice(start, endB).join('')) + suffix
    }
    const stride = m + 1
    const lengths = new Uint32Array((n + 1) * stride)
    for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
            const k = i * stride + j
            lengths[k] = a[start + i] === b[start + j] ? 1 + lengths[k + stride + 1]
                : Math.max(lengths[k + stride], lengths[k + 1])
        }
    }
    let result = prefix, i = 0, j = 0
    while (i < n || j < m) {
        if (i < n && j < m && a[start + i] === b[start + j]) {
            result += a[start + i++]
            j++
            continue
        }
        const left = i, right = j
        while ((i < n || j < m) && (i === n || j === m || a[start + i] !== b[start + j])) {
            const k = i * stride + j
            if (j === m || (i < n && lengths[k + stride] >= lengths[k + 1])) i++
            else j++
        }
        result += mark(a.slice(start + left, start + i).join(''), b.slice(start + right, start + j).join(''))
    }
    return result + suffix
}

export function changedHtml(oldHtml, newHtml) {
    if (oldHtml == null || oldHtml === newHtml || displayHtml(oldHtml) === displayHtml(newHtml)) return newHtml
    // Keep complete tags and interactive value tips outside the character diff.
    const split = html => String(html).split(/(<span class="raw-value-tip"[^>]*>[^<]*<\/span>|<[^>]+>)/g)
    const left = split(oldHtml), right = split(newHtml)
    const tip = html => html.startsWith('<span class="raw-value-tip"')
    if (left.length !== right.length || right.some((part, i) =>
        i % 2 && !(tip(part) && tip(left[i])) && displayHtml(left[i]) !== displayHtml(part))) {
        return mark(oldHtml, newHtml)
    }
    return right.map((part, i) => {
        if (!(i % 2)) return inlineText(left[i], part)
        return tip(part) && displayHtml(left[i]) !== displayHtml(part) ? mark(left[i], part) : part
    }).join('')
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
export function comparisonControls() {
    const state = window.akeDataSource.getState()
    const group = document.createElement('span')
    group.className = 'ake-version-pair'
    const select = (key, versions, value) => {
        const input = document.createElement('select')
        input.setAttribute('aria-label', window.akeI18n.t(key))
        input.className = 'ake-version-select'
        for (const item of versions) input.add(new Option(item.label || item.id, item.id))
        input.value = value
        input.style.setProperty('--version-width', (input.selectedOptions[0]?.text.length || 8) + 'ch')
        return input
    }
    const targets = window.akeDataSource.comparisonTargets()
    const latest = targets.some(item => item.id === state.manifest.latest) ? [{ id: 'latest', label: 'Latest' }] : []
    const current = select('settings.dataSource.version', [...latest, ...targets], state.selection)
    const options = window.akeDataSource.comparisonOptions(state.selection, state.comparison.baseline.id)
    const base = select('settings.comparisonBaseline', options.versions, options.baseline.id)
    current.title = state.selected.id
    current.onchange = () => window.akeData.changeComparison(current.value, base.value)
    base.onchange = () => window.akeData.changeComparison(current.value, base.value)
    group.append(current, ' ' + changeLabel('comparedTo') + ' ', base)
    return group
}

export const sectionModules = ['factory', 'tech_tree', 'energy_point', 'season_tower', 'baker', 'spaceship', 'region', 'weekly_tasks', 'protocol_pass_tasks']
export const changeModules = ['character', 'weapon', 'enemy', 'equip', 'item', 'dungeon', 'monument', 'achievement', 'activity', 'cc', ...sectionModules]
export const changeRoute = module => module === 'monument' || sectionModules.includes(module) ? module : 'v3_' + module
