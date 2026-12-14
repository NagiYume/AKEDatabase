// Only follow changes linked to an actual potential unlock. Talent passives,
// extra activation conditions and unsupported operators need a separate model.
export function potentialChanges(unlocks, effects) {
    const bySkill = new Map()
    for (const owner of Object.values(unlocks || {})) {
        const rows = Array.isArray(owner?.potentialUnlockBundle) ? owner.potentialUnlockBundle : []
        const offset = rows.some(row => row.level === 0) ? 1 : 0
        for (const row of rows) {
            const level = Number(row.level) + offset
            if (!Number.isInteger(level) || level < 1) continue
            const data = effects?.[row.potentialEffectId]
            for (const item of Array.isArray(data?.dataList) ? data.dataList : []) {
                const modifier = item?.skillBbModifier
                if (!modifier?.skillId || !modifier.bbKey || item.activeCondition?.length || modifier.stringValue) continue
                if (!bySkill.has(modifier.skillId)) bySkill.set(modifier.skillId, new Map())
                const levels = bySkill.get(modifier.skillId)
                if (!levels.has(level)) levels.set(level, [])
                levels.get(level).push(modifier)
            }
        }
    }
    return bySkill
}

// Each passive rank supplies its own values. Keep the rank groups separate
// from cumulative potential upgrades and never apply them to a base stat.
export function talentChanges(growth, effects) {
    const bySkill = new Map()
    for (const character of Object.values(growth || {})) {
        const groups = new Map()
        for (const node of Object.values(character?.talentNodeMap || {})) {
            const info = node?.passiveSkillNodeInfo
            if (!info?.talentEffectId || !Number.isInteger(info.level) || info.level < 1) continue
            if (!groups.has(info.index)) groups.set(info.index, [])
            groups.get(info.index).push(info)
        }
        for (const ranks of groups.values()) {
            ranks.sort((a, b) => a.level - b.level)
            for (const info of ranks) {
                for (const item of effects?.[info.talentEffectId]?.dataList || []) {
                    const mod = item.skillBbModifier
                    if (!mod?.skillId || !mod.bbKey) continue
                    if (!bySkill.has(mod.skillId)) bySkill.set(mod.skillId, new Map())
                    const keys = bySkill.get(mod.skillId)
                    if (!keys.has(mod.bbKey)) keys.set(mod.bbKey, { ranks, assignments: [] })
                    const entry = keys.get(mod.bbKey)
                    if (entry.ranks !== ranks || item.activeCondition?.length || mod.stringValue
                        || mod.modifyType !== 3 || !Number.isFinite(mod.floatValue)) entry.ambiguous = true
                    entry.assignments.push({ info, value: mod.floatValue })
                }
            }
        }
    }
    return bySkill
}

const comparisons = {
    GE: (a, b) => a >= b, GT: (a, b) => a > b, LE: (a, b) => a <= b,
    LT: (a, b) => a < b, Equals: (a, b) => a === b, EQ: (a, b) => a === b, NE: (a, b) => a !== b
}

function arithmetic(op, a, b) {
    if (!Number.isFinite(b)) return null
    if (op === 'Assign') return b
    if (!Number.isFinite(a)) return null
    switch (op) {
        case 'Multiply': return a * b
        case 'Add': return a + b
        case 'Subtract': return a - b
        case 'Divide': return b === 0 ? null : a / b
        default: return null
    }
}

// A calculation is usable only before the action reading it. Group indices
// are storage order, not time. Branches, loops and event writes stay unknown.
export function combatValues(analysis, levels, data, talents) {
    const entries = analysis.blackboard?.byKey || {}
    const writes = new Map()
    const sequences = new Map()
    const sequenceOf = event => event.path.replace(/\[\d+\]$/, '')
    const flags = new Set()
    const scenarios = [{ level: 0, values: Object.create(null) }]
    const base = key => {
        const entry = entries[key]
        if (!key || !Object.hasOwn(entries, key) || !entry || entry.resolved === false) return null
        if (entry.isDynamic && entry.source === 'skill') return null
        return entry.value ?? null
    }
    for (const [level, modifiers] of [...(levels || [])].sort(([a], [b]) => a - b)) {
        const values = Object.assign(Object.create(null), scenarios.at(-1).values)
        for (const { bbKey, modifyType, floatValue } of modifiers) {
            const op = { 1: 'Add', 2: 'Multiply', 3: 'Assign' }[modifyType]
            const original = Object.hasOwn(values, bbKey) ? values[bbKey] : base(bbKey)
            if (!Object.hasOwn(entries, bbKey) || entries[bbKey].source === 'inherited') continue
            flags.add(bbKey)
            values[bbKey] = arithmetic(op, original, floatValue)
        }
        scenarios.push({ level, values })
    }
    for (const event of analysis.events || []) {
        if (!event.enabled || !event.raw) continue
        const sequence = sequenceOf(event)
        if (!sequences.has(sequence)) sequences.set(sequence, [])
        sequences.get(sequence).push(event)
        const raw = event.raw
        const key = event.type === 'CheckEntityNum' ? raw.storeKey
            : /^(Save|Store|GetTargetBuffBB|SimpleCalcBB|ModifyDynamicBlackboard|CurveEvaluateFloat|RandomAction)/.test(event.type)
                ? raw.targetBlackboardKey || raw.blackboardKey || raw.storeKey || raw.key || raw.bbKey || raw.eulerPitchKey : null
        if (!key) continue
        if (!writes.has(key)) writes.set(key, [])
        writes.get(key).push(event)
    }
    for (const events of writes.values()) events.sort((a, b) => a.startFrame - b.startFrame || a.index - b.index)

    const isRef = field => field?.usesBlackboard || field?.useBlackboardKey
    const memo = new Map()
    function resolve(field, at, scenario, depth = 0) {
        if (depth > 10 || field?.resolved === false) return null
        if (!isRef(field)) return field && typeof field === 'object' ? field.value ?? null : field ?? null
        const key = field.blackboardKey
        if (!writes.has(key)) return Object.hasOwn(scenario.values, key) ? scenario.values[key] : base(key)
        const id = `${scenario.level}:${at?.index}:${key}`
        if (memo.has(id)) return memo.get(id)
        const result = calculate(key, at, scenario, depth)
        if (depth === 0 || result != null) memo.set(id, result)
        return result
    }
    function calculate(key, at, scenario, depth) {
        let value = Object.hasOwn(scenario.values, key) ? scenario.values[key] : base(key)
        for (const write of writes.get(key) || []) {
            if (at?.startFrame == null || write.startFrame == null || write.source !== 'timeline') return null
            if (write.startFrame > at.startFrame) break
            if (write.startFrame === at.startFrame) {
                if (write.groupIndex !== at.groupIndex) return null
                if (write.index >= at.index) break
            }
            const raw = write.raw
            const sequence = sequenceOf(write)
            if (!/^actionGroupData\.timelineActions\[\d+\]\._sequenceActionData\.actionData$/.test(sequence)) return null
            const group = (data?.actionGroupData ?? data)?.timelineActions?.[write.groupIndex]?._sequenceActionData
            if (group?.onlyExecuteWhenSourceIsMainChar || group?.onlyExecuteWhenSourceIsGuard
                || write.parentEventIndex != null || write.conditions?.length) return null
            const operand = arg => resolve(arg, write, scenario, depth + 1)
            let skip = false
            for (const prior of sequences.get(sequence)) {
                if (prior.index >= write.index) break
                if (prior.type === 'SimpleCalcBBAction' || prior.type === 'ModifyDynamicBlackboard') continue
                if (prior.type !== 'CompareFloat') return null
                const { valueA, valueB, compare, compareType } = prior.raw
                const test = comparisons[compare || compareType]
                if (!test || ![valueA, valueB].some(arg => isRef(arg) && flags.has(arg.blackboardKey))) return null
                const a = operand(valueA), b = operand(valueB)
                if (!Number.isFinite(a) || !Number.isFinite(b)) return null
                if (!test(a, b)) { skip = true; break }
            }
            if (skip) continue
            if (write.type === 'SimpleCalcBBAction') {
                value = arithmetic(raw.operation, operand(raw.value1), operand(raw.value2))
            } else if (write.type === 'ModifyDynamicBlackboard' && raw.directValue === true) {
                value = arithmetic(raw.operation, value, operand(raw.value))
            } else return null
            if (!Number.isFinite(value)) return null
        }
        return value
    }
    function describe(field, event) {
        const value = resolve(field, event, scenarios[0])
        const variants = []
        let previous = value
        if (Number.isFinite(value) && isRef(field)) {
            for (const scenario of scenarios.slice(1)) {
                const next = resolve(field, event, scenario)
                if (!Number.isFinite(next) || next === previous) continue
                variants.push({ level: scenario.level, value: next })
                previous = next
            }
        }
        const entry = isRef(field) && entries[field.blackboardKey]
        return { value, variants, initial: entry?.source === 'patch' ? entry.value : null }
    }
    // Name the unlock only when a single transition explains the comparison.
    function potentialGate(action, event) {
        const { valueA, valueB, compare, compareType } = action
        const test = comparisons[compare || compareType]
        if (!test || ![valueA, valueB].some(f => isRef(f) && flags.has(f.blackboardKey))) return null
        let previous, gate
        for (const scenario of scenarios) {
            const a = resolve(valueA, event, scenario), b = resolve(valueB, event, scenario)
            if (!Number.isFinite(a) || !Number.isFinite(b)) return null
            const pass = test(a, b)
            if (previous !== undefined && previous !== pass) {
                if (gate) return null
                gate = { level: scenario.level, pass }
            }
            previous = pass
        }
        return gate
    }
    function talentInput(key) {
        const group = talents?.get(key)
        if (!group || group.ambiguous || writes.has(key) || flags.has(key) || entries[key]?.source === 'inherited') return null
        const { ranks, assignments } = group
        if (ranks.length !== assignments.length || !ranks.every((rank, index) =>
            rank.level === index + 1 && assignments[index].info === rank)) return null
        return group
    }
    // Only name a talent if a single static input changes the outcome from
    // rank one onward, with no competing write or potential modifier.
    function talentGate(action) {
        const { valueA, valueB, compare, compareType } = action
        const test = comparisons[compare || compareType]
        if (!test || !talents || !!isRef(valueA) === !!isRef(valueB)) return null
        const left = isRef(valueA)
        const key = (left ? valueA : valueB).blackboardKey
        const group = talentInput(key)
        if (!group) return null
        const initial = base(key)
        const constant = resolve(left ? valueB : valueA, null, scenarios[0])
        if (!Number.isFinite(initial) || !Number.isFinite(constant)) return null
        const check = value => left ? test(value, constant) : test(constant, value)
        const pass = !check(initial)
        const { ranks, assignments } = group
        if (!assignments.every(item => check(item.value) === pass)) return null
        const name = ranks[0].name?.text || (typeof ranks[0].name === 'string' ? ranks[0].name : '')
        return name ? { name, pass, ranks } : null
    }
    return { describe, potentialGate, talentGate, talentInput, value: (field, event) => resolve(field, event, scenarios[0]) }
}
