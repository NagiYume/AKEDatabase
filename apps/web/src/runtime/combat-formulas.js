// A local, single-input interpreter for a configured sequence. Constants
// are numbers, missing operands are null and functions describe a variable
// result. Neither the key spelling nor an unresolved fallback is evidence.
import { arithmetic, comparisons, writtenKeys } from './combat-values.js'
import { buffAttributeKey, buffAttributeName, buffAttributeChange } from './buff-title.js'
import { mechanicName } from './combat-prose.js'

const list = value => Array.isArray(value) ? value : []
const enabled = action => action && action.isEnable !== false
const type = action => window.AKEV3SkillData.formatActionType(action?.$type)
const restricted = data => data?.onlyExecuteWhenSourceIsGuard || data?.onlyExecuteWhenSourceIsMainChar
const number = x => Number.isFinite(x) ? x : null
const source = field => field?.targetSource
const subject = field => [source(field), source(field) === 'Context' ? field.targetGroupKey : '']
const input = (kind, meta, id) => ({ input: { ...meta, kind, id }, read: x => x, size: 1, linear: true })
export const formulaValue = (expr, x) => number(typeof expr === 'number' ? expr : expr?.read(x))
const direct = (field, values) => field?.useCustomValue || field?.resolved === false ? null : field?.useBlackboardKey
    ? values.get(field.blackboardKey) ?? null : number(field?.value ?? field)
// A cap needs an actual pair of complementary branches returning the
// lesser operand. Equal observations at two nearby inputs prove no cap.
function choice(test, yes, no) {
    if (yes === no) return yes
    if (test == null) return null
    if (Number.isFinite(test)) return test ? yes : no
    const value = combine([test, yes, no], (ok, a, b) => ok ? a : b)
    const pair = test.minimum
    if (value && pair && pair[0] === yes && pair[1] === no) {
        const line = yes?.linear ? yes : no
        const limit = line === yes ? no : yes
        const base = formulaValue(line, 0)
        const next = formulaValue(line, 1)
        if (line?.linear && Number.isFinite(limit) && base != null && next > base && limit > base) {
            const slope = next - base
            const at = (limit - base) / slope
            if (Number.isFinite(at)) value.ceiling = { at, limit, slope, base }
        }
    }
    return value
}

function combine(args, calculate) {
    if (args.some(v => v == null)) return null
    const params = args.filter(v => v.input)
    if (!params.length) return number(calculate(...args))
    const variable = params[0].input
    if (!params.every(v => v.input.id === variable.id && v.input.kind === variable.kind && v.input.mode === variable.mode)) return null
    const size = params.reduce((n, v) => n + v.size, 1)
    if (size > 128) return null
    return {
        input: variable, size, points: [...new Set(params.flatMap(v => v.points || []))],
        read(x) {
            const values = args.map(v => formulaValue(v, x))
            return values.every(Number.isFinite) ? number(calculate(...values)) : null
        }
    }
}

function calc(op, a, b) {
    if (op === 'Assign') return b
    if (!['Multiply', 'Add', 'Subtract', 'Divide'].includes(op) || op === 'Divide' && b === 0) return null
    const result = combine([a, b], (x, y) => arithmetic(op, x, y))
    if (result?.input && [a, b].every(v => Number.isFinite(v) || v?.linear)) {
        result.linear = op === 'Add' || op === 'Subtract' || op === 'Multiply' && (!a?.input || !b?.input)
            || op === 'Divide' && Number.isFinite(b) && b !== 0
    }
    // A positive affine transformation preserves a proven ceiling.
    if (result?.input && (a?.ceiling && Number.isFinite(b) || b?.ceiling && Number.isFinite(a))) {
        const cap = a?.ceiling || b.ceiling
        const transform = x => a?.ceiling ? arithmetic(op, x, b) : arithmetic(op, a, x)
        if (op !== 'Divide' || a?.ceiling) {
            const limit = transform(cap.limit), base = transform(cap.base)
            const slope = transform(cap.base + cap.slope) - base
            if ([limit, base, slope].every(Number.isFinite) && slope > 0) result.ceiling = { ...cap, limit, base, slope }
        }
    }
    return result
}
const times = (a, b) => calc('Multiply', a, b)
const add = (a, b) => calc('Add', a, b)

function stack(action, scope) {
    const field = action.checkTarget
    const mode = action.buffStackNumType ?? (['SaveBuffStackNum', 'CheckBuffStackNum'].includes(type(action)) ? 'BuffCount' : null)
    if (!field || action.limitSkillCastId || !['BuffCount', 'BuffIdCount'].includes(mode)) return null
    const config = action.buffSettings || action
    if (action.readIdFromBlackboard || action.useBlackboardKey || config.readIdFromBlackboard || config.useBlackboardKey) return null
    const query = config.tagQuery
    if (scope.example && source(field) === 'Target' && mode === 'BuffCount' && (!config.checkType || config.checkType === 'Tag')) {
        const tags = list(query?.tags).map(entry => entry?.tagId)
        if (!tags.length || !tags.every(t => scope.example.tags.has(t)) || query.queryType !== 'HasAny' && !(query.queryType === 'HasAll' && tags.length === 1)) return null
        return tags.includes(scope.example.selected) ? scope.example.count : 0
    }
    let id, tag
    if (config.checkType === 'Id' || !config.checkType && action.buffId) {
        const items = config.buffIdList || [action.buffId]
        if (items.length !== 1 || items[0]?.readIdFromBlackboard || items[0]?.useBlackboardKey) return null
        id = items[0]?.buffId ?? items[0]
        if (typeof id !== 'string' || !id) return null
    } else if (config.checkType === 'Tag' || !config.checkType && query) {
        if (query?.tags?.length !== 1 || !['HasAll', 'HasAny'].includes(query.queryType)) return null
        tag = query.tags[0]?.tagId
        if (tag == null) return null
    } else return null
    const self = source(field) === 'Source' || source(field) === 'Owner' && !scope.buff
    const settings = scope.buffs.get(id)?.stackingSettings
    const capped = ['Stack', 'Enhance', 'EnhanceAndRefresh', 'EnhanceAndOverwriteDuration', 'HighPriorityWithMaxStack']
        .includes(settings?.stackingType)
    const max = capped && !settings.useMaxStackCntKey && Number.isInteger(settings.maxStackCnt) && settings.maxStackCnt > 0 ? settings.maxStackCnt : null
    const key = JSON.stringify([mode, subject(field), id, tag])
    return input(mode === 'BuffCount' ? 'stacks' : 'states', { self, max, statusId: id, selector: JSON.stringify([id, tag]) }, key)
}

function attribute(action, scope, read) {
    const owner = source(action.targetSettings)
    if (owner !== 'Source' && (owner !== 'Owner' || scope.buff)) return null
    if (!['FinalNonConverted', 'Final'].includes(action.storeAttributeType)) return null
    const key = { Specific: action.attributeType, Main: buffAttributeKey(scope.character?.mainAttrType),
        Sub: buffAttributeKey(scope.character?.subAttrType) }[action.primaryAttributeType]
    if (!key || !buffAttributeName(key)) return null
    const stat = input('attribute', { key, name: buffAttributeName(key), mode: action.storeAttributeType }, key)
    const divisor = read(action.divisorValue)
    if (divisor !== 1) return null
    return add(times(stat, read(action.multiplierValue)), read(action.baseValue))
}

function predicate(condition, scope, read) {
    const tests = list(condition?.actionData).filter(enabled)
    if (restricted(condition) || !tests.length) return null
    if (tests.length > 1) {
        if (!scope.example) return null
        const results = tests.map(test => predicate({ actionData: [test] }, scope, read))
        return results.every(Number.isFinite) ? Number(results.every(Boolean)) : null
    }
    const [test] = tests
    const op = test.compare ?? test.compareType
    if (!Object.hasOwn(comparisons, op)) return null
    const compare = (a, b) => {
        const test = combine([a, b], (x, y) => Number(comparisons[op](x, y)))
        if (test?.input) {
            if (op === 'GE' || op === 'GT') test.minimum = [b, a]
            if (op === 'LE' || op === 'LT') test.minimum = [a, b]
            // Suggest a sample at the observed transition. This is never
            // presented as a maximum or used to alter the calculation.
            const difference = x => formulaValue(a, x) - formulaValue(b, x)
            const slope = difference(1) - difference(0)
            const point = Math.round(-difference(0) / slope)
            if (point > 0 && point < 1000000 && test.read(point - 1) !== test.read(point + 1)) test.points.push(point)
        }
        return test
    }
    if (type(test) === 'CompareFloat') return compare(read(test.valueA), read(test.valueB))
    if (scope.example && type(test) === 'CheckEntityNum' && !test.containsHittableTarget
        && test.checkTarget?.targetSource === 'Context' && test.checkTarget.targetGroupKey === scope.example.target
        && Number.isFinite(test.minNum)) return compare(1, test.minNum)
    if (type(test).startsWith('CheckBuffStackNum')) return compare(stack(test, scope), read(test.value))
    return null
}

// Branches may overwrite a key or emit the same category of effect. Only
// pair identical destinations and preserve the set of original hit actions.
function mergeBranches(test, state, left, right) {
    for (const key of new Set([...state.values.keys(), ...left.values.keys(), ...right.values.keys()])) {
        state.values.set(key, choice(test, left.values.get(key), right.values.get(key)))
    }
    if (!test?.input) return
    const buckets = rows => {
        const output = new Map()
        for (const row of rows) {
            const key = signature(row)
            if (!output.has(key)) output.set(key, [])
            output.get(key).push(row)
        }
        return output
    }
    const a = buckets(left.outputs)
    const b = buckets(right.outputs)
    for (const key of new Set([...a.keys(), ...b.keys()])) {
        const yes = a.get(key) || [], no = b.get(key) || []
        const template = yes[0] || no[0]
        if (template.kind !== 'reaction' && yes.length !== no.length) continue
        for (let i = 0; i < Math.max(yes.length, no.length); i++) {
            const value = choice(test, yes[i] ? yes[i].value : 0, no[i] ? no[i].value : 0)
            if (value != null) state.outputs.push({ ...template, value,
                origins: [...(yes[i]?.origins || []), ...(no[i]?.origins || [])] })
        }
    }
}

function signature(row) {
    return JSON.stringify([row.kind, row.type, row.method, row.label, row.target, row.each, row.duration, row.context])
}

function forward(config, values) {
    const inputs = new Map()
    if (!config.assignBlackboard) return inputs
    for (const pair of list(config.assignItems)) {
        if (!pair?.targetKey) continue
        const value = pair.useDirectValue ? pair.directValueType === 'String' ? null : number(pair.numericValue)
            : values.get(pair.inputValueKey) ?? null
        inputs.set(pair.targetKey, inputs.has(pair.targetKey) ? null : value)
    }
    return inputs
}

function valueOf(calc, read) {
    if (type(calc) !== 'DefiniteValueCalculation') return null
    return times(read(calc.value), calc.applyScale ? read(calc.valueScale) : 1)
}

function inspectBuff(id, values, parent, target, depth) {
    const buff = parent.buffs.get(id)
    if (!buff || parent.visited.has(id) || depth >= 8) return []
    const visited = new Set(parent.visited).add(id)
    const read = field => direct(field, values)
    const duration = buff.lifeType === 'Limited' ? read(buff.duration) : null
    const scope = { ...parent, buff: true, visited, target, duration: duration > 0 ? duration : null }
    const outputs = []
    const attr = buff.attributeModifier
    for (const item of list(attr?.attributeModifiers)) {
        if (attr.isConvertedAttribute || item.modifyAttributeType !== 'Specific') continue
        const key = item.attributeType
        const name = buffAttributeName(key)
        const vulnerability = /^([A-Za-z]+)VulnerableDmgIncrease$/.exec(key)
        const named = vulnerability && item.formulaItem === 'BaseAddition'
            && mechanicName('VulnerableAction', { subType: vulnerability[1] })
        const fmt = buffAttributeChange(item, 1, String)
        if (!named && (!name || !fmt)) continue
        outputs.push({ kind: named || fmt.endsWith('%') ? 'rate' : 'attribute', label: named || name,
            target, duration: scope.duration, value: read(item.param) })
    }
    for (const shield of list(buff.shieldConfigs)) {
        if (shield.infinityValue) continue
        outputs.push({ kind: 'shield', target, duration: scope.duration, value: valueOf(shield.valueCalculation, read) })
    }
    for (const event of list(buff.buffEventAction)) {
        if (!enabled(event) || !['OnBuffStart', 'OnBuffEnable', 'DuringBuffEnable'].includes(event.buffEvent)) continue
        for (const group of list(event.actions)) {
            const state = run(group, values, scope, depth + 1)
            outputs.push(...state.outputs)
        }
    }
    return outputs
}

function damage(action, state, read, scope) {
    const hp = list(action.damageUnits).filter(unit => unit.damageAttributeType === 'Hp')
    if (hp.length !== 1) return
    const unit = hp[0]
    if (unit.damageProcessors?.length || unit.reduceDamageForGuard || unit.onlyEnableForMainChar) return
    const field = unit.simpleCalculation ? unit.atkScale
        : type(unit.atkCalculation) === 'AtkScaleCalculation' ? unit.atkCalculation.atkScale : null
    if (!field) return
    state.outputs.push({ kind: 'damage', type: unit.damageType, origins: [action],
        value: read(field), each: scope.each, target: subject(action.targetSettings) })
}

function recover(action, state, read) {
    if (!['UltimateSp', 'Atb'].includes(action.costType) || action.isPercentValue) return
    const amount = times(read(action.costValue), action.coefficient == null ? 1 : read(action.coefficient))
    state.outputs.push({ kind: 'resource', type: action.costType, method: action.atbGainMethod, value: amount, target: subject(action.target),
        context: action.atbOnlyMainChar ? 'main' : '' })
}

function run(group, inputs, scope, depth) {
    const values = new Map(inputs)
    const outputs = []
    const state = { values, outputs }
    const read = field => direct(field, values)
    const stop = () => {
        if (scope.example) scope.example.invalid = true
        return { values: new Map(), outputs }
    }
    if (!enabled(group) || restricted(group) || depth > 12) return stop()
    for (const action of list(group.actionData)) {
        if (!enabled(action)) continue
        if (--scope.budget.remaining < 0) return { values: new Map(), outputs: [] }
        const name = type(action)
        const { key, operation } = action
        if (scope.example && name === 'CompareFloat') {
            const result = predicate({ actionData: [action] }, scope, read)
            if (!Number.isFinite(result)) return stop()
            if (!result) return state
        } else if (name === 'SimpleCalcBBAction') values.set(key, calc(operation, read(action.value1), read(action.value2)))
        else if (name === 'ModifyDynamicBlackboard') {
            const operand = read(action.value)
            const own = action.value?.useBlackboardKey && action.value.blackboardKey === key
            if (!action.directValue) values.set(key, null)
            else if (operation === 'Floor' && own) values.set(key, combine([operand], Math.floor))
            else values.set(key, calc(operation, values.get(key), operand))
        } else if (name === 'StoreAttributeValue') values.set(key, attribute(action, scope, read))
        else if (name.startsWith('SaveBuffStackNum')) values.set(key, stack(action, scope))
        else if (name === 'IfElseAction') {
            if (!action.alwaysNext) return stop()
            const test = predicate(action.conditionAction, scope, read)
            if (scope.example && !Number.isFinite(test)) return stop()
            const branch = group => group ? run(group, values, scope, depth + 1) : { values: new Map(values), outputs: [] }
            if (typeof test === 'number') {
                const selected = branch(test ? action.succeedActions : action.failActions)
                for (const k of values.keys()) values.set(k, selected.values.get(k) ?? null)
                for (const [k, v] of selected.values) values.set(k, v)
                outputs.push(...selected.outputs)
            } else {
                const yes = branch(action.succeedActions), no = branch(action.failActions)
                mergeBranches(test, state, yes, no)
                // A lethal hit can have its own, explicitly gated, reward.
                const checks = list(action.conditionAction?.actionData).filter(enabled)
                const hp = checks[0]
                if (checks.length === 1 && type(hp) === 'CheckHp' && hp.compare === 'LE' && read(hp.value) === 0
                    && !restricted(action.conditionAction)) {
                    for (const row of yes.outputs) if (row.kind === 'resource' && row.value?.input) {
                        outputs.push({ ...row, context: 'lethal' })
                    }
                }
            }
        } else if (name === 'ForEachAction') {
            const nested = run(action.action, values, { ...scope, each: true }, depth + 1)
            outputs.push(...nested.outputs)
            if (scope.example) {
                if (action.target?.targetSource !== 'Context' || action.target.targetGroupKey !== scope.example.target
                    || scope.each) return stop()
                // The user-facing example fixes this exact group to one
                // target, so it has exactly one set of writes.
                for (const [k, v] of nested.values) values.set(k, v)
                continue
            }
            // Never carry per-target writes out as a confirmed accumulated sum.
            for (const k of values.keys()) if (values.get(k) !== nested.values.get(k)) values.set(k, null)
        } else if (['ChannelingAction', 'ChannelingActionV2'].includes(name) && read(action.maxCountPerTarget) === 1) {
            const nested = run(action.actionOnTick, values, { ...scope, each: true }, depth + 1)
            outputs.push(...nested.outputs)
            for (const k of values.keys()) if (values.get(k) !== nested.values.get(k)) values.set(k, null)
        } else if (name === 'DamageAction') damage(action, state, read, scope)
        else if (name === 'ObtainCostAction') recover(action, state, read)
        else if (name === 'HealAction') {
            const value = valueOf(action.healCalculation, read)
            if (value != null) outputs.push({ kind: 'heal', value, origins: [action], target: subject(action.targetSettings || action.target) })
        } else if (['CreateBuffAction', 'AddBuffAction', 'AuraAction'].includes(name)) {
            if (action.count != null && read(action.count) !== 1) continue
            for (const config of list(action.buffs ?? action.buffInput)) {
                if (!config.buffId || config.readIdFromBlackboard) continue
                const target = subject(action.targetSettings)
                outputs.push(...inspectBuff(config.buffId, forward(config, values), scope, target, depth + 1))
            }
        } else if (['VulnerableAction', 'EnhancedAction', 'ShelterAction', 'WeakAction'].includes(name)) {
            const label = mechanicName(name, action)
            // Choosing the child status does not replace this action's
            // rate operand. Do not infer a rate from the child's defaults.
            const ref = action.childBuffId
            const id = typeof ref === 'string' ? ref : ref?.useBlackboardKey ? null : ref?.value
            const child = !action.overrideChildBuffId || id && scope.buffs.has(id)
            if (label && child && !action.enhancingList?.length) {
                const lifetime = read(action.duration)
                const duration = !action.autoFinishByAction && lifetime > 0
                    && (!action.asChildBuff || !scope.duration || scope.duration >= lifetime) ? lifetime : null
                outputs.push({ kind: 'rate', label, target: scope.target || subject(action.target),
                    value: read(action.rate), duration })
            }
        } else if (name === 'ForceSpellStatusAction' || name === 'OnSpellAbnormalStartFinish' && action.isStart
            || name === 'TriggerSpellBurstEventAction') {
            const label = mechanicName(name, action)
            if (label) outputs.push({ kind: 'reaction', label, target: scope.target || subject(action.target), value: 1 })
        } else if (/^(Check|Compare|OrCondition|NotNext|Probablity|JumpTo|SwitchAction|RandomAction|TogglableAction)/.test(name)) {
            // A sibling acting as a guard has no proven continuation.
            return stop()
        } else {
            for (const k of writtenKeys(name, action)) values.set(k, null)
            if (action.actionData || action.sequenceActionData || action.actionOnTick || action.conditionAction) {
                return stop()
            }
        }
    }
    return state
}

export function evaluateSequence({ group, values, character, buffs = new Map(), buffId, target, inBuff = false, example }) {
    const scope = { character, buffs, example, buff: inBuff, budget: { remaining: 1500 }, visited: new Set() }
    const result = buffId ? inspectBuff(buffId, values, scope, target, 0) : run(group, values, scope, 0).outputs
    return scope.budget.remaining < 0 || example?.invalid ? [] : result
}

// Use an exact affine form only if all the operations preserved linearity.
// Two matching sample points by themselves would not establish a formula.
export function linearParts(value) {
    if (!value?.linear || value.input.kind !== 'attribute') return null
    const base = formulaValue(value, 0)
    const next = formulaValue(value, 1)
    return base != null && next != null ? { base, scale: next - base, attribute: value.input.name } : null
}

// Addition is only permitted within a confirmed hit sequence, as checked by
// the caller. Unknown or independent variables never collapse into one.
export function sumExpressions(values) {
    return values.reduce((sum, value) => add(sum, value), 0)
}
