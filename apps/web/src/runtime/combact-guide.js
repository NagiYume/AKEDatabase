import { formatNumber } from './combact-buffs.js'
import { guideRange } from './combact-range.js'
import { basicPanel } from './combat-panel.js'
import { choiceGuides, scalingGuide } from './combact-scaling.js'
import { combatValues } from './combat-values.js'
import { bindings, conditionsFor, labels } from './combat-effects.js'
import { conditioned, damageEffect, phraseList, triggerRoutes } from './combat-prose.js'
import { tagNames } from './buff-title.js'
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

function hitVariants(ratios) {
    const levels = unique(ratios.flatMap(r => r.variants.map(v => v.level))).sort((a, b) => a - b)
    return levels.map(level => {
        const hits = ratios.map(r => r.variants.findLast(v => v.level <= level)?.value ?? r.value)
        return { level, value: sum(hits), formula: series(hits) }
    })
}

// A single per-target iteration or a channel explicitly limited to one
// hit per target is eligible only under the same conditions as a direct hit.
function oncePerTarget(item, row, words) {
    if (row.chain.length || row.conditions.length !== 1 || !row.target) return false
    const event = item.analysis.events[row.eventIndex]
    const parent = item.analysis.events[event?.parentEventIndex]
    if (!parent || !direct(parent.path)) return false
    const allowed = parent.type === 'ForEachAction' && row.conditions[0] === words.relation('eachTarget')
        || parent.type === 'ChannelingAction' && parent.raw.maxCountPerTarget === 1 && row.conditions[0] === words.rule('onceEach')
    const group = parent.raw.action || parent.raw.actionOnTick
    return allowed && group?.actionData?.find(a => a?.isEnable !== false) === event.raw
}

// One top-level damage action, or one immediate damage action per explicit
// launch. A callback file can be reused, so identity is the launch site.
// Exclude conditional paths even when display rows merged their conditions.
function hitSequence(item, words) {
    const rows = item.effects.filter(row => row.kind === 'damage' && row.hpCount).sort((a, b) => a.frame - b.frame)
    if (!rows.length || item.warnings.some(w => !w.code.startsWith('SPATIAL_') && w.code !== 'UNKNOWN_ACTION')) return null
    if (item.effects.some(row => row.kind === 'unknown' && (row.raw.damageUnits || /Damage/.test(row.actionType)))) return null
    if (item.analysis.events.some(event => event.enabled && !event.presentation && event.type === 'JumpToAction'
        && (!Number.isFinite(event.raw.destFrame) || event.raw.destFrame <= event.startFrame
            || rows.some(row => row.frame >= event.startFrame && row.frame < event.raw.destFrame)))) return null
    const frames = new Set()
    for (const row of rows) {
        const each = oncePerTarget(item, row, words)
        if (!Number.isFinite(row.frame) || frames.has(row.frame) || row.checkBuffIds.length
            || row.branches.length || row.hpCount !== 1 || row.ratios.length !== 1 || row.damageTypes.length !== 1
            || !Number.isFinite(row.ratios[0].value) || row.ratios[0].value <= 0 || !each && (row.conditions.length || !direct(row.path) || !direct(row.originPath))) return null
        const hp = row.raw.damageUnits.find(unit => unit.damageAttributeType === 'Hp')
        if (!hp || !hp.simpleCalculation && type(hp.atkCalculation) !== 'AtkScaleCalculation'
            || hp.damageProcessors?.length || hp.reduceDamageForGuard) return null
        const origin = item.analysis.events[row.originEventIndex]
        const source = each ? item.analysis.events[origin.parentEventIndex] : origin
        if (row.chain.length && (row.chain.length !== 1 || row.via !== 'projectileHit' || row.localFrame !== 0
            || !row.path.endsWith('.actionData[0]')
            || source?.type !== 'LaunchProjectile' || source.raw.alsoLaunchToHittableTarget)) return null
        const sequence = item.raw.actionGroupData?.timelineActions?.[source?.groupIndex]?._sequenceActionData
        if (!sequence || !sequence.actionData.includes(source.raw) || sequence.actionData.slice(0, sequence.actionData.indexOf(source.raw))
            .some(a => a?.isEnable !== false && (/^(Check|Probablity|Random|Loop|OrCondition|Compare)/.test(type(a))
                || type(a) === 'IfElseAction' && !a.alwaysNext))) return null
        frames.add(row.frame)
    }
    if (unique(rows.map(row => row.damageTypes[0])).length !== 1 || unique(rows.map(row => row.target)).length > 1) return null
    const values = rows.map(row => row.ratios[0].value)
    const variants = hitVariants(rows.map(r => r.ratios[0]))
    return {
        variants,
        count: values.length, total: sum(values), formula: series(values),
        damage: words.damage(rows[0].damageTypes[0]) || rows[0].damageTypes[0],
        frames: rows.map(row => row.frame), values,
        projectile: rows.every(row => row.via === 'projectileHit')
    }
}

// The last hit of an unbranched Attack chain can resolve a group-wide
// placeholder reused by earlier moves. It must be an actual main-only
// stagger calculation at this level, not a spare key in the last patch.
function finalStrike(actions, group, words) {
    if (group.skillGroupType !== 0 || actions.some(a => !a.analysis)) return
    const normal = actions.filter(a => a.raw.skillSpecification === 'CharacterNormalAttack')
    if (normal.length < 2) return
    for (const [index, action] of normal.entries()) {
        const next = unique(action.windows.filter(w => w.relation === 'comboCache' && w.command === 'Attack').map(w => w.id))
        if (next.length !== 1 || next[0] !== normal[(index + 1) % normal.length].id) return
    }
    const end = normal.at(-1)
    const poise = end.effects.filter(e => e.poiseCount)
    if (poise.length !== 1) return
    const [row] = poise
    if (row.chain.length || !direct(row.path) || row.branches.length || row.poiseCount !== 1
        || row.conditions.length !== 1 || row.conditions[0] !== words.main || !Number.isFinite(row.poise[0])) return
    const unit = row.raw.damageUnits.find(u => u.damageAttributeType === 'Poise')
    const calc = unit?.poiseCalculation
    if (!unit?.onlyEnableForMainChar || !calc?.value?.useBlackboardKey || calc.applyScale) return
    const key = calc.value.blackboardKey
    const fields = list(end.patch?.blackboard).filter(field => field.key === key)
    if (!key || fields.length !== 1 || fields[0].valueStr || (fields[0].valueDouble ?? fields[0].value) !== row.poise[0]) return
    return { key, value: row.poise[0] }
}

function attackChain(items) {
    const normal = items.filter(item => item.normal)
    if (normal.length < 2 || items.some(item => item.failed) || unique(normal.map(a => a.id)).length !== normal.length) return []
    for (const [i, item] of normal.entries()) {
        const next = unique(item.attackTargets)
        if (i < normal.length - 1 ? next.length !== 1 || next[0] !== normal[i + 1].id
            : next.some(id => id !== normal[0].id)) return []
    }
    return normal
}

function comboTotal(normal) {
    if (!normal.length || normal.some(item => !item.hit) || unique(normal.map(item => item.hit.damage)).length !== 1) return null
    return {
        count: sum(normal.map(item => item.hit.count)), total: sum(normal.map(item => item.hit.total)),
        damage: normal[0].hit.damage, segments: normal.length,
        variants: hitVariants(normal.map(item => ({ value: item.hit.total, variants: item.hit.variants })))
    }
}

function mainHit(items) {
    const core = items.filter(item => !item.auxiliary)
    return core.length === 1 && !items.some(item => item.failed || item.auxiliary && item.hasDamage) ? core[0].hit : null
}

function reading(items, combo) {
    if (combo) {
        const normal = items.filter(item => item.normal)
        const sequence = normal.map(item => item.hit.count).join(' / ')
        return t(normal.every(item => item.hit.projectile) ? 'shots' : 'chainHits', { sequence, n: combo.count })
    }
    const hit = mainHit(items)
    if (!hit || hit.projectile) return ''
    const { values, frames, damage } = hit
    if (hit.count === 1) return t('once', { time: seconds(frames[0]), damage, value: percent(hit.total) })
    const first = values[0]
    if (values.slice(0, -1).every(value => value === first) && values.at(-1) !== first) {
        return t('finish', { n: hit.count - 1, value: percent(first), time: seconds(frames.at(-1)), final: percent(values.at(-1)) })
    }
    return t('repeat', { a: seconds(frames[0]), b: seconds(frames.at(-1)), n: hit.count, damage })
}

// A normal attack often contributes both Stagger and SP. Report them
// together only if the same direct frame or the same verified launch
// carries both effects. A per-target hit cap and a single SP payment
// have different meanings, particularly against a crowd.
function controlBenefits(item, hit, words) {
    const poise = item.effects.filter(r => r.poiseCount && r.poise.some(n => n > 0))
    const gains = item.effects.filter(r => r.kind === 'resource' && r.costType === 'Atb' && r.amount > 0)
    if (!poise.length || poise.length !== gains.length) return ''
    const each = words.rule('onceEach')
    const first = [words.relation('once'), words.rule('firstTrigger')]
    const selected = words.rule('hasTarget')
    const hitOnly = words.rule('skillHit')
    const many = poise.length > 1
    if (many && (!hit?.projectile || hit.count !== poise.length)) return ''
    const launch = row => row.chain.length === 1 && row.via === 'projectileHit' && !row.chain[0].statusId && row.localFrame === 0
    const plain = row => row.frame != null && !row.checkBuffIds.length && (launch(row) || !many && !row.chain.length)
        && row.conditions.includes(words.main)
    if (!poise.every(r => plain(r) && !r.unresolved && r.poiseCount === 1 && r.poise.length === 1
        && r.conditions.every(c => c === words.main || c === hitOnly || !many && c === each))) return ''
    const self = window.akeI18n.t('modules.combat.targets.self')
    if (!gains.every(r => plain(r) && r.target === self && !r.percent && r.method === 'Gain' && !r.variants?.length
        && Number.isFinite(r.coefficient) && r.coefficient > 0
        && r.conditions.every(c => c === words.main || c === hitOnly || c === selected || !many && (first.includes(c) || c === each)))) return ''
    if (new Set(poise.map(r => r.frame)).size !== poise.length || new Set(gains.map(r => r.frame)).size !== gains.length) return ''
    for (const r of poise) {
        const gain = gains.find(g => g.frame === r.frame)
        if (!gain || launch(gain) !== launch(r) || launch(r) && gain.originEventIndex !== r.originEventIndex
            || many && !hit.frames.includes(r.frame)) return ''
    }
    const stagger = num(sum(poise.map(r => r.poise[0])))
    const sp = formatNumber(Number(sum(gains.map(r => r.amount * r.coefficient)).toFixed(2)))
    if (many) return t('allControlled', { n: poise.length, stagger, sp })
    const cap = poise[0].conditions.includes(each)
    const checks = gains[0].conditions
    const once = checks.some(c => first.includes(c))
    const scope = checks.includes(selected) ? 'selectedSP' : launch(gains[0]) || checks.includes(hitOnly) ? 'hitSP' : 'gainSP'
    const restore = t(scope, { sp })
    const limit = once ? t('singleSP') : checks.includes(each) ? t('perTargetSP') : ''
    if (!cap && scope === 'hitSP') return t('hitControlled', { stagger, sp, limit })
    return t(cap ? 'controlledEach' : 'controlled', { stagger, restore, limit })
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
            const tags = tagNames(buff?.applyTags)
            if (tags.length) lines.push(t('tagWindow', {
                start: seconds(event.startFrame), end: seconds(event.endFrame), tags: phraseList(tags)
            }))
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

function timeline(item, action, board, words, hit, covered, scaledHits, control) {
    // A jump can skip or revisit part of the animation. Its original frame
    // numbers still locate an effect, but no longer measure elapsed time.
    const jumps = item.analysis.events.filter(e => e.enabled && !e.presentation && e.type === 'JumpToAction')
    const firstJump = jumps.reduce((at, e) => Math.min(at, e.startFrame ?? 0, e.raw.destFrame ?? 0), Infinity)
    const timeAt = frame => frame >= firstJump ? t('position', { n: frame }) : stamp(frame)
    const moments = new Map()
    function note(frame, text, launch = false, order = 0, route = null) {
        const key = [frame, launch].join('/')
        if (!moments.has(key)) moments.set(key, { frame, launch, lines: new Map() })
        const { lines } = moments.get(key)
        if (!lines.has(text)) lines.set(text, { order, route })
    }
    let conditionsBoard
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
        conditionsBoard ??= bindings(item.analysis, null, item.raw)
        conditionsBoard.at(event)
        const checks = conditionsFor(event, item.raw, conditionsBoard, words)
        if (event.type === 'AirborneAction' && checks.length) continue
        note(event.startFrame, conditioned(checks, phraseList(pieces)), false, event.index)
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
    const callbacks = new Map()
    for (const step of action.steps) {
        if (!['damage', 'heal', 'status', 'resource', 'mechanic'].includes(step.kind)) continue
        if (step.kind === 'damage' && (split && step.hpCount || !step.hpCount && !step.hasPoise && !step.unresolved)) continue
        if (step.inactive || ['finish', 'extend'].includes(step.statusKind) || step.actionType === 'SetSuperArmorAction') continue
        if (step.actionType === 'AirborneAction' && !step.conditions.length && !step.chain.length && direct(step.path)) continue
        if (step.kind === 'resource' && (covered.has(step.order) || (step.amount === 0 || step.coefficient === 0) && !step.variants.length)) continue
        if (step.frame == null && !step.conditions.length) continue
        const launch = step.chain.length === 1 && step.chain[0].relation === 'projectileHit'
            && !step.chain[0].statusId && step.local === 0
        let payoff = step.title
        if (step.kind === 'damage' && step.hpCount && !step.chain.length && step.unresolved) {
            const hit = item.effects.find(e => e.hpCount && !e.chain.length && e.path === step.path)
            const basis = hit && scaledHits.get(hit.raw)
            if (basis) payoff = damageEffect({ ...hit, basis }, words)
        }
        if (step.frame != null && (!step.chain.length || launch)) {
            const factors = step.conditions.filter(c => !launch || c !== words.rule('skillHit'))
            const effect = phraseList([payoff, ...step.variants])
            const label = conditioned(factors, effect)
            // Different gates can produce the same hit at the same time.
            // Keep the conditions in full, but quote its payoff just once.
            const route = factors.length ? { factors, effect, brief: factors.length <= 2 && label.length <= 88 } : null
            note(step.frame, label, launch, step.order, route)
            continue
        }
        // The moment a status is applied is not its impact time. Preserve
        // alternate launch sites as contexts, never as an extra hit count.
        const chain = unique(step.chain.map(call => call.label))
        const local = step.local > 0 ? t('afterStart', { n: seconds(step.local) }) : ''
        const when = [...chain, local].filter(Boolean).join(' → ') || words.rule('event')
        const localChecks = step.localConditions.filter(c => c !== words.rule('skillHit') || !step.chain.some(a => a.relation === 'projectileHit'))
        const effect = phraseList([step.title, ...step.variants])
        const key = JSON.stringify([when, effect])
        if (!callbacks.has(key)) callbacks.set(key, { when, effect, requirements: new Map() })
        const requirements = [...step.inheritedConditions, ...localChecks]
        callbacks.get(key).requirements.set(JSON.stringify(requirements), [requirements])
    }
    const triggered = []
    for (const entry of callbacks.values()) {
        const info = triggerRoutes(entry.requirements, words)
        const prior = triggered.find(x => x.when === entry.when && x.lead === info.lead
            && JSON.stringify(x.conditions) === JSON.stringify(info.conditions))
        if (prior) prior.lines.push(entry.effect)
        else triggered.push({ when: entry.when, ...info, lines: [entry.effect] })
    }
    const totals = []
    if (split) {
        breaking.sort((a, b) => a.frame - b.frame)
        totals.push(t('split', { shares: series(breaking.map(b => b.share)), values: series(breaking.map(b => b.share * b.base)) }))
    }
    if (hit && !control) {
        const gains = item.effects.filter(row => row.kind === 'resource' && row.amount > 0)
        if (gains.length > 1 && gains.length === hit.count && new Set(gains.map(r => r.frame)).size === hit.count
            && gains.every(row => row.costType === 'Atb' && row.method === 'Gain' && !row.percent
                && row.via === 'projectileHit' && row.chain.length === 1 && row.localFrame === 0
                && Number.isFinite(row.coefficient) && row.conditions.includes(words.main)
                && !row.variants?.length && row.conditions.every(c => c === words.main || c === words.rule('hasTarget') || c === words.rule('skillHit')))) {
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
        const ordered = [...moment.lines].sort((a, b) => a[1].order - b[1].order)
        const lines = ordered.map(([text]) => text)
        const prev = groups.at(-1)
        if (prev && prev.launch === moment.launch && JSON.stringify(lines) === JSON.stringify(prev.lines)) prev.frames.push(moment.frame)
        else {
            const points = []
            const grouped = new Map()
            for (const [line, { route }] of ordered) {
                if (!route) { points.push({ line }); continue }
                const { effect, factors } = route
                if (!grouped.has(effect)) {
                    const item = { line: effect, brief: route.brief && line, paths: new Map() }
                    grouped.set(effect, item)
                    points.push(item)
                }
                grouped.get(effect).paths.set(JSON.stringify(factors), [factors])
            }
            const summary = points.map(({ line, paths, brief }) => {
                if (!paths) return { line }
                if (brief && paths.size === 1) return { line: brief }
                return { line, route: triggerRoutes(paths, words) }
            })
            groups.push({ launch: moment.launch, frames: [moment.frame], lines, summary })
        }
    }
    for (const group of groups) {
        const time = group.frames.map(timeAt).join(' / ')
        group.time = group.launch ? t('launch', { time }) : time
    }
    return { groups, totals, triggered }
}

// Traverse only application edges. A check, removal, or bare reference does
// not grant a benefit. A later visit can carry a different set of gates.
export function statusOutcomes(action, statuses, words) {
    const facts = new Map()
    const seen = new Map()
    function visit(entry, path, parents) {
        if (!entry || parents.length > 3 || parents.includes(entry)) return
        if (!seen.has(entry)) seen.set(entry, new Set())
        const key = JSON.stringify(path)
        if (seen.get(entry).has(key)) return
        seen.get(entry).add(key)
        for (const row of entry.highlights || []) {
            const { line, trigger, kind, stat } = row
            if (!line || kind === 'ObtainCostAction' && !row.measurable) continue
            const timing = ['attributes', 'damage', 'shields'].includes(kind) ? entry.briefTiming : ''
            const id = JSON.stringify([entry.n, trigger, line, timing, entry.example])
            if (!facts.has(id)) facts.set(id, { line, trigger, kind, stat, n: entry.n, timing, example: entry.example,
                loss: row.loss, measurable: row.measurable,
                paths: new Map() })
            facts.get(id).paths.set(key, path)
        }
        for (const link of entry.links) {
            if (!link.number || !['create', 'aura'].includes(link.relation)) continue
            const child = statuses?.[link.number - 1]?.variants[link.variant]
            const next = [link.trigger, ...link.conditions].filter(Boolean)
            visit(child, [...path, next], [...parents, entry])
        }
    }
    for (const step of action.steps) {
        if (step.kind !== 'buff' || !step.status || step.inactive) continue
        const path = step.chain.map(link => [link.label])
        if (step.conditions.length) path.push(step.conditions)
        visit(step.status, path, [])
    }
    return [...facts.values()].map(({ paths, ...rest }) => ({ ...rest, ...triggerRoutes(paths, words) }))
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

export function buildGuide({ result, actions, rawBuffs, statuses, options, upgrades }) {
    const { row, tables, group, level } = options
    const words = labels(result.names)
    const members = new Set(actions.flatMap(action => action.members))
    const lookups = []
    const timelines = []
    const items = result.actions.map((item, index) => {
        const action = actions[index]
        const panel = action.values.map(v => [gamePlainText(v.name), gamePlainText(v.value)].filter(Boolean).join(' '))
        const single = actions.length === 1
        const name = single ? group.title : action.name
        const base = { id: item.id, name, panel, failed: false }
        if (!item.analysis) return { ...base, failed: true }
        const board = combatValues(item.analysis, null, item.raw)
        const hit = hitSequence(item, words)
        const range = guideRange(item, tables.CharacterTable?.[row.id])
        const armor = protection(item, rawBuffs, board)
        const { covered, guides } = choiceGuides(item, board, single ? '' : name)
        lookups.push(...guides)
        timelines.push({ index, item, action, board, hit, covered })
        const patch = item.patch
        const costs = []
        if (patch?.costValue > 0) costs.push(t(({ 0: 'energy', 1: 'atb' })[patch.costType] || 'cost', { n: num(patch.costValue) }))
        if (patch?.coolDown > 0) costs.push(t('cooldown', { n: num(patch.coolDown) }))
        const normal = group.skillGroupType === 0 && item.raw.skillSpecification === 'CharacterNormalAttack'
        const attackTargets = item.windows.filter(w => w.relation === 'comboCache' && w.command === 'Attack').map(w => w.id)
        const states = new Map()
        for (const step of action.steps) {
            if (step.kind !== 'buff' || !step.status || step.inactive) continue
            if (!states.has(step.status)) states.set(step.status, new Set())
            states.get(step.status).add(conditioned([...step.chain.map(call => call.label), ...step.conditions], step.target || ''))
        }
        return {
            ...base, normal, hit, range, armor, costs, attackTargets,
            control: normal && controlBenefits(item, hit, words),
            auxiliary: item.raw.skillSpecification === 'Default' && !patch?.costValue,
            benefits: statusOutcomes(action, statuses, words),
            alternate: item.analysis.events.some(e => e.enabled && !e.presentation && e.type === 'JumpToAction'),
            hasDamage: item.effects.some(row => row.hpCount),
            states: [...states].map(([entry, contexts]) => ({ entry, context: [...contexts].filter(Boolean).join(' / ') }))
        }
    })
    const normal = attackChain(items)
    const combo = comboTotal(normal)
    const basic = basicPanel(normal.map(item => actions.find(action => action.id === item.id)))
    if (basic) normal.forEach((item, i) => { item.through = basic.figures[i].through })
    const linked = upgrades.filter(entry => entry.skills.some(id => members.has(id)))
        .sort((a, b) => (a.potential || 0) - (b.potential || 0))
    const scaledHits = new WeakMap()
    const scaling = scalingGuide({ rawBuffs, actions: result.actions, tables, row, group, names: actions.map(a => a.name),
        scaledHits, complete: !!mainHit(items), healing: [...actions.flatMap(a => a.steps), ...items.flatMap(item => item.benefits || [])].filter(step => step.stat) })
    for (const { index, item, action, board, hit, covered } of timelines) {
        Object.assign(items[index], timeline(item, action, board, words, hit, covered, scaledHits, items[index].control))
    }
    return {
        items, combo, basic, reading: reading(items, combo), headline: combo || mainHit(items),
        finalStrike: finalStrike(result.actions, group, words),
        upgrades: changesFor(linked, items, result.actions), scaling: [...lookups, ...scaling]
    }
}
