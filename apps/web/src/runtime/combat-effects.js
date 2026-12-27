import { conditionSubject, lower, mechanicEffect, mechanicName, prose, threshold as humanThreshold } from './combat-prose.js'
import { buffAttributeChange, buffAttributeName, tagNames } from './buff-title.js'
import { actionWindow } from './combat-links.js'
import { combatValues, writtenKeys } from './combat-values.js'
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
    const ranks = new Map()
    const attachedValues = new Map()
    const put = (map, key, ref) => {
        if (!key) return
        const name = gamePlainText(window.AKEV3.text(ref, '')).trim()
        map.set(key, /^[?？]+$/.test(name) || map.has(key) && map.get(key) !== name ? '' : name)
    }
    const attached = (id, ref, level) => {
        for (const entry of list(effects?.[id]?.dataList)) {
            const status = entry.attachBuff?.buffId
            if (!status) continue
            put(statuses, status, ref)
            if (!ranks.has(status)) ranks.set(status, new Set())
            ranks.get(status).add(level)
            const data = new Map()
            if (!entry.activeCondition?.length) {
                for (const field of list(entry.attachBuff.blackboard)) {
                    if (!field?.key) continue
                    data.set(field.key, !data.has(field.key) && !field.valueStr ? numeric(field.value) : null)
                }
            }
            // A status shared by several ranks only supplies constants on
            // which all of its actual applications agree.
            if (!attachedValues.has(status)) attachedValues.set(status, data)
            else for (const [key, value] of attachedValues.get(status)) {
                if (value !== data.get(key)) attachedValues.get(status).delete(key)
            }
        }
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
            attached(info.talentEffectId, info.name, info.level)
            const name = gamePlainText(window.AKEV3.text(info.name, ''))
            if (name && info.level > 0) upgrades.set(info.talentEffectId, { name, level: info.level })
        }
    }
    for (const owner of Object.values(unlocks || {})) {
        const rows = list(owner.potentialUnlockBundle)
        const offset = rows.some(row => row.level === 0) ? 1 : 0
        for (const row of rows) {
            const name = gamePlainText(window.AKEV3.text(row.name, '')).trim()
            const fallback = Number.isInteger(row.level) && prose('potentialStatus', { level: row.level + offset })
            attached(row.potentialEffectId, !name || /^[?？]+$/.test(name) ? { text: fallback || '' } : row.name)
            if (row.potentialEffectId && Number.isInteger(row.level)) upgrades.set(row.potentialEffectId, { level: row.level + offset })
        }
    }
    // Separate ranks can have different status records and mutually
    // exclusive tests. A shared record does not prove any one rank.
    const levelsByName = new Map()
    for (const [id, name] of statuses) {
        if (!name) continue
        if (!levelsByName.has(name)) levelsByName.set(name, new Set())
        for (const level of ranks.get(id)) if (level > 0) levelsByName.get(name).add(level)
    }
    for (const [id, name] of statuses) {
        const [level] = ranks.get(id)
        if (level > 0 && ranks.get(id).size === 1 && levelsByName.get(name)?.size > 1) {
            statuses.set(id, prose('rankedStatus', { name, level }))
        }
    }
    return { skills, statuses, upgrades, attachedValues, priorities: new Map() }
}

export function labels(names) {
    const i18n = window.akeI18n
    const text = (key, fallback = '') => i18n?.t?.(key, null, fallback) ?? fallback
    const remember = (str, priority) => {
        if (str && priority && names?.priorities) names.priorities.set(str, priority)
        return str
    }
    const rule = (key, params) => {
        if (params?.subject) {
            params = { ...params, subject: conditionSubject(params.subject) }
            if (params.stat) params.stat = lower(params.stat).replace(/^the /, '')
        }
        const priority = /^(afterUnlock|beforeUnlock|talent|beforeTalent|fullHealth|missingHealth|overheal|noOverheal)/.test(key) ? 3
            : /^(main|notMain|holderMain|holderSupport|matchingAttack|guard|fromSkill|fromStatus|crit|noCrit|chance|skillHit|skillMiss|inArea|leaveArea|namedStatus|subjectHasNamed|subjectLacksNamed|isTarget|notTarget|moving|stationary)$/.test(key) ? 2
            : key === 'other' ? 1 : 0
        return remember(i18n.t('modules.combat.effectRules.' + key, params), priority)
    }
    return {
        rule, names, remember,
        main: rule('main'), guard: rule('guard'), other: rule('other'),
        Will: rule('will'), Wisd: rule('wisd'),
        attribute: id => prose('attribute.' + id, null, ''),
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

// Keep an unknown prerequisite even next to a known one. Otherwise the
// description would promise an effect as soon as only one check passes.
export function compactConditions(items) {
    return [...new Set(items.filter(Boolean))]
}

// Unresolved references and values written by runtime actions must not acquire the
// embedded numeric fallback. In particular, zero is a valid *resolved* value.
export function bindings(analysis, levels, data, talents, supplied, reads) {
    const byKey = analysis.blackboard?.byKey || {}
    const resolver = combatValues(analysis, levels, data, talents, supplied, reads)
    const atAction = new WeakMap()
    for (const event of list(analysis.events)) {
        if (event.enabled && event.raw && typeof event.raw === 'object') atAction.set(event.raw, event)
    }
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
    const forTest = action => {
        const event = atAction.get(action)
        return event ? { value: field => resolver.value(field, event), firstTrigger: () => resolver.firstTrigger(event),
            potential: test => resolver.potentialGate(test, event), quantity: field => resolver.quantity(field, event) } : null
    }
    return { value, read, inherit, random, forTest, quantity: resolver.quantity, parameter: key => resolver.parameter(key, current), describe: field => resolver.describe(field, current),
        potential: action => resolver.potentialGate(action, current), talent: resolver.talentGate,
        talentInput: field => field?.useBlackboardKey ? resolver.talentInput(field.blackboardKey) : null,
        at(event) { current = event } }
}

// Transfer the history of an operand through a renaming only when the
// assignment really copied it. Literal overrides cancel inherited metadata.
function transfer(values, action, lookup) {
    const source = new Map()
    if (action.assignBlackboard) {
        for (const key of Object.keys(values)) source.set(key, key)
    }
    for (const pair of list(action.assignItems ?? action.assignPairs)) {
        if (!pair?.targetKey) continue
        if (pair.useDirectValue) source.delete(pair.targetKey)
        else source.set(pair.targetKey, pair.inputValueKey)
    }
    const result = Object.create(null)
    for (const [target, key] of source) {
        if (!key || !Number.isFinite(values[target])) continue
        const detail = lookup(key)
        if (detail && detail.value === values[target]) result[target] = detail
    }
    return result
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

// Serialized selectors retain fields from other modes. In particular the
// tag list beside an Id or Environment selector has no effect on the test.
function stackTagQuery(action) {
    const settings = action.buffSettings || action
    if (settings.checkType === 'Tag' || !settings.checkType && typeName(action).endsWith('ByTag')) return settings.tagQuery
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
export function conditionSequence(actions, board, words, pass = true, ids, depth = 0, required) {
    const result = []
    // A failed conjunction does not establish which test failed. A nested
    // alternative cannot establish that a particular status was present.
    const individual = required && !depth && (pass || list(actions).filter(a =>
        a && a.isEnable !== false && typeName(a) !== 'NotNextCheckAction').length === 1)
    let invert = false
    for (const action of list(actions)) {
        if (!action || action.isEnable === false) continue
        if (typeName(action) === 'NotNextCheckAction') {
            invert = !invert
            continue
        }
        result.push(conditionLabel(action, board, words, pass !== invert, ids, depth, individual && required))
        invert = false
    }
    if (!result.length) return [words.other]
    return pass ? compactConditions(result, words) : [joined(result, true, words)]
}

function conditionLabel(action, board, words, pass, checkIds, depth, required) {
    if (depth > 8) return words.other
    const local = typeName(action) === 'CompareFloat' && board.forTest?.(action)
    if (local) board = { ...board, ...local }
    const { rule } = words
    const type = typeName(action)
    const rawOp = compare[action.compareType ?? action.compare]
    const op = pass ? rawOp : inverse[rawOp]
    const threshold = (name, value) => op && value != null
        ? words.remember(humanThreshold(name, op, value), 2) : words.other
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
        return humanThreshold(rule('range'), pass ? sign : inverse[sign], words.distance(display(distance)))
    }
    if (type === 'CompareFloat') {
        const gate = board.potential?.(action)
        if (gate) return rule(pass === gate.pass ? 'afterUnlock'
            : gate.level === 1 ? 'beforeUnlockAny' : 'beforeUnlock', { level: gate.level })
        const talent = board.talent?.(action)
        if (talent) {
            const key = talent.level > 1 ? (pass === talent.pass ? 'talentFrom' : 'talentBelow')
                : (pass === talent.pass ? 'talent' : 'beforeTalent')
            return rule(key, { name: talent.name, level: talent.level })
        }
        if (board.firstTrigger?.()) return choose('firstTrigger', 'laterTrigger')
        const quantity = board.quantity?.(action.valueA)
        const bound = numeric(board.value(action.valueB))
        if (quantity && bound != null) return threshold(rule(quantity), display(bound))
        if ([action.valueA, action.valueB].some(field => field?.useBlackboardKey && board.random?.has(field.blackboardKey))) {
            return rule('random')
        }
        return words.other
    }
    if (type === 'CheckConsumeBuffLayer') {
        const n = numeric(board.value(action.num))
        return threshold(rule('consumedLayers'), n == null ? null : display(n))
    }
    if (type === 'CheckTimedMarkerCondition') return choose(
        action.returnTrueIfNotExists ? 'markerReady' : 'markerChecked',
        action.returnTrueIfNotExists ? 'markerWaiting' : 'markerFailed')
    if (type === 'CheckGlobalCDTimerAction') return choose('sharedTimer', 'sharedWait')
    if (type === 'CheckHasDamageSkillCastId') return choose('skillSource', 'noSkillSource')
    if (type === 'CheckBuffIsExtra') return typeof action.trueWhenExtra === 'boolean'
        ? rule(pass === action.trueWhenExtra ? 'extraStatus' : 'normalStatus') : words.other
    if (type === 'CheckDamageDecorateMask') return choose('matchingAttack', 'otherAttack')
    if (type === 'CheckTwoDirectionAngle' || type === 'CheckTargetAngle') return choose('direction', 'otherDirection')
    if (type === 'CheckDamageTransferredSource') return choose('transfer', 'otherTransfer')
    if (type === 'CheckAbilityEntityFinishReason' && action.reasonList?.length === 1 && action.reasonList[0] === 'SoulMainBodyDied') {
        return choose('bodyDied', 'otherFinish')
    }
    if (type === 'CheckSkillInterruptReason' && action.reasonList?.length === 1 && action.reasonList[0] === 'CastNextSkill') {
        return choose('interruptedByCast', 'otherInterrupt')
    }
    if (type === 'CheckPhysicalInflictionType' && action.mask) {
        const name = names(String(action.mask).split(','), words.status)
        if (name) return choose('physical', 'notPhysical', { name })
    }
    if (type === 'CheckTargetContains') return choose('contains', 'excludes')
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
    if (type === 'CheckTargetsEqual') {
        const a = action.firstTargetSettings
        const b = action.secondTargetSettings
        const field = a?.targetSource === 'Target' ? b : b?.targetSource === 'Target' ? a : null
        const role = field?.targetSource === 'MainTarget' ? 'locked'
            : ['Owner', 'Source', 'MainCharacter'].includes(field?.targetSource) ? 'actor' : null
        if (role === 'locked') return choose('lockedTarget', 'otherTarget')
        const name = role && conditionSubject(board.subject?.(field))
        if (name) return choose('targetIs', 'targetIsNot', { name })
        return choose('sameTarget', 'differentTarget')
    }
    if (type === 'CheckSkillId') {
        const ids = list(action.skillIdList).map(field => (board.id || board.value)(field))
        const name = names(ids, key => words.names?.skills.get(key))
        if (name) return choose('fromSkill', 'notFromSkill', { name })
    }
    if (type === 'CheckBuffIdInContext' || type === 'CheckBuffIdInContextAdvanced') {
        if (action.checkType === 'Tag') {
            const query = action.query
            const tag = query?.tags?.length === 1 && ['HasAny', 'HasAll'].includes(query.queryType) && tagNames(query.tags)[0]
            return tag ? choose('fromStatus', 'notFromStatus', { name: tag }) : choose('matchingStatus', 'nonMatchingStatus')
        }
        if (action.checkType !== 'Id' || action.useBlackboardKey || action.readIdFromBlackboard) return words.other
        const ids = list(action.buffIdList).map(field => field?.readIdFromBlackboard ? null
            : field?.useBlackboardKey ? board.id?.(field) : field?.buffId ?? (board.id || board.value)(field))
        for (const id of ids) if (typeof id === 'string' && id) checkIds?.add(id)
        const name = names(ids, key => words.names?.statuses.get(key))
        if (name) return choose('fromStatus', 'notFromStatus', { name })
        if (ids.length) return choose('matchingStatus', 'nonMatchingStatus')
    }
    if (type === 'CheckDamageTypeMask' && action.damageTypeMask) {
        const name = names(String(action.damageTypeMask).split(','), words.damage)
        if (name) return choose('damage', 'notDamage', { name })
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
        if (board.isBuff && action.checkTarget?.targetSource === 'Owner') return choose('holderMain', 'holderSupport')
        return ['Owner', 'Source'].includes(action.checkTarget?.targetSource)
            ? choose('main', 'notMain') : choose('mainTarget', 'notMainTarget')
    }
    if (type === 'CheckTagMatch' || type === 'CheckPartTagMatch') {
        const tags = tagNames(action.query?.tags)
        const kind = action.query?.queryType
        if (tags.length === 1 && action.query.tags.length === 1 && ['HasAll', 'HasAny', 'ExceptAny', 'ExceptAll'].includes(kind)) {
            const subject = board.subject?.(action.checkTarget)
            const has = pass === kind.startsWith('Has')
            return subject ? rule(has ? 'subjectHasNamed' : 'subjectLacksNamed', { subject, name: tags[0] })
                : rule(has ? 'namedStatus' : 'noNamedStatus', { name: tags[0] })
        }
        if (action.query?.queryType === 'ExceptAny') return choose('noTags', 'anyTag')
        if (action.query?.queryType === 'ExceptAll') return choose('missingTag', 'allTags')
        if (action.query?.queryType === 'HasAny' || action.query?.queryType === 'HasAll' && action.query.tags?.length === 1) {
            return choose('anyTag', 'noTags')
        }
        if (action.query?.queryType === 'HasAll') return choose('allTags', 'missingTag')
    }
    const presence = amount => {
        // Counts are non-negative integers, including when a designer uses
        // a fractional cut-off (e.g. > 0.5) to test for presence.
        if (amount > 0 && amount <= 1 && op === '≥' || amount >= 0 && amount < 1 && op === '>' || amount === 0 && op === '≠') return true
        if (amount > 0 && amount <= 1 && op === '<' || amount >= 0 && amount < 1 && op === '≤' || amount === 0 && op === '=') return false
        return null
    }
    if (type === 'CheckEntityNum' && Number.isFinite(action.minNum)) {
        const found = presence(action.minNum)
        if (found !== null && action.checkTarget?.targetSource === 'Target' && board.subject?.(action.checkTarget) === words.rule('struck')) {
            return rule(found ? 'skillHit' : 'skillMiss')
        }
        if (found !== null) return rule(found ? 'hasTarget' : 'noTarget')
        if (op === '≥') return rule('atLeastTargets', { n: action.minNum })
        if (op === '<') return rule('lessTargets', { n: action.minNum })
        return threshold(rule('targetCount'), action.minNum)
    }
    const amount = numeric(board.value(action.value))
    if (type === 'CheckHp' && amount === 0 && (op === '≤' || op === '>')) {
        const subject = board.subject?.(action.hpOwner)
        if (subject) return words.remember(prose(op === '≤' ? 'defeat' : 'survive', { subject: conditionSubject(subject) }), 3)
    }
    if (type === 'CheckHp' || type === 'CheckUsp' || type === 'CheckPoiseValue' || type === 'CheckSuperArmor') {
        const owner = action.hpOwner || action.uspOwner || action.poiseOwner || action.checkTarget
        const subject = board.subject?.(owner)
        if (type === 'CheckHp' && action.isRatio && amount === 1 && ['≥', '<'].includes(op)) {
            const unit = subject || rule('target')
            return rule(op === '≥' ? 'fullHealth' : 'missingHealth', { subject: unit })
        }
        const stat = rule({ CheckHp: 'hp', CheckUsp: 'energy', CheckPoiseValue: 'poise', CheckSuperArmor: 'armor' }[type])
        const name = subject ? rule('stat', { subject, stat }) : stat
        return threshold(name, amount === null ? null : action.isRatio ? display(amount * 100) + '%' : display(amount))
    }
    if (type.startsWith('CheckBuffStackNum')) {
        const ids = staticBuffIds(action, type)
        for (const id of ids) checkIds?.add(id)
        if (amount === null) return words.other
        const has = presence(amount)
        const query = stackTagQuery(action)
        const tag = query?.tags?.length === 1 && ['HasAll', 'HasAny'].includes(query.queryType)
            ? tagNames(query.tags)[0] : ''
        const name = ids.length === 1 ? words.names?.statuses?.get(ids[0]) : tag
        const subject = board.subject?.(action.checkTarget)
        if (required && has === true && ids.length === 1 && subject && !action.limitSkillCastId
            && (type === 'CheckBuffStackNum' || action.buffSettings?.buffIdList?.length === 1)) {
            const source = action.checkTarget?.targetSource
            const self = source === 'Owner' || source === 'Source'
            if (self || source === 'Target') {
                const caption = name ? rule('subjectHasNamed', { name, subject }) : rule('subjectHas', { subject })
                required.push({ id: ids[0], self, subject, caption })
            }
        }
        if (name && has !== null) return subject
            ? rule(has ? 'subjectHasNamed' : 'subjectLacksNamed', { name, subject })
            : rule(has ? 'namedStatus' : 'noNamedStatus', { name })
        if (has !== null) {
            if (query?.queryType === 'HasAny' && query.tags?.length > 1) {
                return rule(has ? 'multipleMatches' : 'noneMatch', { subject: subject || rule('target') })
            }
            if (subject && (ids.length === 1 || query?.tags?.length === 1)) {
                return rule(has ? 'subjectHas' : 'subjectLacks', { subject })
            }
            return rule(ids.length === 1 ? has ? 'hasStatus' : 'noStatus' : has ? 'hasAnyStatus' : 'noMatchingStatus')
        }
        const stat = name ? rule('layersOf', { name }) : rule(action.buffStackNumType === 'BuffIdCount' ? 'buffCount' : 'buffStacks')
        return threshold(subject ? rule('stat', { subject, stat }) : stat, display(amount))
    }
    return words.other
}

// Only a successful "any of these" condition can narrow a later test
// of the same target. Unknown tags still represent different predicates.
function tagSelection(actions, board) {
    const enabled = list(actions).filter(a => a && a.isEnable !== false)
    if (enabled.length !== 1) return
    const [action] = enabled
    if (!typeName(action).startsWith('CheckBuffStackNum') || action.limitSkillCastId || !action.checkTarget) return
    const query = stackTagQuery(action)
    if (query?.queryType !== 'HasAny' || !query.tags?.length || query.tags.some(tag => tag?.tagId == null)) return
    const value = board.value(action.value)
    if (!(action.compareType === 'GE' && value === 1 || action.compareType === 'GT' && value === 0)) return
    return { tags: new Set(query.tags.map(tag => tag.tagId)), named: tagNames(query.tags).length > 0,
        target: JSON.stringify(action.checkTarget) }
}

export function conditionsFor(event, data, board, words, checkIds, branches, required) {
    const conditions = new Set()
    if (event.source === 'passive') conditions.add(words.rule('event'))
    // Read the enclosing sequences, including the top-level group. The event's
    // own relation can be "actionData" even under a failure or hit callback.
    let context = data
    const path = String(event.path || '')
    const sourcePath = data?.actionGroupData ? path : path.replace(/^actionGroupData\./, '')
    let sequence = false
    const selectors = []
    const segments = sourcePath.match(/[^.\[\]]+/g) || []
    for (const [position, segment] of segments.entries()) {
        // Standalone checks guard the remainder of their own sequence.
        // Never inherit a test from a sibling branch or a different track.
        if (sequence && Array.isArray(context) && !path.includes('.conditionAction.')) {
            const preceding = context.slice(0, Number(segment)).filter(action => action?.isEnable !== false
                && /^(Check|Compare|Probablity|OrConditionAction|NotNextCheckAction)/.test(typeName(action)))
            if (preceding.length) {
                for (const caption of conditionSequence(preceding, board, words, true, checkIds, 0, required)) conditions.add(caption)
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
                const tests = context?.conditionAction?.actionData
                const prerequisites = required && []
                const captions = conditionSequence(tests, board, words, success, ids, 0, prerequisites)
                const selector = tagSelection(tests, board)
                if (selector) {
                    if (selector.tags.size === 1 && !selector.named && selectors.some(parent =>
                        parent.target === selector.target && parent.tags.size > 1 && parent.tags.has([...selector.tags][0]))) {
                        captions[0] = words.rule(success ? 'partMatches' : 'partFails')
                    }
                    if (success) selectors.push(selector)
                }
                if (branches && type === 'IfElseAction') branches.push({ controller: context, success, captions, ids: [...ids], prerequisites })
                else {
                    for (const caption of captions) conditions.add(caption)
                    for (const id of ids) checkIds?.add(id)
                }
            }
        } else if (segment === 'actionOnTick' || segment === 'actionOnExecuting') {
            const cap = board.value(context?.maxCountPerTarget)
            const tick = context?.useTickIntervalBlackboardKey ? { useBlackboardKey: true, blackboardKey: context.tickIntervalBlackboardKey }
                : context?.executeInterval ?? context?.tickInterval ?? context?.triggerInterval
            const interval = board.value(context?.targetTriggerInterval) ?? board.value(tick)
            if (cap === 1) conditions.add(words.rule('onceEach'))
            else {
                conditions.add(interval > 0 && interval >= 1 / 30 && (context?.targetTriggerInterval > 0 || !context?.executeEachFrame) ? prose('tick', { n: display(interval) }) : words.relation('tick'))
                if (Number.isInteger(cap) && cap > 1) conditions.add(prose('perTarget', { n: cap }))
            }
        }
        else if (segment === 'executeAction' && type === 'TagQueryListenerAction') {
            const state = ['InImmobilized', 'IsUnMarkable'].includes(context.predefinedQuery)
                && context.listenerType === 'PredefinedQuery' ? context.predefinedQuery : 'state'
            conditions.add(words.rule((context.executeOnMatch ? 'enters.' : 'leaves.') + state))
        }
        else if (segment === 'actionOnClick' && type === 'AttackClickListenerAction') {
            if (context.onlyWhenOwnerIsMainChar) conditions.add(board.isBuff ? words.rule('holderMain') : words.main)
            conditions.add(words.rule('attackInput'))
        }
        else if (segment === 'onEndAction') conditions.add(words.rule('end'))
        else if (segment === 'abilityActionMap' || segment === 'actionOnEvent') {
            const name = segment === 'abilityActionMap' ? context?.abilityActionMap?.[segments[position + 1]]?.abilityEvent
                : context?.abilityEvent
            const label = name && window.akeI18n.t('modules.buff.v3.eventNames.' + name, null, '')
            conditions.add(label ? words.remember(label, 2) : words.rule('event'))
        }
        else if (segment === 'actionInAura' && context.auraType !== 'GlobalAura') conditions.add(words.rule('inArea'))
        else if (segment === 'actionWhenExitAura') conditions.add(words.rule('leaveArea'))
        else if (segment === 'options' && type === 'SwitchAction') {
            const positionInList = Number(segments[position + 1])
            const option = context.options?.[positionInList]
            const value = numeric(board.value(option?.value))
            const quantity = board.quantity?.(context.choice)
            conditions.add(quantity && value != null
                ? words.remember(humanThreshold(words.rule(quantity), '=', display(value)), 2)
                : !option ? prose('oneOption') : prose('option', { n: positionInList + 1 }))
        }
        else if (type === 'ForEachAction' && segment === 'action') conditions.add(words.relation('eachTarget'))
        else if (type === 'DoOnceAction' && segment === 'sequenceActionData') conditions.add(words.relation('once'))
        else if (type === 'TogglableAction' && segment === 'action') {
            for (const caption of conditionSequence(context.condition?.actionData, board, words, true, checkIds)) conditions.add(caption)
        }
        context = context?.[segment]
    }
    return compactConditions([...conditions], words)
}

// On the success path every test in the sequence passed. A failed
// sequence proves an individual gate only when there was just one test.
// Use precisely the same bounds for a multiplier and for resource gains.
function potentialRange(branches, board) {
    let minimum = 0, limit = Infinity
    for (const branch of branches) {
        let invert = false
        const tests = []
        for (const action of list(branch.controller.conditionAction?.actionData)) {
            if (!action || action.isEnable === false) continue
            if (typeName(action) === 'NotNextCheckAction') { invert = !invert; continue }
            tests.push([action, invert])
            invert = false
        }
        if (!branch.success && tests.length !== 1) continue
        for (const [action, inverse] of tests) {
            if (typeName(action) !== 'CompareFloat') continue
            const gate = (board.forTest?.(action) || board).potential?.(action)
            if (!gate) continue
            if ((branch.success !== inverse) === gate.pass) minimum = Math.max(minimum, gate.level)
            else limit = Math.min(limit, gate.level)
        }
    }
    return { minimum, limit }
}

function withinRange(item, { minimum, limit }) {
    const active = item.variants.findLast(variant => variant.level <= minimum)
    if (limit <= minimum) return { value: null, initial: null, variants: [] }
    return { ...item, value: active?.value ?? item.value,
        variants: item.variants.filter(v => v.level > minimum && v.level < limit) }
}

// Resolve only operands on this branch. A zero before unlocking the
// branch is not the amount applied once it is unlocked.
function branchValues(board, branches) {
    if (!branches.length) return board
    const bounds = potentialRange(branches, board)
    if (!bounds.minimum && !Number.isFinite(bounds.limit)) return board
    return {
        ...board,
        value: field => withinRange(board.describe(field), bounds).value,
        parameter(key) {
            const field = board.parameter(key)
            if (!field) return null
            const scoped = withinRange(field, bounds)
            return scoped.value == null || !scoped.variants.length && !scoped.talent ? null : scoped
        }
    }
}

// A fixed amount consumes a different operand from an ATK multiplier.
// Never use the (usually zero) serialized atkScale of that damage unit.
function calculatedAmount(calc, board) {
    if (typeName(calc) !== 'DefiniteValueCalculation') return null
    const value = board.value(calc.value)
    const scale = calc.applyScale ? board.value(calc.valueScale) : 1
    return Number.isFinite(value) && Number.isFinite(scale) ? numeric(value * scale) : null
}

export function definiteDamage(unit, board) {
    if (unit?.simpleCalculation || unit?.damageProcessors?.length || unit?.reduceDamageForGuard) return null
    return calculatedAmount(unit?.atkCalculation, board)
}

export function poiseAmount(unit, board) {
    const calc = unit?.poiseCalculation
    if (calc?.$type || calc?.applyScale) return calculatedAmount(calc, board)
    return numeric(board.value(calc?.value?.useBlackboardKey != null ? calc.value : calc))
}

function talentEnabled(branches, board, ranks) {
    return branches.some(branch => {
        const tests = list(branch.controller.conditionAction?.actionData).filter(test => test?.isEnable !== false)
        if (!branch.success && tests.filter(t => typeName(t) !== 'NotNextCheckAction').length !== 1) return false
        let invert = false
        for (const test of tests) {
            if (typeName(test) === 'NotNextCheckAction') { invert = !invert; continue }
            const gate = typeName(test) === 'CompareFloat' && board.talent?.(test)
            if (gate && gate.ranks === ranks && (branch.success !== invert) === gate.pass) return true
            invert = false
        }
        return false
    })
}

// An instant modifier belongs to this hit alone. It can change how a
// defender's vulnerability is read without granting another debuff or
// multiplying the attack's base coefficient.
function instantEffects(unit, board, branches, bounds) {
    const lines = []
    for (const process of list(unit?.damageProcessors)) {
        if (typeName(process) !== 'InstantModifyAttribute' || process.isEnable === false) continue
        const mod = process.modifier
        if (mod?.modifyAttributeType !== 'Specific' || !mod.param) continue
        const talent = board.talentInput(mod.param)
        if (process.modifyTargetSide === 'Defender' && mod.formulaItem === 'BaseFinalMultiplier') {
            const element = /^([A-Za-z]+)VulnerableDmgIncrease$/.exec(mod.attributeType)?.[1]
            const effect = element && mechanicName('VulnerableAction', { subType: element })
            if (!effect || !talent || talent.assignments.length !== talent.ranks.length
                || !talentEnabled(branches, board, talent.ranks)) continue
            const levels = talent.assignments.map(({ info, value }) =>
                prose('rankMultiplier', { level: info.level, n: display(value) }))
            lines.push(prose('readVulnerability', { effect, levels: levels.join(' / ') }))
        } else if (process.modifyTargetSide === 'Attacker' && !talent) {
            const name = buffAttributeName(mod.attributeType)
            const values = withinRange(board.describe(mod.param), bounds)
            if (!name || !Number.isFinite(values.value)) continue
            for (const { level, value } of [{ value: values.value }, ...values.variants]) {
                if (!value && !level) continue
                const amount = buffAttributeChange(mod, value, display)
                if (amount) lines.push(prose(level ? 'hitStatAtRank' : 'hitStat', { level, name, amount }))
            }
        }
    }
    return lines
}

export function healDetails(calc, board, words, branches = []) {
    const type = typeName(calc)
    const result = { value: null, formula: '' }
    if (type === 'DefiniteValueCalculation') {
        const base = numeric(board.value(calc.value))
        const scale = calc.applyScale ? numeric(board.value(calc.valueScale)) : 1
        if (base !== null && scale !== null) result.value = base * scale
    }
    if (type === 'MultiplyAttributeCalculation' && calc.valueSource === 'AttackerOrHealer') {
        const multiplier = numeric(board.value(calc.multiplier))
        const addition = numeric(board.value(calc.addition))
        const attribute = words.attribute?.(calc.attributeType) || words[calc.attributeType] || ''
        const scaleRanks = board.talentInput?.(calc.multiplier)
        const addRanks = board.talentInput?.(calc.addition)
        if (attribute && (scaleRanks || addRanks)) {
            const ranks = (scaleRanks || addRanks).ranks
            // Both operands must come from this same unlocked talent, or be constants.
            if ([scaleRanks, addRanks].some(group => group && (group.ranks !== ranks || group.assignments.length !== ranks.length))) return result
            if (!scaleRanks && (calc.multiplier?.useBlackboardKey || multiplier == null)
                || !addRanks && (calc.addition?.useBlackboardKey || addition == null)) return result
            const unlocked = talentEnabled(branches, board, ranks)
            if (unlocked) result.talentFormula = ranks.map(({ level }, index) => {
                const base = addRanks?.assignments[index].value ?? addition
                const scale = scaleRanks?.assignments[index].value ?? multiplier
                return words.rule('talentHeal', { level, value: display(base), attribute, percent: display(scale * 100) })
            }).join(' / ')
            return result
        }
        if (attribute && multiplier !== null && addition !== null) {
            if (!multiplier) result.value = addition
            else {
                result.stat = { attribute, base: addition, scale: multiplier }
                result.formula = prose(addition ? 'healStat' : 'healStatOnly', {
                    n: display(addition), stat: attribute, k: display(multiplier)
                })
            }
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

// BuffData can defer a projectile, summon or skill cast. Resolve it at
// the application site with this occurrence's inputs, never by filename.
function statusCallbacks(data, assignments) {
    const api = window.AKEV3BuffData
    const result = api.analyzeBuff(data, { skillInputs: assignments })
    const links = result.links.filter(isCombatCallback)
    if (!links.length) return []
    const writes = new Set()
    for (const e of result.events) {
        if (!e.enabled || !e.raw || e.presentation) continue
        for (const key of writtenKeys(e.type, e.raw)) writes.add(key)
    }
    const local = field => {
        const ref = api.resolveValue(field, result.blackboard)
        return ref.resolved && !ref.dynamic && (!ref.usesBlackboard || ref.status === 'skill-input' && !writes.has(ref.blackboardKey))
            ? ref.value : null
    }
    const keys = [...new Set([...Object.keys(assignments), ...list(data.blackboard).map(b => b.key).filter(Boolean)])]
    return links.flatMap(link => {
        const event = result.events[link.eventIndex]
        if (!event?.enabled || !event.raw || event.presentation || event.source === 'modifier-condition') return []
        let parent = result.events[event.parentEventIndex]
        const delayed = parent => parent?.type === 'ExecuteDelayTriggerBuffActions'
        while (parent && !delayed(parent)) parent = result.events[parent.parentEventIndex]
        return [{
            ...link,
            context(application, caller, words, character) {
                const { raw, buffId, checkBuffIds } = application
                const fromCaller = delayed(parent) && raw.inheritSourceSkillCastInfo === true
                const read = key => writes.has(key) ? null : Object.hasOwn(assignments, key)
                    ? local({ useBlackboardKey: true, blackboardKey: key, value: null })
                    : fromCaller ? caller.read(key) : null
                const board = {
                    isBuff: true,
                    value: field => field?.useBlackboardKey ? read(field.blackboardKey) : local(field),
                    subject: field => combatTarget({ target: field }, event, data,
                        { isBuff: true, ownerTarget: application.target, character })
                }
                const resolved = link.resolvedId
                if (resolved?.usesBlackboard && read(resolved.blackboardKey) !== link.id) return { unresolved: true }
                const action = event.raw
                const values = Object.create(null)
                if (action.assignBlackboard) {
                    if (fromCaller) Object.assign(values, caller.inherit({ assignBlackboard: true }))
                    for (const key of keys) values[key] = read(key)
                }
                for (const pair of list(action.assignItems ?? action.assignPairs)) {
                    if (!pair.targetKey) continue
                    values[pair.targetKey] = pair.useDirectValue
                        ? (pair.directValueType === 'String' ? pair.stringValue : pair.numericValue) : read(pair.inputValueKey)
                }
                const supplied = transfer(values, action, key => {
                    if (writes.has(key)) return null
                    if (Object.hasOwn(assignments, key)) return assignments[key].parameter
                    return fromCaller ? caller.parameter(key) : null
                })
                const ids = new Set(checkBuffIds)
                const guards = conditionsFor(event, data, board, words, ids)
                const tick = event.eventName === 'OnBuffTrigger'
                const delay = tick && data.waitFirstTriggerInterval ? local(data.triggerInterval) : null
                const label = delay > 0 ? prose('firstDelay', { n: Number(delay.toFixed(2)) || display(delay) })
                    : window.akeI18n.t('modules.buff.v3.eventNames.' + event.eventName, null, words.rule('event'))
                const conditions = [...application.conditions.filter(c => c !== words.rule('delayed')), label, ...guards]
                const target = combatTarget(action, event, data, { isBuff: true, ownerTarget: application.target, character })
                return { id: buffId, conditions, checks: [...ids], values, target, delay, supplied }
            }
        }]
    })
}

// A GetTargetBuffBB read is meaningful only on the successful path
// that checked this exact status on this exact source. Never use the
// serialized fallback of a field assigned by the talent/potential.
async function verifiedReads(analysis, names, loadBuff, failed) {
    if (!loadBuff || !names?.attachedValues?.size || !window.AKEV3BuffData) return
    const result = new Map()
    const inspected = new Map()
    const single = config => config?.checkType === 'Id' && config.buffIdList?.length === 1
        && !config.readIdFromBlackboard && !config.useBlackboardKey ? config.buffIdList[0] : null
    for (const event of analysis.events) {
        if (event.type !== 'GetTargetBuffBBAdvanced' || !event.enabled || event.presentation) continue
        const { raw, parentEventIndex } = event
        if (raw.targetSettings?.targetSource !== 'Source' || !raw.blackboardKey || !raw.desiredKey) continue
        const id = single(raw.buffSettings)
        const value = id && names.attachedValues.get(id)?.get(raw.desiredKey)
        if (!Number.isFinite(value)) continue
        const parent = analysis.events[parentEventIndex]
        if (parent?.type !== 'IfElseAction') continue
        const path = list(parent.raw.succeedActions?.actionData).filter(a => a?.isEnable !== false)
        if (!path.includes(raw) || path.slice(0, path.indexOf(raw)).some(a =>
            !/^(Check|Compare|GetTargetBuffBB|DebugPrint)/.test(typeName(a)))) continue
        const tests = list(parent.raw.conditionAction?.actionData).filter(a => a?.isEnable !== false)
        if (tests.some(a => /^(NotNext|OrCondition)/.test(typeName(a)))) continue
        if (!tests.some(a => typeName(a) === 'CheckBuffStackNumAdvanced' && a.checkTarget?.targetSource === 'Source'
            && !a.limitSkillCastId && single(a.buffSettings) === id && !a.value?.useBlackboardKey && !a.value?.useCustomValue
            && (a.compareType === 'GE' && a.value?.value >= 1 || a.compareType === 'GT' && a.value?.value >= 0))) continue
        if (!inspected.has(id)) {
            try {
                inspected.set(id, window.AKEV3BuffData.analyzeBuff(await loadBuff(id)))
            } catch (error) {
                if (error.name === 'AbortError') throw error
                failed(event.path)
                inspected.set(id, null)
            }
        }
        const status = inspected.get(id)
        const entry = status?.blackboard.byKey[raw.desiredKey]
        if (status?.stacking?.stackingType !== 'Unique' || !entry || entry.isDynamic || entry.history?.length !== 1) continue
        if (status.events.some(e => e.enabled && e.raw && writtenKeys(e.type, e.raw).includes(raw.desiredKey))) continue
        result.set(raw, value)
    }
    return result
}

export async function collectCombatEffects({
    skillId, analysis, level, raw, loadSkill, patches, potentials, talents, names, character, analyzeSkill, isCurrent = () => true, follow,
    includeChecks = false, loadBuff, rootSkills, onScope
}) {
    const effects = []
    const warnings = []
    const words = labels(names)
    const cache = new Map()
    const problems = new Map()
    const warn = (code, id, path = '') => {
        const key = JSON.stringify([code, id, code.endsWith('_LIMIT') ? '' : path])
        if (problems.has(key)) {
            problems.get(key).count++
            return
        }
        const warning = { code, skillId: id, path, count: 1 }
        warnings.push(warning)
        problems.set(key, warning)
    }
    // Cache only within this selection and only for identical caller parameters.
    // The same analysis can appear at multiple launch sites; retain each site.
    async function load(id, inherited) {
        const key = JSON.stringify([id, inherited])
        if (cache.has(key)) return cache.get(key)
        if (cache.size >= 96) return false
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

    // Distinguish the budget for distinct parameter sets from the number
    // of launch sites. Large volleys often reuse the same two files.
    const maxEffects = 8192
    const callsByStatus = new Map()
    let traversed = 0
    async function visit(id, result, data, chain, inheritedConditions, inheritedChecks = [], inheritedTarget = '', supplied) {
        if (!Array.isArray(result?.events)) {
            warn('MISSING_ANALYSIS', id)
            return
        }
        const reads = character && await verifiedReads(result, names, loadBuff, path => warn('BUFF_LOAD_FAILED', id, path))
        const board = bindings(result, potentials?.get(id), data, talents?.get(id), supplied, reads || null)
        if (chain.length) onScope?.({ id, analysis: result, raw: data, supplied, chain, inheritedConditions })

        const hits = byEvent(result.hits)
        const links = byEvent(result.links)
        for (const diagnostic of list(result.warnings)) {
            if (['ACTION_DEPTH_LIMIT', 'ACTION_NODE_LIMIT', 'EMPTY_DAMAGE_ACTION'].includes(diagnostic.code)) {
                warn(diagnostic.code, id, diagnostic.path)
            }
        }
        for (const event of result.events) {
            if (!isCurrent()) return
            if (effects.length >= maxEffects) {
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
            const required = includeChecks && !chain.length ? [] : undefined
            const conditions = () => localConditions ??= [
                ...inheritedConditions, ...conditionsFor(event, data, board, words, checks, branches, required)
            ]
            const operands = () => {
                conditions()
                return branchValues(board, branches)
            }
            const emit = (kind, details, extra = []) => {
                if (effects.length >= maxEffects) {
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
                    common, branches, required, checks: [...checks], groupIndex: event.groupIndex, raw: action,
                    localConditions: compactConditions([...(localConditions || []).slice(inheritedConditions.length), ...extra,
                        ...branches.flatMap(b => b.captions)]), inheritedConditions,
                    target: target(),
                    actionType: type, ...details
                })
                return effects.at(-1)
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
            } else if (event.details?.environmentOnly) {
                emit('environment', { target: '' })
            } else if (hits.has(index)) {
                // Within a hit, poise and HP can have different main-control restrictions.
                const units = hits.get(index)
                conditions()
                const ranks = potentialRange(branches, board)
                for (const main of [false, true]) {
                    const group = units.filter(unit => !!unit.raw?.onlyEnableForMainChar === main)
                    if (!group.length) continue
                    const hp = group.filter(unit => unit.kind === 'hp')
                    const poiseUnits = group.filter(unit => unit.kind === 'poise')
                    const ratios = hp.filter(unit => unit.simpleCalculation || unit.atkCalculationType === 'AtkScaleCalculation')
                        .map(unit => withinRange(board.describe(unit.atkScale), ranks))
                    const scales = ratios.map(item => item.value).filter(Number.isFinite)
                    const fixed = hp.length === 1 && !ratios.length ? definiteDamage(hp[0].raw, operands()) : null
                    const poise = poiseUnits.map(unit => poiseAmount(unit.raw, operands())).filter(Number.isFinite)
                    emit('damage', {
                        hpCount: hp.length, poiseCount: poiseUnits.length,
                        instant: hp.length === 1 ? instantEffects(hp[0].raw, board, branches, ranks) : [],
                        scales, ratios, fixed, poise, damageTypes: [...new Set(hp.map(unit => unit.damageType).filter(Boolean))],
                        unresolved: scales.length + poise.length + Number(fixed != null) !== group.length
                    }, main ? [words.main] : [])
                }
            } else if (includeChecks && type.startsWith('SaveBuffStackNum')) {
                const ids = staticBuffIds(action, type.replace('Save', 'Check'))
                for (const buffId of ids) emit('check', {
                    buffId, test: [prose('countStacks')], target: board.subject(action.checkTarget)
                })
            } else if (Array.isArray(event.details?.buffs)) {
                const extra = type === 'AuraAction' && action.auraType !== 'GlobalAura' ? [words.rule('inArea')]
                    : type === 'DelayTriggerAction' ? [words.rule('delayed')] : []
                const active = operands()
                for (const [buffIndex, buff] of event.details.buffs.entries()) {
                    const config = buff.raw || {}
                    // A runtime-selected ID cannot be verified as a specific status.
                    const buffId = config.readIdFromBlackboard || config.useBlackboardKey ? '' : buff.buffId
                    const assignments = Object.create(null)
                    if (config.assignBlackboard) {
                        for (const [key, field] of Object.entries(buff.values || {})) {
                            const value = active.value(field)
                            assignments[key] = {
                                value, resolved: value != null, blackboardKey: field.blackboardKey,
                                dynamic: value == null,
                                parameter: field.usesBlackboard || field.useBlackboardKey ? active.parameter(field.blackboardKey) : null
                            }
                        }
                    }
                    if (!buffId) warn('DYNAMIC_BUFF', id, path)
                    const application = emit('buff', {
                        buffId: buffId || '', buffIndex, assignments, dynamicId: !!(config.readIdFromBlackboard || config.useBlackboardKey),
                        assignBlackboard: !!config.assignBlackboard, count: numeric(active.value(action.count)),
                        ...actionWindow(event)
                    }, extra)
                    if (!application || !buffId || !loadBuff || !window.AKEV3BuffData) continue
                    let status
                    try {
                        const key = JSON.stringify([buffId, assignments])
                        if (!callsByStatus.has(key)) {
                            const value = await loadBuff(buffId)
                            if (!isCurrent()) return
                            callsByStatus.set(key, statusCallbacks(value, assignments))
                        }
                        status = callsByStatus.get(key)
                    } catch (error) {
                        if (!isCurrent() || error.name === 'AbortError') throw error
                        warn('BUFF_LOAD_FAILED', id, path)
                        continue
                    }
                    for (const call of status) {
                        const condition = call.context(application, board, words, character)
                        await followLink(call, condition, path + '.status[' + buffIndex + '].' + call.path)
                    }
                }
            } else if (type === 'HealAction') {
                conditions()
                emit('heal', healDetails(action.healCalculation, board, words, branches))
            } else if (type === 'GainBreakingAttackAtb') {
                emit('resource', { costType: 'Atb', method: 'breaking', factor: numeric(board.value(action.factor)) })
            } else if (type === 'ObtainCostAction') {
                conditions()
                let coefficient = action.coefficient == null ? 1 : numeric(board.value(action.coefficient))
                let amount = numeric(board.value(action.costValue))
                const variants = []
                if (amount != null && coefficient != null) {
                    const amounts = board.describe(action.costValue)
                    const factors = action.coefficient == null ? { value: 1, variants: [] } : board.describe(action.coefficient)
                    const at = (item, level) => item.variants.findLast(v => v.level <= level)?.value ?? item.value
                    const stages = new Set([...amounts.variants, ...factors.variants].map(v => v.level))
                    const { minimum, limit } = potentialRange(branches, board)
                    amount = at(amounts, minimum)
                    coefficient = at(factors, minimum)
                    let previous = amount * coefficient
                    for (const level of [...stages].sort((a, b) => a - b)) {
                        if (level <= minimum || level >= limit) continue
                        const next = at(amounts, level) * at(factors, level)
                        if (Number.isFinite(next) && next !== previous) variants.push({ level, value: next })
                        previous = next
                    }
                }
                emit('resource', {
                    costType: action.costType, percent: !!action.isPercentValue,
                    value: coefficient === 1 || action.coefficient == null ? amount : null,
                    coefficient, amount, method: action.atbGainMethod, variants
                }, action.atbOnlyMainChar ? [words.main] : [])
            } else if (physical.has(type)) {
                emit('status', { statusKind: 'physical', status: type.replace(/Action$/, ''), mechanic: mechanicEffect(type, action, operands(), target()) })
            } else if (type === 'SpellInfliction' || type === 'SpellInflictionOnChar') {
                emit('status', { statusKind: 'infliction', status: action.inflictionType, mechanic: mechanicEffect(type, action, operands(), target()) })
            } else if (type === 'ForceSpellStatusAction') {
                emit('status', { statusKind: 'force', status: action.spellStatusType, mechanic: mechanicEffect(type, action, operands(), target()) })
            } else if (operations.has(type)) {
                const targets = staticBuffIds(action, type)
                const status = { statusKind: operations.get(type), status: action.igniteType || '',
                    finishAll: action.finishAll, layers: numeric(board.value(action.finishLayerCnt)) }
                if (!targets.length) emit('status', status)
                else for (const buffId of targets) emit('status', { ...status, buffId })
            } else if (mechanicName(type, action)) {
                const mechanic = mechanicEffect(type, action, operands(), target(), names)
                emit('mechanic', { mechanic })
                if (type === 'CreateGlobalBuffAction') warn('MISSING_GLOBAL_BUFF', id, path)
            } else if ((event.category === 'other' && !words.action(type))
                || event.category === 'damage' || event.category === 'recovery'
                || action.damageUnits || action.healCalculation || action.buffInput || action.buffs) {
                emit('unknown', {})
                warn('UNKNOWN_ACTION', id, path)
            }
            for (const link of (links.get(index) || []).filter(isCombatCallback)) {
                if (link.resolvedId && board.value(link.resolvedId) !== link.id) {
                    warn('DYNAMIC_SKILL', id, path)
                    continue
                }
                await followLink(link, null, path)
            }
            async function followLink(link, fromStatus, callPath) {
                const child = link.id
                if (!isCurrent() || follow && !follow(chain.length, callPath, link.relation, child)) return
                if (!child || fromStatus?.unresolved) {
                    warn('DYNAMIC_SKILL', id, callPath)
                    return
                }
                if (child === id || chain.some(step => step.skillId === child)) {
                    warn('CYCLE', id, callPath)
                    return
                }
                const inherited = fromStatus ? fromStatus.values : board.inherit(action)
                // A command may switch to another full move in the same kit.
                // It is detailed on its own page, with its own cost and timing.
                if (link.relation === 'castSkill' && child !== id && rootSkills?.has(child)
                    && !Object.keys(inherited).length && !fromStatus) return
                if (chain.length >= 8 || ++traversed > 4096) {
                    warn('TRAVERSAL_LIMIT', id, callPath)
                    return
                }
                const step = { skillId: id, path: callPath, eventIndex: index, frame: event.startFrame,
                    relation: link.relation, statusId: fromStatus?.id, delay: fromStatus?.delay }
                let scope
                try {
                    scope = await load(child, inherited)
                } catch (error) {
                    if (!isCurrent() || error.name === 'AbortError') throw error
                    warn('LOAD_FAILED', child, callPath)
                    return
                }
                if (!scope) {
                    warn(scope === false ? 'TRAVERSAL_LIMIT' : 'MISSING_SKILL', child, callPath)
                    return
                }
                const guards = fromStatus?.conditions ?? [...conditions(), ...branches.flatMap(b => b.captions)]
                // A projectile's aim point may even be its caster. OnHit
                // actions target what was actually hit, not that aim point.
                const recipient = link.relation === 'projectileHit'
                    ? words.rule('struck') : fromStatus?.target || target()
                await visit(child, scope.result, scope.data, [...chain, step], guards,
                    fromStatus?.checks ?? [...checks, ...branches.flatMap(b => b.ids)], recipient,
                    fromStatus ? fromStatus.supplied : transfer(inherited, action, board.parameter))
            }
        }
    }
    await visit(skillId, analysis, raw, [], [])
    return { effects, warnings, incomplete: warnings.length > 0 }
}
