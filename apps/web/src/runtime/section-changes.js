import { changedHtml, changeLabel, changeRank, changeTypes, configurationChanges, configurationEnabled } from './version-changes.js'
import { gameTextHtml } from './game-text.js'
import { renderVersionDiff } from './module-overview.js'
import initIndex from './search-index.js'

// Keys identify entities inside a page. Only values exposed by the page enter the public diff.
export function snapshot(id, name, config) {
    const fields = new Map()
    const children = new Set()
    function record(child) {
        if (child) children.add(child)
        return (key, value, kind = 'text', label = '') => {
            if (value == null || value === '') return
            fields.set(key, { value: String(value), kind, label, child })
        }
    }
    return { id: String(id), name, fields, config, children, put: record(), child: record }
}

export const textOf = ref => window.AKEV3.text(ref) || ''
export function itemList(tables, items) {
    return Object.values(items || {}).map(item => {
        if (item == null) return ''
        const id = item.id ?? item.itemId ?? item.costItemId ?? item
        const count = item.count ?? item.itemCount ?? item.costItemCount
        const name = textOf(tables.ItemTable[id]?.name) || changeLabel('unnamed')
        return count == null ? name : name + ' × ' + count
    }).join(' · ')
}
export function rewardList(tables, id, possible = true) {
    const row = tables.RewardTable[id]
    return itemList(tables, [...(row?.itemBundles || []), ...(possible ? row?.probItemBundles || [] : [])])
}

const catalogSpecs = {
    factory: () => import('./factory.js'), tech_tree: () => import('./tech-tree.js'),
    energy_point: () => import('./energy-point.js'), spaceship: () => import('./spaceship.js')
}
async function projector(module) {
    if (!catalogSpecs[module]) return (await import('./play-views.js')).playViews[module]
    const [{ catalogSpec }, { default: initialize }] = await Promise.all([catalogSpecs[module](), import('./ake-catalog.js')])
    initialize()
    const spec = catalogSpec()
    return tables => {
        const c = window.AKECatalog.context(tables, { issues: [] }, spec)
        return spec.build(c).map(row => spec.snapshot(row, c))
    }
}

async function readBaseline(module, version, signal) {
    initIndex()
    const index = window.AKESearchIndex[module]
    const names = index.baselineTables === true ? index.tables : index.baselineTables
    const pairs = await Promise.all(names.map(async name => [name, await window.AKEV3.table(name, version, {
        signal, strict: true, reportMissing: false, optional: name === 'SpaceshipCommandCenterLvTable' || module === 'region' && name.startsWith('TyphoeaArchery')
    })]))
    return Object.fromEntries(pairs)
}

async function prepareComparison(module, signal) {
    await window.akeDataSource.ready
    const comparison = window.akeDataSource.getState()?.comparison
    const config = window.akeData.getConfig()
    if (signal?.aborted || !comparison?.baseline || !config.showVersionChanges) return null
    const [build, baseline] = await Promise.all([
        projector(module), readBaseline(module, comparison.baseline, signal)
    ])
    return { build, baseline, config }
}

function pageChanges(current, { build, baseline, config }) {
    const results = new Map()
    if (window.akeMissingData?.hasMissing() || Object.values(current).some(table => table?.__akeIncompleteText)) {
        throw new Error('Incomplete current snapshot')
    }
    const older = new Map(build(baseline).map(row => [row.id, row]))
    const rows = build(current)
    if (!older.size && rows.length) throw new Error('Empty baseline')
    if (!rows.length && older.size) throw new Error('Empty current data')
    for (const row of rows) {
        const old = older.get(row.id)
        older.delete(row.id)
        const fields = new Map()
        if (old) {
            for (const key of new Set([...old.fields.keys(), ...row.fields.keys()])) {
                const a = old.fields.get(key), b = row.fields.get(key)
                if (a?.value !== b?.value) fields.set(key, {
                    added: Boolean(b?.child && !old.children.has(b.child)),
                    kind: (b || a).kind, label: (b || a).label, before: a?.value || '', after: b?.value || ''
                })
            }
        }
        // A whole new/removed week or task is one change, irrespective of its child count.
        for (const [key, field] of fields) {
            if (!/^(?:task\/[^/]+|week\/[^/]+(?:\/[^/]+)?)\/name$/.test(key) || (field.before && field.after)) continue
            const prefix = key.slice(0, -4)
            // An existing row may only have gained a previously empty name.
            if ((field.after ? old : row).children.has(prefix)) continue
            for (const other of fields.keys()) if (other !== key && other.startsWith(prefix)) fields.delete(other)
            field.block = field.after ? 'added' : 'removed'
        }
        const technical = old && configurationEnabled(config) && old.config && row.config
            && configurationChanges(old.config, row.config, true).length ? { before: old.config, after: row.config } : null
        if (old && !fields.size && !technical) continue
        const changes = old ? [...fields.values()] : [{ kind: 'added' }]
        const tasks = new Map()
        for (const [key, field] of fields) {
            if (field.block === 'added') field.kind = 'added'
            if (key.startsWith('task/')) tasks.set(key.split('/')[1], field.block === 'added' || field.added ? 'added' : 'modified')
        }
        if (!fields.size && technical) changes.push({ kind: 'configuration' })
        const isAdded = change => change.added || change.kind === 'added'
        const types = changeTypes(changes.some(isAdded), changes.some(change => !isAdded(change)))
        results.set(row.id, {
            id: row.id, name: row.name, changeType: types[0], changeTypes: types, wholeAdded: !old, fields, changes, tasks,
            get configuration() {
                return technical && configurationEnabled() ? configurationChanges(technical.before, technical.after) : []
            }
        })
    }
    return results
}

// Queue current tables first. Only a failure of the optional comparison can be ignored.
export async function loadPageTables(module, names, { optional = [], signal } = {}) {
    const [values, comparison] = await Promise.all([
        Promise.all(names.map(name => window.AKEV3.table(name, undefined, { signal, optional: optional.includes(name) }))),
        module && prepareComparison(module, signal).catch(error => ({ error }))
    ])
    const tables = Object.fromEntries(names.map((name, index) => [name, values[index]]))
    if (!comparison || signal?.aborted) return { tables, changes: new Map() }
    try {
        if (comparison.error) throw comparison.error
        return { tables, changes: pageChanges(tables, comparison) }
    } catch (error) {
        console.warn('Version comparison unavailable', module, error)
        window.showToast?.(changeLabel('failed'), 'warning')
        return { tables, changes: new Map() }
    }
}

export function blockAttribute(diff, prefix) {
    const key = prefix + 'name'
    return diff?.fields.get(key)?.block === 'added'
        ? ' data-version-block="added" data-diff-field="' + encodeURIComponent(key) + '"' : ''
}

export function selectLabel(diff, label) {
    return (diff?.changeTypes || []).map(type => '[' + changeLabel(type) + '] ').join('') + label
}

export { changeAttributes, compareRowChanges } from './version-changes.js'

export function taskRank(diff, task) {
    return changeRank({ changeType: diff?.tasks.get(String(task.taskId)) })
}

export function taskBadge(diff, task) {
    const type = diff?.tasks.get(String(task.taskId))
    return type ? window.AKEUI.badge({ label: changeLabel(type), tone: type, className: 'ake-ui-badge--change' }).outerHTML : ''
}

// Mark only fields actually rendered by the current tab / filter. A second render can
// replace those nodes without mutating the comparison or the shared table objects.
export function paint(diff, key, html, format = gameTextHtml) {
    const field = diff?.fields.get(key)
    if (!field || field.block === 'added') return html
    const old = field.before ? format(field.before) : ''
    const next = field.after ? html : ''
    const value = changedHtml(old, next)
    return value === next ? html : '<span data-diff-field="' + encodeURIComponent(key) + '">' + value + '</span>'
}

export function showChanges(host, diff) {
    if (!host) return
    host.querySelector(':scope > .ake-version-remainder')?.remove()
    if (!diff) {
        renderVersionDiff(host)
        return
    }
    const body = host.querySelector(':scope > .ake-ui-detail, :scope > .baker-thread-list')
    if (body && diff?.wholeAdded) body.dataset.versionBlock = 'added'
    const shown = new Set([...host.querySelectorAll('[data-diff-field]')].map(node => decodeURIComponent(node.dataset.diffField)))
    if (diff.fields.size) {
        // Removed rows and alternatives outside the selected branch have no current control to annotate.
        const list = document.createElement('div')
        list.className = 'ake-version-remainder ake-ui-section'
        for (const [key, field] of diff.fields) {
            if (shown.has(key)) continue
            const line = document.createElement('div')
            line.innerHTML = gameTextHtml(field.label || diff.name || changeLabel(field.kind)) + ' · ' +
                changedHtml(gameTextHtml(field.before), gameTextHtml(field.after))
            list.append(line)
        }
        if (list.childElementCount) host.append(list)
    }
    renderVersionDiff(host, { __versionDiff: diff })
}
