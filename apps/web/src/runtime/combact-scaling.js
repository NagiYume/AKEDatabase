import { combatValues, potentialChanges, writtenKeys } from './combat-values.js'
import { evaluateSequence, formulaValue, linearParts, sumExpressions } from './combat-formulas.js'
import { formatNumber } from './combact-buffs.js'
import { threshold } from './combat-prose.js'
import { panelExamples } from './combat-panel.js'
import { gamePlainText } from './game-text.js'

const t = (key, params) => window.akeI18n.t('modules.combact.guideScaling.' + key, params)
const combat = key => window.akeI18n.t('modules.combat.' + key, null, '')
const list = value => Array.isArray(value) ? value : []
const unique = values => [...new Set(values)]
const num = n => formatNumber(Number(n.toFixed(3)))
const pct = n => num(n * 100) + '%'
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const keyRef = blackboardKey => ({ useBlackboardKey: true, blackboardKey })

// Markup gives the reader a name for a count. It never supplies a numeric
// operand, a cap or a connection between otherwise unrelated fields.
function stackLabel(group) {
    const desc = window.AKEV3.text(group.desc, '')
    const names = new Set()
    const fallback = new Set()
    for (const match of desc.matchAll(/<([@#])([\w.-]+)>([^<]+)<\/>/g)) {
        const [, marker, key, word] = match
        if (key === 'ba.consume') continue
        const name = gamePlainText(word).trim()
        const rest = desc.slice(match.index + match[0].length)
        if (name && /^\s*(?:的?层数|stacks?\b)/i.test(rest)) names.add(name)
        if (!name || marker !== '#') continue
        const hint = window.AKEV3.text(window.hyperlinkConfig?.[key]?.desc, '')
        if (/(?:最多叠加|最多.{0,2}层|stacks? up to|up to \d+ stacks?)/i.test(gamePlainText(hint))) fallback.add(name)
    }
    if (!names.size && fallback.size === 1) return [...fallback][0]
    return names.size === 1 ? [...names][0] : ''
}

function samples(variable, points) {
    if (variable.kind === 'attribute') {
        const step = variable.key === 'MaxHp' ? 5000 : variable.key === 'Atk' ? 500 : 100
        const sample = [step, step * 2, step * 4, step * 6]
        if (points.length) sample.push(...points.slice(0, 2), Math.max(...points) + step)
        return unique(sample).sort((a, b) => a - b)
    }
    // When the selector is a tag there may be multiple matching statuses.
    // A few examples are useful, but are not evidence of a game limit.
    const end = variable.max || Math.max(4, ...points)
    const count = Math.min(end + 1, 6)
    return unique([...Array.from({ length: count }, (_, i) => Math.round(i * end / (count - 1))),
        ...points.filter(n => n <= end)]).sort((a, b) => a - b)
}

function measure(row, value) {
    if (!Number.isFinite(value)) return ''
    if (row.kind === 'reaction') return t(value ? 'yes' : 'no')
    return ['damage', 'rate'].includes(row.kind) ? pct(value) : num(value)
}

function effectName(row) {
    if (row.kind === 'damage') {
        const damage = combat('enums.attackAttributes.' + row.type.toLowerCase()) || t('damage')
        return t(row.each ? 'perTarget' : 'ratio', { damage })
    }
    if (row.kind === 'resource') return combat('enums.costTypes.' + (row.type === 'UltimateSp' ? 'ultimateSp' : 'atb'))
    if (row.kind === 'reaction') return t('reaction', { name: row.label })
    return row.label || t(row.kind)
}

// A subtotal for a multi-part hit must cover all the effects in that
// sequence. A jump over a frame, a callback or another target disqualifies
// an overall total. Branch pairs have already been collapsed by evaluation.
function subtotal(current, rows, item) {
    if (current.kind === 'resource' && current.context === 'lethal') {
        const extra = rows.filter(r => r.kind === current.kind && r.frame === current.frame
            && r.type === current.type && !r.context && same(r.target, current.target) && Number.isFinite(r.value))
        if (extra.length === 1) return { prefix: extra[0].value, sum: sumExpressions([extra[0].value, current.value]) }
        return
    }
    if (current.kind !== 'damage' || current.chain) return
    const parts = rows.filter(r => r.kind === 'damage' && r.type === current.type && !r.chain
        && same(r.target, current.target) && r.each === current.each && (!r.each || r.frame === current.frame))
    if (parts.length < 2 || !parts.every(r => r.origins?.length && (r === current || Number.isFinite(r.value)))) return
    const origins = new Set(parts.flatMap(r => r.origins))
    const hits = item.effects.filter(e => e.hpCount && (!current.each || e.frame === current.frame))
    if (hits.length !== origins.size || hits.some(e => e.chain.length || !origins.has(e.raw))) return
    for (const event of item.analysis.events) {
        if (!event.enabled || event.presentation || event.type !== 'JumpToAction') continue
        const dest = event.raw?.destFrame
        if (!Number.isFinite(dest) || dest <= event.startFrame
            || parts.some(r => r.frame >= event.startFrame && r.frame < dest)) return
    }
    return { prefix: sumExpressions(parts.filter(r => r !== current).map(r => r.value)),
        partial: current.each && item.effects.some(e => e.hpCount && e.frame !== current.frame),
        sum: sumExpressions(parts.map(r => r.value)) }
}

// A branch at the last stack can break linearity beyond that point.
// For a short integer range check every step, and describe only this range.
// Never extrapolate a slope from the first and last samples.
function perStack(value, end) {
    if (value?.input?.kind !== 'stacks' || !Number.isInteger(end) || end < 2) return null
    const first = formulaValue(value, 0), next = formulaValue(value, 1)
    if (first == null || next == null || next <= first) return null
    const gain = next - first
    if (!value.linear) {
        if (end > 64) return null
        for (let x = 2; x <= end; x++) {
            const step = formulaValue(value, x)
            if (step == null || Math.abs(step - first - x * gain) > 0.000001) return null
        }
    }
    return gain
}

function preview({ group, rows, name, namedStacks }) {
    const first = rows[0]
    const variable = first.value.input
    const isAttribute = variable.kind === 'attribute'
    const label = effectName(first)
    const term = variable.kind === 'stacks' && namedStacks && stackLabel(group)
    const input = isAttribute ? variable.name : term ? t('term', { term })
        : t(variable.kind === 'states' ? 'states' : variable.self ? 'self' : 'target')
    const examples = samples(variable, unique(rows.flatMap(row => row.value.points || [])))
    const quantity = n => isAttribute || variable.kind === 'states' ? num(n) : t('count', { n: num(n) })
    const headers = [input, ...examples.map(quantity)]
    const fields = []
    const notes = []
    const lines = []
    const display = (row, expr, x) => measure(row, formulaValue(expr, x))
    for (const row of rows) {
        const values = examples.map(x => display(row, row.value, x))
        if (values.some(v => !v)) continue
        const total = row.total?.sum
        const totals = total && examples.map(x => display(row, total, x))
        if (same(values, lines.at(-1)?.values) && same(totals, lines.at(-1)?.totals)) continue
        if (!lines.length && new Set(values).size < 2) return
        const base = row.rank ? t('potential', { n: row.rank }) : t('base')
        const title = total ? t('part', { base, effect: label }) : base
        fields.push({ title, value: row.value })
        if (total && totals.every(Boolean)) fields.push({ title: t(row.total.partial ? 'localTotal' : row.kind === 'damage' ? 'total' : 'recovered', { base }), value: total })
        const ceiling = isAttribute && row.kind === 'rate' && row.value.ceiling
        const parts = isAttribute && ['shield', 'heal'].includes(row.kind) && linearParts(row.value)
        lines.push({ values, totals, rank: row.rank, ceiling })
        if (ceiling) {
            const { at, slope, base: minimum, limit } = ceiling
            const integer = Math.abs(at - Math.round(at)) < 0.0001 ? Math.round(at) : Math.ceil(at)
            const lead = row.rank ? t('rankFrom', { n: row.rank }) : t('baseline')
            const step = integer >= 100 ? 100 : 1
            notes.push(t(minimum ? 'capBase' : 'cap', { input, base: lead, step, effect: label, start: pct(minimum),
                gain: num(step * slope * 100), limit: pct(limit), at: num(integer) }))
            if (!row.rank && row.duration > 0) notes.push(t('duration', { n: num(row.duration) }))
        } else if (parts && parts.scale > 0 && parts.base >= 0) {
            const base = row.rank ? t('rankFrom', { n: row.rank }) : t('baseline')
            const key = parts.base === 0 ? 'attributePercent' : 'attributeMath'
            notes.push(t(key, { base, input, effect: label, constant: num(parts.base),
                factor: num(parts.scale), percent: pct(parts.scale) }))
            if (!row.rank && row.duration > 0) notes.push(t('duration', { n: num(row.duration) }))
        } else if (!row.rank) {
            if (row.kind === 'reaction') {
                const index = values.indexOf(t('yes'))
                if (index >= 0) notes.push(t('triggers', { input, n: quantity(examples[index]), name: row.label }))
            } else {
                const n = examples.at(-1)
                const start = values[0], end = values.at(-1)
                const amount = measure(row, row.total?.prefix)
                const more = row.total?.prefix > 0
                const gain = perStack(total || row.value, n)
                const linear = gain && ({
                    damage: !total ? 'stackRate' : row.total.partial ? 'stackPart' : 'stackTotal',
                    rate: 'stackRate', resource: total ? 'stackResource' : ''
                })[row.kind]
                const key = linear || (row.total?.partial ? 'partExample'
                    : more ? row.kind === 'damage' ? 'sumExample' : 'resourceExample'
                    : isAttribute ? 'attrExample' : 'example')
                notes.push(t(key, {
                    input, effect: label, n: quantity(n), a: quantity(examples[0]), start, end, amount,
                    from: totals?.[0] || start, to: totals?.at(-1) || end,
                    gain: gain && num(row.kind === 'resource' ? gain : gain * 100)
                }))
            }
            if (row.duration > 0) notes.push(t('duration', { n: num(row.duration) }))
        } else {
            const change = values.findLastIndex((v, i) => v !== lines.at(-2).values[i] || totals?.[i] !== lines.at(-2).totals?.[i])
            if (change >= 0) notes.push(t('bonus', {
                n: row.rank, input, x: quantity(examples[change]), effect: total ? t(row.total.partial ? 'localHits' : row.kind === 'damage' ? 'allHits' : 'allGains') : label,
                value: totals?.[change] || values[change]
            }))
        }
    }
    if (!fields.length) return
    if (first.context) notes.unshift(t(first.context))
    if (first.total?.partial) notes.unshift(t('partial', { time: num(first.frame / 30) }))
    if (!isAttribute && !variable.max) notes.push(t('examples'))
    if (isAttribute && variable.mode === 'FinalNonConverted') notes.push(t('nonConverted'))
    // An equal result at adjacent examples is useful even when no
    // data source establishes that it remains a hard cap beyond them.
    for (const line of lines) {
        const rank = line.rank
        const values = line.values
        if (!line.ceiling && values.length > 2 && first.kind !== 'reaction' && values.at(-1) === values.at(-2) && values.at(-2) !== values.at(-3)) {
            notes.push(t('plateau', { base: rank ? t('potential', { n: rank }) : t('baseline'),
                input, a: quantity(examples.at(-2)), b: quantity(examples.at(-1)), value: values.at(-1) }))
        }
    }
    const capSample = lines[0]?.ceiling && Math.round(lines[0].ceiling.at)
    const result = fields.map(({ title, value }) => [title, ...examples.map(x => display(first, value, x))])
    return {
        input, headers, samples: examples, rows: result, kind: first.kind,
        stack: variable.kind === 'stacks' && variable.statusId
            ? { id: variable.statusId, self: variable.self, max: variable.max, term: term || '', effect: label } : null,
        variable: variable.id, scope: first.location, name, effect: first.label, title: [name, t(first.kind === 'reaction' ? 'reactionTitle' : 'title', { input, effect: label, name: first.label })].filter(Boolean).join(' · '),
        description: notes.join(t('join')), initial: examples.includes(capSample) ? capSample : examples[Math.floor(examples.length / 2)],
        integer: !isAttribute, max: variable.max || (isAttribute ? 10000000 : 9999),
        sample: n => fields.map(({ title, value }) => [title, display(first, value, n)])
    }
}

function formulaRows(item, board, rank, character, buffs) {
    const rows = []
    const events = item.analysis.events.filter(e => e.enabled && !e.presentation && e.source === 'timeline')
    const groups = new Set(events.filter(e => e.type.startsWith('SaveBuffStackNum')
        || e.type === 'StoreAttributeValue' || e.type === 'DamageAction').map(e => e.groupIndex))
    // Start each sequence with values proven at its first event. This avoids
    // turning storage order, asynchronous writes or another branch into data.
    for (const index of groups) {
        const event = events.find(e => e.groupIndex === index)
        const group = (item.raw.actionGroupData ?? item.raw).timelineActions?.[index]?._sequenceActionData
        if (!group || !Number.isFinite(event.startFrame)) continue
        const values = new Map()
        for (const key of Object.keys(item.analysis.blackboard?.byKey || {})) {
            values.set(key, board.atLevel(keyRef(key), event, rank))
        }
        for (const entry of evaluateSequence({ group, values, character, buffs })) {
            rows.push({ ...entry, rank, frame: event.startFrame, groupIndex: index, location: 'group:' + index })
        }
    }
    // An entity may forward its caller's board. Preserve a potential change
    // only with a verified pass-through and identical base operands.
    const seen = new Set()
    for (const effect of item.effects) {
        if (!effect.buffId || effect.kind !== 'buff' || !effect.assignBlackboard || effect.branches.length
            || effect.checkBuffIds.length || effect.chain.length > 1) continue
        const event = item.analysis.events[effect.originEventIndex]
        const parent = event?.raw
        const inherited = !effect.chain.length || effect.chain[0].relation === 'abilityEntitySkill'
            && !effect.chain[0].statusId && parent?.assignBlackboard && !parent.assignPairs?.length && !parent.assignItems?.length
        if (!inherited) continue
        const values = new Map()
        for (const [key, field] of Object.entries(effect.assignments || {})) {
            if (!field.resolved || field.dynamic || !Number.isFinite(field.value)) continue
            let value = field.value
            if (field.blackboardKey) {
                const input = keyRef(field.blackboardKey)
                if (board.atLevel(input, event, 0) !== value) continue
                value = board.atLevel(input, event, rank)
            }
            values.set(key, value)
        }
        const key = JSON.stringify([effect.buffId, effect.target, [...values]])
        if (seen.has(key)) continue
        seen.add(key)
        for (const output of evaluateSequence({ buffId: effect.buffId, values, character, buffs, target: effect.target })) {
            rows.push({ ...output, rank, location: effect.path, frame: effect.frame, chain: true })
        }
    }
    return rows
}

// Two rate modifiers can share one description only if the whole
// capped affine calculation, target, trigger and potential ranks agree.
// Coinciding table examples alone are not enough.
function collapseRates(output) {
    const combined = new Map()
    const groups = []
    for (const rows of output.values()) {
        const first = rows[0]
        if (first.kind !== 'rate' || !first.label || !rows.every(r => r.value.ceiling)) {
            groups.push(rows)
            continue
        }
        const key = JSON.stringify(rows.map(r => [r.rank, r.value.input, r.value.ceiling, r.target, r.location, r.context, r.duration]))
        if (!combined.has(key)) combined.set(key, { rows, labels: [] })
        combined.get(key).labels.push(first.label)
    }
    for (const { rows, labels } of combined.values()) {
        const label = unique(labels).join(t('and'))
        groups.push(rows.map(r => ({ ...r, label })))
    }
    return groups
}

// Share one control for benefits driven by the same measured quantity.
// The link uses the actual input, originating sequence and owner, never
// the translated label, which may be identical on unrelated branches.
function combineReactions(guides) {
    return guides.filter(guide => {
        if (guide.kind !== 'reaction') return true
        const hit = guides.find(g => g.kind === 'damage' && g.variable === guide.variable
            && g.scope === guide.scope && g.name === guide.name && g.stack?.actionIndex === guide.stack?.actionIndex && same(g.samples, guide.samples))
        if (!hit) return true
        const append = row => [t('reactionRow', { base: row[0], name: guide.effect }), ...row.slice(1)]
        hit.description += t('join') + guide.description
        hit.rows.push(...guide.rows.map(append))
        const sample = hit.sample
        hit.sample = n => [...sample(n), ...guide.sample(n).map(append)]
        return false
    })
}

// A per-target limit need not be reachable before the channel ends.
// Count an explicit flurry in a single move only. The attack text can
// narrow the example range but never increase the action's own limit.
function flurryCount(group) {
    const desc = gamePlainText(window.AKEV3.text(group?.desc, ''))
    const counts = [...desc.matchAll(/(\d+)\s*段连续(?:斩击|攻击|打击)|\b(\d+)-sequence flurry\b/gi)]
    return counts.length === 1 ? Number(counts[0][1] || counts[0][2]) : null
}

// A separate "if the final strikes connect too" example. The target
// group must be the same and each later strike must occur only once per
// enemy. Reusing a group key does not establish that any enemy was hit.
function finishingHits(item, loop, hit) {
    const focus = loop.raw.targetSettings
    if (focus?.targetSource !== 'Context' || !focus.targetGroupKey || !Number.isFinite(loop.endFrame)
        || hit.ratios[0].variants.length || item.warnings?.some(w => !w.code.startsWith('SPATIAL_'))
        || item.analysis.events.some(e => e.enabled && !e.presentation && e.type === 'JumpToAction')) return
    const others = item.effects.filter(e => e !== hit && (e.hpCount || e.kind === 'unknown' && e.raw.damageUnits))
        .sort((a, b) => a.frame - b.frame)
    if (!others.length) return
    const direct = /^actionGroupData\.timelineActions\[\d+\]\._sequenceActionData\.actionData\[\d+\]$/
    const matches = field => field?.targetSource === 'Context' && field.targetGroupKey === focus.targetGroupKey
    const values = []
    let last = loop.endFrame
    for (const row of others) {
        const hp = row.raw.damageUnits?.find(u => u.damageAttributeType === 'Hp')
        if (row.actionType !== 'DamageAction' || row.chain.length || row.checkBuffIds.length || row.branches.length
            || row.hpCount !== 1 || row.ratios.length !== 1 || row.damageTypes.length !== 1 || row.unresolved
            || row.damageTypes[0] !== hit.damageTypes[0] || !(row.frame > last) || !(row.ratios[0].value > 0)
            || !Number.isFinite(row.ratios[0].value) || row.ratios[0].variants.length
            || !hp || hp.damageProcessors?.length || hp.reduceDamageForGuard || hp.onlyEnableForMainChar) return
        const event = item.analysis.events[row.eventIndex]
        const parent = item.analysis.events[event.parentEventIndex]
        const track = item.raw.actionGroupData?.timelineActions?.[event.groupIndex]?._sequenceActionData
        let sequence = track
        if (parent) {
            if (!['ChannelingAction', 'ChannelingActionV2'].includes(parent.type) || !direct.test(parent.path)
                || parent.raw.maxCountPerTarget !== 1 || !matches(parent.raw.targetSettings)
                || row.raw.targetSettings?.targetSource !== 'Target' || row.conditions.length !== 1
                || track?.actionData?.[0] !== parent.raw) return
            sequence = parent.raw.actionOnTick
        } else if (!direct.test(row.path) || row.conditions.length || !matches(row.raw.targetSettings)) return
        const index = sequence?.actionData?.indexOf(row.raw)
        if (!(index >= 0) || sequence.actionData.slice(0, index).some(a => a?.isEnable !== false && (a.alwaysNext === false
            || /^(?:Check|Compare|JumpTo|Probablity|Random|Switch|Loop)/.test(window.AKEV3SkillData.formatActionType(a.$type))))) return
        values.push(row.ratios[0].value)
        last = parent?.endFrame ?? row.frame
    }
    return values
}

function channelGuides(item, board, name, group) {
    const guides = []
    for (const event of item.analysis.events) {
        const { raw, path } = event
        if (!event.enabled || event.presentation || event.source !== 'timeline'
            || !['ChannelingAction', 'ChannelingActionV2'].includes(event.type)
            || !/^actionGroupData\.timelineActions\[\d+\]\._sequenceActionData\.actionData\[\d+\]$/.test(path)) continue
        const limit = board.value(raw.maxCountPerTarget, event)
        if (!Number.isSafeInteger(limit) || limit < 2 || limit > 9999 || raw.maxCountPerTarget?.useBlackboardKey) continue
        const tick = raw.actionOnTick
        const first = list(tick?.actionData).find(a => a?.isEnable !== false)
        if (!first || first.targetSettings?.targetSource !== 'Target') continue
        const hits = item.effects.filter(e => !e.chain.length && e.path.startsWith(path + '.actionOnTick.')
            && (e.hpCount || e.kind === 'unknown' && e.raw.damageUnits))
        const [hit] = hits
        if (hits.length !== 1 || hit.raw !== first || hit.actionType !== 'DamageAction' || hit.branches.length
            || hit.checkBuffIds.length || hit.conditions.length !== 2 || hit.hpCount !== 1 || hit.ratios.length !== 1
            || hit.damageTypes.length !== 1 || hit.unresolved) continue
        const unit = first.damageUnits.find(u => u.damageAttributeType === 'Hp')
        if (unit.onlyEnableForMainChar || unit.damageProcessors?.length || unit.reduceDamageForGuard) continue
        const ratio = hit.ratios[0]
        if (!(ratio.value > 0) || !Number.isFinite(ratio.value)) continue
        const label = effectName({ kind: 'damage', type: hit.damageTypes[0] })
        const fields = [{ title: label, value: ratio.value, format: pct }]
        for (const { level, value } of ratio.variants) {
            fields.push({ title: t('part', { base: t('potential', { n: level }), effect: label }), value, format: pct })
        }
        const poise = first.damageUnits.find(u => u.damageAttributeType === 'Poise')
        if (hit.poiseCount === 1 && hit.poise[0] > 0 && !poise?.onlyEnableForMainChar
            && !poise.poiseCalculation?.applyScale && !poise.damageProcessors?.length) {
            const values = board.describe(poise.poiseCalculation?.value, item.analysis.events[hit.eventIndex])
            if (values.value === hit.poise[0]) {
                fields.push({ title: t('poiseTotal'), value: values.value, format: num })
                for (const { level, value } of values.variants) {
                    fields.push({ title: t('part', { base: t('potential', { n: level }), effect: t('poiseTotal') }), value, format: num })
                }
            }
        }
        const only = group && item.analysis.events.filter(e => e.enabled && !e.presentation
            && ['ChannelingAction', 'ChannelingActionV2'].includes(e.type) && e.raw.maxCountPerTarget > 1).length === 1
        const described = only && flurryCount(group)
        const max = described > 1 && described < limit ? described : limit
        const count = Math.min(max, 7)
        const samples = Array.from({ length: count }, (_, i) => Math.round(1 + i * (max - 1) / (count - 1)))
        const input = t('hits')
        const title = t('hitTitle')
        const notes = [t(max < limit ? 'hitDescription' : 'hitNote', {
            n: max, limit, per: pct(ratio.value), total: pct(ratio.value * max)
        })]
        const finish = finishingHits(item, event, hit)
        if (finish) {
            const extra = finish.reduce((sum, value) => sum + value, 0)
            notes.push(t('withEnding', { formula: finish.map(pct).join(' + '), total: pct(ratio.value * max + extra), n: max }))
            fields.push({ title: t('includingEnd'), value: ratio.value, extra, format: pct })
        }
        const description = notes.join(t('join'))
        const at = (f, n) => f.format(f.value * n + (f.extra || 0))
        guides.push({
            title: [name, title].filter(Boolean).join(' · '), description, input, kind: 'channel',
            headers: [input, ...samples.map(n => t('hitCount', { n }))], samples,
            integer: true, min: 1, max, initial: max,
            rows: fields.map(f => [f.title, ...samples.map(n => at(f, n))]),
            sample: count => fields.map(f => [f.title, at(f, count)])
        })
    }
    return guides
}

export function scalingGuide({ rawBuffs, actions, tables, row, group, names, healing = [], scaledHits, complete = false }) {
    const changes = potentialChanges([tables.CharacterPotentialTable?.[row.id]], tables.PotentialTalentEffectTable)
    const guides = []
    const known = new Set()
    for (const [index, item] of actions.entries()) {
        if (!item.analysis) continue
        const levels = changes.get(item.id)
        const board = combatValues(item.analysis, levels, item.raw)
        const output = new Map()
        const stackIds = new Set()
        for (const rank of [0, ...[...(levels?.keys() || [])].sort((a, b) => a - b)]) {
            const rows = formulaRows(item, board, rank, tables.CharacterTable?.[row.id], rawBuffs)
            const occurrences = new Map()
            for (const entry of rows) {
                const input = entry.value?.input
                if (!input || entry.kind === 'damage' && !entry.type) continue
                const key = JSON.stringify([entry.location, entry.kind, entry.type, entry.label, input.id, entry.context, entry.target])
                const occurrence = occurrences.get(key) || 0
                occurrences.set(key, occurrence + 1)
                const slot = key + occurrence
                if (!rank) output.set(slot, [])
                if (!output.has(slot)) continue
                if (input.kind === 'stacks') stackIds.add(input.selector)
                output.get(slot).push({ ...entry, total: subtotal(entry, rows, item) })
            }
        }
        const name = actions.length > 1 ? names?.[index] : ''
        guides.push(...channelGuides(item, board, name, actions.length === 1 && group.skillIdList?.length === 1 ? group : null))
        for (const scope of item.formulaScopes || []) {
            const table = singleTargetCases(scope, changes.get(scope.id), name)
            if (!table) continue
            const signature = JSON.stringify([table.title, table.headers, table.rows])
            if (known.has(signature)) continue
            known.add(signature)
            guides.push(table)
        }
        for (const rows of collapseRates(output)) {
            const guide = preview({ group, rows, name, namedStacks: stackIds.size === 1 })
            if (!guide) continue
            if (guide.stack) {
                guide.stack.actionIndex = index
                guide.stack.groupIndex = rows[0].groupIndex
            }
            if (guide.kind === 'damage' && scaledHits) {
                for (const action of rows[0].origins || []) scaledHits.set(action, guide.input)
            }
            const key = JSON.stringify([guide.title, guide.headers, guide.rows, guide.description, guide.stack])
            if (known.has(key)) continue
            known.add(key)
            guides.push(guide)
        }
    }
    if (!guides.some(g => g.kind === 'heal')) {
        const guide = healingGuide(healing)
        if (guide) guides.push(guide)
    }
    const verified = combineReactions(guides).sort((a, b) => Number(a.kind === 'reaction') - Number(b.kind === 'reaction'))
    return [...verified, ...panelExamples(actions, verified, names, group, complete)]
}

// A status opened directly has no parent skill. Only display formulas
// whose operands are actually known for this specific application.
export function healingGuide(healing) {
    const heals = new Map()
    for (const { stat, trigger } of healing) {
        if (!stat?.scale || !Number.isFinite(stat.scale) || !Number.isFinite(stat.base)
            || !Number.isFinite(stat.base + stat.scale * 10000000)) continue
        const key = JSON.stringify(stat)
        if (!heals.has(key)) heals.set(key, { stat, triggers: new Set() })
        if (trigger) heals.get(key).triggers.add(trigger)
    }
    // Multiple unrelated heals must not be presented as ranks of one heal.
    const separate = [...heals.values()]
    if (heals.size > 1) {
        const labels = separate.map(h => h.triggers.size === 1 ? [...h.triggers][0] : '')
        const attribute = separate[0].stat.attribute
        if (labels.every(Boolean) && unique(labels).length === labels.length
            && separate.every(h => h.stat.attribute === attribute)) {
            const values = samples({ kind: 'attribute' }, [])
            const at = n => separate.map(({ stat }, i) => [labels[i], num(stat.base + n * stat.scale)])
            return {
                kind: 'heal', title: t('title', { input: attribute, effect: t('healEach') }),
                description: t('separateHealing'), input: attribute,
                headers: [attribute, ...values.map(num)], initial: values[2], samples: values, max: 10000000,
                rows: labels.map((label, i) => [label, ...values.map(n => at(n)[i][1])]), sample: at
            }
        }
    } else if (heals.size === 1) {
        const { attribute, base, scale } = separate[0].stat
        const value = { input: { kind: 'attribute', name: attribute }, read: x => base + x * scale }
        const guide = preview({ rows: [{ kind: 'heal', rank: 0, value }] })
        if (guide) {
            guide.singleHeal = true
            guide.description = t('healExample', { attribute, base: num(base), scale: num(scale) })
            return guide
        }
    }
}

// Read an explicit lookup table when each option pays one resource to
// the same target. The choice is the value at the switch, not a guess at
// update order among different tracks that happen to share a frame.
export function choiceGuides(item, board, name = '') {
    const groups = new Map()
    const covered = new Set()
    const guides = []
    for (const step of item.effects) {
        if (step.kind !== 'resource' || step.chain.length || step.percent || step.variants?.length
            || !Number.isFinite(step.amount) || !Number.isFinite(step.coefficient)
            || !['Atb', 'UltimateSp'].includes(step.costType) || !['Gain', 'Return'].includes(step.method)) continue
        const event = item.analysis.events[step.eventIndex]
        const parent = item.analysis.events[event?.parentEventIndex]
        if (parent?.type !== 'SwitchAction') continue
        const key = parent.raw.choice
        const quantity = board.quantity(key)
        if (!quantity || !key.useBlackboardKey || !['highestStacks', 'buffStacks', 'targetCount', 'counted'].includes(quantity)) continue
        const options = list(parent.raw.options)
        const config = options.find(o => o.actionData?.actionData?.filter(a => a?.isEnable !== false).length === 1
            && o.actionData.actionData.includes(step.raw))
        const value = board.value(config?.value, parent)
        if (!Number.isSafeInteger(value) || value < 0 || options.length < 2 || options.length > 12) continue
        const choice = threshold(combat('effectRules.' + quantity), '=', String(value))
        if (!step.conditions.includes(choice)) continue
        const conditions = step.conditions.filter(test => test !== choice)
        const category = JSON.stringify([key.blackboardKey, step.frame, step.method, step.costType, step.target])
        if (!groups.has(category)) groups.set(category, new Map())
        const byPath = groups.get(category)
        if (!byPath.has(parent)) byPath.set(parent, { parent, quantity, step, cells: new Map(), events: [], conditions })
        const row = byPath.get(parent)
        row.events.push(event.index)
        row.cells.set(value, step.amount * step.coefficient)
        if (!same(row.conditions, conditions)) row.invalid = true
    }
    for (const byPath of groups.values()) {
        const rows = [...byPath.values()].filter(row => !row.invalid && row.cells.size === row.parent.raw.options.length
            && row.events.length === row.cells.size)
        const entries = rows.map(row => ({ ...row, cases: [...row.cells.keys()].sort((a, b) => a - b) }))
            .sort((a, b) => a.parent.path.includes('.failActions.') === b.parent.path.includes('.failActions.') ? 0
                : a.parent.path.includes('.failActions.') ? -1 : 1)
        if (!entries.length) continue
        const { quantity, step, cases } = entries[0]
        if (cases.at(-1) - cases[0] !== cases.length - 1 || entries.some(row => !same(row.cases, cases))) continue
        const count = ['highestStacks', 'buffStacks'].includes(quantity)
        const resource = combat('enums.costTypes.' + (step.costType === 'Atb' ? 'atb' : 'ultimateSp'))
        const input = combat('effectRules.' + quantity)
        const labels = entries.map(row => row.conditions.join(combat('prose.comma')) || t('base'))
        if (new Set(labels).size !== entries.length) continue
        for (const row of entries) for (const index of row.events) covered.add(index)
        const title = t(step.method === 'Return' ? 'switchRefund' : 'switchGain', { input, resource })
        guides.push({
            title: [name, title].filter(Boolean).join(' · '), input, resource, kind: 'lookup',
            entryConditions: entries.map(row => row.conditions.length > 0),
            description: t(quantity === 'highestStacks' ? 'highestNote' : 'choiceNote', { resource }),
            samples: cases, headers: [input, ...cases.map(n => count ? t('count', { n }) : num(n))],
            integer: true, min: cases[0], max: cases.at(-1), initial: cases[Math.floor(cases.length / 2)],
            rows: entries.map((row, i) => [labels[i], ...cases.map(n => num(row.cells.get(n)))]),
            sample: n => entries.map((row, i) => [labels[i], row.cells.has(n) ? num(row.cells.get(n)) : ''])
        })
    }
    return { covered, guides }
}

// Nonlinear branches in an impact skill can select one of several
// equivalent status types. Replay only the explicitly stated one-target
// scenario, and require all eligible selectors to give the same result.
// The calculator never extrapolates from two samples.
function singleTargetCases(scope, levels, name) {
    const { raw, analysis, supplied } = scope
    const active = analysis.events.filter(e => e.enabled && !e.presentation && e.source === 'timeline')
    const checks = active.filter(e => e.type.startsWith('SaveBuffStackNum') && e.raw.checkTarget?.targetSource === 'Target')
    const tracks = new Set(checks.map(e => e.groupIndex))
    if (tracks.size !== 1 || !checks.length) return
    const index = checks[0].groupIndex
    const events = active.filter(e => e.groupIndex === index)
    const keys = new Set(checks.map(e => e.raw.key))
    const uses = events.filter(e => e.type === 'ForceSpellStatusAction' && e.raw.consumedLayer?.useBlackboardKey
        && keys.has(e.raw.consumedLayer.blackboardKey))
    if (!uses.length || !events.some(e => e.type === 'DamageAction')) return
    const targets = new Set(events.filter(e => e.type === 'ForEachAction' && e.raw.target?.targetSource === 'Context')
        .map(e => e.raw.target.targetGroupKey))
    if (targets.size !== 1 || ![...targets][0]) return
    const tags = new Set()
    for (const { raw: action } of checks) {
        const config = action.buffSettings || action
        if (config.checkType && config.checkType !== 'Tag' || action.buffStackNumType !== 'BuffCount'
            || config.tagQuery?.tags?.length !== 1 || config.tagQuery.tags[0]?.tagId == null) return
        tags.add(config.tagQuery.tags[0].tagId)
    }
    if (tags.size > 5) return
    const group = (raw.actionGroupData || raw).timelineActions?.[index]?._sequenceActionData
    const board = combatValues(analysis, levels, raw, null, supplied)
    const ranks = unique([0, ...(levels?.keys() || []), ...Object.values(supplied || {}).flatMap(info =>
        list(info.variants).map(v => v.level))]).sort((a, b) => a - b)
    const byKey = analysis.blackboard.byKey
    const carriers = new Set()
    // Some sequences record a running maximum and pay it out after the
    // loop. Only seed a local, explicitly zero-initialized accumulator,
    // written by a guarded assignment from the measured stack count.
    for (const [i, event] of events.entries()) {
        if (event.type !== 'ModifyDynamicBlackboard' || !event.raw.directValue || event.raw.operation !== 'Assign') continue
        const { key, value } = event.raw
        const compare = events[i - 1]
        if (!value?.useBlackboardKey || !keys.has(value.blackboardKey) || compare?.type !== 'CompareFloat'
            || compare.parentEventIndex !== event.parentEventIndex || compare.raw.compare !== 'GT'
            || compare.raw.valueA?.blackboardKey !== value.blackboardKey || compare.raw.valueB?.blackboardKey !== key
            || !compare.raw.valueA.useBlackboardKey || !compare.raw.valueB.useBlackboardKey) continue
        if (!Object.hasOwn(byKey, key) || byKey[key].source !== 'skill' || byKey[key].value !== 0) continue
        if (active.some(e => e.groupIndex !== index && writtenKeys(e.type, e.raw).includes(key))) return
        carriers.add(key)
    }
    const evaluate = (rank, count) => {
        const values = new Map()
        for (const key of Object.keys(byKey)) {
            const val = board.atLevel(keyRef(key), events[0], rank)
            values.set(key, val ?? (carriers.has(key) ? 0 : null))
        }
        let result
        for (const selected of tags) {
            const example = { target: [...targets][0], tags, selected, count }
            const output = evaluateSequence({ group, values, example })
            const payoffs = new Map()
            if (!output.some(r => r.kind === 'reaction') || !output.some(r => r.kind === 'damage')) return
            for (const row of output) {
                if (!['damage', 'resource', 'reaction'].includes(row.kind)) continue
                if (!Number.isFinite(row.value) || row.value < 0 || row.context || row.kind === 'damage' && !row.type) return
                const label = row.kind === 'resource' && row.method === 'Return'
                    ? t('refund', { resource: effectName(row) }) : effectName(row)
                if (!label || payoffs.has(label)) return
                payoffs.set(label, measure(row, row.value))
            }
            if (result && !same([...result], [...payoffs])) return
            result = payoffs
        }
        return result
    }
    const samples = [1, 2, 3, 4]
    const fields = []
    const last = new Map()
    for (const rank of ranks) {
        const points = samples.map(count => evaluate(rank, count))
        if (points.some(row => !row)) return
        for (const label of points[0].keys()) {
            const values = points.map(row => row.get(label))
            if (values.some(v => !v) || same(values, last.get(label))) continue
            last.set(label, values)
            if (new Set(values).size === 1 && values[0] === t('yes')) continue
            fields.push({ label, rank, title: rank ? t('part', { base: t('potential', { n: rank }), effect: label }) : label, values })
        }
    }
    if (!fields.some(field => new Set(field.values).size > 1)) return
    const input = t('consumed')
    return {
        title: [name, t('impactTitle')].filter(Boolean).join(' · '), description: t('impactNote'),
        input, headers: [input, ...samples.map(n => t('count', { n }))], samples, initial: 2,
        integer: true, min: 1, max: 9999, kind: 'impact',
        rows: fields.map(field => [field.title, ...field.values]),
        sample(count) {
            const outputs = new Map(ranks.map(rank => [rank, evaluate(rank, count)]))
            return fields.map(({ title, label, rank }) => [title, outputs.get(rank)?.get(label) || ''])
        }
    }
}
