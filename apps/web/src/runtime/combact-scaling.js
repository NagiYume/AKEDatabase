import { combatValues, potentialChanges } from './combat-values.js'
import { formatNumber } from './combact-buffs.js'
import { gamePlainText } from './game-text.js'

const t = (key, params) => window.akeI18n.t('modules.combact.guideScaling.' + key, params)
const list = value => Array.isArray(value) ? value : []
const type = action => window.AKEV3SkillData.formatActionType(action?.$type)
const enabled = action => action && action.isEnable !== false
const sequence = group => list(group?.actionData).filter(enabled)
const restricted = group => group?.onlyExecuteWhenSourceIsMainChar || group?.onlyExecuteWhenSourceIsGuard
const during = buff => list(buff?.buffEventAction)
    .filter(event => enabled(event) && event.buffEvent === 'DuringBuffEnable')
    .flatMap(event => list(event.actions)).filter(group => enabled(group) && !restricted(group))

// In this snapshot the Vulnerability tag and four-stack limit agree across
// the physical status's applyTags/stackingSettings, ba.noguard and the
// target check in Lifeng's battle skill. Other tags stay in the detail view.
const stacks = [0, 1, 2, 3, 4]
const terms = {
    Spell: 'ba.spellvul', Physical: 'ba.physicalvul', All: 'ba.vulnerable',
    Crystal: 'ba.crystvul', Natural: 'ba.naturalvul', Fire: 'ba.firevul', Pulse: 'ba.pulsevul'
}

function countsVulnerability(action) {
    const query = action.buffSettings?.tagQuery
    return action.checkTarget?.targetSource === 'Target' && !action.limitSkillCastId
        && action.buffStackNumType === 'BuffCount' && action.buffSettings?.checkType === 'Tag'
        && query?.queryType === 'HasAny' && query.tags?.length === 1 && query.tags[0]?.tagId === 1075718177
}

// Connect the computed key to the actual rate consumed by the child status.
// Never infer a percentage from the name of a variable or a display string.
function rateOutput(create, rawBuffs) {
    if (create.targetSettings?.targetSource !== 'Target' || create.buffs?.length !== 1
        || create.count?.useBlackboardKey || create.count?.value !== 1) return
    const buff = create.buffs[0]
    if (!buff?.assignBlackboard || buff.readIdFromBlackboard) return
    const child = during(rawBuffs.get(buff.buffId)).flatMap(sequence)
    const rates = child.filter(action => type(action) === 'VulnerableAction')
    if (rates.length !== 1 || child.some(action => !['VulnerableAction', 'EffectAction'].includes(type(action)))) return
    const { rate, subType, enhancingList, target } = rates[0]
    if (!rate?.useBlackboardKey || target?.targetSource !== 'Owner'
        || enhancingList?.length || rates[0].overrideChildBuffId) return
    const inputs = list(buff.assignItems).filter(item => item?.targetKey === rate.blackboardKey)
    if (inputs.length !== 1 || inputs[0].useDirectValue || !inputs[0].inputValueKey) return
    const name = window.hyperlinkConfig?.[terms[subType]]?.name
    const effect = gamePlainText(window.AKEV3.text(name, ''))
        || (['Physical', 'Spell'].includes(subType) ? t(subType) : '')
    if (effect) return { key: inputs[0].inputValueKey, effect }
}

function compare(op, a, b) {
    if (!Number.isFinite(a) || !Number.isFinite(b)) return
    switch (op) {
        case 'GT': return a > b
        case 'GE': return a >= b
        case 'LT': return a < b
        case 'LE': return a <= b
        case 'EQ': case 'Equals': return a === b
        case 'NE': return a !== b
    }
}

// Only replay a local sequence of deterministic operations. Unsupported
// gates, reads and writes invalidate the example instead of becoming zero.
function evaluate(steps, inputs, count, output) {
    const values = new Map(inputs)
    const read = field => field?.useBlackboardKey ? values.get(field.blackboardKey) : field?.value
    function run(actions, depth) {
        if (depth > 8) return false
        for (const action of actions) {
            const { key, operation } = action
            switch (type(action)) {
                case 'EffectAction': case 'DebugPrintAction': break
                case 'ModifyDynamicBlackboard': {
                    if (!key || !action.directValue) return false
                    const a = values.get(key), b = read(action.value)
                    if (!Number.isFinite(b) || operation !== 'Assign' && !Number.isFinite(a)) return false
                    if (operation === 'Assign') values.set(key, b)
                    else if (operation === 'Multiply') values.set(key, a * b)
                    else if (operation === 'Add') values.set(key, a + b)
                    else if (operation === 'Subtract') values.set(key, a - b)
                    else return false
                    break
                }
                case 'SaveBuffStackNumAdvanced':
                    if (!key || !countsVulnerability(action)) return false
                    values.set(key, count)
                    break
                case 'IfElseAction': {
                    const tests = sequence(action.conditionAction)
                    if (!action.alwaysNext || tests.length !== 1 || restricted(action.conditionAction)) return false
                    const [test] = tests
                    let pass
                    if (type(test) === 'CheckBuffStackNumAdvanced' && countsVulnerability(test)) {
                        pass = compare(test.compareType, count, read(test.value))
                    } else if (type(test) === 'CompareFloat') {
                        pass = compare(test.compare, read(test.valueA), read(test.valueB))
                    }
                    if (pass === undefined) return false
                    const branch = pass ? action.succeedActions : action.failActions
                    if (restricted(branch) || !run(sequence(branch), depth + 1)) return false
                    break
                }
                default: return false
            }
        }
        return true
    }
    return run(steps, 0) ? values.get(output) : null
}

// An ability entity may forward its caller's blackboard. Carry a potential
// change through only for a verified pass-through with the same base value.
function scenarios(action, effect, changes) {
    const base = new Map()
    const upgrades = new Map()
    const event = action.analysis.events[effect.originEventIndex]
    const parent = event?.raw
    const inherited = effect.chain.length === 1 && effect.chain[0].relation === 'abilityEntitySkill'
        && parent?.assignBlackboard && !parent.assignPairs?.length && !parent.assignItems?.length
    const board = combatValues(action.analysis, changes.get(action.id), action.raw)
    for (const [key, field] of Object.entries(effect.assignments || {})) {
        if (!field.resolved || !Number.isFinite(field.value)) continue
        base.set(key, field.value)
        if (!field.blackboardKey || effect.chain.length && !inherited) continue
        const input = { useBlackboardKey: true, blackboardKey: field.blackboardKey }
        const source = board.describe(input, event)
        if (source.value !== field.value) continue
        for (const { level, value } of source.variants) {
            if (!upgrades.has(level)) upgrades.set(level, [])
            upgrades.get(level).push([key, value])
        }
    }
    const result = new Map([[0, base]])
    let previous = base
    for (const [level, pairs] of [...upgrades].sort(([a], [b]) => a - b)) {
        previous = new Map([...previous, ...pairs])
        result.set(level, previous)
    }
    return result
}

function preview(steps, output, inputs) {
    const rows = []
    let description = ''
    const { effect } = output
    for (const [n, values] of inputs) {
        const rates = stacks.map(count => evaluate(steps, values, count, output.key))
        if (!rates.every(Number.isFinite)) return
        const cells = rates.map(value => formatNumber(value * 100) + '%')
        if (!n) {
            if (new Set(cells).size === 1) return
            description = t('example', { effect, start: cells[0], end: cells.at(-1) })
        } else {
            if (cells.every((value, i) => value === rows.at(-1)[i + 1])) continue
            if (rates[0] > 0 && cells[0] !== rows.at(-1)[1]) description += t('bonus', { n, effect, value: cells[0] })
            if (cells.at(-1) === cells.at(-2)) description += t('plateau', { n, count: stacks.at(-2) })
        }
        rows.push([n ? t('potential', { n }) : t('base'), ...cells])
    }
    return {
        title: t('title', { effect }), description, rows,
        headers: [t('stacks'), ...stacks.map(n => t('count', { n }))]
    }
}

export function scalingGuide({ rawBuffs, actions, tables, row }) {
    const changes = potentialChanges([tables.CharacterPotentialTable?.[row.id]], tables.PotentialTalentEffectTable)
    const guides = []
    for (const action of actions) {
        if (!action.analysis) continue
        for (const effect of action.effects) {
            if (effect.kind !== 'buff' || !effect.assignBlackboard || effect.branches.length || effect.checkBuffIds.length) continue
            for (const group of during(rawBuffs.get(effect.buffId))) {
                const steps = sequence(group)
                const end = steps.findIndex(action => type(action) === 'CreateBuffAction')
                if (end < 1) continue
                const output = rateOutput(steps[end], rawBuffs)
                if (!output) continue
                const guide = preview(steps.slice(0, end), output, scenarios(action, effect, changes))
                if (guide) guides.push(guide)
            }
        }
    }
    return guides
}
