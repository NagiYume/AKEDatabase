import { gameTextHtml } from './game-text.js'
import { getCombatGroup, skillIdLabel } from './combat-groups.js'
import { compactConditions, labels as conditionWords } from './combat-effects.js'
import { buffUrl, combatUrl, sourcePath } from './combat-sources.js'

const t = (key, params) => window.akeI18n.t('modules.combat.overview.' + key, params)
const text = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[ch])
const prose = value => value ? `<div class="combatv3-prose">${gameTextHtml(value)}</div>` : ''
const note = value => `<p class="combatv3-overview-note">${text(value)}</p>`
const section = (title, html, meta = '') => html ? `<section class="ake-ui-section">
    <header class="ake-ui-section__header"><h2 class="ake-ui-section__title">${text(title)}</h2>
    ${meta ? `<span class="ake-ui-section__meta">${text(meta)}</span>` : ''}</header>${html}</section>` : ''
const disclosure = (title, content) => `<details class="ake-ui-details">
    <summary>${text(title)}${window.AKEUI.icon('disclosure').outerHTML}</summary>
    <div class="ake-ui-details__body">${content}</div></details>`

// Only compare uniquely identifiable rows. Same labels can occur on several
// different attacks, and a row can split into further variants at another level.
function comparison(rows, baseline, level) {
    const key = row => JSON.stringify([row.conditionId, row.name, row.skillIds])
    const unique = items => {
        const map = new Map()
        for (const row of items) map.set(key(row), map.has(key(row)) ? null : row)
        return map
    }
    const current = unique(rows)
    const other = unique(baseline)
    return row => {
        const ref = other.get(key(row))
        return current.get(key(row)) && ref && ref.value !== row.value && ![ref.value, row.value].includes('—')
            ? t('reference', { level, value: ref.value }) : ''
    }
}

export function combatOverview({ group, skillId, level, levels, patches, metrics, range }) {
    const primary = group.skillIdList?.includes(skillId)
    const owner = primary ? group : { skillIdList: [skillId] }
    const model = getCombatGroup(owner, patches, level, window.hyperlinkConfig)
    const compareLevel = levels[0] === level ? levels.at(-1) : levels[0]
    const other = compareLevel != null && compareLevel !== level ? getCombatGroup(owner, patches, compareLevel).rows : []
    const reference = comparison(model.rows, other, compareLevel)
    const grid = rows => window.AKEUI.metaGrid(rows.map(row => ({
        label: row.name || t('unnamed'), value: row.value || '—', note: reference(row)
    })), { layout: 'auto' })?.outerHTML || ''
    const variants = new Map(model.variants.map(item => [item.id, item]))
    for (const row of model.rows) {
        if (row.conditionId && !variants.has(row.conditionId)) variants.set(row.conditionId, { id: row.conditionId })
    }
    const variantsHtml = [...variants.values()].map((variant, index) =>
        `<article class="combatv3-variant"><h3>${gameTextHtml(variant.name || t('variant', { n: index + 1 }))}</h3>
        ${prose(variant.condition)}${prose(variant.description)}
        ${grid(model.rows.filter(row => row.conditionId === variant.id))}</article>`).join('')
    const terms = model.terms.map(term => disclosure(term.name, prose(term.description))).join('')
    const info = prose(model.description) + (model.unresolvedCount ? note(t('missingValues')) : '')
    const common = grid(model.rows.filter(row => !row.conditionId))
    const costs = window.AKEUI.metaGrid(metrics, { layout: 'auto' })?.outerHTML || ''
    const siblings = primary && owner.skillIdList.length > 1
        ? note(t('groupNote', { n: owner.skillIdList.indexOf(skillId) + 1, count: owner.skillIdList.length })) +
            `<div class="combatv3-group-actions">${owner.skills.filter(item => owner.skillIdList.includes(item.id))
                .map(item => `<button type="button" class="ake-ui-button ake-ui-button--secondary" data-combatv3-action="group-action"
                    data-skill-id="${text(item.id)}" ${item.id === skillId ? 'aria-current="true" aria-disabled="true"' : ''}>${text(item.displayName)}</button>`)
                .join('')}</div>` : ''
    const noGroup = !primary && !info ? note(t('standalone')) : ''
    return `<div class="combatv3-overview">
        ${section(t('description'), info + noGroup + costs)}
        ${section(t('values'), common + variantsHtml, t('level', { level }))}
        ${terms ? disclosure(t('terms', { n: model.terms.length }), terms) : ''}
        ${section(t('range'), range)}
        ${section(t('effects'), siblings + note(t('scope')) +
            `<div data-combat-effects aria-live="polite" aria-busy="true">${note(t('loading'))}</div>`)}
    </div>`
}

export function effectLabel(row, labels, buffNumbers) {
    const { number, damage, cost, action, hidden } = labels
    const join = values => values.filter(Boolean).join(' · ')
    if (row.kind === 'damage') {
        const types = row.damageTypes.map(damage).filter(Boolean).join(' / ')
        const percent = n => number(n * 100) + '%'
        const scales = row.ratios.map(ratio => {
            if (Number.isFinite(ratio.value)) return percent(ratio.value)
            return Number.isFinite(ratio.initial) ? t('baseScale', { value: percent(ratio.initial) }) : ''
        }).filter(Boolean).join(' / ')
        const hasInitial = row.ratios.some(item => item.value == null && Number.isFinite(item.initial))
        const summary = row.times?.length > 1 && scales ? t('each', { value: scales, n: row.times.length }) : scales
        return join([types || (scales ? t('damage') : ''), summary,
            row.poise.length ? t('poise', { value: row.poise.map(number).join(' / ') }) : '',
            hasInitial ? t('adjusted') : row.unresolved || (!scales && !row.poise.length) ? t('damageVaries') : ''])
    }
    if (row.kind === 'buff') {
        if (!row.buffId) return t('dynamicBuff')
        if (!buffNumbers.has(row.buffId)) buffNumbers.set(row.buffId, buffNumbers.size + 1)
        return hidden ? row.buffId : t('apply', { n: buffNumbers.get(row.buffId) })
    }
    if (row.kind === 'heal') return join([t('heal'), row.formula || (row.value == null ? '' : number(row.value))])
    if (row.kind === 'resource') {
        if (row.method === 'breaking') return join([t('breaking'), row.factor == null ? '' : '× ' + number(row.factor)])
        const configured = row.value ?? (row.amount != null && row.coefficient != null
            ? number(row.amount) + ' × ' + number(row.coefficient) : null)
        return join([t(row.method === 'Return' ? 'refund' : 'resource'), cost(row.costType), configured == null ? ''
            : row.percent && typeof configured === 'number' ? number(configured * 100) + '%' : number(configured)])
    }
    if (row.kind === 'status') {
        const key = row.statusKind === 'ignite' ? 'modules.buff.v3.overview.triggers.' : 'modules.combat.overview.status.'
        const value = row.status && window.akeI18n.t(key + row.status, null, row.status)
        return join([t('operations.' + row.statusKind), value])
    }
    return action(row.actionType)
}

// Cache only Buff configuration. Each occurrence can carry different inputs,
// including two calls to the same Buff on a single skill timeline.
export function buffPreview(preview, row, number) {
    const parts = [preview.name]
    if (row?.kind === 'buff' && !row.dynamicId && preview.lifeType === 'Limited') {
        const field = preview.duration
        const input = field?.useBlackboardKey ? row.assignments[field.blackboardKey] : null
        const duration = field?.useBlackboardKey
            ? input?.resolved && !input.dynamic ? input.value : null
            : field?.value ?? field
        if (Number.isFinite(duration) && duration >= 0) parts.push(t('duration', { value: number(duration) }))
    }
    return parts.filter(Boolean).map(part => ' · ' + part).join('')
}

// Compare the underlying attack, not rounded text. Two mutually exclusive
// paths can differ only in sound or VFX. Neither path is an additional hit.
export function groupEffects(rows, words, mergeTimes = true) {
    const cosmetic = new Set(['effectData', 'playHitSound', 'hitSoundData', 'serverActionIndex'])
    const actionKey = row => JSON.stringify([row.skillId, row.target, row.raw, row.common, row.checks,
        row.ratios, row.poise, row.status, row.buffId], (key, value) => cosmetic.has(key) ? undefined : value)
    const pending = new Map()
    const merged = []
    for (const row of rows) {
        if (row.chain.length || row.frame == null || !['damage', 'status'].includes(row.kind)) {
            merged.push(row)
            continue
        }
        const key = actionKey(row)
        let entry = { ...row, key, nodes: [row] }
        while (entry.branches.length) {
            const gate = entry.branches.at(-1)
            if (!pending.has(gate.controller)) pending.set(gate.controller, new Map())
            const slots = pending.get(gate.controller)
            if (!slots.has(key)) slots.set(key, { yes: [], no: [] })
            const pair = slots.get(key)
            const sibling = (gate.success ? pair.no : pair.yes).pop()
            if (!sibling) {
                (gate.success ? pair.yes : pair.no).push(entry)
                break
            }
            sibling.removed = true
            const branches = entry.branches.slice(0, -1)
            entry = { ...entry, branches, nodes: [...sibling.nodes, ...entry.nodes],
                conditions: compactConditions([...entry.common, ...branches.flatMap(b => b.captions)], words),
                checkBuffIds: [...new Set([...entry.checks, ...branches.flatMap(b => b.ids)])] }
        }
        merged.push(entry)
    }
    const groups = []
    let lastAttack = null
    for (const row of merged) {
        if (row.removed) continue
        // A status applied mid-combo has its own row and needn't split an
        // otherwise identical run of attacks. Their intervals can vary.
        if (mergeTimes && row.kind === 'damage' && row.key && !row.branches.length && !row.conditions.length) {
            const times = lastAttack?.times
            const gap = times && row.frame - times.at(-1).frame
            if (lastAttack?.key === row.key && gap > 0) {
                times.push(row)
                continue
            }
            lastAttack = { ...row, times: [row] }
            groups.push(lastAttack)
        } else {
            if (row.kind === 'damage') lastAttack = null
            groups.push(row)
        }
    }
    return groups
}

export function combatEffectList(result, labels) {
    const { level, number, hidden, buffs, skills } = labels
    const buffNumbers = new Map()
    const unknown = new Map()
    const words = conditionWords()
    const effects = groupEffects(result.effects.filter(row => {
        if (row.kind !== 'unknown') return true
        if (!unknown.has(row.actionType)) unknown.set(row.actionType, row)
        return false
    }).sort((a, b) => (a.frame ?? Infinity) - (b.frame ?? Infinity)), words)
    function locate(row, title = t('locate')) {
        return `<button type="button" class="combatv3-inspect" data-combatv3-action="locate-graph"
            data-event-index="${text(row.originEventIndex)}">${text(title)}</button>`
    }
    const indices = new Map(result.effects.map((row, index) => [row, index]))
    function preview(id, row) {
        return `<span data-buff-preview="${text(id)}"${row ? ` data-effect="${indices.get(row)}"` : ''}></span>`
    }
    const entries = effects.map(row => {
        const seconds = frame => number(Math.round(frame * 100 / 30) / 100)
        const repeated = row.times?.length > 1
        const time = row.frame == null ? t('event') : t('seconds', { value: repeated
            ? seconds(row.frame) + '–' + seconds(row.times.at(-1).frame) : seconds(row.frame) })
        const flags = compactConditions([...row.chain.map(step => t('via.' + step.relation)), ...row.conditions], words)
        const effect = effectLabel(row, labels, buffNumbers)
        const phrase = row.kind === 'damage' ? 'damageTo' : row.kind === 'heal' ? 'healFor'
            : ['buff', 'status'].includes(row.kind) ? 'effectOn' : 'affects'
        let heading = text(row.target ? t(phrase, { target: row.target, effect }) : effect)
        const variants = row.ratios?.length === 1 ? row.ratios[0].variants.map(item =>
            `<small>${text(t(repeated ? 'potentialEach' : 'potential', { level: item.level, value: number(item.value * 100) }))}</small>`).join('') : ''
        const nodes = (row.times || [row]).flatMap(item => item.nodes || [item])
        const more = nodes.length > 1 ? disclosure(t('details', { n: nodes.length }),
            `<div class="combatv3-node-list">${nodes.map((item, index) => locate(item,
                t('nodeAt', { n: index + 1, frame: item.frame }))).join('')}</div>`) : ''
        let link = ''
        if (row.buffId && buffs.has(row.buffId)) {
            heading += preview(row.buffId, row)
            const href = row.kind !== 'buff' || row.dynamicId ? combatUrl('v3_buff', row.buffId)
                : buffUrl(row.buffId, row.chain[0]?.skillId || row.skillId, level, sourcePath(row), row.buffIndex)
            link = `<a href="${text(href)}">${text(t('openBuff'))}</a>`
        }
        const checks = row.checkBuffIds.filter(id => buffs.has(id)).map((id, index) =>
            `<a href="${text(combatUrl('v3_buff', id))}">${text(t('check', { n: index + 1 }))}${preview(id)}</a>`).join('')
        if (row.chain.length && skills.has(row.skillId)) {
            const href = combatUrl('v3_skill', row.skillId, { level })
            link += `<a href="${text(href)}">${text(t('openChild'))}</a>`
        }
        const local = row.chain.length && row.localFrame != null
            ? `<small>${text(t('local', { n: row.localFrame }))}</small>` : ''
        return `<li data-kind="${row.kind}"><div class="combatv3-step-time">${text(time)}${local}</div>
            <div class="combatv3-step-effect">
                ${flags.length ? `<div class="combatv3-conditions">${flags.map(f => `<span>${text(f)}</span>`).join('')}</div>` : ''}
                <strong>${heading}</strong>
                ${variants || ''}
                ${more}
                ${checks ? `<div class="combatv3-checks">${checks}</div>` : ''}
                ${hidden && row.chain.length ? `<small>${text(skillIdLabel(row.skillId))}</small>` : ''}
            </div><div class="combatv3-step-links">${link}${locate(row)}</div></li>`
    }).join('')
    const pending = [...unknown.values()].map(row => `<div class="combatv3-step-links">
        ${text(labels.action(row.actionType))}${locate(row)}</div>`).join('')
    const missingBuff = effects.some(row => row.buffId && !buffs.has(row.buffId) || row.checkBuffIds.some(id => !buffs.has(id)))
    const diagnostics = result.incomplete || missingBuff ? note(t('partial')) +
        (pending ? disclosure(t('unknown', { n: unknown.size }), pending) : '') : ''
    const tip = effects.some(row => row.ratios?.some(item => Number.isFinite(item.value) || Number.isFinite(item.initial)))
        ? note(t('multiplierTip')) : ''
    return (entries ? tip + `<ol class="combatv3-steps">${entries}</ol>` : note(t('noEffects'))) + diagnostics
}
