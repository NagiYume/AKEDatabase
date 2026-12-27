import { gamePlainText } from './game-text.js'
import { groupDescription, groupType, levelsFor, t, upgradeRows } from './combact-model.js'
import { formatNumber } from './combact-buffs.js'

export const briefText = (key, params) => t('brief.' + key, params)
const g = (key, params) => t('guideText.' + key, params)
const plain = value => gamePlainText(value).trim()
const distinct = values => [...new Set(values.filter(Boolean))]
const list = value => Array.isArray(value) ? value : []

// split only at a complete sentence, never inside a decimal, tag or condition.
// Rich game text is retained separately so a short reading cannot replace it.
function sentences(source) {
    const lines = plain(source).replace(/\r/g, '').split(/(?<=[。！？])\s*|(?<=[.!?])\s+|\n+/)
    const result = []
    for (const line of lines.map(s => s.trim()).filter(Boolean)) {
        const last = result.at(-1)
        if (last && /[：:]$/.test(last)) result[result.length - 1] += ' ' + line
        else result.push(line)
    }
    return result
}

// Identify a literal activation sentence, not an arbitrary "if" introducing
// bonus damage. Never remove a negative, a threshold or an alternative.
const triggerPattern = /(?:可以|即可|可)(?:发动|發動|施放|释放|施展)[。！.]?$|^(?:can be (?:triggered|activated|used)|triggers? when|trigger condition|combo (?:skill )?trigger)\b/i
const isNote = line => /(?:最多|至多|上限|仅能|只能|必须|无法|不再|不会|不能|优先|每.+最多|提前|打断|失去|主控干员为|only |up to |cannot |does not )/i.test(line)
export function readDescription(description, type) {
    const info = []
    // An info span can itself contain styled terms. Parse the nesting instead
    // of stopping at the first inner closing tag.
    let depth = 0, at = -1
    const source = String(description || '')
    let main = '', start = 0
    for (const tag of source.matchAll(/<[@#][\w.-]+>|<\/>/g)) {
        if (tag[0] === '</>') {
            if (at >= 0 && --depth === 0) {
                info.push(...sentences(source.slice(at, tag.index)))
                start = tag.index + tag[0].length
                at = -1
            }
        } else if (at >= 0) depth++
        else if (tag[0] === '<@ba.info>') {
            main += source.slice(start, tag.index)
            at = tag.index + tag[0].length
            depth = 1
        }
    }
    const lines = sentences(at >= 0 ? source : main + source.slice(start))
    const trigger = type === 3 && triggerPattern.test(lines[0] || '')
        ? lines.shift().replace(/^(?:combo (?:skill )?trigger|trigger condition)\s*[:：]\s*/i, '') : ''
    const notes = at >= 0 ? [] : info
    // A trailing limitation can be called out without detaching prerequisites
    // from their results or losing the order of the other sentences.
    if (lines.length > 1 && isNote(lines.at(-1)) && lines.at(-1).length <= 120) notes.unshift(lines.pop())
    return { trigger, lines, notes: distinct(notes) }
}

export function levelCosts(group, patches, level) {
    const ids = list(group.skillIdList).filter(id => patches[id]?.SkillPatchDataBundle?.length)
    if (!ids.length && group.skillGroupId) ids.push(group.skillGroupId)
    const choices = new Map()
    for (const id of ids) {
        const patch = list(patches[id]?.SkillPatchDataBundle).find(item => item?.level != null && +item.level === +level)
        if (!patch) continue
        const { costType, costValue, coolDown, maxChargeTime } = patch
        // A passive or follow-up action commonly has no separate cost.
        if (!(costValue > 0 || coolDown > 0 || maxChargeTime > 1)) continue
        const parts = []
        if (costValue > 0) parts.push(g(({ 0: 'energy', 1: 'atb' })[costType] || 'cost', { n: formatNumber(costValue) }))
        if (coolDown > 0) parts.push(g('cooldown', { n: formatNumber(coolDown) }))
        if (maxChargeTime > 1) parts.push(briefText('charges', { n: formatNumber(maxChargeTime) }))
        choices.set(JSON.stringify(parts), parts)
    }
    return choices.size > 1 ? [briefText('perMove')] : choices.values().next().value || []
}

// Marked phrases link real sentences. The short headings describe the verb
// attached to the marked phrase. They never replace its condition or amount.
function roleOf(line, match, group) {
    const front = plain(line.slice(0, match.index))
    const tail = plain(line.slice(match.index + match[0].length))
    const clause = front.split(/[，,;；]/).at(-1)
    if (group?.skillGroupType === 3 && triggerPattern.test(plain(line))) return 'trigger'
    if (!front && /^[:：]\s*\S/.test(tail)) return 'definition'
    if (/^(?:状态)?(?:期间|结束时|生效时|消失时|持续时间)/.test(tail)
        || /^状态时/.test(tail) && /(?:每次|当|在)进入$/.test(clause)) return 'active'
    if (/已拥有[一二三四五六七八九十\d]+层$/.test(front) && /^，则[^，。]{0,8}消耗所有层数/.test(tail)
        || /\bhas \d+ stack(?:\(s\)|s)? of$/i.test(front) && /^[^,.]*,\s*(?:then )?consumes? all (?:the )?stacks\b/i.test(tail)) return 'spend'
    if (/(?:粘有|黏有|附有)$/.test(clause) && /^，则[^。]{0,8}将其引爆/.test(tail)) return 'break'
    if (/^(?:造成伤害|命中目标|命中敌人)[后时]|^(?:deals? damage|hits? the (?:target|enemy))\b/i.test(tail)
        || /每存在[一二三四五六七八九十\d]+[枚把个处柄]$/.test(clause)) return 'active'
    if (/^(?:时|后|的概率|所需|的条件)|^(?:when|after|chance)\b/i.test(tail)
        || /(?:不|未|无法|没有|并非|若|每当|如果|免疫|禁止|失去|\b(?:when|if|never|not|no|without|cannot|doesn't|won't|can't)\b)/i.test(clause)) return ''
    if (/(?:初始拥有|初始持有|开场持有|starts? with)(?:[\d一二三四五六七八九十 ]+[层个把枚柄]?)?$/i.test(clause)) return 'initial'
    if (/(?:消耗|耗尽)(?:所有|全部|附近所有|自身|自身所有|[一二三四五六七八九十\d]+层)?$|\bconsum(?:e|es|ing)(?: all)?(?: nearby)?$/i.test(clause)) return 'spend'
    if (/(?:召回|回收|收回)(?:全部|所有)?$|\b(?:recalls?|salvages?|pull(?:s|ing)? back)(?: all)?(?: (?:his|her|their|thrown))?$/i.test(clause)) return 'retrieve'
    if (/(?:获得|积攒|积累|得到)(?:[\d一二三四五六七八九十]+[层个点枚柄])?$|\b(?:gains?|(?:grants?|gives?)(?: [A-Za-z]+){0,3})(?: \d+(?: stacks? of)?)?$/i.test(clause)) return 'gain'
    if (/(?:掷出|丢出|扔出|踢出)(?:[一二三四五六七八九十\d]+[支个处柄把枚颗])?$|\bthrows?(?: an?| \d+)?$/i.test(clause)) return 'deploy'
    if (/(?:召唤|生成|留下|部署|迸射出|创建|设置|拉出|释放)(?:[一二三四五六七八九十\d]+[支个处柄把枚颗])?$|\b(?:create|deploy|generate|summon)s?(?: an?)?$/i.test(clause)) return 'create'
    if (/(?:施加|附着)(?:长时间|短暂的?)?$|\b(?:attach(?:es)?|appl(?:y|ies))$/i.test(clause) && !/^(?:状态)?(?:的|着|在)/.test(tail)) return 'apply'
    if (/(?:击碎|引爆|打破)$|\b(?:shatters?|detonates?)(?: the)?$/i.test(clause)) return 'break'
    if (/(?:切换为|替换为|变为|进入(?:短暂)?|switch(?:es)? to|(?:changed|changes?) to|enters?)$/i.test(clause)) return 'enter'
    if (/^(?:状态)?耗尽后|^(?:的)?(?:层数|数量)|^(?:ends?|stacks?)\b/i.test(tail)) return 'active'
    return ''
}

const setupRoles = ['initial', 'gain', 'create', 'enter', 'deploy', 'apply']
const followRoles = ['spend', 'retrieve', 'break', 'trigger', 'definition', 'active', 'depends']
function compatible(start, finish) {
    if (start.line === finish.line || start.label === finish.label) return false
    if (start.form && finish.form && (start.form !== finish.form || start.condition !== finish.condition)) return false
    if (finish.role === 'retrieve') return ['deploy', 'create', 'initial'].includes(start.role)
    if (finish.role === 'definition') return ['enter', 'create'].includes(start.role)
    return true
}

function connection(term) {
    const cases = term.mentions.flatMap(ref => ref.details.map(d => ({ ...d, label: ref.label, group: ref.group })))
    const starts = cases.filter(d => setupRoles.includes(d.role) && !d.line.includes('—'))
    for (const use of followRoles) {
        for (const finish of cases.filter(d => d.role === use && !d.line.includes('—'))) {
            const start = starts.find(d => compatible(d, finish))
            if (!start) continue
            // Lead with a unique skill mechanic when present. A shared
            // glossary entry can also connect an infliction to a follow-up.
            const priority = followRoles.indexOf(use) + (term.local ? 0 : followRoles.length)
            const title = briefText('questions.' + use, { term: term.caption })
            // Preserve the line that explains a threshold, expiry or
            // exception directly under the move it qualifies. A different
            // form of the same skill cannot contribute its restrictions.
            const steps = [start, finish].map(step => {
                const notes = term.local && step.group ? cases.filter(other =>
                    other.group === step.group && other.form === step.form && other.condition === step.condition
                    && other.line !== step.line && !other.line.includes('—')
                    && (isNote(other.line) || /(?:若|如果|额外|消失时|消耗了|耗尽|达到|\bif\b|extra|additional|expire[sd]?|consume[ds]?)/i.test(other.line)))
                    .map(other => other.line).slice(0, 2) : []
                return { ...step, notes }
            })
            return { title, steps, priority, key: term.key }
        }
    }
    return null
}

function references(sources) {
    const byTerm = new Map()
    for (const { id, label, source, group, condition, form } of sources) {
        const sentences = source.split(/(?<=[。！？])\s*|(?<=[.!?])\s+|\r?\n+/)
        for (const [index, raw] of sentences.entries()) {
            if (!raw.includes('<')) continue
            const line = plain(raw)
            const next = sentences[index + 1]
            const costOnly = /^.+?[：:]\s*(?:消耗\d+(?:点)?技力|costs? \d+ SP)[。.！]$/i.test(line)
            for (const match of raw.matchAll(/<(@ba\.key|#[\w.-]+)>([^<>]+)<\/>/g)) {
                const caption = plain(match[2])
                if (!caption || !/\p{L}/u.test(caption) || useVerb.test(caption)) continue
                const local = match[1] === '@ba.key'
                const key = local ? match[1] + '/' + caption : match[1]
                if (!byTerm.has(key)) byTerm.set(key, { key, caption, local, mentions: new Map() })
                const term = byTerm.get(key)
                if (!term.mentions.has(id)) term.mentions.set(id, { label, group, details: [] })
                const { details } = term.mentions.get(id)
                const role = local ? roleOf(raw, match, group) : glossaryRole(raw, match, group)
                const body = role === 'definition' && costOnly && next && !next.includes('<@ba.key>')
                    ? line + window.akeI18n.t('modules.combat.prose.sentenceSpace') + plain(next) : line
                const text = condition ? [plain(condition), body].join(' ') : body
                const same = details.find(d => d.line === text)
                if (!same) details.push({ line: text, role, form, condition: plain(condition) })
                else if (role && (!same.role || role === 'spend')) same.role = role
            }
        }
    }
    return [...byTerm.values()].map(item => ({ ...item, mentions: [...item.mentions.values()] }))
        .filter(item => item.mentions.length > 1 && item.mentions.some(m => m.group))
        .sort((a, b) => Number(b.local) - Number(a.local) || b.mentions.length - a.mentions.length)
}

// Use the table's own row labels for the preview. Ranking affects order
// only, never the values or which records survive in the full description.
export function panelFact(label, value) {
    const name = plain(label)
    const amount = plain(value)
    const timed = /[（(](?:秒|s|sec(?:onds?)?)[）)]$/i
    const resource = /^(.*?)(恢复|获得|返还)(技力|终结技能量)$/.exec(name)
    let text = [name, amount].join(' ')
    let priority = 0
    if (timed.test(name) && /^[\d.,]+$/.test(amount)) {
        text = name.replace(timed, '').trim() + ' ' + briefText('seconds', { n: amount })
        priority = 2
    }
    if (resource && /^[\d.,]+$/.test(amount)) {
        text = briefText('recovery', { prefix: resource[1], verb: resource[2], resource: resource[3], n: amount })
    }
    if (/每层|每点|上限|增幅|脆弱|护盾|额外|强化|治疗|庇护|冷却|per stack|per point|susceptibility|amplif|shield|heal|bonus|cooldown/i.test(name)) priority = 3
    if (/技力|终结技能量|SP (?:Recovery|Gain|Restored)|Ultimate Energy/i.test(name)) priority = 4
    if (/^(伤害倍率|DMG Multiplier)$/i.test(name)) priority = 1
    return { label: name, value: amount, text, priority }
}

export function describeGroup(group, patches, level, strike) {
    const model = groupDescription(group, patches, level, strike)
    const reading = readDescription(model.description, group.skillGroupType)
    const forms = model.variants.map((entry, i) => ({
        ...entry, title: plain(entry.name) || t('variant', { n: i + 1 }),
        ...readDescription(entry.description, group.skillGroupType)
    }))
    const hints = model.common.map(row => panelFact(row.name, row.value))
        .filter(row => row.label && row.value && !row.value.includes('—'))
        .sort((a, b) => b.priority - a.priority)
    return { ...model, ...reading, group, label: groupType(group), forms, hints, costs: levelCosts(group, patches, level) }
}

// Keep the exact official sentence in the source panel. At the point of
// use the trigger can read like a follow-up to the player's last action.
export function activationLine(source) {
    if (!source || !/可以发动。?$/.test(source)) return source
    const requirement = source.replace(/可以发动。?$/, '')
    if (!requirement || requirement.includes('—')) return source
    if (/[时后]$/.test(requirement)) {
        const setup = /^在([^，。]+)的情况下，(.+[时后])$/.exec(requirement)
        const condition = (setup?.[2] || requirement).replace(/^当(?=有|主控|敌人)/, '')
        return setup ? briefText('prerequisite', { setup: setup[1], condition })
            : briefText('follow', { condition })
    }
    return briefText('canFollow', { condition: requirement })
}

// A matching word alone does not establish a source. Use the same glossary
// key in the actual trigger and in a positive application clause. The
// original sentence is the evidence, including other required conditions.
const keywords = /<#([\w.-]+)>([^<>]+)<\/>/g
const excluded = /(?:不处于|未处于|没有|不带有|无法|不是|未被|免疫|\b(?:not|no|without|lacks?|neither|except|isn't)\b)/i
const useVerb = /^(?:消耗|吸收|consum(?:e|ed|ption)|absorb(?:ed)?|absorption)$/i
const delivery = /(?:施加|造成|触发)(?:短暂的?|一段时间的|[0-9]+层|一[次层]|额外的)?$|\b(?:appl(?:y|ies|ying)|inflicts?|inflicting|triggers?|triggering|deals?|dealing)(?: (?:a|an|brief|short|\d+ stacks? of))*$/i
const consume = /(?:消耗|吸收)(?:掉|其|目标|敌人|身上|附近|所有|全部|的|\d+层)*$|\b(?:consum(?:e|es|ing)|absorb(?:s|ing)?)(?: (?:all|the|target's|enemy's|stacks? of|\d+ stacks? of))*$/i
const notApplied = /(?:被|并非|不会|不再|未能|不能|无法|禁止|停止|免疫|避免|不|未)(?:强制|继续|额外|再次)?(?:施加|造成|触发|消耗|吸收)|\b(?:if|when|unless|never|not|cannot|without)\b[^,.]*$/i

// Keep a complete line of the glossary. A formula with inline icons
// cannot be copied as plain text without losing some of its operands.
function termDefinition(id) {
    const raw = window.AKEV3.text(window.hyperlinkConfig?.[id]?.desc, '')
    const lead = raw.split(/[\r\n]/, 1)[0]
    if (/<image\b|[{}]/i.test(lead)) return ''
    return plain(lead)
}

function comboTerms(entry) {
    if (!entry.trigger) return []
    const line = entry.description.split(/。|\n|(?<=[!?\.])\s+/)[0]
    if (excluded.test(plain(line))) return []
    const seen = new Map()
    for (const match of line.matchAll(keywords)) {
        const [, id, word] = match
        const name = plain(word)
        if (!name || useVerb.test(name) || !entry.trigger.includes(name) || !window.hyperlinkConfig?.[id]) continue
        const before = plain(line.slice(0, match.index))
        const after = plain(line.slice(match.index + match[0].length))
        const used = /(?:消耗|吸收)$|\b(?:consume|absorb)(?:s|d)?$/i.test(before)
            || /^(?:状态)?(?:或[^，。]{1,12})?被(?:消耗|吸收)|^(?:or [\w ]+ )?(?:is |are |gets? )?(?:consumed|absorbed)/i.test(after)
        seen.set(id, { id, name, definition: termDefinition(id), used: used || !!seen.get(id)?.used })
    }
    return [...seen.values()]
}

// A class is proven by an explicit list or an "X is a type of Y"
// definition. Other mentions (including reactions) do not imply membership.
function glossaryFor(candidates) {
    const possible = new Map()
    const add = (child, parent) => {
        if (!possible.has(child)) possible.set(child, new Set())
        possible.get(child).add(parent)
    }
    for (const id of candidates.keys()) {
        add(id, id)
        const desc = window.AKEV3.text(window.hyperlinkConfig?.[id]?.desc, '')
        const members = /(?:包含|包括|\b(?:they )?include(?:s)?\b)[:： ]*((?:<#[\w.-]+>[^<>]+<\/>(?:[,、，及和或 ]*(?:and |or )?)?)+)/i.exec(desc)
        if (members) for (const [, member] of members[1].matchAll(keywords)) add(member, id)
    }
    const checked = new Set()
    return id => {
        if (!checked.has(id)) {
            checked.add(id)
            const desc = window.AKEV3.text(window.hyperlinkConfig?.[id]?.desc, '')
            const pair = /^<@([\w.-]+)>[^<>]+<\/>\s*(?:是一种|is (?:a )?(?:type|form) of )\s*<#([\w.-]+)>/i.exec(desc)
            if (pair?.[1] === id && candidates.has(pair[2])) add(id, pair[2])
        }
        return possible.get(id)
    }
}

function actionOf(line, match) {
    const before = line.slice(0, match.index)
    // The verb may also govern the second member of a marked-up list.
    const adjacent = before.replace(/(?:<[@#][\w.-]+>[^<>]+<\/>\s*(?:和|与|、|and |, ))+$/i, '')
    const clause = plain(adjacent).split(/[，,;；]/).at(-1).trim()
    if (notApplied.test(clause) || /^(?:若|如果|每当|当)/.test(clause) && !/[时后]/.test(clause)) return
    const after = plain(line.slice(match.index + match[0].length))
    if (/^(?:(?:与|和|或|、)[^，。]{1,12})?(?:状态)?(?:时|后|可触发|会触发|将触发)(?!续)/.test(after)
        || /^(?:施加|强制施加|造成|触发|消耗|吸收)$/.test(plain(adjacent)) && /^(?:和[^，。]{1,10})?(?:可|会|将)/.test(after)) return
    if (consume.test(clause)) return 'consume'
    if (delivery.test(clause)) return 'apply'
}

// Global glossary entries describe common mechanics. A reference in a
// condition is not evidence that the move actually applies the effect.
// Keep both original sentences, including limits and negative clauses.
function glossaryRole(raw, match, group) {
    if (!group || !window.hyperlinkConfig?.[match[1].slice(1)]) return ''
    const line = plain(raw)
    if (group.skillGroupType === 3 && triggerPattern.test(line)) return excluded.test(line) ? '' : 'trigger'
    const operation = actionOf(raw, match)
    if (operation === 'apply') return 'apply'
    if (operation === 'consume') return 'spend'
    const clause = plain(raw.slice(0, match.index)).split(/[，,;；]/).at(-1)
    if (excluded.test(clause)) return ''
    if (/(?:若|如果|当|对|命中)[^，。]{0,22}(?:处于|带有|附有|已拥有|已经拥有)(?:[一二三四五六七八九十\d]+层(?:及以上)?)?$/.test(clause)
        || /\b(?:if|when|against|targets?)\b.{0,48}\b(?:affected by|with|under|in a state of|suffering from)$/i.test(clause)) return 'depends'
    return ''
}

export function applicationExamples(terms, roster, patches, level, selectedId, comboGroup) {
    const candidates = new Map(terms.map(item => [item.id, item]))
    if (!candidates.size) return []
    const contains = glossaryFor(candidates)
    const matches = new Map()
    const delivered = new Set()
    for (const owner of roster) {
        for (const group of owner.groups) {
            if (selectedId === owner.id && group.key === comboGroup.key) continue
            const relevant = Object.keys(group).some(field => {
                if (field !== 'desc' && !/^conditionPostDesc\d+$/.test(field)) return false
                const raw = window.AKEV3.text(group[field], '')
                return raw.includes('<#') && [...raw.matchAll(keywords)].some(([, id]) => contains(id))
            })
            if (!relevant) continue
            const levels = levelsFor(group, patches)
            if (levels.length && !levels.includes(level)) continue
            const model = groupDescription(group, patches, level)
            for (const form of [model, ...model.variants]) {
                if (!form.description) continue
                const condition = plain(form.condition || '')
                if (condition.includes('—')) continue
                const lines = form.description.split(/。|\n|(?<=[!?\.])\s+/)
                for (const line of lines) {
                    const sentence = plain(line)
                    if (!sentence || sentence.includes('—') || triggerPattern.test(sentence)) continue
                    for (const match of line.matchAll(keywords)) {
                        const parents = contains(match[1])
                        if (!parents) continue
                        const action = actionOf(line, match)
                        if (!action) continue
                        for (const id of parents) {
                            const candidate = candidates.get(id)
                            if (action === 'consume' && !candidate.used) continue
                            const key = JSON.stringify([id, action, owner.id, group.key, form.id])
                            if (delivered.has(key)) continue
                            delivered.add(key)
                            const groupId = JSON.stringify([id, action])
                            if (!matches.has(groupId)) matches.set(groupId, { ...candidate, key: groupId, action, examples: [] })
                            const label = [groupType(group), form.id && plain(form.name)].filter(Boolean).join(' · ')
                            matches.get(groupId).examples.push({ owner: owner.id, name: owner.name, group, condition, label,
                                line: sentence + (/[\u4e00-\u9fff]$/.test(sentence) ? '。' : '') })
                        }
                    }
                }
            }
        }
    }
    for (const item of matches.values()) {
        item.examples.sort((a, b) => Number(b.owner === selectedId) - Number(a.owner === selectedId))
    }
    return [...matches.values()].sort((a, b) => Number(b.action === 'consume') - Number(a.action === 'consume'))
}

export function characterBrief(row, tables, level) {
    const groups = row.groups.map(group => describeGroup(group, tables.SkillPatchTable, level))
    const upgrades = upgradeRows({ row, tables })
    const talents = new Map()
    for (const upgrade of upgrades) {
        if (!upgrade.talent || !upgrade.description) continue
        const key = upgrade.talent.index ?? upgrade.id
        if (!talents.has(key) || talents.get(key).talent.level < upgrade.talent.level) talents.set(key, upgrade)
    }
    const highest = [...talents.values()]
    const triggers = groups.flatMap(entry => [
        { group: entry.group, title: entry.group.title, text: activationLine(entry.trigger), costs: entry.costs, terms: comboTerms(entry) },
        ...entry.forms.map(form => ({ group: entry.group, title: form.title, text: activationLine(form.trigger),
            condition: plain(form.condition), costs: entry.costs, terms: comboTerms(form) }))
    ]).filter(entry => entry.text)
    const sources = [
        ...groups.flatMap(entry => [
            { id: entry.group.key, label: entry.label, source: entry.description, group: entry.group },
            ...entry.forms.map(form => ({
                id: JSON.stringify([entry.group.key, form.id]), label: entry.label + ' · ' + form.title,
                source: form.description, form: form.id, condition: form.condition, group: entry.group
            }))
        ]),
        ...highest.map(u => ({ id: u, label: u.name, source: u.description }))
    ]
    const threads = references(sources)
    const focus = threads.map(connection).filter(Boolean).sort((a, b) => a.priority - b.priority)[0]
    return { groups, highest, triggers, upgrades, threads, focus }
}

// By default show what the last level changes relative to the preceding
// level. Keep each conditional form and every action's panel independent.
export function levelChanges(group, patches, from, to) {
    const collect = level => {
        const model = groupDescription(group, patches, level)
        const map = new Map()
        for (const row of model.rows) {
            const label = plain(row.name)
            if (!label || !row.value || row.value.includes('—')) continue
            const key = JSON.stringify([row.skillIds, row.conditionId, label])
            const form = model.variants.find(entry => entry.id === row.conditionId)
            map.set(key, map.has(key) ? null : { label, form: plain(form?.name), value: plain(row.value) })
        }
        for (const id of list(group.skillIdList)) {
            const patch = list(patches[id]?.SkillPatchDataBundle).find(p => p?.level != null && +p.level === +level)
            if (!patch) continue
            for (const field of ['coolDown', 'costValue', 'maxChargeTime']) {
                const n = patch[field]
                if (!Number.isFinite(n)) continue
                const key = JSON.stringify([id, field, field === 'costValue' ? patch.costType : null])
                const label = field === 'coolDown' ? 'cooldown' : field === 'costValue' ? 'cost' : 'maxCharges'
                const value = field === 'coolDown' ? briefText('seconds', { n: formatNumber(n) }) : formatNumber(n)
                map.set(key, { label: briefText(label), value })
            }
        }
        return map
    }
    if (from == null || to == null || from === to) return []
    const current = collect(to)
    const changes = []
    for (const [key, start] of collect(from)) {
        const end = current.get(key)
        if (start && end && start.value !== end.value) {
            changes.push({ key, label: end.label, form: end.form, from: start.value, to: end.value })
        }
    }
    return changes
}

export function allLevels(row, patches) {
    return [...new Set(row.groups.flatMap(group => levelsFor(group, patches)))].sort((a, b) => a - b)
}
