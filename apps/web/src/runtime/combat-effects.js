import { combatValues } from './combat-values.js'
import { combatTarget } from './combat-targets.js'
import { gamePlainText } from './game-text.js'
import { skillIdLabel, skillReference } from './combat-groups.js'

// A row represents a configured action on one call path, never an observed hit.
// Keep the caller's frame and the child skill's own frame in separate coordinates.
const callbacks = new Set([
    'projectileHit', 'projectileBlock', 'projectileReach', 'projectileFinish', 'projectileLaunch',
    'castSkill', 'abilityEntitySkill'
])
export const isCombatCallback = link => link.kind === 'skill' && callbacks.has(link.relation)
const physical = new Set(['CrushAction', 'FractureAction', 'AirborneAction', 'KnockDownAction'])
const operations = new Map([
    ['IgniteAction', 'ignite'], ['DispelAction', 'dispel'], ['ExtendBuffAction', 'extend'],
    ['FinishBuffAction', 'finish'], ['FinishBuffAdvanced', 'finish'], ['FinishBuffByTag', 'finish']
])
const compare = { GE: '≥', GT: '>', LE: '≤', LT: '<', Equals: '=', EQ: '=', NE: '≠' }
const list = value => Array.isArray(value) ? value : []
const numeric = value => Number.isFinite(value) ? value : null
const display = value => Number(value.toFixed(5)).toString()
const typeName = raw => window.AKEV3SkillData?.formatActionType?.(raw?.$type)
    || String(raw?.$type || '').split(',')[0].split('+')[0].split('.').pop()

const inverse = { '≥': '<', '>': '≤', '≤': '>', '<': '≥', '=': '≠', '≠': '=' }

// A status may be granted by more than one unlock. Only use a display name
// if every matching record agrees, and never infer a name from an asset ID.
export function conditionNames(growth, unlocks, effects) {
    const skills = new Map()
    const statuses = new Map()
    const upgrades = new Map()
    const put = (map, key, ref) => {
        if (!key) return
        const name = gamePlainText(window.AKEV3.text(ref, ''))
        map.set(key, map.has(key) && map.get(key) !== name ? '' : name)
    }
    const attached = (id, ref) => {
        for (const entry of list(effects?.[id]?.dataList)) put(statuses, entry.attachBuff?.buffId, ref)
    }
    for (const character of Object.values(growth || {})) {
        for (const group of Object.values(character.skillGroupMap || {})) {
            for (const id of list(group.skillIdList)) {
                const name = skillReference(group, id)
                skills.set(id, skills.has(id) && skills.get(id) !== name ? skillIdLabel(id) : name)
            }
        }
        for (const node of Object.values(character.talentNodeMap || {})) {
            const info = node.passiveSkillNodeInfo
            if (!info?.talentEffectId) continue
            attached(info.talentEffectId, info.name)
            const name = gamePlainText(window.AKEV3.text(info.name, ''))
            if (name && info.level > 0) upgrades.set(info.talentEffectId, { name, level: info.level })
        }
    }
    for (const owner of Object.values(unlocks || {})) {
        const rows = list(owner.potentialUnlockBundle)
        const offset = rows.some(row => row.level === 0) ? 1 : 0
        for (const row of rows) {
            attached(row.potentialEffectId, row.name)
            if (row.potentialEffectId && Number.isInteger(row.level)) upgrades.set(row.potentialEffectId, { level: row.level + offset })
        }
    }
    return { skills, statuses, upgrades }
}

export function labels(names) {
    const i18n = window.akeI18n
    const text = (key, fallback = '') => i18n?.t?.(key, null, fallback) ?? fallback
    const rule = (key, params) => i18n.t('modules.combat.effectRules.' + key, params)
    return {
        rule, names,
        main: rule('main'), guard: rule('guard'), other: rule('other'),
        Will: rule('will'), Wisd: rule('wisd'),
        action: type => text(`modules.combat.timeline.actions.${type}`),
        relation: key => rule('relations.' + key),
        distance: value => i18n.t('modules.combat.units.meters', { value }),
        damage: type => text('modules.combat.enums.attackAttributes.' + type.toLowerCase()),
        skill: type => text('modules.combat.timeline.enums.' + (type === 'Attack' ? 'normalAttack' : type[0].toLowerCase() + type.slice(1))),
        status: type => text('modules.combat.overview.status.' + type),
        rank: key => text('modules.combat.effectRules.ranks.' + key),
        or: text('modules.combat.spatial.conditions.orSeparator', ' / '),
        and: rule('and')
    }
}

// Keep an unknown gate when it is the only information we have. When a
// concrete prerequisite is available, show that directly. The controller
// and its original checks remain available in the action graph.
export function compactConditions(items, words) {
    const unique = [...new Set(items.filter(Boolean))]
    return unique.length > 1 ? unique.filter(item => item !== words.other) : unique
}

// Unresolved references and values written by runtime actions must not acquire the
// embedded numeric fallback. In particular, zero is a valid *resolved* value.
export function bindings(analysis, levels, data, talents) {
    const byKey = analysis.blackboard?.byKey || {}
    const resolver = combatValues(analysis, levels, data, talents)
    const random = new Set(list(analysis.events).filter(e => e.enabled && e.type === 'RandomAction')
        .map(e => e.raw?.targetBlackboardKey).filter(Boolean))
    let current
    const value = field => resolver.value(field, current)
    const read = key => value({ usesBlackboard: true, blackboardKey: key })
    function assignments(items) {
        const values = Object.create(null)
        for (const item of list(items)) {
            if (!item?.targetKey) continue
            const assigned = item.useDirectValue
                ? (item.directValueType === 'String' ? item.stringValue : item.numericValue)
                : read(item.inputValueKey)
            values[item.targetKey] = assigned ?? null
        }
        return values
    }
    function inherit(raw) {
        const inherited = Object.create(null)
        if (raw.assignBlackboard) {
            for (const key of Object.keys(byKey)) inherited[key] = read(key)
        }
        Object.assign(inherited, assignments(raw.assignItems ?? raw.assignPairs))
        return inherited
    }
    return { value, read, inherit, random, describe: field => resolver.describe(field, current),
        potential: action => resolver.potentialGate(action, current), talent: resolver.talentGate,
        talentInput: field => field?.useBlackboardKey ? resolver.talentInput(field.blackboardKey) : null,
        at(event) { current = event } }
}

// Only explicit references identify an individual Buff. Tag predicates match
// sets of states and blackboard fields can change during execution.
function staticBuffIds(action, type) {
    if (!action || action.readIdFromBlackboard || action.useBlackboardKey) return []
    const settings = action.buffSettings
    let entries
    if (type === 'CheckBuffStackNum') entries = [action.buffId]
    else if (type === 'FinishBuffAction') entries = list(action.buffIds)
    else if (['CheckBuffStackNumAdvanced', 'FinishBuffAdvanced', 'ExtendBuffAction'].includes(type)
        && settings?.checkType === 'Id' && !settings.readIdFromBlackboard && !settings.useBlackboardKey) {
        entries = list(settings.buffIdList)
    } else return []
    const ids = new Set()
    for (const item of entries) {
        if (item?.readIdFromBlackboard || item?.useBlackboardKey) continue
        const id = typeof item === 'string' ? item : item?.buffId
        if (typeof id === 'string' && id) ids.add(id)
    }
    return [...ids]
}

function joined(items, alternatives, words) {
    const labels = [...new Set(items.filter(Boolean))]
    if (!labels.length) return words.other
    if (labels.length === 1) return labels[0]
    // An unknown alternative cannot be dropped as if the others were required.
    if (alternatives && labels.includes(words.other)) return words.other
    const parts = compactConditions(labels, words)
    const joiner = alternatives ? words.or : words.and
    const opposite = alternatives ? words.and : words.or
    return parts.map(part => part.includes(opposite) ? `(${part})` : part).join(joiner)
}

// Inverting a sequence changes AND to OR, and inverting an OR requires
// every alternative to fail. NotNextCheckAction applies to one test only.
export function conditionSequence(actions, board, words, pass = true, ids, depth = 0) {
    const result = []
    let invert = false
    for (const action of list(actions)) {
        if (!action || action.isEnable === false) continue
        if (typeName(action) === 'NotNextCheckAction') {
            invert = !invert
            continue
        }
        result.push(conditionLabel(action, board, words, pass !== invert, ids, depth))
        invert = false
    }
    if (!result.length) return [words.other]
    return pass ? compactConditions(result, words) : [joined(result, true, words)]
}

function conditionLabel(action, board, words, pass, checkIds, depth) {
    if (depth > 8) return words.other
    const { rule } = words
    const type = typeName(action)
    const rawOp = compare[action.compareType ?? action.compare]
    const op = pass ? rawOp : inverse[rawOp]
    const threshold = (name, value) => op && value != null
        ? rule('threshold', { name, op, value }) : words.other
    const choose = (yes, no, params) => rule(pass ? yes : no, params)
    const names = (keys, translate) => {
        const values = keys.map(key => typeof key === 'string' && key.trim() && translate(key.trim()))
        return values.length && values.every(Boolean) ? [...new Set(values)].join(words.or) : ''
    }
    if (type === 'OrConditionAction') {
        const alternatives = list(action.conditionList).map(sequence =>
            joined(conditionSequence(sequence?.actionData, board, words, pass, checkIds, depth + 1), false, words))
        return joined(alternatives, pass, words)
    }
    if (type === 'CheckDistanceCondition') {
        const distance = numeric(board.value(action.distance))
        if (distance === null || typeof action.lessThan !== 'boolean') return words.other
        const sign = action.lessThan ? '<' : '>'
        return rule('threshold', { name: rule('range'), op: pass ? sign : inverse[sign], value: words.distance(display(distance)) })
    }
    if (type === 'CompareFloat') {
        const gate = board.potential?.(action)
        if (gate) return rule(pass === gate.pass ? 'afterUnlock' : 'beforeUnlock', { level: gate.level })
        const talent = board.talent?.(action)
        if (talent) return rule(pass === talent.pass ? 'talent' : 'beforeTalent', { name: talent.name })
        if ([action.valueA, action.valueB].some(field => field?.useBlackboardKey && board.random?.has(field.blackboardKey))) {
            return rule('random')
        }
        return words.other
    }
    if (type === 'CheckSkillHasHit') return choose('skillHit', 'skillMiss')
    if (type === 'CheckEnemyRank' && action.enemyRankSet) {
        const ranks = names(String(action.enemyRankSet).split(','), words.rank)
        if (ranks) return choose('isTarget', 'notTarget', { name: ranks })
    }
    if (type === 'CheckObjectTypeMatch' && ['Enemy', 'Character'].includes(action.objectTypeMask)) {
        const name = rule(action.objectTypeMask === 'Enemy' ? 'enemy' : 'operator')
        return choose('isTarget', 'notTarget', { name })
    }
    if (type === 'CheckSquadInFight') return rule(pass !== !!action.invertCondition ? 'inFight' : 'outOfFight')
    if (type === 'CheckHasMoveInput') return choose('moving', 'stationary')
    if (type === 'CheckTargetInScreen') return choose('onScreen', 'offScreen')
    if (type === 'CheckIsCriticalDamage') return choose('crit', 'noCrit')
    if (type === 'CheckOverHeal') return choose('overheal', 'noOverheal')
    if (type === 'CheckTargetsEqual') return choose('sameTarget', 'differentTarget')
    if (type === 'CheckSkillId') {
        const ids = list(action.skillIdList).map(field => (board.id || board.value)(field))
        const name = names(ids, key => words.names?.skills.get(key))
        if (name) return choose('fromSkill', 'notFromSkill', { name })
    }
    if (type === 'CheckBuffIdInContext' || type === 'CheckBuffIdInContextAdvanced') {
        if (action.checkType !== 'Id') return words.other
        const ids = list(action.buffIdList).map(field => field?.buffId ?? (board.id || board.value)(field))
        for (const id of ids) if (typeof id === 'string' && id) checkIds?.add(id)
        const name = names(ids, key => words.names?.statuses.get(key))
        if (name) return choose('fromStatus', 'notFromStatus', { name })
    }
    if (type === 'CheckDamageType' && action.damageType) {
        const name = words.damage(action.damageType)
        if (name) return choose('damage', 'notDamage', { name })
    }
    if (type === 'CheckSpellInflictionType' && action.mask) {
        const name = names(String(action.mask).split(','), words.status)
        if (name) return choose('infliction', 'noInfliction', { name })
    }
    if (type === 'CheckSkillType' || type === 'CheckOriginSkillType') {
        const name = names(list(action.skillTypeList), words.skill)
        if (name) return action.checkTargetCurSkill
            ? choose('usingSkill', 'notUsingSkill', { name }) : choose('fromSkill', 'notFromSkill', { name })
    }
    if (type === 'Probablity') {
        const probability = numeric(board.value(action.prob))
        return probability !== null && probability >= 0 && probability <= 1
            ? rule('chance', { value: display((pass ? probability : 1 - probability) * 100) }) : rule('random')
    }
    if (type === 'CheckMainCharacterCondition') {
        return ['Owner', 'Source'].includes(action.checkTarget?.targetSource)
            ? choose('main', 'notMain') : choose('mainTarget', 'notMainTarget')
    }
    if (type === 'CheckTagMatch' || type === 'CheckPartTagMatch') {
        if (action.query?.queryType === 'HasAny' || action.query?.queryType === 'HasAll' && action.query.tags?.length === 1) {
            return choose('anyTag', 'noTags')
        }
        if (action.query?.queryType === 'HasAll') return choose('allTags', 'missingTag')
    }
    const presence = amount => {
        if (amount === 1 && op === '≥' || amount === 0 && ['>', '≠'].includes(op)) return true
        if (amount === 1 && op === '<' || amount === 0 && ['=', '≤'].includes(op)) return false
        return null
    }
    if (type === 'CheckEntityNum' && Number.isFinite(action.minNum)) {
        const found = presence(action.minNum)
        return found === null ? threshold(rule('targetCount'), action.minNum) : rule(found ? 'hasTarget' : 'noTarget')
    }
    const amount = numeric(board.value(action.value))
    if (type === 'CheckHp' || type === 'CheckUsp' || type === 'CheckPoiseValue' || type === 'CheckSuperArmor') {
        const owner = action.hpOwner || action.uspOwner || action.poiseOwner || action.checkTarget
        const subject = board.subject?.(owner)
        const stat = rule({ CheckHp: 'hp', CheckUsp: 'energy', CheckPoiseValue: 'poise', CheckSuperArmor: 'armor' }[type])
        const name = subject ? rule('stat', { subject, stat }) : stat
        return threshold(name, amount === null ? null : action.isRatio ? display(amount * 100) + '%' : display(amount))
    }
    if (type.startsWith('CheckBuffStackNum')) {
        const ids = staticBuffIds(action, type)
        for (const id of ids) checkIds?.add(id)
        if (amount === null) return words.other
        const has = presence(amount)
        const name = ids.length === 1 && words.names?.statuses.get(ids[0])
        if (name && has !== null) return rule(has ? 'namedStatus' : 'noNamedStatus', { name })
        if (has !== null) return rule(ids.length === 1 ? has ? 'hasStatus' : 'noStatus' : has ? 'hasAnyStatus' : 'noMatchingStatus')
        return threshold(rule(action.buffStackNumType === 'BuffCount' ? 'buffCount' : 'buffStacks'), display(amount))
    }
    return words.other
}

export function conditionsFor(event, data, board, words, checkIds, branches) {
    const conditions = new Set()
    if (event.source === 'passive') conditions.add(words.rule('event'))
    // Read the enclosing sequences, including the top-level group. The event's
    // own relation can be "actionData" even under a failure or hit callback.
    let context = data
    const path = String(event.path || '')
    const sourcePath = data?.actionGroupData ? path : path.replace(/^actionGroupData\./, '')
    let sequence = false
    for (const segment of sourcePath.match(/[^.\[\]]+/g) || []) {
        // A previous check in the same sequence is useful for navigation. Its
        // return policy is unknown, so do not assert a successful branch.
        if (sequence && checkIds && Array.isArray(context)) {
            for (let index = 0; index < Number(segment) && index < context.length; index++) {
                const previous = context[index]
                if (!previous || previous.isEnable === false) continue
                const priorType = typeName(previous)
                if (!priorType.startsWith('CheckBuffStackNum')) continue
                for (const id of staticBuffIds(previous, priorType)) checkIds.add(id)
            }
        }
        sequence = segment === 'actionData'
        if (context?.onlyExecuteWhenSourceIsMainChar) conditions.add(words.main)
        if (context?.onlyExecuteWhenSourceIsGuard) conditions.add(words.guard)
        const type = context?.$type ? typeName(context) : ''
        if (segment === 'succeedActions' || segment === 'failActions') {
            const success = segment === 'succeedActions'
            if (type === 'PhysicsCastAction') conditions.add(words.relation(success ? 'hit' : 'miss'))
            else {
                const ids = new Set()
                const captions = conditionSequence(context?.conditionAction?.actionData, board, words, success, ids)
                if (branches && type === 'IfElseAction') branches.push({ controller: context, success, captions, ids: [...ids] })
                else {
                    for (const caption of captions) conditions.add(caption)
                    for (const id of ids) checkIds?.add(id)
                }
            }
        } else if (segment === 'actionOnTick' || segment === 'actionOnExecuting') {
            conditions.add(context?.maxCountPerTarget === 1 ? words.rule('onceEach') : words.relation('tick'))
        }
        else if (segment === 'onEndAction') conditions.add(words.rule('end'))
        else if (segment === 'abilityActionMap' || segment === 'actionOnEvent') conditions.add(words.rule('event'))
        else if (segment === 'actionInAura') conditions.add(words.rule('inArea'))
        else if (segment === 'actionWhenExitAura') conditions.add(words.rule('leaveArea'))
        else if (segment === 'options') conditions.add(words.other)
        else if (type === 'ForEachAction' && segment === 'action') conditions.add(words.relation('eachTarget'))
        else if (type === 'DoOnceAction' && segment === 'sequenceActionData') conditions.add(words.relation('once'))
        else if (type === 'TogglableAction' && segment === 'action') {
            for (const caption of conditionSequence(context.condition?.actionData, board, words, true, checkIds)) conditions.add(caption)
        }
        context = context?.[segment]
    }
    return compactConditions([...conditions], words)
}

export function healDetails(calc, board, words, branches = []) {
    const type = typeName(calc)
    const result = { value: null, formula: '' }
    if (type === 'DefiniteValueCalculation' && !calc.applyScale) result.value = numeric(board.value(calc.value))
    if (type === 'MultiplyAttributeCalculation' && calc.valueSource === 'AttackerOrHealer') {
        const multiplier = numeric(board.value(calc.multiplier))
        const addition = numeric(board.value(calc.addition))
        const attribute = ['Will', 'Wisd'].includes(calc.attributeType) ? words[calc.attributeType] : ''
        const scaleRanks = board.talentInput?.(calc.multiplier)
        const addRanks = board.talentInput?.(calc.addition)
        if (attribute && (scaleRanks || addRanks)) {
            const ranks = (scaleRanks || addRanks).ranks
            // Both operands must come from this same unlocked talent, or be constants.
            if ([scaleRanks, addRanks].some(group => group && group.ranks !== ranks)) return result
            if (!scaleRanks && (calc.multiplier?.useBlackboardKey || multiplier == null)
                || !addRanks && (calc.addition?.useBlackboardKey || addition == null)) return result
            const unlocked = branches.some(branch => branch.success && list(branch.controller.conditionAction?.actionData)
                .some(test => {
                    if (test?.isEnable === false || typeName(test) !== 'CompareFloat') return false
                    const gate = board.talent(test)
                    return gate?.pass && gate.ranks === ranks
                }))
            if (unlocked) result.formula = ranks.map(({ level }, index) => {
                const base = addRanks?.assignments[index].value ?? addition
                const scale = scaleRanks?.assignments[index].value ?? multiplier
                return words.rule('talentHeal', { level, value: display(base), attribute, percent: display(scale * 100) })
            }).join(' / ')
            return result
        }
        if (attribute && multiplier !== null && addition !== null) {
            result.formula = `${display(addition)} + ${attribute} × ${display(multiplier)}`
        }
    }
    return result
}

function byEvent(records) {
    const map = new Map()
    for (const item of list(records)) {
        if (!map.has(item.eventIndex)) map.set(item.eventIndex, [])
        map.get(item.eventIndex).push(item)
    }
    return map
}

export async function collectCombatEffects({
    skillId, analysis, level, raw, loadSkill, patches, potentials, talents, names, character, analyzeSkill, isCurrent = () => true, follow,
    includeChecks = false
}) {
    const effects = []
    const warnings = []
    const words = labels(names)
    const cache = new Map()
    const warn = (code, id, path = '') => warnings.push({ code, skillId: id, path })
    // Cache only within this selection and only for identical caller parameters.
    // The same analysis can appear at multiple launch sites; retain each site.
    async function load(id, inherited) {
        const key = JSON.stringify([id, inherited])
        if (cache.has(key)) return cache.get(key)
        const data = await loadSkill(id)
        if (!data || !isCurrent()) return null
        const levels = list(patches?.[id]?.SkillPatchDataBundle)
        const patch = levels.find(row => Number(row.level) === Number(level))
        if (levels.length && !patch) warn('MISSING_CHILD_LEVEL', id)
        const result = await analyzeSkill(data, patch ?? null, {
            level,
            _spatialInheritedBlackboard: inherited,
            // Child traversal belongs to this collector; skip the graph/layout pass.
            skipGraph: true
        })
        const scope = { data, result }
        cache.set(key, scope)
        return scope
    }

    let traversed = 0
    async function visit(id, result, data, chain, inheritedConditions, inheritedChecks = [], inheritedTarget = '') {
        if (!Array.isArray(result?.events)) {
            warn('MISSING_ANALYSIS', id)
            return
        }
        const board = bindings(result, potentials?.get(id), data, talents?.get(id))
        const dynamic = new Set(list(data?.blackboard).filter(item => item?.isDynamic).map(item => item.key))
        const hits = byEvent(result.hits)
        const links = byEvent(result.links)
        for (const diagnostic of list(result.warnings)) {
            if (['ACTION_DEPTH_LIMIT', 'ACTION_NODE_LIMIT', 'EMPTY_DAMAGE_ACTION'].includes(diagnostic.code)) {
                warn(diagnostic.code, id, diagnostic.path)
            }
        }
        for (const event of result.events) {
            if (!isCurrent()) return
            if (effects.length >= 512) {
                warn('EFFECT_LIMIT', id, event.path)
                return
            }
            if (!event.enabled || event.presentation || !['timeline', 'passive'].includes(event.source)) continue
            const { raw: action, type, path, index } = event
            if (!action) continue
            board.at(event)
            board.subject = field => combatTarget({ target: field }, event, data, { character, inheritedTarget })
            let localConditions
            const branches = []
            const target = () => combatTarget(action, event, data, { character, inheritedTarget })
            const checks = new Set(inheritedChecks)
            const conditions = () => localConditions ??= [
                ...inheritedConditions, ...conditionsFor(event, data, board, words, checks, branches)
            ]
            const emit = (kind, details, extra = []) => {
                if (effects.length >= 512) {
                    warn('EFFECT_LIMIT', id, path)
                    return
                }
                const common = [...new Set([...conditions(), ...extra])]
                effects.push({
                    kind, skillId: id, path, eventIndex: index, chain,
                    originPath: chain[0]?.path || path, originEventIndex: chain[0]?.eventIndex ?? index,
                    frame: chain.length ? chain[0].frame : event.startFrame,
                    localFrame: event.startFrame, via: chain.at(-1)?.relation || '',
                    conditions: compactConditions([...common, ...branches.flatMap(b => b.captions)], words),
                    checkBuffIds: [...new Set([...checks, ...branches.flatMap(b => b.ids)])],
                    common, branches, checks: [...checks], groupIndex: event.groupIndex, raw: action,
                    target: target(),
                    actionType: type, ...details
                })
            }
            if (includeChecks && type.startsWith('CheckBuff')) {
                // A test is a step in its own right, not proof that it succeeds.
                // In particular, tests in projectile callbacks run in the child scope.
                const ids = new Set()
                const test = conditionSequence([action], board, words, true, ids)
                for (const buffId of ids) emit('check', {
                    buffId, test,
                    target: action.checkTarget ? board.subject(action.checkTarget) : target()
                })
            } else if (hits.has(index)) {
                // Within a hit, poise and HP can have different main-control restrictions.
                const units = hits.get(index)
                for (const main of [false, true]) {
                    const group = units.filter(unit => !!unit.raw?.onlyEnableForMainChar === main)
                    if (!group.length) continue
                    const hp = group.filter(unit => unit.kind === 'hp')
                    const poiseUnits = group.filter(unit => unit.kind === 'poise')
                    const ratios = hp.filter(unit => unit.simpleCalculation || unit.atkCalculationType === 'AtkScaleCalculation')
                        .map(unit => board.describe(unit.atkScale))
                    const scales = ratios.map(item => item.value).filter(Number.isFinite)
                    const poise = poiseUnits.map(unit => {
                        const calc = unit.raw?.poiseCalculation
                        const value = board.value(unit.poiseValue)
                        if (!calc?.applyScale) return value
                        const scale = board.value(calc.valueScale)
                        return typeName(calc) === 'DefiniteValueCalculation' && Number.isFinite(value)
                            && Number.isFinite(scale) ? value * scale : null
                    }).filter(Number.isFinite)
                    emit('damage', {
                        hpCount: hp.length, poiseCount: poiseUnits.length,
                        scales, ratios, poise, damageTypes: [...new Set(hp.map(unit => unit.damageType).filter(Boolean))],
                        unresolved: scales.length + poise.length !== group.length
                    }, main ? [words.main] : [])
                }
            } else if (Array.isArray(event.details?.buffs)) {
                const extra = type === 'AuraAction' ? [words.rule('inArea')]
                    : type === 'DelayTriggerAction' ? [words.rule('delayed')] : []
                for (const [buffIndex, buff] of event.details.buffs.entries()) {
                    const config = buff.raw || {}
                    // A runtime-selected ID cannot be verified as a specific status.
                    const buffId = config.readIdFromBlackboard ? '' : buff.buffId
                    const assignments = Object.create(null)
                    if (config.assignBlackboard) {
                        for (const [key, field] of Object.entries(buff.values || {})) {
                            const value = board.value(field)
                            assignments[key] = {
                                value, resolved: value != null, blackboardKey: field.blackboardKey,
                                dynamic: dynamic.has(field.blackboardKey) || field.source === 'inherited'
                            }
                        }
                    }
                    if (!buffId) warn('DYNAMIC_BUFF', id, path)
                    emit('buff', {
                        buffId: buffId || '', buffIndex, assignments, dynamicId: !!config.readIdFromBlackboard,
                        assignBlackboard: !!config.assignBlackboard
                    }, extra)
                }
            } else if (type === 'HealAction') {
                conditions()
                emit('heal', healDetails(action.healCalculation, board, words, branches))
            } else if (type === 'GainBreakingAttackAtb') {
                emit('resource', { costType: 'Atb', method: 'breaking', factor: numeric(board.value(action.factor)) })
            } else if (type === 'ObtainCostAction') {
                const coefficient = numeric(board.value(action.coefficient))
                const amount = numeric(board.value(action.costValue))
                emit('resource', {
                    costType: action.costType, percent: !!action.isPercentValue,
                    value: coefficient === 1 || action.coefficient == null ? amount : null,
                    coefficient, amount, method: action.atbGainMethod
                }, action.atbOnlyMainChar ? [words.main] : [])
            } else if (physical.has(type)) {
                emit('status', { statusKind: 'physical', status: type.replace(/Action$/, '') })
            } else if (type === 'SpellInfliction' || type === 'SpellInflictionOnChar') {
                emit('status', { statusKind: 'infliction', status: action.inflictionType })
            } else if (type === 'ForceSpellStatusAction') {
                emit('status', { statusKind: 'force', status: action.spellStatusType })
            } else if (operations.has(type)) {
                const targets = staticBuffIds(action, type)
                const status = { statusKind: operations.get(type), status: action.igniteType || '' }
                if (!targets.length) emit('status', status)
                else for (const buffId of targets) emit('status', { ...status, buffId })
            } else if ((event.category === 'other' && !words.action(type))
                || event.category === 'damage' || event.category === 'recovery' || type === 'CreateGlobalBuffAction'
                || action.damageUnits || action.healCalculation || action.buffInput || action.buffs) {
                emit('unknown', {})
                warn('UNKNOWN_ACTION', id, path)
            }
            const calls = (links.get(index) || []).filter(isCombatCallback)
            for (const link of calls) {
                const child = link.id
                if (follow && !follow(chain.length, path, link.relation, child)) continue
                if (!isCurrent()) return
                if (link.resolvedId && board.value(link.resolvedId) !== child) {
                    warn('DYNAMIC_SKILL', id, path)
                    continue
                }
                if (child === id || chain.some(step => step.skillId === child)) {
                    warn('CYCLE', id, path)
                    continue
                }
                if (chain.length >= 8 || traversed >= 64) {
                    warn('TRAVERSAL_LIMIT', id, path)
                    continue
                }
                traversed++
                const step = { skillId: id, path, eventIndex: index, frame: event.startFrame, relation: link.relation }
                let scope
                try {
                    scope = await load(child, board.inherit(action))
                } catch {
                    warn('LOAD_FAILED', child, path)
                    continue
                }
                if (!scope) {
                    warn('MISSING_SKILL', child, path)
                    continue
                }
                const guards = [...conditions(), ...branches.flatMap(b => b.captions)]
                await visit(child, scope.result, scope.data, [...chain, step], guards,
                    [...checks, ...branches.flatMap(b => b.ids)], target())
            }
        }
    }
    await visit(skillId, analysis, raw, [], [])
    return { effects, warnings, incomplete: warnings.length > 0 }
}
