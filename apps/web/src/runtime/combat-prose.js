// Shared wording for a SkillData hit, a BuffData event and the operator guide.
// This layer only formats proven operands. It never resolves a game ID by name.
import { gamePlainText } from './game-text.js'

export const prose = (key, params, fallback) => window.akeI18n.t('modules.combat.prose.' + key, params, fallback)
const t = prose
const combat = (key, params, fallback) => window.akeI18n.t('modules.combat.' + key, params, fallback)
// Combat parameters use single-precision floats. Do not expose
// representation noise such as 1,871.9999% for a 1,872% multiplier.
const num = n => String(Number(n.toPrecision(7)))
const pct = n => num(n * 100) + '%'
const filtered = parts => [...new Set(parts.filter(Boolean))]
const chinese = () => ['CH', 'TC'].includes(window.akeI18n.getLanguage?.() || 'CH')
export const lower = text => !chinese() && /^[A-Z][a-z]/.test(text || '') ? text[0].toLowerCase() + text.slice(1) : text
// In an English condition the subject refers to one tested unit, even
// if the corresponding action selects a whole group.
export function conditionSubject(name) {
    if (!name || chinese()) return name
    for (const key of ['self', 'enemies', 'areaEnemies', 'opposing', 'summon', 'affected', 'allyInRange', 'current']) {
        if (name === combat('targets.' + key)) return t('conditionSubject.' + key)
    }
    return lower(name)
}
export const phraseList = parts => filtered(parts).map((part, i) => i ? lower(part) : part).join(t('comma'))

export function conditioned(conditions, effect) {
    const list = filtered(conditions || [])
    if (!list.length) return effect
    let condition = ''
    const cn = chinese()
    for (const [i, clause] of list.entries()) {
        // Keep alternatives and successive events separate. Only neighboring
        // predicates with the same ending can share the final “时”.
        if (cn && clause.endsWith('时') && condition.endsWith('时') && !condition.split('，').at(-1).includes('且')
            && list[i - 1].length > 4 && clause.length > 4 && !clause.startsWith('其中')
            && !/[()（）]|或/.test(clause + list[i - 1])) {
            condition = condition.slice(0, -1) + '且' + clause
        } else if (!cn && i && clause.startsWith('When ') && list[i - 1].startsWith('When ')
            && !/\bor\b|[()]/i.test(clause + ' ' + list[i - 1])) {
            condition += t('alsoWhen') + clause.slice(5)
        } else {
            condition += (i ? t('comma') : '') + (i && !cn ? lower(clause) : clause)
        }
    }
    return effect ? t('when', { condition, effect: lower(effect) }) : condition
}

export function threshold(name, op, value) {
    const key = { '≥': 'ge', '>': 'gt', '≤': 'le', '<': 'lt', '=': 'eq', '≠': 'ne' }[op]
    const line = key ? t('threshold.' + key, { name: lower(name), value }) : ''
    return chinese() ? line.replace(/([^\d])\s+时$/, '$1时').replace(/([米秒层])\s+或/, '$1或') : line
}

const termNames = {
    VulnerableAction: 'vulnerable', EnhancedAction: 'enhance',
    SlowAction: 'slow', SpeedupAction: 'speedup', ShelterAction: 'shelter', WeakAction: 'weak', SealAction: 'seal'
}
const elements = { Fire: 'fire', Crystal: 'cryst', Cryst: 'cryst', Natural: 'natural', Pulse: 'pulse', Physical: 'physical', Spell: 'spell' }
const reactions = { Fire: 'burning', Pulse: 'conduct', Cryst: 'frozen', Crystal: 'frozen', Natural: 'corrupt' }
const slot = value => t('slotName.' + value, null, '')
const element = value => t('element.' + (value === 'Crystal' ? 'Cryst' : value), null, '')
const lookup = key => {
    const ref = key && window.hyperlinkConfig?.['ba.' + key]?.name
    return ref ? gamePlainText(window.AKEV3.text(ref, '')) : ''
}

export function mechanicName(type, raw) {
    if (type === 'SpellInfliction' || type === 'SpellInflictionOnChar' || type === 'OnSpellInflictionStart') {
        const name = element(type === 'OnSpellInflictionStart' ? raw.type : raw.inflictionType)
        return name && t('inflict', { element: name })
    }
    if (type === 'TriggerSpellBurstEventAction') {
        const name = element(raw.spellBurstType)
        return name && t('burst', { element: name })
    }
    if (type === 'ForceSpellStatusAction' || type === 'OnSpellAbnormalStartFinish') {
        const reaction = reactions[raw.spellStatusType ?? raw.abnormalType]
        return reaction ? t('effects.' + reaction) : ''
    }
    if (['CrushAction', 'FractureAction', 'AirborneAction', 'KnockDownAction'].includes(type)) {
        return combat('overview.status.' + type.replace(/Action$/, ''), null, '')
    }
    if (type === 'SetHpFloor') return t('hpFloor')
    if (type === 'RecoverDashEnergy') return t('dashRecovery')
    if (type === 'PausePoiseRecover') return t('pausePoise')
    if (type === 'RecoverFromPoiseBreak') return t('restorePoise')
    if (type === 'BlockRecoverDashEnergy') return t('blockDash')
    if (type === 'SetAbilityEntityDuration') return t('entityLifetime')
    if (type === 'ForceTargetInFightAction') return t('engage')
    if (type === 'CreateGlobalBuffAction') return t('globalStatus')
    if (type === 'ChangeSkillAction') return t('replace', { skill: slot(raw.skillSlot) || t('slot') })
    if (type === 'SetSkillCdAtOnce') return t('changeCooldown', { skill: slot(raw.useSkillType && raw.skillTypeMask) || t('slot') })
    if (type === 'TriggerComboSkillAction') return t('startCombo')
    if (type === 'SetSuperArmorAction') return t('noBreak')
    if (type === 'ObtainUspInNormalSkill') return t('normalEnergy')
    if (type === 'RefrainObtainUsp') return t('recoveryLock')
    if (type === 'PauseBuffTime') return t('pause')
    if (type === 'FinishCurBuff') return t('endBuff')
    if (type === 'PullAction') return t('effects.pull')
    if (type === 'BlowOffAction' || type === 'BlowOffCharacterAction' || type === 'PushBackAction') return t('effects.knockback')
    const key = termNames[type]
    if (!key) return ''
    if (type !== 'VulnerableAction' && type !== 'EnhancedAction') return t('effects.' + key)
    const sub = raw.subType
    const prefix = elements[sub]
    const term = prefix ? prefix + (key === 'vulnerable' ? 'vul' : 'enhance') : sub === 'All' ? key : ''
    return lookup(term) || (prefix || sub === 'All' ? t('effects.' + key, { element: element(sub) }).trim() : '')
}

export function mechanicEffect(type, raw, board, target = '', names) {
    const name = mechanicName(type, raw)
    if (!name) return null
    const read = field => {
        if (field == null || field.useCustomValue) return null
        const n = board.value(field)
        return Number.isFinite(n) ? n : null
    }
    let text = name
    let amount = null
    let duration = null
    let skillId = ''
    let polarity = ''
    if (type === 'SetHpFloor') {
        amount = read(raw.useRatio ? raw.floorRatio : raw.floorValue)
        if (amount > 0) text = t(raw.useRatio ? 'hpFloorRate' : 'hpFloorValue', { n: raw.useRatio ? pct(amount) : num(amount) })
    } else if (type === 'RecoverDashEnergy') {
        amount = read(raw.energyNum)
        if (amount > 0) text = t('dashEnergy', { n: num(amount) })
    } else if (type === 'SetAbilityEntityDuration') {
        const seconds = read(raw.value)
        if (raw.operation === 'Assign' && seconds > 0) text = t('entityUntil', { n: num(seconds) })
    } else if (type === 'SetSkillCdAtOnce') {
        skillId = !raw.useSkillType && raw.skillId || ''
        const move = (raw.useSkillType ? slot(raw.skillTypeMask) : names?.skills?.get(skillId)) || t('slot')
        const skill = target && raw.target?.targetSource === 'Context' ? t('targetSkill', { target, move }) : move
        amount = read(raw.value)
        const describe = value => {
            if (value === 0 && raw.functionType === 'Set') return t('reset', { skill })
            if (value === 0 && raw.functionType === 'Reduce') return t('unchangedCooldown', { skill })
            if (!(value > 0) || !['Reduce', 'Set'].includes(raw.functionType)) return t('changeCooldown', { skill })
            const n = raw.isPercentage ? pct(value) : t('seconds', { n: num(value) })
            return t(raw.functionType === 'Reduce' ? 'reduce' : 'set', { skill, n })
        }
        const param = raw.value?.useBlackboardKey && board.parameter?.(raw.value.blackboardKey)
        const changes = param && !param.talent && param.value === amount ? param.variants || [] : []
        const ranks = changes.map(v => t('resourceRank', { level: v.level, effect: lower(describe(v.value)) }))
        text = phraseList([describe(amount), ...ranks])
        if (amount === 0 && raw.functionType === 'Reduce' && !ranks.length) {
            return { name, text, amount, duration, polarity, skillId, inactive: true }
        }
    } else if (type === 'ChangeSkillAction') {
        skillId = typeof raw.targetSkillId === 'string' ? raw.targetSkillId : ''
        const next = names?.skills?.get(skillId)
        const skill = slot(raw.skillSlot) || t('slot')
        if (next && next !== skill) text = t('replaceWith', { skill, next })
        if (raw.lifeTimeType === 'Limited') duration = read(raw.duration)
    } else if (type === 'SetSuperArmorAction') {
        amount = read(raw.superArmorValue)
        if (amount !== null) text = t(target ? 'armor' : 'mainArmor', { target: lower(target), n: num(amount) })
    } else if (termNames[type] || ['SpellInfliction', 'SpellInflictionOnChar', 'ForceSpellStatusAction',
        'CrushAction', 'FractureAction', 'AirborneAction', 'KnockDownAction'].includes(type)) {
        const force = type === 'ForceSpellStatusAction' || type === 'AirborneAction' && raw.forceAirborne
        const positive = ['EnhancedAction', 'ShelterAction', 'SpeedupAction'].includes(type)
        polarity = positive ? 'positive' : 'negative'
        amount = termNames[type] ? read(raw.rate) : null
        const extra = !!raw.enhancingList?.length
        const title = amount !== null && !extra ? t('rate', { n: pct(amount), name }) : name
        const verb = force ? (target ? 'forceTo' : 'force') : positive ? (target ? 'grant' : 'obtains') : target ? 'to' : 'applies'
        text = t(verb, { target: lower(target), name: title })
        if (extra && amount !== null) text = t('baseRate', { effect: text, n: pct(amount) })
        // An action-bound child is not entitled to the serialized lifetime
        // once its parent action ends (sometimes a very large placeholder).
        if (termNames[type] && !raw.autoFinishByAction) duration = read(raw.duration)
    }
    const bound = board.isBuff && raw.asChildBuff && (board.actionBound || !(board.parentDuration > 0)
        || board.parentDuration < duration)
    if (duration > 0) text = bound ? t('childEnd', { effect: text }) : t('duration', { effect: text, n: num(duration) })
    if (termNames[type] && !raw.enhancingList?.length) {
        // Follow only real parameter transfers. A talent used for the
        // displayed example may replace an operand before a potential does.
        const changes = (field, base, key, format) => {
            if (!Number.isFinite(base) || !field?.useBlackboardKey) return []
            const param = board.parameter?.(field.blackboardKey)
            if (!param || param.talent || param.value !== base) return []
            return (param.variants || []).filter(v => Number.isFinite(v.value) && v.value >= 0 && v.value !== base)
                .map(v => t(key, { n: v.level, value: format(v.value), name }))
        }
        text = phraseList([text, ...changes(raw.rate, amount, 'rankRate', pct),
            ...(bound ? [] : changes(raw.duration, duration, 'rankDuration', num))])
    }
    return { name, text, amount, duration, polarity, skillId }
}

export function resourceEffect(row, resource) {
    if (row.method === 'breaking') {
        return row.factor == null || row.factor === 1 ? t('breakGain') : t('breakGainRate', { n: pct(row.factor) })
    }
    const { amount, coefficient, percent } = row
    const total = Number.isFinite(amount) && Number.isFinite(coefficient) ? amount * coefficient : row.value
    const refund = row.method === 'Return'
    const name = resource || t('resource')
    let effect = t(refund ? 'refundUnknown' : 'recover', { resource: name })
    if (Number.isFinite(total)) {
        const n = percent ? pct(Math.abs(total)) : num(Math.abs(total))
        const verb = total < 0 ? 'consume' : refund ? 'refund' : 'gain'
        effect = total === 0 ? t('zeroGain', { resource: name })
            : t(verb + (percent ? 'Ratio' : ''), { n, resource: name })
        if (Number.isFinite(amount) && Number.isFinite(coefficient) && coefficient !== 1 && coefficient !== 0) {
            effect = t('factor', { effect, a: percent ? pct(amount) : num(amount), b: num(coefficient) })
        }
    }
    const target = row.target && row.target !== combat('targets.self')
    const lines = [target && total !== 0
        ? t(total < 0 ? 'lossForTarget' : 'forTarget', { target: lower(row.target), effect: lower(effect) }) : effect]
    for (const { level, value } of row.variants || []) {
        const updated = resourceEffect({ method: row.method, percent, value }, resource)
        lines.push(t('resourceRank', { level, effect: lower(updated) }))
    }
    return phraseList(lines)
}

export function healEffect({ formula, value, target, talentFormula }) {
    const args = { target: lower(target), n: Number.isFinite(value) ? num(value) : '' }
    const text = t((target ? 'healTo' : 'heal') + (args.n ? 'Amount' : ''), args)
    if (talentFormula) return t('rankHeal', { text, formula: talentFormula })
    return formula ? t('healFormula', { text, formula }) : text
}

export function damageEffect(row, labels) {
    const target = lower(row.target)
    const types = row.damageTypes.map(labels.damage).filter(Boolean)
    const precise = row.ratios.map(item => item.value).filter(Number.isFinite)
    const initial = row.ratios.filter(item => item.value == null && Number.isFinite(item.initial))
    const parts = []
    if (row.hpCount) {
        const damage = types.length === 1 ? types[0] : types.join(' / ')
        const definite = types.length === 1 && precise.length === 1 && row.hpCount === 1
        const value = definite ? t('ratio', { n: pct(precise[0]) })
            : Number.isFinite(row.fixed) ? t('points', { n: num(row.fixed) }) : ''
        const line = t(target ? 'damageTo' : 'damage', { damage: damage || t('genericDamage'), value, target })
        parts.push(row.times?.length > 1 ? t('perHit', { effect: lower(line), count: row.times.length }) : line)
        if (!definite && precise.length) parts.push(t('ratios', { n: precise.map(pct).join(' / ') }))
    }
    const poise = row.poise.filter(n => n !== 0)
    if (poise.length) {
        const n = poise.map(num).join(' / ')
        if (parts.length) parts[0] = t('plusPoise', { text: parts[0], n })
        else parts.push(t(target ? 'poiseTo' : 'poise', { n, target }))
    }
    if (row.basis) parts.push(t('seeScale', { input: row.basis }))
    else if (initial.length) parts.push(t('base', { n: initial.map(item => pct(item.initial)).join(' / ') }))
    else if (row.unresolved) parts.push(t('varies'))
    else if (!parts.length) parts.push(t('noPoise'))
    if (row.instant?.length) parts.push(...row.instant)
    return phraseList(parts)
}

// A launch, a hit and the effect of a status are successive events. Do
// not turn that sequence into simultaneous ANDs. Alternative paths remain
// separate. Only common prerequisites may be brought into the headline.
export function triggerRoutes(routes, words) {
    const all = [...routes.values()]
    const sets = all.map(path => new Set(path.flat()))
    const common = [...(sets[0] || [])].filter(clause => sets.every(set => set.has(clause)))
    const weight = str => words.names?.priorities?.get(str) || 0
    // A lifetime or a start notification is part of the route. It does
    // not add a second prerequisite to "at full HP" or "at three stacks".
    const ordered = common.filter(c => weight(c) >= 2).sort((a, b) => weight(b) - weight(a))
    const short = common.length <= 2 && all.length === 1
    const generic = short && common.length > 1 && common.some(c => c === words.other || !weight(c))
    const important = short && !generic ? common : ordered.length ? ordered.slice(0, 2)
        : short ? common.slice(0, 1) : []
    const major = important.filter(c => weight(c) === 3)
    const lead = conditioned(major.length ? major : important, '')
    const lines = all.map(path => path.map(group => conditioned(group, '')).filter(Boolean).join(' → '))
    const conditions = filtered(lines).filter(line => line !== lead && line !== '')
    return { lead, conditions, cases: all.length }
}
