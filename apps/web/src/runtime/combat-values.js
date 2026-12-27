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

export const comparisons = Object.freeze({
    __proto__: null,
    GE: (a, b) => a >= b, GT: (a, b) => a > b, LE: (a, b) => a <= b,
    LT: (a, b) => a < b, Equals: (a, b) => a === b, EQ: (a, b) => a === b, NE: (a, b) => a !== b
})

export function arithmetic(op, a, b) {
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

// Writer fields differ between action schemas. A write with unknown
// semantics must invalidate the old value, even if it cannot be evaluated.
export function writtenKeys(type, raw) {
    if (type === 'CheckEntityNum' || type === 'CheckConsumeBuffLayer') return raw.storeKey ? [raw.storeKey] : []
    if (type === 'ReadSkillSettingData') return (raw.dataList || []).map(pair => pair.storeKey).filter(Boolean)
    if (!/^(Save|Store|GetTargetBuffBB|SimpleCalcBB|ModifyDynamicBlackboard|CurveEvaluateFloat|RandomAction|DiceFloat)/.test(type)) return []
    const key = raw.targetBlackboardKey || raw.blackboardKey || raw.storeKey || raw.key || raw.bbKey || raw.eulerPitchKey
    return key ? [key] : []
}

// A calculation is usable only before the action reading it. Group indices
// are storage order, not time. Branches, loops and event writes stay unknown.
export function combatValues(analysis, levels, data, talents, supplied, reads) {
    const entries = analysis.blackboard?.byKey || {}
    const writes = new Map()
    const sequences = new Map()
    const sequenceOf = event => event.path.replace(/\[\d+\]$/, '')
    const flags = new Set()
    const scenarios = [{ level: 0, values: Object.create(null) }]
    const assigned = new Set()
    for (const modifiers of levels?.values() || []) {
        for (const mod of modifiers) if (mod.modifyType === 3 && Number.isFinite(mod.floatValue)) assigned.add(mod.bbKey)
    }
    const base = key => {
        const entry = entries[key]
        if (!key || !Object.hasOwn(entries, key) || !entry || entry.resolved === false) return null
        // An explicit unlock assignment with no competing writer can
        // switch a declared skill flag. Other dynamic defaults stay unknown.
        if (entry.isDynamic && entry.source === 'skill' && (!assigned.has(key) || writes.has(key))) return null
        return entry.value ?? null
    }
    // A child receives only parameters carried by an actual assignment.
    // Its own patch may have different defaults or potential modifiers.
    const stages = new Set(levels?.keys() || [])
    const inherited = new Map()
    for (const [key, meta] of Object.entries(supplied || {})) {
        if (!Object.hasOwn(entries, key) || entries[key]?.source !== 'inherited' || !meta || base(key) !== meta.value) continue
        inherited.set(key, meta)
        for (const variant of meta.variants || []) stages.add(variant.level)
    }
    for (const level of [...stages].sort((a, b) => a - b)) {
        const modifiers = levels?.get(level) || []
        const values = Object.assign(Object.create(null), scenarios.at(-1).values)
        for (const [key, meta] of inherited) {
            const variant = meta.variants?.find(v => v.level === level)
            if (!variant) continue
            flags.add(key)
            values[key] = variant.value
        }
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
        for (const key of writtenKeys(event.type, event.raw)) {
            if (!writes.has(key)) writes.set(key, [])
            writes.get(key).push(event)
        }
    }
    for (const events of writes.values()) events.sort((a, b) => a.startFrame - b.startFrame || a.index - b.index)

    const isRef = field => field?.usesBlackboard || field?.useBlackboardKey
    // Derive quantities from their producer and consumer. An opaque key
    // such as “n” alone tells us nothing about what is being counted.
    function quantity(field, at) {
        const key = isRef(field) && field.blackboardKey
        const sources = writes.get(key)
        if (!sources?.length) return null
        const saveStack = event => event.type.startsWith('SaveBuffStackNum') && !event.raw.limitSkillCastId
            && (event.raw.buffStackNumType === 'BuffCount' || event.type === 'SaveBuffStackNum' && event.raw.buffStackNumType == null)
        if (at) {
            // A later cap must not erase the meaning of the count read for
            // the comparison. Parallel tracks on the same frame are ambiguous.
            const earlier = sources.filter(e => e.groupIndex === at.groupIndex ? e.index < at.index
                : e.startFrame == null || at.startFrame == null || e.startFrame <= at.startFrame)
            if (earlier.length === 1 && saveStack(earlier[0]) && at.groupIndex === earlier[0].groupIndex
                && at.path.startsWith(sequenceOf(earlier[0]) + '[')) return 'buffStacks'
        }
        if (sources.length === 1 && saveStack(sources[0])) return 'buffStacks'
        if (sources.length === 1 && sources[0].type === 'CheckEntityNum') return 'targetCount'
        if (sources.length === 1 && sources[0].type === 'CheckConsumeBuffLayer') return 'consumedLayers'
        if (sources.length === 1) {
            const write = sources[0]
            const { raw } = write
            const refs = writes.get(raw.value?.blackboardKey)
            const parent = analysis.events[write.parentEventIndex]
            const tests = parent?.raw?.conditionAction?.actionData?.filter(a => a?.isEnable !== false)
            const check = tests?.[0]
            const origin = refs?.[0]
            if (write.type === 'ModifyDynamicBlackboard' && raw.directValue && raw.operation === 'Assign'
                && isRef(raw.value) && parent?.type === 'IfElseAction' && tests?.length === 1
                && check?.compare === 'GT' && isRef(check.valueA) && check.valueA.blackboardKey === raw.value.blackboardKey
                && isRef(check.valueB) && check.valueB.blackboardKey === key
                && parent.raw.succeedActions?.actionData?.[0] === raw && !parent.raw.failActions?.actionData?.length
                && refs?.length === 1 && saveStack(origin) && origin.parentEventIndex === parent.parentEventIndex
                && origin.index < parent.index && sequenceOf(origin) === sequenceOf(parent)
                && entries[key]?.value === 0
                && ['ForEachAction', 'ChannelingAction', 'ChannelingActionV2'].includes(analysis.events[parent.parentEventIndex]?.type)) return 'highestStacks'
            if (write.type === 'ModifyDynamicBlackboard' && raw.operation === 'Add' && raw.directValue && !isRef(raw.value)
                && raw.value?.value === 1 && entries[key]?.value === 0 && /\.action\.actionData\[/.test(write.path)) return 'counted'
        }
        return null
    }
    // A gate on a local zero flag followed by the only 0 → 1 write
    // marks a one-time trigger in this skill. Require a shared sequence,
    // or the matching success block. A second writer, a reset, a transfer
    // from the caller or a different track invalidates this interpretation.
    function firstTrigger(test) {
        if (!test?.enabled || test.source !== 'timeline' || test.type !== 'CompareFloat') return false
        const { valueA, valueB, compare, compareType } = test.raw
        const key = isRef(valueA) && valueA.blackboardKey
        if (!key || !Object.hasOwn(entries, key) || entries[key]?.source !== 'skill'
            || entries[key].value !== 0 || !entries[key].isDynamic || flags.has(key) || talents?.has(key)
            || isRef(valueB) || valueB?.useCustomValue || valueB?.value !== 0
            || !['EQ', 'Equals', 'LE'].includes(compareType || compare)) return false
        const writers = writes.get(key)
        if (writers?.length !== 1) return false
        const [write] = writers
        const raw = write.raw
        if (write.type !== 'ModifyDynamicBlackboard' || !raw.directValue || isRef(raw.value)
            || raw.value?.value !== 1 || raw.value?.useCustomValue || !['Assign', 'Add'].includes(raw.operation)
            || write.groupIndex !== test.groupIndex || write.source !== 'timeline' || write.index <= test.index) return false
        const path = sequenceOf(test)
        const branch = path.endsWith('.conditionAction.actionData')
        if (sequences.get(path)?.some(e => e.index < test.index && e.type === 'NotNextCheckAction')) return false
        if (branch && (analysis.events[test.parentEventIndex]?.type !== 'IfElseAction'
            || write.parentEventIndex !== test.parentEventIndex)) return false
        const block = branch ? path.replace(/\.conditionAction\.actionData$/, '.succeedActions.actionData') : path
        if (sequenceOf(write) !== block) return false
        const procedures = sequences.get(block)
        const repeated = branch ? sequences.get(path) : []
        const previousCheck = item => item === procedures[0] && item.type.startsWith('CheckBuffStackNum')
            && !repeated.some(other => other.type === 'NotNextCheckAction')
            && repeated.some(other => other.type === item.type && other.raw !== item.raw
            && JSON.stringify(other.raw, (k, v) => k === 'serverActionIndex' ? undefined : v)
                === JSON.stringify(item.raw, (k, v) => k === 'serverActionIndex' ? undefined : v))
        // Do not assume an earlier effect closes a flag if another check
        // or a control transfer in between can skip the write.
        return !procedures.some(item => item.index > test.index && item.index < write.index
            && !item.presentation && /^(Check|Compare|NotNext|Probablity|OrCondition|IfElse|Jump|Loop|Switch|Random)/.test(item.type)
            && !previousCheck(item))
    }
    const memo = new Map()
    function resolve(field, at, scenario, depth = 0) {
        if (depth > 10 || field?.resolved === false || field?.useCustomValue) return null
        if (!isRef(field)) return field && typeof field === 'object' ? field.value ?? null : field ?? null
        const key = field.blackboardKey
        if (!writes.has(key)) return Object.hasOwn(scenario.values, key) ? scenario.values[key] : base(key)
        const id = `${scenario.level}:${at?.index}:${key}`
        if (memo.has(id)) return memo.get(id)
        const result = calculate(key, at, scenario, depth)
        if (depth === 0 || result != null) memo.set(id, result)
        return result
    }
    function mutuallyExclusive(path, other) {
        for (const match of path.matchAll(/\.(succeedActions|failActions|options\[\d+\])\./g)) {
            const parent = path.slice(0, match.index + 1)
            if (!other.startsWith(parent)) continue
            const alternate = other.slice(parent.length).split('.')[0]
            if (match[1].startsWith('options[')) {
                if (/^options\[\d+\]$/.test(alternate) && alternate !== match[1]) return true
            } else if (alternate === (match[1] === 'succeedActions' ? 'failActions' : 'succeedActions')) return true
        }
        return false
    }
    // A completed if/else may write the next hit's scale in just one
    // potential range. Evaluate only an adjacent, deterministic branch
    // in this sequence, using immutable unlock parameters. A nested loop,
    // earlier guard or mutable operand makes the write ambiguous again.
    function completedBranch(write, at, scenario) {
        const parent = analysis.events?.[write.parentEventIndex]
        if (parent?.type !== 'IfElseAction' || !parent.raw.alwaysNext || parent.groupIndex !== at.groupIndex
            || parent.index >= at.index || !at.path.startsWith(sequenceOf(parent) + '[')
            || /\.(?:actionOnTick|actionOnExecuting|actionInAura|action)\./.test(parent.path)) return
        const key = write.path.startsWith(parent.path + '.succeedActions.') ? 'succeedActions'
            : write.path.startsWith(parent.path + '.failActions.') ? 'failActions' : ''
        const group = parent.raw[key]
        const guard = parent.raw.conditionAction
        if (!group || [guard, group].some(item => !item || item.onlyExecuteWhenSourceIsMainChar
            || item.onlyExecuteWhenSourceIsGuard || item.isEnable === false)) return
        const children = group.actionData?.filter(a => a?.isEnable !== false)
        const tests = guard.actionData?.filter(a => a?.isEnable !== false)
        if (children?.length !== 1 || children[0] !== write.raw || tests?.length !== 1) return
        const [check] = tests
        if (!analysis.events.some(event => event.raw === check && event.type === 'CompareFloat' && event.enabled)) return
        const operands = [check.valueA, check.valueB]
        const test = comparisons[check.compare || check.compareType]
        if (!test || !operands.some(x => isRef(x) && flags.has(x.blackboardKey))
            || operands.some(x => isRef(x) && (writes.has(x.blackboardKey) || talents?.has(x.blackboardKey)))) return
        const values = operands.map(value => resolve(value, parent, scenario))
        if (!values.every(Number.isFinite)) return
        return test(...values) === (key === 'succeedActions')
    }
    function calculate(key, at, scenario, depth) {
        let value = Object.hasOwn(scenario.values, key) ? scenario.values[key] : base(key)
        const history = writes.get(key) || []
        // A checked read at the start of this exact branch replaces any
        // earlier value, including one from a previous channel tick.
        const reset = reads?.size && at ? history.findLastIndex(w => w.index < at.index && reads.has(w.raw)
            && w.groupIndex === at.groupIndex && sequenceOf(w) === sequenceOf(at)) : -1
        for (const write of reset >= 0 ? history.slice(reset) : history) {
            if (at?.startFrame == null || write.startFrame == null || write.source !== 'timeline') return null
            if (write.startFrame > at.startFrame) break
            if (write.startFrame === at.startFrame) {
                if (write.groupIndex !== at.groupIndex) return null
                if (write.index >= at.index) break
                if (mutuallyExclusive(write.path, at.path)) continue
            }
            const raw = write.raw
            const sequence = sequenceOf(write)
            // A predecessor in the same branch has run on the path being
            // described. Do not promote it to a fact on any other branch.
            let sameSequence = at.path.startsWith(sequence + '[') && write.groupIndex === at.groupIndex
                && (reset >= 0 || !/\.(?:actionOnTick|actionOnExecuting|actionInAura|action)\./.test(sequence))
            if (!sameSequence && write.parentEventIndex != null && write.startFrame === at.startFrame) {
                const applies = completedBranch(write, at, scenario)
                if (applies === false) continue
                if (applies === true) sameSequence = true
            }
            if (!sameSequence && !/^actionGroupData\.timelineActions\[\d+\]\._sequenceActionData\.actionData$/.test(sequence)) return null
            const group = (data?.actionGroupData ?? data)?.timelineActions?.[write.groupIndex]?._sequenceActionData
            if (!sameSequence && (group?.onlyExecuteWhenSourceIsMainChar || group?.onlyExecuteWhenSourceIsGuard
                || write.parentEventIndex != null || write.conditions?.length)) return null
            const operand = arg => resolve(arg, write, scenario, depth + 1)
            let skip = false
            for (const prior of sameSequence ? [] : sequences.get(sequence)) {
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
            if (write.type === 'GetTargetBuffBBAdvanced' && sameSequence && reads?.has(raw)) {
                value = reads.get(raw)
            } else if (write.type === 'SimpleCalcBBAction') {
                value = arithmetic(raw.operation, operand(raw.value1), operand(raw.value2))
            } else if (write.type === 'ModifyDynamicBlackboard' && raw.directValue === true) {
                value = raw.operation === 'Floor' && isRef(raw.value) && raw.value.blackboardKey === key
                    && Number.isFinite(value) ? Math.floor(value) : arithmetic(raw.operation, value, operand(raw.value))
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
    function talentInput(key, allowPotential = false) {
        const group = entries[key]?.source === 'inherited' ? inherited.get(key)?.talent : talents?.get(key)
        if (!group || group.ambiguous || writes.has(key) || !allowPotential && flags.has(key)) return null
        const { ranks, assignments } = group
        // Some talents first add this effect at rank 2. A missing middle
        // rank or an override that stops before the last rank is ambiguous.
        const offset = ranks.length - assignments.length
        if (!assignments.length || offset < 0 || !ranks.every((rank, i) => rank.level === i + 1)
            || !assignments.every((a, i) => a.info === ranks[i + offset])) return null
        return group
    }
    // Only name a talent if a single static input changes the outcome from
    // rank one onward, with no competing write or potential modifier.
    function talentGate(action) {
        const { valueA, valueB, compare, compareType } = action
        const test = comparisons[compare || compareType]
        if (!test || !!isRef(valueA) === !!isRef(valueB)) return null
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
        return name ? { name, pass, ranks, level: assignments[0].info.level } : null
    }
    function atLevel(field, event, level) {
        const scenario = scenarios.findLast(item => item.level <= level)
        return scenario ? resolve(field, event, scenario) : null
    }
    function parameter(key, event) {
        const field = { usesBlackboard: true, blackboardKey: key }
        const value = resolve(field, event, scenarios[0])
        if (!Number.isFinite(value)) return null
        const talent = talentInput(key, true)
        const variants = []
        let previous = value
        for (const scenario of scenarios.slice(1)) {
            const next = resolve(field, event, scenario)
            if (!Number.isFinite(next)) return null
            if (next !== previous) variants.push({ level: scenario.level, value: next })
            previous = next
        }
        return variants.length || talent ? { value, talent, variants } : null
    }
    return { describe, potentialGate, talentGate, talentInput, parameter, atLevel, quantity, firstTrigger, value: (field, event) => resolve(field, event, scenarios[0]) }
}
