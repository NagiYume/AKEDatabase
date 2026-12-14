import { formatNumber } from './combact-buffs.js'
import { guideRange } from './combact-range.js'
import { scalingGuide } from './combact-scaling.js'
import { combatValues } from './combat-values.js'
import { labels } from './combat-effects.js'
import { gamePlainText } from './game-text.js'

const t = (key, params) => window.akeI18n.t('modules.combact.guideText.' + key, params)
const list = value => Array.isArray(value) ? value : []
const unique = values => [...new Set(values.filter(Boolean))]
const num = n => formatNumber(Number(Number(n).toFixed(3)))
const percent = n => num(n * 100) + '%'
const seconds = frame => formatNumber(Number((frame / 30).toFixed(2)))
const stamp = frame => t('stamp', { s: seconds(frame), f: frame })
const direct = path => /^actionGroupData\.timelineActions\[\d+\]\._sequenceActionData\.actionData\[\d+\]$/.test(path)
const type = raw => window.AKEV3SkillData.formatActionType(raw?.$type)
const sum = values => values.reduce((a, b) => a + b, 0)

function series(numbers) {
    const groups = []
    for (const value of numbers) {
        if (groups.at(-1)?.value === value) groups.at(-1).count++
        else groups.push({ value, count: 1 })
    }
    return groups.map(({ value, count }) => percent(value) + (count > 1 ? ' × ' + count : '')).join(' + ')
}

// One top-level damage action, or one immediate damage action per explicit
// launch. A callback file can be reused, so identity is the launch site.
// Exclude conditional paths even when display rows merged their conditions.
function hitSequence(item, words) {
    const rows = item.effects.filter(row => row.kind === 'damage' && row.hpCount).sort((a, b) => a.frame - b.frame)
    if (!rows.length || item.warnings.some(w => !w.code.startsWith('SPATIAL_') && w.code !== 'UNKNOWN_ACTION')) return null
    if (item.effects.some(row => row.kind === 'unknown' && (row.raw.damageUnits || /Damage/.test(row.actionType)))) return null
    if (item.analysis.events.some(event => event.enabled && !event.presentation && event.type === 'JumpToAction')) return null
    const frames = new Set()
    for (const row of rows) {
        if (!Number.isFinite(row.frame) || frames.has(row.frame) || row.conditions.length || row.checkBuffIds.length
            || row.branches.length || row.hpCount !== 1 || row.ratios.length !== 1 || row.damageTypes.length !== 1
            || !Number.isFinite(row.ratios[0].value) || !direct(row.path) || !direct(row.originPath)) return null
        const hp = row.raw.damageUnits.find(unit => unit.damageAttributeType === 'Hp')
        if (!hp?.simpleCalculation || hp.damageProcessors?.length || hp.reduceDamageForGuard) return null
        const source = item.analysis.events[row.originEventIndex]
        if (row.chain.length && (row.chain.length !== 1 || row.via !== 'projectileHit' || row.localFrame !== 0
            || !row.path.endsWith('.actionData[0]')
            || source?.type !== 'LaunchProjectile' || source.raw.alsoLaunchToHittableTarget)) return null
        const sequence = item.raw.actionGroupData?.timelineActions?.[source?.groupIndex]?._sequenceActionData
        if (!sequence || !sequence.actionData.includes(source.raw) || sequence.actionData.slice(0, sequence.actionData.indexOf(source.raw))
            .some(a => a?.isEnable !== false && /^(Check|IfElse|Random|Loop|ForEach)/.test(type(a)))) return null
        frames.add(row.frame)
    }
    if (unique(rows.map(row => row.damageTypes[0])).length !== 1 || unique(rows.map(row => row.target)).length > 1) return null
    const values = rows.map(row => row.ratios[0].value)
    const variants = rows.length === 1 ? rows[0].ratios[0].variants : []
    return {
        variants,
        count: values.length, total: sum(values), formula: series(values),
        damage: words.damage(rows[0].damageTypes[0]) || rows[0].damageTypes[0],
        frames: rows.map(row => row.frame), values,
        projectile: rows.every(row => row.via === 'projectileHit')
    }
}

function comboTotal(items, source) {
    const normal = items.filter(item => item.normal)
    if (normal.length < 2 || normal.some(item => !item.hit) || source.some(item => !item.analysis)) return null
    if (unique(normal.map(item => item.hit.damage)).length !== 1) return null
    for (const [i, item] of normal.entries()) {
        const next = unique(item.attackTargets)
        if (i < normal.length - 1 ? next.length !== 1 || next[0] !== normal[i + 1].id
            : next.some(id => id !== normal[0].id)) return null
    }
    return {
        count: sum(normal.map(item => item.hit.count)), total: sum(normal.map(item => item.hit.total)),
        damage: normal[0].hit.damage, segments: normal.length
    }
}

function reading(items, combo) {
    if (combo) {
        const normal = items.filter(item => item.normal)
        const sequence = normal.map(item => item.hit.count).join(' / ')
        return t(normal.every(item => item.hit.projectile) ? 'shots' : 'chainHits', { sequence, n: combo.count })
    }
    const hit = items.length === 1 && items[0].hit
    if (!hit || hit.projectile) return ''
    const { values, frames, damage } = hit
    if (hit.count === 1) return t('once', { time: seconds(frames[0]), damage, value: percent(hit.total) })
    const first = values[0]
    if (values.slice(0, -1).every(value => value === first) && values.at(-1) !== first) {
        return t('finish', { n: hit.count - 1, value: percent(first), time: seconds(frames.at(-1)), final: percent(values.at(-1)) })
    }
    return t('repeat', { a: seconds(frames[0]), b: seconds(frames.at(-1)), n: hit.count, damage })
}

function protection(item, rawBuffs, board) {
    const lines = []
    function add(raw, event, buff) {
        if (!['Source', 'Owner'].includes(raw.targetSettings?.targetSource) || (buff && raw.targetSettings.targetSource !== 'Owner')) return
        const value = field => field?.useCustomValue ? null : buff ? field?.useBlackboardKey ? null : field?.value : board.value(field, event)
        const armor = value(raw.superArmorValue)
        const impact = value(raw.impactResistance)
        if (!Number.isFinite(armor)) return
        const { startFrame: start, endFrame: end } = event
        lines.push([t(buff ? 'buffArmor' : 'armor', { n: num(armor) }),
            t('window', { start, end, a: seconds(start), b: seconds(end) }),
            Number.isFinite(impact) ? t('impact', { n: num(impact) }) : ''].filter(Boolean).join(' · '))
    }
    for (const event of item.analysis.events) {
        if (!plainEvent(item, event) || !Number.isFinite(event.endFrame) || event.endFrame < event.startFrame) continue
        const raw = event.raw
        if (event.type === 'SetSuperArmorAction') add(raw, event, false)
        if (event.type !== 'CreateBuffAction' || !raw.autoFinishByAction || raw.targetSettings?.targetSource !== 'Owner') continue
        for (const application of item.effects.filter(r => !r.chain.length && r.eventIndex === event.index && !r.conditions.length)) {
            const buff = rawBuffs.get(application.buffId)
            for (const trigger of list(buff?.buffEventAction)) {
                if (trigger.buffEvent !== 'DuringBuffEnable' || trigger.isEnable === false) continue
                for (const sequence of list(trigger.actions)) {
                    if (sequence.onlyExecuteWhenSourceIsMainChar || sequence.onlyExecuteWhenSourceIsGuard) continue
                    for (const action of list(sequence.actionData)) {
                        if (action.isEnable !== false && type(action) === 'SetSuperArmorAction') add(action, event, true)
                    }
                }
            }
        }
    }
    return unique(lines)
}

function plainEvent(item, event) {
    if (!event.enabled || event.presentation || !direct(event.path) || !Number.isFinite(event.startFrame)) return false
    const sequence = item.raw.actionGroupData?.timelineActions?.[event.groupIndex]?._sequenceActionData
    return sequence && !sequence.onlyExecuteWhenSourceIsMainChar && !sequence.onlyExecuteWhenSourceIsGuard
}

function timeline(item, action, board, words, hit) {
    const moments = new Map()
    function note(frame, text, launch = false, order = 0) {
        const key = [frame, launch].join('/')
        if (!moments.has(key)) moments.set(key, { frame, launch, lines: new Map() })
        const { lines } = moments.get(key)
        if (!lines.has(text)) lines.set(text, order)
    }
    for (const event of item.analysis.events) {
        if (!plainEvent(item, event)) continue
        const raw = event.raw
        const pieces = []
        if (event.type === 'AirborneAction') {
            pieces.push(t(raw.forceAirborne ? 'forced' : 'airborne'))
            const duration = board.value(raw.floatingDuration, event)
            const height = board.value(raw.floatingHeight, event)
            if (duration > 0) pieces.push(t('floatTime', { n: num(duration) }))
            if (height > 0) pieces.push(t('height', { n: num(height) }))
        } else if (event.type === 'InterruptAction') pieces.push(t('interrupt'))
        else if (event.type === 'SpawnAbilityEntity') {
            const duration = raw.overrideDuration && board.value(raw.duration, event)
            pieces.push(duration > 0 ? t('lasts', { n: num(duration) }) : t('spawn'))
        } else continue
        if (raw.immobilizedTime > 0) pieces.push(t('lock', { n: num(raw.immobilizedTime) }))
        note(event.startFrame, pieces.join(' · '), false, event.index)
    }
    const breaking = []
    for (const row of item.effects) {
        if (row.kind !== 'damage' || row.hpCount !== 1 || row.chain.length || !direct(row.path) || row.conditions.length) continue
        const hp = row.raw.damageUnits.find(unit => unit.damageAttributeType === 'Hp')
        if (hp && !hp.simpleCalculation && type(hp.atkCalculation) === 'BreakingAttackCalculation') {
            const event = item.analysis.events[row.eventIndex]
            const share = board.value(hp.atkCalculation.multiplier, event)
            const base = board.value(hp.atkCalculation.atkScale, event)
            if (Number.isFinite(share) && Number.isFinite(base)) breaking.push({ frame: row.frame, share, base })
        }
    }
    const split = breaking.length && breaking.every(b => b.base === breaking[0].base)
        && Math.abs(sum(breaking.map(b => b.share)) - 1) < 0.00001
        && breaking.length === item.effects.filter(row => row.hpCount).length
        && item.raw.skillSpecification === 'CharacterPowerAttack'
    const healing = new Map()
    for (const step of action.steps) {
        if (!['damage', 'heal', 'status', 'resource'].includes(step.kind) || !Number.isFinite(step.frame)) continue
        const launch = step.chain.length === 1 && step.chain[0].relation === 'projectileHit' && step.local === 0
        if (step.chain.length && !launch || step.kind === 'damage' && split && step.hpCount) continue
        if (step.actionType === 'AirborneAction' && !step.conditions.length && !step.chain.length && direct(step.path)) continue
        if (step.kind === 'resource' && step.amount === 0) continue
        if (step.kind === 'heal' && step.conditions.length && step.target && !launch) {
            const key = JSON.stringify([step.frame, step.title])
            if (!healing.has(key)) healing.set(key, [])
            healing.get(key).push(step)
            continue
        }
        const title = [step.target, step.title, ...step.variants].filter(Boolean).join(' · ')
        const label = step.conditions.length ? t('when', { condition: step.conditions.join(' · '), effect: title }) : title
        note(step.frame, label, launch, step.order)
    }
    for (const entries of healing.values()) {
        const first = entries[0]
        const shared = first.conditions.filter(c => entries.every(step => step.conditions.includes(c)))
        note(first.frame, [...shared, first.title].join(' · '), false, first.order)
        for (const step of entries) {
            const extra = step.conditions.filter(c => !shared.includes(c))
            note(step.frame, extra.length ? t('when', { condition: extra.join(' · '), effect: step.target })
                : step.target, false, step.order)
        }
    }
    const totals = []
    if (split) {
        breaking.sort((a, b) => a.frame - b.frame)
        totals.push(t('split', { shares: series(breaking.map(b => b.share)), values: series(breaking.map(b => b.share * b.base)) }))
    }
    if (hit) {
        const gains = item.effects.filter(row => row.kind === 'resource' && row.amount > 0)
        if (gains.length > 1 && gains.length === hit.count && new Set(gains.map(r => r.frame)).size === hit.count
            && gains.every(row => row.costType === 'Atb' && row.method === 'Gain' && !row.percent
                && row.via === 'projectileHit' && row.chain.length === 1 && row.localFrame === 0
                && Number.isFinite(row.coefficient) && row.conditions.includes(words.main)
                && row.conditions.every(c => c === words.main || c === words.rule('hasTarget')))) {
            totals.push(t('gain', { n: formatNumber(Number(sum(gains.map(r => r.amount * r.coefficient)).toFixed(2))) }))
        }
        const poise = item.effects.filter(row => row.poiseCount)
        if (poise.length > 1 && poise.every(row => row.poiseCount === 1 && row.poise.length === 1
            && direct(row.path) && direct(row.originPath) && (row.chain.length === 0 || row.chain.length === 1 && row.via === 'projectileHit')
            && row.conditions.every(c => c === words.main) && row.conditions.join() === poise[0].conditions.join())) {
            totals.push([...poise[0].conditions, t('poise', { n: num(sum(poise.map(r => r.poise[0]))) })].join(' · '))
        }
    }
    // Combine repeated effects only for reading. Never turn repeated text
    // into a hit count, and keep launch and direct frames separate.
    const groups = []
    for (const moment of [...moments.values()].sort((a, b) => a.frame - b.frame)) {
        const lines = [...moment.lines].sort((a, b) => a[1] - b[1]).map(([text]) => text)
        const prev = groups.at(-1)
        if (prev && prev.launch === moment.launch && JSON.stringify(lines) === JSON.stringify(prev.lines)) prev.frames.push(moment.frame)
        else groups.push({ launch: moment.launch, frames: [moment.frame], lines })
    }
    for (const group of groups) {
        const time = group.frames.map(stamp).join(' / ')
        group.time = group.launch ? t('launch', { time }) : time
    }
    return { groups, totals }
}

function changesFor(upgrades, items, source) {
    const current = new Map()
    for (const action of source) {
        const patch = action.patch
        if (patch) current.set(action.id, { 1: patch.costValue, 2: patch.coolDown, costType: patch.costType })
    }
    return upgrades.map(entry => {
        const changes = []
        if (entry.potential) {
            for (const mod of entry.modifiers) {
                const state = current.get(mod.skillId)
                const key = mod.paramType
                const value = mod.paramValue
                if (![1, 2].includes(key) || !Number.isFinite(state?.[key]) || !Number.isFinite(value)) continue
                const next = { 1: state[key] + value, 2: state[key] * value, 3: value }[mod.modifyType]
                state[key] = next
                if (Number.isFinite(next) && next >= 0) {
                    const label = key === 2 ? 'cooldown' : ({ 0: 'energy', 1: 'atb' })[state.costType] || 'cost'
                    const name = items.length > 1 ? items.find(i => i.id === mod.skillId)?.name : ''
                    changes.push([name, t(label, { n: num(next) })].filter(Boolean).join(' · '))
                }
            }
            for (const item of items) {
                const variant = item.hit?.variants.find(v => v.level === entry.potential)
                if (variant) changes.push([items.length > 1 && item.name, item.hit.damage, percent(variant.value)].filter(Boolean).join(' · '))
            }
        }
        return { ...entry, changes }
    })
}

export function buildGuide({ result, actions, rawBuffs, options, upgrades }) {
    const { row, tables, group, level } = options
    const words = labels(result.names)
    const members = new Set(actions.flatMap(action => action.members))
    const items = result.actions.map((item, index) => {
        const action = actions[index]
        const panel = action.values.map(v => [gamePlainText(v.name), gamePlainText(v.value)].filter(Boolean).join(' '))
        const single = actions.length === 1
        const name = single ? group.title : action.name
        const base = { id: item.id, name, panel }
        if (!item.analysis) return { ...base, failed: true }
        const board = combatValues(item.analysis, null, item.raw)
        const hit = hitSequence(item, words)
        const range = guideRange(item, tables.CharacterTable?.[row.id])
        const armor = protection(item, rawBuffs, board)
        const { groups, totals } = timeline(item, action, board, words, hit)
        const patch = item.patch
        const costs = []
        if (patch?.costValue > 0) costs.push(t(({ 0: 'energy', 1: 'atb' })[patch.costType] || 'cost', { n: num(patch.costValue) }))
        if (patch?.coolDown > 0 || single && patch?.coolDown === 0) costs.push(t('cooldown', { n: num(patch.coolDown) }))
        const normal = group.skillGroupType === 0 && item.raw.skillSpecification === 'CharacterNormalAttack'
        const attackTargets = item.windows.filter(w => w.relation === 'comboCache' && w.command === 'Attack').map(w => w.id)
        const states = new Map()
        for (const step of action.steps) {
            if (step.kind !== 'buff' || !step.status) continue
            if (!states.has(step.status)) states.set(step.status, new Set())
            states.get(step.status).add([...step.chain.map(call => call.label), ...step.conditions, step.target].filter(Boolean).join(' · '))
        }
        return {
            ...base, normal, hit, groups, totals, range, armor, costs, attackTargets,
            hasDamage: item.effects.some(row => row.hpCount),
            states: [...states].map(([entry, contexts]) => ({ entry, context: [...contexts].filter(Boolean).join(' / ') }))
        }
    })
    const combo = comboTotal(items, result.actions)
    const linked = upgrades.filter(entry => entry.skills.some(id => members.has(id)))
        .sort((a, b) => (a.potential || 0) - (b.potential || 0))
    return {
        items, combo, reading: reading(items, combo), headline: combo || (items.length === 1 && items[0].hit),
        upgrades: changesFor(linked, items, result.actions),
        scaling: scalingGuide({ rawBuffs, actions: result.actions, tables, row, level, group })
    }
}
