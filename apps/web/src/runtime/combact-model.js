import { analyzeGroup } from './combact-data.js'
import { groupSummary, stackConnections, statusConnections } from './combat-summary.js'
import { conditioned, phraseList } from './combat-prose.js'
import { applicationPreview, describeBuff, formatNumber } from './combact-buffs.js'
import { getCombatGroup, interpolate, skillActionName, skillIdLabel } from './combat-groups.js'
import { buildGuide, statusOutcomes } from './combact-guide.js'
import { choiceGuides, scalingGuide } from './combact-scaling.js'
import { combatValues } from './combat-values.js'
import { effectLabel, groupEffects, inactiveEffect } from './combat-overview.js'
import { labels } from './combat-effects.js'
import { visibleCombatSkill, visibleCombatBuff, sourcePath, childSource } from './combat-sources.js'
import { buffAttributeKey, prepareBuffAttributes } from './buff-title.js'
import { gamePlainText } from './game-text.js'
import { createBuffReader } from './combat-links.js'

export const t = (key, params) => window.akeI18n.t('modules.combact.' + key, params)
const combat = (key, params, fallback) => window.akeI18n.t('modules.combat.' + key, params, fallback)
const plain = ref => gamePlainText(window.AKEV3.text(ref, ''))
const unique = values => [...new Set(values.filter(Boolean))]
const list = value => Array.isArray(value) ? value : []

export function groupType(group) {
    const key = ['normalAttack', 'combatSkill', 'ultimate', 'comboSkill'][group.skillGroupType]
    return key ? combat('enums.groupTypes.' + key) : t('other', { n: group.skillGroupType ?? '—' })
}

export function levelsFor(group, patches) {
    const levels = id => list(patches[id]?.SkillPatchDataBundle).map(item => item.level)
    const all = list(group.skillIdList).flatMap(levels)
    const available = (all.length ? all : levels(group.skillGroupId)).filter(v => v != null && Number.isFinite(+v)).map(Number)
    return [...new Set(available)].sort((a, b) => a - b)
}

export function groupDescription(group, patches, level, strike) {
    const model = getCombatGroup(group, patches, level, window.hyperlinkConfig, strike)
    const byId = new Map(model.variants.map(entry => [entry.id, entry]))
    for (const row of model.rows) {
        if (row.conditionId && !byId.has(row.conditionId)) byId.set(row.conditionId, { id: row.conditionId })
    }
    return {
        ...model, common: model.rows.filter(row => !row.conditionId),
        variants: [...byId.values()].map(variant => ({
            ...variant, rows: model.rows.filter(row => row.conditionId === variant.id)
        }))
    }
}

export async function loadIndexes(hidden) {
    const files = key => window.akeAssetIndex.listJsonFiles(key, { hidden })
    const [skills, buffs] = await Promise.all([files('SkillData'), files('BuffData').catch(() => null), prepareBuffAttributes()])
    const index = (entries, visible) => new Map(entries.filter(item => visible(item, hidden)).map(item => [item.id, item]))
    return { skills: index(skills, visibleCombatSkill), buffs: index(buffs || [], visibleCombatBuff), missingBuffs: !buffs }
}

// Standalone checks and checks guarding a callback are separate references.
// Only an actual application can supply duration or other instance parameters.
function statusResolver(options, names) {
    const { buffs, signal, issue } = options
    const loadBuff = options.loadBuff || createBuffReader(buffs, signal)
    const rawBuffs = new Map()
    const instances = new Map()
    const statuses = new Map()
    const queue = []
    let incomplete = options.missingBuffs
    function use(id, source, role, application, parent = null) {
        if (!id || typeof id !== 'string') return null
        if (!statuses.has(id)) statuses.set(id, { id, n: statuses.size + 1, uses: new Set(), variants: [] })
        const status = statuses.get(id)
        const usage = [source, role].filter(Boolean).join(' · ')
        status.uses.add(usage)
        const { target, assignments, actionBound, windowSeconds } = application || {}
        const key = JSON.stringify([id, target, assignments, !!actionBound, windowSeconds])
        if (!instances.has(key)) {
            const entry = { id, n: status.n, rows: [], effects: [], timing: [], links: [], unclassified: [],
                uses: new Set(), depth: parent ? parent.depth + 1 : 0 }
            instances.set(key, entry)
            status.variants.push(entry)
            queue.push({ entry, status, target, assignments, actionBound, windowSeconds })
        }
        const instance = instances.get(key)
        if (!instance.origin && application?.kind === 'buff' && !application.dynamicId && application.skillId) {
            instance.origin = { skill: application.chain[0]?.skillId || application.skillId, level: options.level,
                path: sourcePath(application), index: application.buffIndex }
        }
        instance.uses.add(usage)
        return instance
    }
    async function read({ entry, status, assignments, target, actionBound, windowSeconds }) {
        const id = entry.id
        if (signal.aborted) throw signal.reason
        try {
            const raw = await loadBuff(id)
            if (signal.aborted) throw signal.reason
            rawBuffs.set(id, raw)
            const model = describeBuff(raw, { assignments, target, actionBound, windowSeconds, expandApplications: true,
                character: options.character ?? true,
                characterData: options.tables.CharacterTable?.[options.row.id], names })
            entry.title = status.title = model.title
            entry.rows = model.rows
            entry.target = target
            entry.highlights = model.highlights
            entry.effects = model.effects
            entry.metrics = model.metrics
            entry.timing = model.timing
            entry.example = model.example
            entry.briefTiming = model.briefTiming
            entry.stackLimit = model.stackLimit
            entry.addsStacks = model.addsStacks
            entry.unclassified = model.unclassified
            entry.partial = !!(model.warnings.length || model.unclassified.length)
            if (entry.partial) incomplete = true
            entry.links = model.links
        } catch (error) {
            if (signal.aborted) throw error
            incomplete = entry.failed = true
            issue('buff-unavailable', 'BuffData', id, error.message)
        }
    }
    async function resolve() {
        // Process each breadth in reference order so numbering never depends
        // on network order. A repeated instance points at its existing number.
        for (let i = 0; i < queue.length;) {
            const batch = queue.slice(i, i + 4)
            await Promise.all(batch.map(read))
            for (const { entry } of batch) {
                for (const link of entry.links) {
                    if (options.applicationsOnly && !['create', 'aura'].includes(link.relation)) continue
                    if (entry.depth >= 3 || queue.length >= 160) {
                        entry.partial = incomplete = true
                        continue
                    }
                    const source = [t('buff', { n: entry.n }), entry.title, link.trigger, ...link.conditions, link.target].filter(Boolean).join(' · ')
                    const child = use(link.id, source, link.label, ['create', 'aura'].includes(link.relation) ? link : null, entry)
                    if (child && !child.origin && entry.origin) {
                        const path = childSource(entry.origin.path, entry.id, link)
                        if (path) child.origin = { ...entry.origin, path }
                    }
                    link.number = child?.n
                    link.variant = child ? statuses.get(link.id).variants.indexOf(child) : -1
                }
            }
            // A short batch may have discovered new links.
            i += batch.length
        }
        for (const { entry } of queue) {
            for (const link of entry.links) link.title = statuses.get(link.id)?.title
            if (entry.failed) continue
            entry.effects = entry.effects.map(([when, lines]) => [when, lines.map(line => {
                if (typeof line === 'string') return line
                const { link, fallback } = line
                const child = statuses.get(link.id)?.variants[link.variant]
                const preview = child && child !== entry && applicationPreview(link, child)
                link.inline = !!preview
                return preview || fallback
            })])
            entry.rows = [...entry.effects, ...entry.metrics]
        }
        return { statuses: [...statuses.values()], incomplete, rawBuffs, failed: queue.some(item => item.entry.failed) }
    }
    return { use, resolve }
}

function actionLabels(actions, group) {
    const result = new Map()
    const normal = actions.filter(item => item.raw?.skillSpecification === 'CharacterNormalAttack')
    const byId = new Map(normal.map(item => [item.id, item]))
    const targets = item => unique(item.windows.filter(w => w.relation === 'comboCache' && w.command === 'Attack' && byId.has(w.id)).map(w => w.id))
    // Use the group opener only if the rest of the list agrees with input
    // edges. Branches with the same predecessor can share a step number.
    const steps = new Map()
    if (normal.length && group.skillGroupType === 0) {
        steps.set(normal[0].id, 1)
        for (const item of normal) {
            if (!steps.has(item.id)) break
            for (const next of targets(item)) {
                if (next === normal[0].id) continue
                const step = steps.get(item.id) + 1
                if (steps.has(next) && steps.get(next) !== step) {
                    steps.clear()
                    break
                }
                steps.set(next, step)
            }
        }
        if (steps.size !== normal.length || normal.some((a, i) => i && steps.get(a.id) < steps.get(normal[i - 1].id))) steps.clear()
    }
    for (const [index, item] of actions.entries()) {
        const name = skillActionName(item.id, [item.patch], item.raw)
        const spec = item.raw?.skillSpecification
        const step = steps.get(item.id)
        const branches = normal.filter(a => steps.get(a.id) === step)
        let label = name === skillIdLabel(item.id) ? t('action', { n: index + 1 }) : name
        if (step) label = t('step', { n: step }) + (branches.length > 1 ? ' · ' + t('variant', { n: branches.indexOf(item) + 1 }) : '')
        else if (spec === 'CharacterPowerAttack') label = t('execution')
        else if (spec === 'CharacterPlungingAttack') label = t('plunge')
        result.set(item.id, label)
    }
    return result
}

function formatEffect(row) {
    if (row.kind === 'buff' && row.buffId) return row.target ? t('applyTarget', { target: row.target }) : t('apply')
    if (row.kind === 'check') return t('checkWhen', { condition: conditioned(row.test, '') })
    return effectLabel(row, {
        number: formatNumber, damage: type => combat('enums.attackAttributes.' + type.toLowerCase(), null, type),
        cost: type => {
            const key = { '0': 'ultimateSp', '1': 'atb', atb: 'atb', ultimatesp: 'ultimateSp', usp: 'ultimateSp' }[String(type).toLowerCase()]
            return key ? combat('enums.costTypes.' + key) : type
        },
        action: type => combat('timeline.actions.' + type, null, type)
    })
}

const via = relation => combat('overview.via.' + relation, null, relation)

// Group only equivalent display rows. Keep every source path, including
// distinct projectile launch slots. These are not a count of confirmed hits.
function actionFlow(item, name, resolver, names) {
    const rows = [...item.effects].sort((a, b) =>
        (a.frame ?? Infinity) - (b.frame ?? Infinity) ||
        (a.originEventIndex ?? a.eventIndex) - (b.originEventIndex ?? b.eventIndex))
    const steps = new Map()
    const referenced = new Set()
    for (const row of groupEffects(rows, labels(names), false)) {
        const title = formatEffect(row)
        const chain = row.chain.map((step, i) => {
            const id = row.chain[i + 1]?.skillId || row.skillId
            referenced.add(step.path)
            return { id, label: via(step.relation), relation: step.relation, frame: step.frame, statusId: step.statusId, delay: step.delay }
        })
        const source = phraseList([name, row.frame == null ? '' : t('frame', { n: row.frame }),
            ...chain.map(call => call.label), ...row.conditions])
        const status = resolver.use(row.buffId, source, title, row.kind === 'buff' ? row : null)
        const references = unique(row.checkBuffIds).filter(id => id !== row.buffId)
            .map(id => resolver.use(id, name, t('check')))
        const variants = unique((row.ratios || []).flatMap(ratio => (ratio.variants || []).map(variant =>
            combat('overview.potential', { level: variant.level, value: formatNumber(+(variant.value * 100).toFixed(3)) }))))
        const key = JSON.stringify([row.frame, chain, row.localFrame, row.path, row.kind, row.target,
            title, variants, row.conditions, row.checkBuffIds, row.buffId, row.assignments, row.ratios, row.poise])
        if (!steps.has(key)) steps.set(key, {
            title, frame: row.frame, local: row.localFrame, chain, target: row.target,
            actionType: row.actionType, path: row.path, amount: row.amount, order: row.originEventIndex, hpCount: row.hpCount,
            groupIndex: row.groupIndex,
            required: [...(row.required || []), ...row.branches.flatMap(b => b.prerequisites || [])],
            appliedTo: row.kind === 'buff' ? row.raw.targetSettings?.targetSource : null,
            conditions: row.conditions, kind: row.kind, variants, status, references, sources: [], inactive: inactiveEffect(row),
            sentence: conditioned(row.conditions, title), mechanic: row.mechanic, statusKind: row.statusKind,
            localConditions: row.localConditions, inheritedConditions: row.inheritedConditions,
            hasPoise: row.poise?.some(value => value !== 0), value: row.value, costType: row.costType,
            initial: row.ratios?.some(v => v.initial != null), unresolved: row.unresolved,
            coefficient: row.coefficient, method: row.method, percent: row.percent, stat: row.stat,
            count: row.count, finishAll: row.finishAll, layers: row.layers,
        })
        const step = steps.get(key)
        for (const node of row.nodes || [row]) {
            step.sources.push([...node.chain.map(call => call.path), node.path].join(' → '))
        }
    }
    const calls = item.links.map(link => ({
        ...link, label: via(link.relation), move: link.relation === 'castSkill' && names.skills.get(link.id),
        noEffect: !referenced.has(link.path) && !names.skills.has(link.id)
    }))
    return { steps: [...steps.values()], calls }
}

// The standalone inspector already has an analysis and a graph. Reuse
// these and the current request's Buff reader. No second pass over the
// skill files or the operator's other moves is necessary.
export async function inspectorGuide(item, options, names) {
    const resolver = statusResolver({ ...options, applicationsOnly: true }, names)
    const instances = new Map()
    const steps = []
    for (const row of item.effects) {
        if (row.kind === 'check' && row.actionType.startsWith('SaveBuffStackNum')) {
            resolver.use(row.buffId, '', '')
        }
        if (row.kind !== 'buff' || !row.buffId) continue
        const status = resolver.use(row.buffId, '', '', row)
        instances.set(row, status)
        steps.push({ kind: 'buff', status, inactive: inactiveEffect(row), conditions: row.conditions,
            chain: row.chain.map(call => ({ label: via(call.relation) })) })
    }
    const { rawBuffs, statuses, failed } = await resolver.resolve()
    const benefits = statusOutcomes({ steps }, statuses, labels(names))
    const healing = [...item.effects, ...benefits].filter(e => e.stat)
    const lookup = choiceGuides(item, combatValues(item.analysis, null, item.raw))
    const scales = scalingGuide({ ...options, actions: [item], rawBuffs, healing })
    return { instances, failed, benefits, scaling: [...lookup.guides, ...scales] }
}

export async function analyzeSelection(options, includeGuide = true) {
    const { group, row, tables, level, signal, issue } = options
    const loadBuff = options.loadBuff || createBuffReader(options.buffs, signal)
    const result = await analyzeGroup({ ...options, loadBuff, characterId: row.id, isCurrent: () => !signal.aborted })
    const resolver = statusResolver({ ...options, loadBuff }, result.names)
    const titles = actionLabels(result.actions, group)
    const actions = result.actions.map(item => {
        const name = titles.get(item.id)
        for (const warning of item.warnings) issue(warning.code, 'SkillData', warning.skillId, warning.path)
        const windows = item.windows.map(window => {
            const outside = row.groups.filter(g => g.key !== group.key && list(g.skillIdList).includes(window.id))
            return {
                ...window, label: titles.get(window.id) || outside.map(g => g.title).join(' / ') || t('external'),
                references: window.checkBuffIds.map(id => resolver.use(id, name, t('check')))
            }
        })
        const flow = actionFlow(item, name, resolver, result.names)
        const next = unique(windows.filter(w => w.relation === 'comboCache' && w.command === 'Attack').map(w => w.label))
        const values = list(item.patch?.subDescDataList).length
            ? getCombatGroup({ skillIdList: [item.id] }, tables.SkillPatchTable, level).rows.filter(v => !v.conditionId)
            : []
        return {
            id: item.id, name, next, windows, values, ...flow, warnings: item.warnings,
            failed: !item.analysis, frames: item.raw?.durationFrame,
            members: unique([item.id, ...item.links.map(link => link.id),
                ...item.effects.flatMap(e => [e.skillId, ...e.chain.map(call => call.skillId)])])
        }
    })
    const related = await resolver.resolve()
    const retryable = related.failed || actions.some(item => item.failed || item.warnings.some(w => w.code.includes('LOAD_FAILED')))
    let guide
    if (includeGuide) {
        try {
            guide = buildGuide({ options, actions, result, rawBuffs: related.rawBuffs, statuses: related.statuses, upgrades: upgradeRows(options) })
        } catch (error) {
            // The action timeline and status details can still be read independently.
            issue('guide-unavailable', 'CharGrowthTable', group.key, error.message)
        }
    }
    return { guide, actions, retryable, names: result.names, statuses: related.statuses, incomplete: result.incomplete || related.incomplete }
}

// Placeholder keys for cost, cooldown and charges follow param_type_map.
// A shared key with conflicting assignments has no single display value.
const parameters = { 1: 'costValue', 2: 'coolDown', 3: 'maxChargeTime' }
function upgradeDescription(effect, data) {
    const values = new Map()
    function set(key, value) {
        if (!key || !Number.isFinite(value)) return
        key = key.toLowerCase()
        values.set(key, values.has(key) && values.get(key) !== value ? null : value)
    }
    for (const [index, entry] of data.entries()) {
        for (const source of [entry.attachBuff, entry.attachSkill]) {
            for (const [position, field] of list(source?.blackboard).entries()) {
                const value = field.valueStr || (field.valueDouble ?? field.value)
                set(field.key, value)
                set(index + ',' + position, value)
            }
        }
        const bb = entry.skillBbModifier
        const param = entry.skillParamModifier
        const attr = entry.attrModifier
        if (attr?.attrType) set(buffAttributeKey(attr.attrType), attr.attrValue)
        set(bb?.bbKey, bb?.floatValue)
        set(parameters[param?.paramType], param?.paramValue)
    }
    return interpolate(window.AKEV3.text(effect?.desc, ''), values)
}

export function upgradeRows({ tables, row }) {
    const upgrades = []
    const growth = tables.CharGrowthTable[row.id]
    function add(id, name, rank, potential, talent) {
        if (!id) return
        const effect = tables.PotentialTalentEffectTable?.[id]
        const data = list(effect?.dataList)
        upgrades.push({
            id, name: [rank, plain(name)].filter(Boolean).join(' · '), description: upgradeDescription(effect, data),
            label: plain(name), talent,
            potential, modifiers: data.filter(item => !item.activeCondition?.length)
                .map(item => item.skillParamModifier).filter(param => param?.skillId),
            missing: !effect,
            skills: unique(data.flatMap(item => [item.skillBbModifier?.skillId, item.skillParamModifier?.skillId, item.attachSkill?.skillId])),
            attached: data.map(item => item.attachBuff).filter(buff => buff?.buffId)
        })
    }
    const talents = Object.values(growth.talentNodeMap || {}).map(node => node.passiveSkillNodeInfo)
        .filter(info => info?.talentEffectId).sort((a, b) => a.index - b.index || a.level - b.level)
    for (const info of talents) add(info.talentEffectId, info.name, t('talent', { level: info.level }), null, { index: info.index, level: info.level })
    const potentials = list(tables.CharacterPotentialTable?.[row.id]?.potentialUnlockBundle)
    const offset = potentials.some(item => item.level === 0) ? 1 : 0
    for (const item of potentials) {
        const level = Number(item.level) + offset
        add(item.potentialEffectId, item.name, t('potential', { level }), level)
    }
    return upgrades
}

// Resolve one group at a time and retain only short facts. Raw status files
// can be reused within the same level, inputs and derived results cannot.
export async function actionSummary(options) {
    const { row, signal, tables, level } = options
    const loadBuff = createBuffReader(options.buffs, signal)
    const entries = []
    for (const group of row.groups) {
        signal.throwIfAborted()
        const levels = levelsFor(group, tables.SkillPatchTable)
        if (levels.length && !levels.includes(level)) {
            entries.push({ group, otherLevel: true, facts: [] })
            continue
        }
        const data = await analyzeSelection({ ...options, group, loadBuff })
        signal.throwIfAborted()
        entries.push({ group, data, facts: groupSummary(data) })
    }
    const stacks = stackConnections(entries)
    const links = statusConnections(entries, stacks)
    return {
        stacks, links, items: entries.map(({ group, facts, otherLevel }) => ({ group, facts, otherLevel })),
        retryable: entries.some(e => e.data?.retryable),
        incomplete: entries.some(e => e.data && (e.data.incomplete || !e.data.guide))
    }
}

export async function analyzeCharacter(options, current) {
    const { row, group, signal } = options
    const byStatus = new Map()
    const bySkill = new Map()
    const upgrades = upgradeRows(options)
    let incomplete = current.incomplete
    let retryable = current.retryable
    const register = (source, statuses) => {
        for (const status of statuses) {
            if (!byStatus.has(status.id)) byStatus.set(status.id, { title: status.title, sources: [] })
            const match = byStatus.get(status.id)
            match.title ||= status.title
            match.sources.push({ source, uses: [...status.uses] })
        }
    }
    // Only this tab needs the other groups. Keep a compact index of their
    // references, not a second set of action graphs.
    for (const other of [group, ...row.groups.filter(g => g.key !== group.key)]) {
        if (signal.aborted) throw signal.reason
        const data = other === group ? current : await analyzeSelection({ ...options, group: other }, false)
        incomplete ||= data.incomplete
        retryable ||= data.retryable
        register(other.title, data.statuses)
        for (const action of data.actions) {
            for (const id of action.members) {
                if (!bySkill.has(id)) bySkill.set(id, new Set())
                bySkill.get(id).add(other.title + ' · ' + action.name)
            }
        }
    }
    const resolver = statusResolver(options, current.names)
    for (const entry of upgrades) {
        entry.matches = unique(entry.skills.flatMap(id => [...(bySkill.get(id) || [])]))
        entry.states = entry.attached.map(({ buffId, blackboard }) => {
            const assignments = Object.fromEntries(list(blackboard).filter(pair => pair.key).map(pair => {
                const value = pair.valueStr || (pair.valueDouble ?? pair.value)
                return [pair.key, { value, resolved: value != null, dynamic: !!pair.isDynamic }]
            }))
            return resolver.use(buffId, entry.name, t('apply'), { assignments })
        })
        incomplete ||= entry.missing
    }
    const related = await resolver.resolve()
    register(t('upgrades'), related.statuses)
    const shared = [...byStatus.values()].filter(status => status.sources.length > 1)
    return { upgrades, shared, statuses: related.statuses, incomplete: incomplete || related.incomplete, retryable: retryable || related.failed }
}
