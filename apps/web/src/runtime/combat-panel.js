import { patchPanel } from './combat-groups.js'
import { gamePlainText } from './game-text.js'
import { formatNumber } from './combact-buffs.js'

// A display calculation is deliberately separate from the action evaluator.
// It answers "how much does this line add?" and is never used to resolve a
// blackboard value, to infer a cap, or to total other hits or triggered buffs.
const t = (key, params) => window.akeI18n.t('modules.combact.panelMath.' + key, params)
const plain = s => gamePlainText(s).trim()
const num = n => formatNumber(Number(n.toFixed(3)))
const describe = (value, percent) => num(value) + (percent ? '%' : '')
function field(row) {
    const raw = plain(row.value)
    const match = /^(\d+(?:\.\d+)?)(%?)$/.exec(raw)
    const parts = plain(row.name).split(/[:：]\s*/)
    const label = parts.pop()
    return { label, prefix: parts.join(' '), amount: match ? Number(match[1]) : null,
        percent: !!match?.[2], condition: row.conditionId }
}

// The normal attack's display values belong to individual sequences. Only
// add one value per consecutive label on a verified Attack input chain.
// This panel sum does not prove a hit count or take part in action math.
export function basicPanel(actions) {
    if (actions.length < 2) return
    const figures = []
    const chinese = '〇一二三四五六七八九十'
    let total = 0
    for (const [index, action] of actions.entries()) {
        const values = action.values.map(field).filter(row => /^(?:普攻第.+段倍率|BATK SEQ .+ Multiplier)$/i.test(row.label))
        if (values.length !== 1) return
        const { prefix, condition, label, amount, percent } = values[0]
        const match = /^(?:普攻第([一二三四五六七八九十]|\d+)段倍率|BATK SEQ (\d+) Multiplier)$/i.exec(label)
        if (!match || !percent || prefix || condition || !Number.isFinite(amount) || amount <= 0) return
        const sequence = match[1] || match[2]
        if ((chinese.includes(sequence) ? chinese.indexOf(sequence) : Number(sequence)) !== index + 1) return
        total += amount
        if (!Number.isFinite(total)) return
        figures.push({ part: describe(amount, true), through: describe(total, true) })
    }
    const formula = figures.map(f => f.part).join(' + ')
    const n = figures.length
    const value = figures.at(-1).through
    return { figures, total, value, formula, short: t('basicTotal', { n, value }), title: t('basicTitle', { n }) }
}

// Require matching labels and adjacent values on exactly one level of one
// action. The mark before a colon is the game's own name for a separate form.
function attributePair(base, rate) {
    if (!base || !rate || base.condition || rate.condition || base.prefix !== rate.prefix
        || base.percent || rate.percent || !Number.isFinite(base.amount) || !(rate.amount > 0)) return
    const type = /^(?:基础治疗值|治疗基础值|base treatment)$/i.test(base.label) ? 'heal'
        : /^(?:基础值护盾|基础护盾值|护盾基础值|base shield)$/i.test(base.label) ? 'shield' : ''
    if (!type) return
    const attr = type === 'heal'
        ? /^每点(\p{L}+?)(?:额外)?(?:增加|提升)的治疗值$|^treatment increase per ([a-z ]+)$/iu
        : /^每点(\p{L}+?)(?:额外)?(?:增加|提升)的护盾值$|^shield increase per ([a-z ]+)$/iu
    const m = rate.label.match(attr)
    if (!m) return
    const input = m[1] || m[2]
    const label = [base.prefix, t(type)].filter(Boolean).join(' · ')
    return { type, input, label, base: base.amount, factor: rate.amount }
}

function quantities(row) {
    if (row.condition || !(row.amount > 0)) return
    const { label, percent } = row
    if (percent && /^(?:消耗每层\S+额外伤害倍率|每(?:消耗|吸收)(?:或吸收)?1层提高倍率|bonus dmg multiplier per [a-z ]+ stack|multiplier increase per stack (?:consumed|absorbed)(?: or absorbed)?)$/i.test(label)) {
        return { input: t('used'), label: t('additional'), text: 'bonusDamage' }
    }
    if (!percent && /^(?:消耗每层\S+额外(?:获得)?终结技能量|additional ultimate energy(?: gain)? per [a-z ]+ stack)$/i.test(label)) {
        return { input: t('used'), label: t('extraEnergy'), text: 'bonusEnergy' }
    }
    if (percent && /^(?:每层暴击率增加|critical rate (?:increase|boost) per stack)$/i.test(label)) {
        return { input: t('stacks'), label: t('crit'), stacked: true, text: 'bonusCrit' }
    }
    if (!percent) {
        const hit = /^每次(\p{L}{1,18})额外(?:获得)?终结技能量$|^bonus ultimate energy per ([a-z ]+)$/iu.exec(label)
        if (hit && !/\bstack\b/i.test(hit[2] || '')) {
            return { input: t('occurrences', { name: hit[1] || hit[2] }), label: t('extraEnergy'), text: 'perEvent', name: hit[1] || hit[2] }
        }
        const unit = /^每[个处枚](\p{L}{1,12}?)(?:恢复技力|技力返还|返还技力)$|^SP (?:recovery|return) per ([a-z ]+)$/iu.exec(label)
        if (unit && !/^seq$/i.test(unit[2])) return { input: t('number', { name: unit[1] || unit[2] }), label: t('sp'), text: 'per', name: unit[1] || unit[2] }
    }
}

function matrix(title, description, input, samples, max, integer, compute) {
    return {
        kind: 'panel', title, description, input, samples, max, integer, sample: compute,
        initial: samples[Math.floor(samples.length / 2)], headers: [input, ...samples.map(num)],
        rows: compute(0).map(([label], i) => [label, ...samples.map(value => compute(value)[i][1])])
    }
}

function sequenceExample(rows, group, heading) {
    // Count only a single explicit sequence in a single, unconditional
    // skill panel. Attack animations and the number of JSON rows cannot
    // establish which segments restore SP.
    if (!group || rows.some(r => r.condition || r.prefix)) return
    const desc = plain(window.AKEV3.text(group.desc, ''))
    const matches = [...desc.matchAll(/(\d+)\s*段[^，。；\n]{1,10}，每段|\b(\d+) [a-z ]{1,20}sequences,? with each sequence\b/gi)]
    if (matches.length !== 1) return
    const n = Number(matches[0][1] || matches[0][2])
    if (!(n >= 2 && n <= 12)) return
    const sp = rows.filter(r => /^(?:每段恢复技力|sp recovery per seq)$/i.test(r.label) && !r.percent)
    if (sp.length !== 1 || !(sp[0].amount > 0) || !Number.isFinite(n * sp[0].amount)) return
    const input = t('segments')
    const at = x => [[t('sp'), num(x * sp[0].amount)]]
    const samples = Array.from({ length: n }, (_, i) => i + 1)
    return { ...matrix(heading(t('howMuch', { input, effect: t('sp') })),
        t('perSegment', { n, per: num(sp[0].amount), total: num(n * sp[0].amount) }), input, samples, n, true, at),
        min: 1, initial: n }
}

// "Per level" is a different counter from "per stack". Keep the game's
// own condition prefix on each result, including alternate moves.
function levelBonuses(actions) {
    const groups = new Map()
    for (const item of actions) {
        if (!item.patch?.subDescDataList?.length) continue
        for (const row of patchPanel(item.id, item.patch).map(field)) {
            if (row.condition || !row.percent || !(row.amount > 0) || !Number.isFinite(row.amount * 9999)) continue
            const m = /^((?:\p{L}+期间)?)消耗每级(\p{L}+)额外伤害倍率$|^bonus dmg multiplier per status level of ([a-z ]+) consumed$/iu.exec(row.label)
            if (!m) continue
            const subject = m[2] || m[3]
            if (!groups.has(subject)) groups.set(subject, [])
            const when = [row.prefix, m[1]].filter(Boolean).join(' · ')
            const label = [when, t('additional')].filter(Boolean).join(' · ')
            groups.get(subject).push({ label, when, amount: row.amount })
        }
    }
    const guides = []
    for (const [name, rows] of groups) {
        if (new Set(rows.map(row => row.label)).size !== rows.length) continue
        const input = t('consumedLevels', { name })
        const at = x => rows.map(r => [r.label, describe(x * r.amount, true)])
        const step = rows.map(r => t(r.when ? 'levelDuring' : 'levelBase', {
            when: r.when, n: describe(r.amount, true)
        })).join(t('separator'))
        const title = t('heading', { text: t('howMuch', { input, effect: t('additional') }) })
        guides.push(matrix(title, t('perLevel', { name, step }), input, [0, 1, 2, 3, 4], 9999, true, at))
    }
    return guides
}

// Adjacent, explicitly numbered sequences in the same panel give a
// cumulative *example*. It must not make the later moves automatic, or
// sum an enhanced finisher on top of the one it replaces. Unnumbered
// hits, extra on-hit effects and combat modifiers remain outside this sum.
function sequenceTotals(rows, heading) {
    if (rows.some(row => row.condition || row.prefix)) return
    const byField = new Map()
    const chinese = '〇一二三四五六七八九十'
    for (const row of rows) {
        const m = /^(强化)?第([一二三四五六七八九十]|\d+)段(伤害倍率|失衡值|技力恢复|恢复技力)$|^(Enhanced )?SEQ (\d+) (DMG Multiplier|Stagger|SP Recovery)$/i.exec(row.label)
        if (!m) continue
        const kind = m[3] || m[6]
        const name = /倍率|multiplier/i.test(kind) ? 'damage' : /失衡|stagger/i.test(kind) ? 'stagger' : 'sp'
        const slot = m[2] || m[5]
        const index = chinese.includes(slot) ? chinese.indexOf(slot) : Number(slot)
        if (!Number.isInteger(index) || index < 1 || index > 12 || row.percent !== (name === 'damage')
            || !Number.isFinite(row.amount) || row.amount < 0 || !Number.isFinite(row.amount * 12)) return
        if (!byField.has(name)) byField.set(name, { values: [], upgraded: [] })
        const field = byField.get(name)
        const list = m[1] || m[4] ? field.upgraded : field.values
        if (list.some(r => r.index === index)) return
        list.push({ index, amount: row.amount })
    }
    const damage = byField.get('damage')
    const n = damage?.values.length
    if (!(n >= 2) || !damage.values.every((row, i) => row.index === i + 1 && row.amount > 0)) return
    const fields = []
    const extra = []
    for (const name of ['damage', 'stagger', 'sp']) {
        if (!byField.has(name)) continue
        const { values, upgraded } = byField.get(name)
        if (values.length !== n || !values.every((row, i) => row.index === i + 1)) continue
        const totals = []
        for (const row of values) totals.push((totals.at(-1) || 0) + row.amount)
        const pretty = amount => describe(amount, name === 'damage')
        const label = t({ damage: 'sumDamage', stagger: 'sumStagger', sp: 'sumSP' }[name])
        fields.push({ label, name, at: x => pretty(totals[x - 1] || 0) })
        if (upgraded.length === 1 && upgraded[0].index === n) {
            const value = totals[n - 2] + upgraded[0].amount
            extra.push({ label: t('enhanced', { n, label }), name, at: x => x === n ? pretty(value) : '—' })
        }
    }
    const columns = fields.concat(extra)
    const at = x => columns.map(f => [f.label, f.at(x)])
    const input = t('through')
    const samples = Array.from({ length: n }, (_, i) => i + 1)
    const formula = damage.values.map(row => describe(row.amount, true)).join(' + ')
    const parts = [t('sequenceExample', { n, total: fields[0].at(n), formula })]
    if (extra.length) parts.push(t('replaceLast', { n }))
    parts.push(t('sequenceNote'))
    const totals = entries => entries.map(f => t('outcome.' + f.name, { value: f.at(n) })).join(t('separator'))
    const summary = [t('allSegments', { n, total: totals(fields) })]
    if (extra.length) summary.push(t('stronger', { n, total: totals(extra) }))
    return { ...matrix(heading(t('sumTitle')), parts.join(t('join')), input, samples, n, true, at),
        sequence: true, includesSP: fields.some(f => f.name === 'sp'), short: summary.join(t('join')),
        min: 1, initial: n, headers: [input, ...samples.map(i => t('sequenceNumber', { n: i }))] }
}

export function panelExamples(actions, resolved, names = [], group, complete = false) {
    const result = []
    const seen = new Set()
    function add(item) {
        const key = JSON.stringify([item.input, item.rows, item.description])
        if (seen.has(key)) return
        seen.add(key)
        result.push(item)
    }
    const typed = new Set(resolved.map(g => g.kind))
    if (!typed.has('damage') && !typed.has('impact')) {
        for (const item of levelBonuses(actions)) add(item)
    }
    for (const [index, item] of actions.entries()) {
        if (!item.patch?.subDescDataList?.length) continue
        const rows = patchPanel(item.id, item.patch).map(field)
        const name = actions.length > 1 ? names?.[index] : ''
        const heading = text => [name, t('heading', { text })].filter(Boolean).join(' · ')
        const single = actions.length === 1 && (!group?.skillIdList || group.skillIdList.length === 1)
        if (single && !complete && group?.skillGroupType !== 0
            && !['damage', 'channel', 'impact'].some(kind => typed.has(kind))) {
            const sequence = sequenceTotals(rows, heading)
            if (sequence) add(sequence)
        }
        if (single && !typed.has('resource') && !typed.has('lookup')) {
            const example = sequenceExample(rows, group, heading)
            if (example) add(example)
        }
        const pairs = rows.map((row, i) => attributePair(row, rows[i + 1])).filter(Boolean)
        for (const input of new Set(pairs.map(p => p.input))) {
            const fields = pairs.filter(p => p.input === input && !typed.has(p.type))
            if (!fields.length || new Set(fields.map(p => p.label)).size !== fields.length) continue
            if (fields.some(p => !Number.isFinite(p.factor * 10000000 + p.base))) continue
            const examples = fields.map(f => t('formula', {
                effect: f.label, base: num(f.base), input, factor: num(f.factor)
            }))
            add(matrix(heading(t('basedOn', { input, effect: t(fields[0].type) })),
                examples.join(t('join')) + t('approx'), input, [100, 200, 400, 600], 10000000, false,
                x => fields.map(f => [f.label, num(f.base + x * f.factor)])))
        }
        for (const row of rows) {
            const q = quantities(row)
            if (!q || !Number.isFinite(row.amount * 9999)) continue
            if (['bonusDamage', 'bonusEnergy'].includes(q.text) && ['damage', 'resource', 'impact', 'lookup'].some(key => typed.has(key))) continue
            const sameScope = rows.filter(r => !r.condition && r.prefix === row.prefix)
            if (sameScope.filter(r => quantities(r)?.label === q.label).length !== 1) continue
            const caps = q.stacked ? sameScope.filter(r => /^(?:最大叠加层数|max stacks)$/i.test(r.label)
                && Number.isInteger(r.amount) && r.amount > 1 && !r.percent) : []
            const cap = caps.length === 1 ? caps[0].amount : null
            if (cap && (cap > 9999 || !Number.isFinite(cap * row.amount))) continue
            const extra = cap && sameScope.filter(r => /^(?:满层暴击伤害增加|critical dmg boost at max stacks)$/i.test(r.label)
                && r.amount > 0 && r.percent)
            const values = cap ? [...new Set([0, 1, Math.floor(cap / 2), cap - 1, cap])] : [0, 1, 2, 3, 4]
            const lines = [t(q.text, { name: q.name, n: describe(row.amount, row.percent) })]
            if (cap) lines.push(t('limit', { n: cap }))
            if (extra?.length === 1) lines.push(t('atCap', { label: extra[0].label, n: describe(extra[0].amount, true) }))
            lines.push(t(cap ? 'only' : 'unbounded'))
            const label = [row.prefix, q.label].filter(Boolean).join(' · ')
            add(matrix(heading(t('howMuch', { input: q.input, effect: label })),
                lines.join(t('join')), q.input, values, cap || 9999, true, x => [[label, describe(x * row.amount, row.percent)]]))
        }
    }
    return result
}
