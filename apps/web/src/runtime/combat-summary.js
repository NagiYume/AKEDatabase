// A short reading from the same effects as the detailed guide. No character
// text, tutorial, node names, file names or parameter spellings are required.
import { conditioned, lower, phraseList, triggerRoutes } from './combat-prose.js'
import { formatNumber } from './combact-buffs.js'

export const summaryText = (key, params) => window.akeI18n.t('modules.combact.summary.' + key, params)
const t = summaryText
const percent = value => formatNumber(Number((100 * value).toFixed(3))) + '%'

function headline(guide) {
    const hit = guide.headline
    if (!hit) return ''
    const params = { damage: hit.damage, n: hit.count, value: percent(hit.total), moves: hit.segments }
    const line = t(guide.combo ? 'combo' : hit.count === 1 ? 'one' : 'hits', params)
    return [line, ...hit.variants.map(v => t('variant', { n: v.level, value: percent(v.value) }))].join(window.akeI18n.t('modules.combat.prose.sentenceSpace'))
}

// Reuse the calculator's formatted cells, including branch names. The
// first two impact columns are examples, never a limit. A switch, in
// contrast, lists an explicit set of cases.
function figures(scale) {
    const lookup = scale.kind === 'lookup'
    if (!lookup && scale.kind !== 'impact') return []
    const last = lookup ? scale.samples.length : Math.min(2, scale.samples.length)
    if (last < 2) return []
    return scale.rows.map((row, index) => {
        const params = { effect: row[0], a: scale.headers[1], b: scale.headers[last], from: row[1], to: row[last] }
        if (lookup) return t(!scale.entryConditions?.[index] ? 'baseCase' : 'case', { ...params, resource: scale.resource })
        return row.slice(1).every(cell => cell === row[1])
            ? t('same', { effect: row[0], value: row[1] }) : t('examples', params)
    })
}

function summaryRoute(checks) {
    const first = window.akeI18n.t('modules.combat.effectRules.firstTrigger')
    const each = window.akeI18n.t('modules.combat.effectRules.onceEach')
    const other = checks.filter(line => line !== first && line !== each)
    if (other.length && checks.includes(first)) {
        return { lead: conditioned(other, ''), conditions: [], example: t(checks.includes(each) ? 'firstEach' : 'first') }
    }
    return { lead: conditioned(checks, ''), conditions: [] }
}

// Share a single prerequisite only for effects in the same execution
// block. Equal words in different branches or calls are not evidence of
// a shared trigger. Keep the original one-hit qualifier on a partial hit.
function commonTrigger(items, direct) {
    const groups = new Map()
    const results = []
    for (const item of items) {
        const hit = direct.get(item)
        if (!hit) { results.push(item); continue }
        const { step, index, name, checks } = hit
        const [source] = step.sources
        const path = source?.replace(/\.actionData\[\d+\]$/, '')
        if (!checks.length || step.sources.length !== 1 || !path || source === path
            || checks.includes(window.akeI18n.t('modules.combat.effectRules.other'))) {
            results.push(item)
            continue
        }
        const key = JSON.stringify([index, step.frame, path, checks, step.references.map(ref => ref?.id)])
        const line = phraseList([step.title, ...step.variants])
        const effect = item.kind === 'damage' ? t('partialHit', { effect: lower(line) }) : line
        const first = groups.get(key)
        if (!first) {
            groups.set(key, { item, effect })
            results.push(item)
            continue
        }
        if (!first.item.route) {
            first.item.label = name
            first.item.route = summaryRoute(checks)
            first.item.line = first.effect
        }
        if (first.item.line !== effect && !first.item.details.includes(effect)) first.item.details.push(effect)
    }
    return results
}

// Keep the most informative instance of each kind. Alternatives remain
// separate, and a conditional effect keeps its original gates and timing.
export function groupSummary(data) {
    const { guide, actions } = data
    if (!guide) return []
    const facts = new Map()
    const direct = new Map()
    function offer(kind, score, line, label = '', route = null, details = []) {
        if (!line || (facts.get(kind)?.score ?? -1) >= score) return
        const fact = { kind, score, line, label, route, details }
        facts.set(kind, fact)
        return fact
    }
    offer('damage', 96, headline(guide))
    const scaled = new Set()
    if (guide.basic) {
        scaled.add('damage')
        if (!guide.headline) offer('panelBasic', 97, guide.basic.short)
        else if (Math.abs(guide.headline.total * 100 - guide.basic.total) > 0.0005) {
            facts.get('damage').details.push(t('listed', { value: guide.basic.value }))
        }
    }
    const timedHeals = guide.items.some(item => item.benefits?.some(f => f.kind === 'HealAction' && f.stat))
    for (const scale of guide.scaling) {
        const kind = ({ channel: 'damage', impact: 'damage' })[scale.kind] || scale.kind
        if (kind === 'heal' && timedHeals && scale.singleHeal) continue
        if (kind === 'heal' || kind === 'damage') scaled.add(kind)
        if (scale.sequence) scaled.add('damage')
        if (kind === 'lookup' || scale.includesSP) scaled.add('resource')
        // The output includes the relevant input, example range and any
        // partial-hit assumption. Do not cherry-pick the largest cell.
        offer(kind, 100, scale.short || scale.description, scale.title, null, figures(scale))
    }
    const multiple = guide.items.filter(entry => !entry.auxiliary).length > 1
    const hasNormal = guide.items.some(item => item.normal)
    for (const [i, item] of guide.items.entries()) {
        if (item.failed || hasNormal && !item.normal) continue
        const name = multiple ? item.name : ''
        if (item.control) offer('control', 95, item.control, name)
        for (const fact of item.benefits) {
            const label = [name, fact.trigger !== fact.lead && fact.trigger].filter(Boolean).join(' · ')
            const effect = phraseList([fact.line, fact.timing])
            const heal = fact.kind === 'HealAction'
            const rank = fact.kind === 'TriggerComboSkillAction' ? 82 : heal ? 92
                : fact.kind === 'ObtainCostAction' ? fact.loss ? 25 : 83
                : fact.kind === 'ChangeSkillAction' ? 78 : fact.measurable ? 87 : 65
            offer('status:' + fact.kind, rank, effect, label, fact)
        }
        for (const entry of item.triggered) {
            if (item.normal && (guide.basic || item.control)) continue
            offer('follow', 81, entry.lines[0], [name, entry.when].filter(Boolean).join(' · '), entry, entry.lines.slice(1))
        }
        for (const step of actions[i].steps) {
            const launch = step.chain.length === 1 && step.chain[0].relation === 'projectileHit' && !step.chain[0].statusId && step.local === 0
            if (step.inactive || step.chain.length && !launch || step.frame == null) continue
            if (item.control && (step.kind === 'damage' && !step.hpCount || step.kind === 'resource' && step.costType === 'Atb')) continue
            const checks = launch ? [step.chain[0].label, ...step.conditions.filter(c =>
                c !== window.akeI18n.t('modules.combat.effectRules.skillHit'))] : step.conditions
            const sentence = launch ? conditioned(checks, step.title) : step.sentence
            const line = phraseList([sentence, ...step.variants])
            const add = (kind, score, label = name) => {
                const fact = offer(kind, score, line, label)
                if (fact) direct.set(fact, { step, index: i, name, checks })
            }
            if (step.kind === 'damage' && !step.hpCount && step.hasPoise && !step.unresolved) {
                add('stagger', item.normal ? 89 : 76)
            } else if (step.kind === 'damage' && step.hpCount) {
                if (!scaled.has('damage') && !guide.headline && !step.unresolved) {
                    add('damage', step.conditions.length ? 60 : 75, [name, t('oneHit')].filter(Boolean).join(' · '))
                }
            } else if (step.kind === 'heal' && !scaled.has('heal')) {
                add('heal', 94)
            } else if (step.kind === 'resource' && !scaled.has('resource') && step.method !== 'breaking' && step.amount && step.coefficient !== 0) {
                add('resource', step.amount < 0 ? 25 : 86)
            } else if (step.mechanic && step.actionType !== 'SetSuperArmorAction') {
                add('effect', step.mechanic.polarity ? 88 : 72)
            }
        }
        // An action can consist only of a timed status. Preserve the target
        // and conditions instead of inventing an amount or an instant hit.
        for (const state of item.states) {
            const { entry, context } = state
            if (entry.failed || !entry.title || !entry.briefTiming) continue
            offer('other', 10, phraseList([entry.title, entry.briefTiming]), [name, context].filter(Boolean).join(' · '))
        }
        for (const moment of item.groups) {
            for (const point of moment.summary) offer('other', 20, point.line, [name, moment.time].filter(Boolean).join(' · '), point.route)
        }
    }
    const items = [...facts.values()].sort((a, b) => b.score - a.score)
    const best = items.filter((item, i) => (!i || item.kind !== 'other')
        && items.findIndex(x => x.line === item.line && x.label === item.label) === i).slice(0, 3)
    return commonTrigger(best, direct)
}

// An application, an explicit read in a formula, and a removal are three
// different facts. A common ID by itself cannot prove a producer/consumer
// loop. Require the same actor, one stack counter and a known stack policy.
export function stackConnections(entries) {
    const self = window.akeI18n.t('modules.combat.targets.self')
    const resources = new Map()
    for (const { group, data } of entries) {
        for (const scale of data?.guide?.scaling || []) {
            const stack = scale.stack
            if (!stack?.self || !stack.max || stack.max < 2 || !stack.effect) continue
            // Require the read used by this particular skill and timeline
            // group. Identical move names or a read on a sibling track do
            // not identify the input that determined the amount.
            const action = data.actions[stack.actionIndex]
            if (!action || stack.groupIndex == null) continue
            const reads = action.steps.filter(s => s.kind === 'check' && s.actionType.startsWith('SaveBuffStackNum')
                && s.status?.id === stack.id && s.target === self && s.status.stackLimit === stack.max
                && !s.chain.length && s.groupIndex === stack.groupIndex)
            if (reads.length !== 1) continue
            const [before] = reads
            const clear = action.steps.some(s => s.status?.id === stack.id && s.target === self && !s.chain.length
                && s.statusKind === 'finish' && s.finishAll === true && !s.conditions.length
                && s.frame != null && before.frame != null && (s.frame > before.frame
                    || s.frame === before.frame && s.order > before.order && s.groupIndex === before.groupIndex))
            const reset = clear && !data.guide.items[stack.actionIndex].alternate
            if (!resources.has(stack.id)) resources.set(stack.id, { stack, uses: [], names: new Set() })
            const resource = resources.get(stack.id)
            if (stack.term) resource.names.add(stack.term)
            const line = t(reset ? 'readAndClear' : 'read', { effect: stack.effect })
            const move = data.actions.length > 1 ? action.name : ''
            resource.uses.push({ group, line: [move, conditioned(before.conditions, line)].filter(Boolean).join(' · ') })
        }
    }
    const result = []
    for (const { stack, uses, names } of resources.values()) {
        if (!uses.length) continue
        const sources = []
        for (const { group, data } of entries) {
            if (!data || !uses.some(use => use.group.key !== group.key)) continue
            const cases = new Map()
            for (const action of data.actions) {
                for (const step of action.steps) {
                    if (step.kind !== 'buff' || step.actionType !== 'CreateBuffAction' || step.status?.id !== stack.id
                        || step.status.stackLimit !== stack.max || step.target !== self || step.inactive
                        || !Number.isSafeInteger(step.count) || step.count <= 0) continue
                    const count = step.status.addsStacks && step.count <= stack.max ? step.count : null
                    const gain = count ? t(count === 1 ? 'gainOne' : 'gain', { n: count }) : t('gainUnknown')
                    const move = data.actions.length > 1 ? action.name : ''
                    const line = [move, phraseList([gain, step.status.briefTiming])].filter(Boolean).join(' · ')
                    if (!cases.has(line)) cases.set(line, new Map())
                    const path = [...step.chain.map(c => [c.label]), step.conditions]
                    cases.get(line).set(JSON.stringify(path), path)
                }
            }
            for (const [line, paths] of cases) {
                const route = triggerRoutes(paths, { names: data.names })
                sources.push({ group, line, route })
            }
        }
        if (!sources.length) continue
        const term = names.size === 1 ? [...names][0] : ''
        const title = term ? t('namedStacks', { term }) : t('stacks', { n: stack.max })
        result.push({ id: stack.id, title, sources, uses: uses.filter((entry, i) =>
            uses.findIndex(e => e.group.key === entry.group.key && e.line === entry.line) === i) })
    }
    return result
}

// A status check can also unlock a follow-up without using its stack
// count as an operand. Keep the gate separate from the effect's own
// target. A check, a removal or a failed conjunction is never a source.
export function statusConnections(entries, stacks) {
    const skip = new Set(stacks.map(item => item.id))
    const links = new Map()
    for (const { group, data } of entries) {
        for (const action of data?.actions || []) {
            if (action.failed) continue
            for (const step of action.steps) {
                if (step.inactive || step.frame == null || step.chain.length) continue
                const benefit = step.kind === 'resource' ? step.amount > 0 && step.coefficient > 0
                    : step.kind === 'damage' ? step.hpCount && !step.unresolved
                    : step.kind === 'heal' || step.mechanic?.polarity
                if (!benefit) continue
                for (const gate of step.required) {
                    if (skip.has(gate.id) || !step.conditions.includes(gate.caption)) continue
                    // Do not call a common effect a payoff of the condition
                    // just because it occurs in both arms of a branch.
                    if (action.steps.some(other => other !== step && other.frame === step.frame
                        && other.target === step.target && other.title === step.title
                        && !other.required.some(q => q.id === gate.id && q.self === gate.self))) continue
                    const key = JSON.stringify([gate.id, gate.self])
                    if (!links.has(key)) links.set(key, { id: gate.id, key, self: gate.self, uses: [], sources: [] })
                    const context = step.conditions.map(label => label === gate.caption
                        && !step.required.some(q => q.id !== gate.id && q.caption === label)
                        ? t(gate.self ? 'stillActive' : 'sameTarget') : label)
                    const line = phraseList([conditioned(context, step.title), ...step.variants])
                    const { uses } = links.get(key)
                    if (!uses.some(x => x.group.key === group.key && x.line === line)) uses.push({ group, line })
                }
            }
        }
    }
    for (const link of links.values()) {
        for (const { group, data } of entries) {
            if (!data || !link.uses.some(x => x.group.key !== group.key)) continue
            const routes = new Map()
            for (const action of data.actions) {
                for (const step of action.steps) {
                    if (step.kind !== 'buff' || step.actionType !== 'CreateBuffAction' || step.inactive
                        || step.status?.id !== link.id || step.status.failed || !step.status.briefTiming
                        || step.frame == null || step.chain.length || !Number.isSafeInteger(step.count) || step.count < 1) continue
                    if (link.self ? !['Owner', 'Source'].includes(step.appliedTo)
                        : step.appliedTo !== 'Target' && !(step.appliedTo === 'Context' && step.target
                            && ['current', 'selected', 'locked', 'enemies', 'areaEnemies'].some(key =>
                                step.target === window.akeI18n.t('modules.combat.targets.' + key)))) continue
                    const line = phraseList([t(link.self ? 'applySelf' : 'applyTarget'), step.status.briefTiming])
                    if (!routes.has(line)) routes.set(line, new Map())
                    routes.get(line).set(JSON.stringify(step.conditions), [step.conditions])
                }
            }
            for (const [line, paths] of routes) {
                link.sources.push({ group, line, route: triggerRoutes(paths, { names: data.names }) })
            }
        }
        link.uses = link.uses.filter(item => link.sources.some(s => s.group.key !== item.group.key))
        link.title = t(link.self ? 'setupSelf' : 'setupTarget')
    }
    return [...links.values()].filter(link => link.uses.length && link.sources.length)
}
