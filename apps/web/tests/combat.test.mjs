// Run with node --test apps/web/tests/combat.test.mjs.
// No game installation, CDN, character list or fixture copied from a live character.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import initializeSkills from '../src/runtime/skill-data.js'
import initializeBuffs from '../src/runtime/buff-data.js'
import { describeBuff } from '../src/runtime/combact-buffs.js'
import { actionSummary, analyzeSelection, inspectorGuide } from '../src/runtime/combact-model.js'
import { analyzeGroup } from '../src/runtime/combact-data.js'
import { createBuffReader } from '../src/runtime/combat-links.js'
import { applicationExamples, characterBrief, levelChanges, readDescription } from '../src/runtime/combact-brief.js'
import { evaluateSequence, formulaValue, linearParts } from '../src/runtime/combat-formulas.js'
import { healingGuide } from '../src/runtime/combact-scaling.js'
import { basicPanel, panelExamples } from '../src/runtime/combat-panel.js'
import { combatValues } from '../src/runtime/combat-values.js'
import { conditionSequence, labels } from '../src/runtime/combat-effects.js'
import { getCombatGroup, interpolate } from '../src/runtime/combat-groups.js'
import { findBuffSources, getBuffSource, buffUrl } from '../src/runtime/combat-sources.js'
import { trainingFor, featuredStage } from '../src/runtime/combat-training.js'
import { getBuffTitle, prepareBuffAttributes } from '../src/runtime/buff-title.js'
import { sharedLoad } from '../src/runtime/shared-request.js'

const read = file => JSON.parse(readFileSync(new URL('../public/public/' + file + '.json', import.meta.url), 'utf8'))
const json = { CH: read('CH/i18n'), EN: read('EN/i18n') }
const text = (value, fallback = '') => (typeof value === 'object' ? value?.text : value) || fallback
const literal = value => ({ useBlackboardKey: false, value })
const ref = blackboardKey => ({ useBlackboardKey: true, blackboardKey, value: 999 })
const target = targetSource => ({ targetSource })
const action = (type, data) => ({ $type: 'Beyond.Gameplay.Core.' + type + '+Data, Gameplay.Beyond', isEnable: true, ...data })
const sequence = (...actionData) => ({ actionData })
const track = (frame, ...actions) => ({ _startFrame: frame, _endFrame: frame + 1, _sequenceActionData: sequence(...actions) })
const skill = (skillId, ...timelineActions) => ({ skillId, durationFrame: 90, skillSpecification: 'CharacterNormalSkill',
    castType: 'Active', blackboard: [], actionGroupData: { timelineActions } })
const damage = operand => action('DamageAction', { targetSettings: target('Target'), damageUnits: [
    { damageType: 'Natural', damageAttributeType: 'Hp', simpleCalculation: true, atkScale: operand }
] })
const stack = (key, id, on = 'Owner') => action('SaveBuffStackNumAdvanced', {
    key, checkTarget: target(on), buffStackNumType: 'BuffCount', buffSettings: { checkType: 'Id', buffIdList: [id] }
})
const math = (key, a, operation, b) => action('SimpleCalcBBAction', { key, value1: a, value2: b, operation })
const apply = (buffId, assignItems = [], source = 'Owner') => action('CreateBuffAction', {
    count: literal(1), targetSettings: target(source), buffs: [{ buffId, assignBlackboard: true, assignItems }]
})
const assign = (targetKey, inputValueKey) => ({ useDirectValue: false, targetKey, inputValueKey })
const constant = (targetKey, numericValue) => ({ targetKey, numericValue, useDirectValue: true, directValueType: 'Numeric' })
const buff = (id, actions = []) => ({
    id, blackboard: [], lifeType: 'Limited', duration: literal(6), stackingSettings: { stackingType: 'Unique' },
    buffEventAction: [{ buffEvent: 'DuringBuffEnable', actions }]
})
const projectile = (id, assignItems = []) => action('LaunchProjectile', {
    castSkillOnHit: true, projectileSkillId: id, assignItems, assignBlackboard: true, targetSettings: target('Target')
})
let lang = 'CH', dataset
const t = (key, params, fallback) => String(key.split('.').reduce((o, k) => o?.[k], json[lang].messages) ?? fallback ?? key)
    .replace(/\{(\w+)\}/g, (m, k) => params?.[k] ?? m)
globalThis.document = { createElement: () => ({ content: {}, set innerHTML(html) { this.content.textContent = html.replace(/<[^>]*>/g, '') } }) }
globalThis.window = {
    location: { href: 'https://example.invalid/' }, __akeRouter: { entryUrl: (plugin, id) => '?plugin=' + plugin + '&id=' + id },
    akeI18n: { t, scope: key => (k, p, f) => t(key + '.' + k, p, f), getLanguage: () => lang,
        getLanguageInfo: () => ({ htmlLang: lang === 'CH' ? 'zh-CN' : 'en' }) },
    AKEV3: { text, table: async key => dataset?.tables[key] || {} },
    akeData: { getConfig: () => ({ showHidden: false }) }, akeLoadMaps: async () => read(lang + '/maps'),
    hyperlinkConfig: {}, akeAssetIndex: { listJsonFiles: async kind => [...(kind === 'SkillData' ? dataset.skills : dataset.buffs).values()] },
    akeFetch: async (url, { signal } = {}) => {
        signal?.throwIfAborted()
        dataset.reads.set(url, (dataset.reads.get(url) || 0) + 1)
        return { ok: dataset.files.has(url), json: async () => structuredClone(dataset.files.get(url)) }
    }
}
initializeSkills()
initializeBuffs()
await prepareBuffAttributes()

function fresh(seed = 'any') {
    const [id, key, move, status, base, per, counter, result] = Array.from({ length: 8 }, (_, i) => seed + '_' + (13 + i * 7))
    const group = { key, title: '潮声', name: { text: '潮声' }, desc: { text: '造成自然伤害。' },
        skillGroupType: 1, skillGroupId: key, skillIdList: [move] }
    const row = { id, name: seed, groups: [group] }
    const patches = [1, 7].map(level => ({
        skillId: move, level, costType: 1, costValue: 70,
        blackboard: [{ key: base, value: 1 }, { key: per, value: level === 1 ? 0.2 : 0.4 }],
        subDescDataList: [{ name: { text: '每层倍率' }, desc: { text: '{' + per + ':0%}' } }]
    }))
    const tables = {
        CharGrowthTable: { [id]: { name: { text: seed }, skillGroupMap: { [key]: group } } },
        CharacterTable: { [id]: { name: { text: seed } } }, SkillPatchTable: { [move]: { SkillPatchDataBundle: patches } },
        CharacterPotentialTable: {}, PotentialTalentEffectTable: {}
    }
    const files = new Map(), reads = new Map(), skills = new Map(), buffs = new Map(), issues = []
    const insert = (index, id, raw) => {
        const contentFile = (index === skills ? 's/' : 'b/') + id
        index.set(id, { id, contentFile })
        files.set(contentFile, raw)
    }
    const root = skill(move, track(4, stack(counter, status), math(result, ref(counter), 'Multiply', ref(per)),
        math(result, ref(result), 'Add', ref(base)), damage(ref(result))))
    root.blackboard = [base, per, counter, result].map(key => ({ key, valueDouble: 0, isDynamic: [counter, result].includes(key) }))
    insert(skills, move, root)
    insert(buffs, status, { ...buff(status), stackingSettings: { stackingType: 'Stack', maxStackCnt: 5 } })
    dataset = { row, group, move, status, base, per, root, insert, tables, reads, files, skills, buffs, issues,
        level: 7, signal: new AbortController().signal, issue: (...args) => issues.push(args) }
    return dataset
}

test('numeric placeholders preserve signs, optional decimals and ambiguity without evaluating code', () => {
    const inputs = new Map([['rate', 0.025], ['0,0', 2], ['dupe', null], ['zero', 0]])
    const unknown = new Set()
    assert.equal(interpolate('{-rate:0.##%} {rate*2:0%} {0,0+1} {zero:0.0}', inputs), '-2.5% 5% 3 0.0')
    assert.equal(interpolate('{dupe} {1/0} {globalThis.test()} {missing}', inputs, unknown), '— — — —')
    assert.equal(unknown.size, 4)
})

test('the same unseen kit parses with unrelated IDs and operands, without training or a named mechanic', async () => {
    for (const seed of ['delta', 'unrelated_998', 'z9']) {
        const data = fresh(seed)
        const brief = characterBrief(data.row, data.tables, 7)
        assert.equal(brief.groups[0].hints[0].value, '40%')
        assert.equal(levelChanges(data.group, data.tables.SkillPatchTable, 1, 7)[0].from, '20%')
        assert.equal(trainingFor(data.row.id, data.tables).stages.length, 0)
        const { guide, statuses } = await analyzeSelection(data)
        assert.deepEqual(data.issues, [])
        assert.equal(guide.headline, null)
        const [calc] = guide.scaling
        assert.equal(calc.max, 5)
        assert.equal(calc.sample(3)[0][1], '220%')
        assert.equal(statuses[0].id, data.status)
        assert.equal((await analyzeSelection({ ...data, level: 1 })).guide.scaling[0].sample(3)[0][1], '160%')
        assert.doesNotMatch(JSON.stringify(guide.scaling), new RegExp(data.move))
    }
})

test('only explicit training relationships are eligible and a missing step stays visible', () => {
    const issues = []
    const data = fresh()
    const tables = { ...data.tables, CharId2DungeonIdTable: { [data.row.id]: 'lesson' },
        DungeonTable: { lesson: { relatedCharId: data.row.id, dungeonDesc: { text: '读说明' } } },
        DungeonCharTutorialTable: { lesson: { tutorialStageData: [{ stepIds: ['a', 'b', 'missing'] }, { stepIds: ['a', 'b'] }] } },
        DungeonCharTutorialStepTable: { a: { stepDesc: '出招' }, b: { stepDesc: '出招' } } }
    const res = trainingFor(data.row.id, tables, (...e) => issues.push(e))
    assert.equal(featuredStage(res.stages), 1)
    assert.equal(res.stages[0].steps.length, 2)
    assert.equal(res.stages[0].steps[1].missing, true)
    assert.equal(issues[0][0], 'missing-instruction')
    tables.DungeonTable.lesson.relatedCharId = 'different'
    assert.equal(trainingFor(data.row.id, tables).intro, '')
})

test('activation sentences and rich-text notes keep prerequisites and limits', () => {
    const model = readDescription('目标满血时可以发动。恢复生命。<@ba.info>最多<@ba.key>两次</>。</>', 3)
    assert.equal(model.trigger, '目标满血时可以发动。')
    assert.deepEqual(model.notes, ['最多两次。'])
    assert.deepEqual(model.lines, ['恢复生命。'])
    assert.equal(readDescription('COMBO TRIGGER: A hit lands. Deal damage.', 3).trigger, 'A hit lands.')
    assert.equal(readDescription('目标满血时可以发动。', 1).trigger, '')
})

test('same child, two launches, distinct inherited amounts. Disabled slots and cycles cannot silently add hits', async () => {
    const d = fresh()
    const child = 'unrelatedFlight'
    const copy = projectile(child, [constant('response', 0.75)])
    copy.castSkillOnBlock = false
    copy.skillIdOnBlock = 'notLoaded'
    const repeated = projectile(child, [constant('response', 1.25)])
    d.root.actionGroupData.timelineActions = [track(3, copy), track(8, repeated), track(10, { ...copy, isEnable: false })]
    const b = skill(child, track(0, damage(ref('response')), action('CastSkill', { skillId: d.move })))
    b.blackboard.push({ key: 'response', valueDouble: 27 })
    d.insert(d.skills, child, b)
    const model = await analyzeSelection(d)
    const hits = model.actions[0].steps.filter(step => step.kind === 'damage')
    assert.equal(hits.length, 2)
    assert.match(hits[0].title, /75%/)
    assert.match(hits[1].title, /125%/)
    assert.equal(d.reads.get('s/' + child), 1)
    assert.ok(d.issues.some(([code]) => code === 'CYCLE'))
    assert.ok(!d.issues.some(([code]) => code === 'MISSING_SKILL'))
    assert.equal(model.guide.headline, null)
})

test('a delayed projectile keeps the source level and potential, with no dependence on the child filename', async () => {
    const d = fresh()
    const [timer, arrow] = ['late', 'arbitrary']
    const schedule = action('DelayTriggerAction', { ...Object.fromEntries(Object.entries(apply(timer)).filter(([k]) => k !== '$type')),
        inheritSourceSkillCastInfo: true })
    d.root.actionGroupData.timelineActions = [track(8, schedule)]
    const fire = action('ExecuteDelayTriggerBuffActions', { actions: sequence(projectile(arrow)) })
    d.insert(d.buffs, timer, { ...buff(timer), buffEventAction: [{ buffEvent: 'OnBuffTrigger', actions: [sequence(fire)] }],
        waitFirstTriggerInterval: true, triggerInterval: literal(0.5), maxTriggerCnt: literal(1) })
    const child = skill(arrow, track(0, damage(ref(d.per)), action('ObtainCostAction', {
        costType: 'Atb', costValue: ref(d.base), atbGainMethod: 'Gain', coefficient: literal(2)
    })))
    child.blackboard = [{ key: d.per, valueDouble: 5 }, { key: d.base, valueDouble: 70 }]
    d.insert(d.skills, arrow, child)
    d.tables.CharacterPotentialTable[d.row.id] = { potentialUnlockBundle: [{ level: 4, potentialEffectId: 'g' }] }
    d.tables.PotentialTalentEffectTable.g = { dataList: [d.per, d.base].map(bbKey => ({
        skillBbModifier: { skillId: d.move, bbKey, modifyType: 2, floatValue: 1.5 }
    })) }
    const out = await analyzeSelection(d)
    assert.deepEqual(d.issues, [])
    const { triggered, hit } = out.guide.items[0]
    assert.equal(hit, null)
    assert.equal(triggered.length, 1)
    const wording = triggered[0].lines.join(' ')
    assert.match(wording, /40%.*潜能 4.*60%/)
    assert.match(wording, /恢复 2 点技力.*潜能 4.*3 点技力/)
    assert.match(triggered[0].lead, /0.5/)
    assert.equal(d.reads.get('b/' + timer), 1)
})

test('an applied child status inherits only explicit arguments, with its health check and verifiable source', async () => {
    const d = fresh()
    const parent = 'life', next = 'after', lookalike = 'mentioned'
    d.root.actionGroupData.timelineActions = [track(0, apply(parent, [assign('strength', d.per)]))]
    const gate = action('CheckHp', { hpOwner: target('Owner'), compare: 'GE', isRatio: true, value: literal(1) })
    const unrelated = action('CheckBuffStackNum', { checkTarget: target('Owner'), buffId: { buffId: lookalike },
        compareType: 'GE', value: literal(1) })
    d.insert(d.buffs, parent, { ...buff(parent, [sequence(gate, apply(next, [assign('effectRate', 'strength')])), sequence(unrelated)]),
        blackboard: [{ key: 'strength', valueDouble: 77 }] })
    d.insert(d.buffs, next, { ...buff(next, [sequence(action('EnhancedAction', {
        target: target('Owner'), rate: ref('effectRate'), duration: literal(9), subType: 'Spell'
    }))]), blackboard: [{ key: 'effectRate', valueDouble: 9 }] })
    d.insert(d.buffs, lookalike, buff(lookalike, [sequence(action('EnhancedAction', {
        rate: literal(0.87), subType: 'Fire', target: target('Owner')
    }))]))
    const out = await analyzeSelection(d)
    const benefits = out.guide.items[0].benefits
    assert.equal(benefits.length, 1)
    assert.match(benefits[0].line, /40%.*9 秒/)
    assert.match(benefits[0].lead, /满血/)
    const origin = out.statuses.find(row => row.id === next).variants[0].origin
    const params = new URL(buffUrl(next, origin.skill, origin.level, origin.path, origin.index)).searchParams
    params.set('effectRate', '100')
    const current = await getBuffSource(next, params)
    assert.equal(current.assignments.effectRate.value, 0.4)
    assert.ok(current.conditions.some(c => c.includes('满血')))
    params.set('fromLevel', 1)
    assert.equal((await getBuffSource(next, params)).assignments.effectRate.value, 0.2)
    assert.equal(await getBuffSource(lookalike, params), null)
    params.set('fromPath', '{"root":"spoof","via":[["a","b"]]}')
    assert.equal(await getBuffSource(next, params), null)
    const sources = await findBuffSources(next, { characterId: d.row.id })
    assert.equal(sources.length, 1)
    assert.equal(sources[0].path, current.path)
    assert.equal((await findBuffSources(lookalike, { characterId: d.row.id })).length, 0)
})

test('one status reached through different requirements keeps both trigger routes', async () => {
    const d = fresh('routes')
    const gate = amount => action('IfElseAction', {
        alwaysNext: true, conditionAction: sequence(action('CheckHp', {
            hpOwner: target('Owner'), compare: 'LT', value: literal(amount), isRatio: true
        })), succeedActions: sequence(apply(d.status))
    })
    d.root.actionGroupData.timelineActions = [track(0, gate(0.4)), track(31, gate(0.8))]
    d.insert(d.buffs, d.status, buff(d.status, [sequence(action('HealAction', {
        target: target('Owner'), healCalculation: action('DefiniteValueCalculation', { value: literal(120) })
    }))]))
    const out = await analyzeSelection(d)
    const [item] = out.guide.items[0].benefits
    assert.equal(item.conditions.length, 2)
    assert.equal(item.lead, '')
    assert.match(item.conditions.join(), /40%.*80%/)
})

test('numeric interpretation is conservative for unsupported operations, mixed selectors and ambiguous writes', () => {
    const evalHit = (...ops) => evaluateSequence({ group: sequence(...ops, damage(ref('result'))), values: new Map() })
        .find(v => v.kind === 'damage')?.value
    assert.equal(evalHit(stack('x', 'self'), math('result', ref('x'), 'Divide', literal(0))), null)
    assert.equal(evalHit(stack('x', 'self'), math('result', ref('x'), 'NewMath', literal(2))), null)
    assert.equal(evalHit(stack('x', 'a'), stack('y', 'a', 'Target'), math('result', ref('x'), 'Add', ref('y'))), null)
    const unknown = action('NewConstraint', {})
    const conditional = action('IfElseAction', { conditionAction: sequence(unknown), alwaysNext: true,
        succeedActions: sequence(action('CheckStatus', {})), failActions: sequence(action('CheckStatus', {})) })
    assert.equal(evalHit(math('result', literal(2), 'Add', literal(1)), conditional), null)
    const board = combatValues({ blackboard: { byKey: { x: { source: 'skill', isDynamic: true, value: 0 } } } })
    assert.equal(board.value(ref('x')), null)
    assert.equal(board.value(ref('toString')), null)
    assert.equal(board.value(literal(0)), 0)
    assert.deepEqual(conditionSequence([unknown], board, labels()), [labels().other])
})

test('a conditional cap is a piecewise formula, not an assumed upper bound', () => {
    const cap = action('IfElseAction', { alwaysNext: true,
        conditionAction: sequence(action('CompareFloat', { compare: 'GE', valueA: ref('n'), valueB: literal(3) })),
        succeedActions: sequence(math('rate', literal(0), 'Assign', literal(1.2))),
        failActions: sequence(math('rate', ref('n'), 'Multiply', literal(0.4)))
    })
    const [out] = evaluateSequence({ group: sequence(stack('n', 'charge'), cap, damage(ref('rate'))) })
    assert.deepEqual([0, 1, 2, 3, 999].map(n => formulaValue(out.value, n)), [0, 0.4, 0.8, 1.2, 1.2])
    assert.equal(out.value.input.max, null)
    assert.equal(linearParts(out.value), null)
})

test('healing uses the source attribute and the supplied value. Runtime-written state is not an initial constant', () => {
    const store = action('StoreAttributeValue', { targetSettings: target('Source'), primaryAttributeType: 'Specific',
        attributeType: 'Will', storeAttributeType: 'FinalNonConverted', divisorValue: literal(1),
        multiplierValue: ref('k'), baseValue: literal(105), key: 'healing' })
    const heal = action('HealAction', { target: target('Owner'),
        healCalculation: action('DefiniteValueCalculation', { value: ref('healing') }) })
    const raw = buff('sample', [sequence(store, heal)])
    raw.blackboard = [{ key: 'healing', valueDouble: 0, isDynamic: true }, { key: 'k', valueDouble: 5 }]
    const a = describeBuff(raw, { assignments: { k: { value: 0.5, resolved: true } } })
    assert.deepEqual(a.highlights[0].stat, { base: 105, scale: 0.5, attribute: '意志' })
    assert.match(a.highlights[0].line, /105.*0.5/)
    const absent = describeBuff(raw)
    assert.doesNotMatch(absent.highlights[0].line, /0 点|105|999/)
})

test('unknown actions survive as diagnostics. A failed fetch can be retried', async () => {
    const d = fresh()
    d.root.actionGroupData.timelineActions = [track(2, action('NeverSeenBefore', { power: 43 }))]
    const out = await analyzeSelection(d)
    assert.equal(out.incomplete, true)
    assert.equal(out.actions[0].steps[0].actionType, 'NeverSeenBefore')
    assert.ok(d.issues.some(([code]) => code === 'UNKNOWN_ACTION'))
    d.files.delete('s/' + d.move)
    assert.equal((await analyzeSelection(d)).retryable, true)
    d.insert(d.skills, d.move, skill(d.move, track(3, damage(literal(0.25)))))
    const good = await analyzeSelection(d)
    assert.equal(good.guide.headline.total, 0.25)
    assert.equal(good.retryable, false)
    const aborted = AbortSignal.abort()
    await assert.rejects(analyzeSelection({ ...d, signal: aborted }), { name: 'AbortError' })
})

test('shared requests survive a single cancellation, retry failures and ignore obsolete rejections', async () => {
    const cache = new Map()
    const a = new AbortController()
    let done, calls = 0
    const load = () => { calls++; return new Promise(resolve => { done = resolve }) }
    const x = sharedLoad(cache, 'same', load, a.signal)
    const y = sharedLoad(cache, 'same', load)
    a.abort()
    await assert.rejects(x, { name: 'AbortError' })
    done(42)
    assert.equal(await y, 42)
    assert.equal(calls, 1)
    const old = sharedLoad(cache, 'pending', () => Promise.reject(new Error('stale')))
    cache.clear()
    const fresh = sharedLoad(cache, 'pending', () => 10)
    await assert.rejects(old, /stale/)
    assert.equal(await fresh, 10)
    assert.equal(await sharedLoad(cache, 'pending', () => 11), 10)
    await assert.rejects(sharedLoad(cache, 'failed', () => Promise.reject(new Error('failed'))))
    assert.equal(await sharedLoad(cache, 'failed', () => 9), 9)
})

test('a repeat limit is a per-target example, never a guaranteed hit count or a sum of unrelated attacks', async () => {
    const d = fresh('stream')
    const pulse = damage(ref(d.per))
    pulse.damageUnits.push({ damageAttributeType: 'Poise', damageType: 'Physical',
        poiseCalculation: action('DefiniteValueCalculation', { value: literal(3) }) })
    const loop = action('ChannelingActionV2', { maxCountPerTarget: 4, targetTriggerInterval: 0.125,
        triggerInterval: 0.033, targetSettings: target('Context'), actionOnTick: sequence(pulse) })
    d.root.actionGroupData.timelineActions = [track(15, loop), track(33, damage(literal(2)))]
    const guide = (await analyzeSelection(d)).guide
    assert.equal(guide.headline, null)
    const [scale] = guide.scaling
    assert.equal(scale.kind, 'channel')
    assert.equal(scale.max, 4)
    assert.deepEqual(scale.sample(3).map(row => row[1]), ['120%', '9'])
    loop.actionOnTick.actionData.push(damage(literal(1)))
    assert.equal((await analyzeSelection(d)).guide.scaling.length, 0)
    loop.actionOnTick.actionData.pop()
    loop.maxCountPerTarget = -1
    assert.equal((await analyzeSelection(d)).guide.scaling.length, 0)
    loop.maxCountPerTarget = 4
    loop.actionOnTick.actionData.unshift(action('CheckMainCharacterCondition', { checkTarget: target('Owner') }))
    const conditional = await analyzeSelection(d)
    assert.equal(conditional.guide.scaling.length, 0)
    assert.match(conditional.actions[0].steps[0].sentence, /主控/)
    assert.doesNotMatch(conditional.actions[0].steps[1].sentence, /主控/)
})

test('a switch returns one amount for the highest observed count only when its writer takes a maximum', async () => {
    const d = fresh('options')
    const input = 'actual', result = 'running'
    for (const key of [input, result]) d.root.blackboard.push({ key, isDynamic: true, valueDouble: 0 })
    const compare = action('CompareFloat', { valueA: ref(input), compare: 'GT', valueB: ref(result) })
    const store = action('ModifyDynamicBlackboard', { key: result, directValue: true, operation: 'Assign', value: ref(input) })
    const loop = action('ForEachAction', { target: target('Context'), action: sequence(stack(input, d.status, 'Target'),
        action('IfElseAction', { conditionAction: sequence(compare), succeedActions: sequence(store),
            failActions: sequence(), alwaysNext: true })) })
    const choice = action('SwitchAction', { choice: ref(result), options: [2, 1, 3].map(n => ({
        value: literal(n), actionData: sequence(action('ObtainCostAction', {
            costType: 'Atb', atbGainMethod: 'Return', costValue: literal(n * n), coefficient: literal(2)
        }))
    })) })
    d.root.actionGroupData.timelineActions = [track(3, loop), track(7, choice)]
    const parsed = await analyzeSelection(d)
    const [calc] = parsed.guide.scaling
    assert.equal(calc.kind, 'lookup')
    assert.match(calc.title, /最高/)
    assert.deepEqual(calc.samples, [1, 2, 3])
    assert.deepEqual(calc.rows[0].slice(1), ['2', '8', '18'])
    assert.equal(calc.sample(3)[0][1], '18')
    const [fact] = (await actionSummary(d)).items[0].facts
    assert.match(fact.details.join(), /1 层.*2 点技力.*3 层.*18 点/)
    assert.equal(parsed.guide.items[0].groups.length, 0)
    compare.compare = 'LT'
    const other = await analyzeSelection(d)
    assert.equal(other.guide.scaling.length, 0)
    assert.equal(other.guide.items[0].groups[0].lines.length, 3)
})

test('single-target replay requires matching results for each possible one-status choice', async () => {
    const d = fresh('frost')
    const checks = ids => ({ checkTarget: target('Target'), buffStackNumType: 'BuffCount',
        tagQuery: { queryType: 'HasAny', tags: ids.map(tagId => ({ tagId })) } })
    const has = ids => action('CheckBuffStackNumByTag', { ...checks(ids), compareType: 'GE', value: literal(1) })
    const either = (condition, yes, no = sequence()) => action('IfElseAction', {
        alwaysNext: true, conditionAction: sequence(condition), succeedActions: yes, failActions: no
    })
    const arm = id => sequence(action('SaveBuffStackNumByTag', { ...checks([id]), key: 'count' }),
        action('ForceSpellStatusAction', { spellStatusType: 'Cryst', target: target('Target'), consumedLayer: ref('count') }),
        math('v', ref('count'), 'Multiply', literal(0.25)), damage(ref('v')),
        action('ObtainCostAction', { costType: 'UltimateSp', costValue: literal(11), coefficient: ref('count'), atbGainMethod: 'Gain' }))
    const first = arm(231), last = arm(740)
    const loop = action('ForEachAction', { target: { ...target('Context'), targetGroupKey: 'who' },
        action: sequence(either(has([231, 740]), sequence(either(has([231]), first, last)))) })
    const child = skill('left', track(0, loop))
    child.blackboard = ['count', 'v'].map(key => ({ key, isDynamic: true, valueDouble: 0 }))
    d.insert(d.skills, child.skillId, child)
    d.root.actionGroupData.timelineActions = [track(2, projectile(child.skillId))]
    const model = await analyzeSelection(d)
    const [scale] = model.guide.scaling
    assert.equal(scale.kind, 'impact')
    assert.deepEqual(scale.sample(3).map(row => row[1]), ['75%', '33'])
    const [fact] = (await actionSummary(d)).items[0].facts
    assert.match(fact.details.join(), /1 层.*25%.*2 层.*50%.*11.*22/)
    assert.doesNotMatch(JSON.stringify(model.guide), /有符合要求的状态且没有符合要求的状态/)
    last.actionData[2].value2 = literal(0.6)
    assert.equal((await analyzeSelection(d)).guide.scaling.length, 0)
})

test('a rate cap must be proven by a comparison and the exact returned operands', () => {
    const attr = action('StoreAttributeValue', { targetSettings: target('Source'), primaryAttributeType: 'Specific',
        attributeType: 'Will', storeAttributeType: 'FinalNonConverted', divisorValue: literal(1),
        multiplierValue: literal(0.002), baseValue: literal(0), key: 'raw' })
    const cap = action('IfElseAction', { alwaysNext: true,
        conditionAction: sequence(action('CompareFloat', { compare: 'GT', valueA: ref('raw'), valueB: literal(0.4) })),
        succeedActions: sequence(math('a', literal(0), 'Assign', literal(0.4))),
        failActions: sequence(math('a', literal(0), 'Assign', ref('raw')))
    })
    const group = sequence(attr, cap, math('a', ref('a'), 'Add', literal(0.1)),
        action('EnhancedAction', { subType: 'Spell', rate: ref('a'), duration: literal(7) }))
    const [row] = evaluateSequence({ group })
    assert.equal(row.value.ceiling.at, 200)
    assert.equal(row.value.ceiling.limit, 0.5)
    assert.equal(formulaValue(row.value, 1600), 0.5)
    cap.succeedActions.actionData[0].value2 = literal(0.6)
    const [other] = evaluateSequence({ group })
    assert.equal(other.value.ceiling, undefined)
})

test('a potential carried into a child affects only that parameter and the current level', async () => {
    const d = fresh('future')
    d.root.actionGroupData.timelineActions = [track(3, apply(d.status, [assign('x', d.per)]))]
    const b = buff(d.status, [sequence(action('EnhancedAction', { target: target('Owner'),
        duration: literal(11), rate: ref('x'), subType: 'Spell' }))])
    b.blackboard.push({ key: 'x', valueDouble: 0.88 })
    d.insert(d.buffs, d.status, b)
    d.tables.CharacterPotentialTable[d.row.id] = { potentialUnlockBundle: [{ level: 2, potentialEffectId: 'p' }] }
    d.tables.PotentialTalentEffectTable.p = { dataList: [{
        skillBbModifier: { skillId: d.move, bbKey: d.per, modifyType: 1, floatValue: 0.05 }
    }] }
    const line = async level => (await analyzeSelection({ ...d, level })).guide.items[0].benefits[0].line
    assert.match(await line(7), /40%.*11 秒.*潜能 2.*45%/)
    assert.match(await line(1), /20%.*25%/)
    d.root.actionGroupData.timelineActions = [track(3, apply(d.status, [constant('x', 0.32)]))]
    assert.doesNotMatch(await line(7), /潜能|45%|88%/)
})

test('simultaneous tracks cannot infer a write order, and a new effect type stays visible', async () => {
    const d = fresh('parallel')
    d.root.actionGroupData.timelineActions = [
        track(4, math(d.per, literal(0.75), 'Add', literal(0.35))),
        track(4, damage(ref(d.per))),
        track(7, action('UnpublishedEffectAction', { nested: { buffId: 'not-an-edge' } }))
    ]
    const model = await analyzeSelection(d)
    assert.equal(model.guide.headline, null)
    assert.ok(model.actions[0].steps.some(e => e.actionType === 'UnpublishedEffectAction'))
    assert.equal(model.statuses.length, 0)
    assert.doesNotMatch(model.actions[0].steps[0].sentence, /110%|999/)
})

test('a marked-up combo finds producers and consumers separately, including explicit subtypes and conditional forms', () => {
    const d = fresh()
    const original = window.hyperlinkConfig
    const tag = '<#any.sign>潮印</>'
    const detail = '<#any.blue>青印</>'
    const unit = (key, desc, extra = {}) => ({ id: key, name: key, groups: [{ ...d.group, key, desc: { text: desc }, ...extra }] })
    const find = (rows, description = '当有敌人的' + tag + '被消耗后可以发动。') => {
        const combo = { ...d.group, key: 'other', skillGroupType: 3, desc: { text: description } }
        const owner = { ...d.row, groups: [combo] }
        const brief = characterBrief(owner, d.tables, 7)
        return applicationExamples(brief.triggers[0].terms, [owner, ...rows], d.tables.SkillPatchTable, 7, owner.id, combo)
    }
    try {
        window.hyperlinkConfig = {
            'any.sign': { desc: '印记包括<#any.white>白印</>、<#any.red>赤印</>。' },
            'any.blue': { desc: '<@any.blue>青印</>是一种' + tag + '。' },
            'any.false': { desc: '命中时消耗' + tag + '。' }
        }
        const roster = [
            unit('self', '命中后消耗其' + detail + '，造成伤害。'),
            unit('source', '对目标施加' + detail + '。'),
            unit('category', '造成<#any.white>白印</>。'),
            unit('form', '', { conditionId8: 'snow', conditionName8: '雪', conditionDesc8: '蓄力后。', conditionPostDesc8: '对目标施加' + tag + '。' }),
            unit('false-category', '对目标施加<#any.false>暗印</>。'),
            ...['不再施加', '被施加', '无法施加', '并非施加', '若对敌人施加', '免疫', '未能施加'].map(prefix => unit(prefix, prefix + tag + '。')),
            unit('react', '施加' + tag + '和击飞会触发冲击。'), unit('hook', '成功施加' + tag + '后，回复生命。'),
            unit('text', '施加潮印。'), unit('other level', '对目标施加' + tag + '。', { skillIdList: ['alt'] })
        ]
        d.tables.SkillPatchTable.alt = { SkillPatchDataBundle: [{ level: 1 }] }
        const sources = find(roster)
        assert.deepEqual(sources.map(x => x.action), ['consume', 'apply'])
        assert.deepEqual(sources[0].examples.map(item => item.owner), ['self'])
        assert.deepEqual(sources[1].examples.map(item => item.owner), ['source', 'category', 'form'])
        assert.equal(sources[1].examples[2].condition, '蓄力后。')
        assert.deepEqual(find(roster, '当有敌人不处于' + tag + '时可以发动。'), [])
        assert.equal(find(roster, '有敌人处于' + tag + '时可以发动。').length, 1)
        lang = 'EN'
        const en = '<#any.sign>Sigil</>'
        const items = find([unit('bad', 'When an ally applies ' + en + ', heal.'), unit('ok', 'Applies ' + en + ' to the target.')],
            'COMBO TRIGGER: An enemy gains ' + en + '.')
        assert.deepEqual(items[0].examples.map(item => item.owner), ['ok'])
    } finally { lang = 'CH'; window.hyperlinkConfig = original }
})

test('standalone skill reuses the same formulas, source values and status reader within this level only', async () => {
    const d = fresh()
    const nested = 'nested'
    d.root.actionGroupData.timelineActions.push(track(24, projectile(nested, [constant('factor', 9)])))
    d.insert(d.skills, nested, skill(nested, track(0, stack('count', d.status))))
    const loadBuff = createBuffReader(d.buffs, d.signal)
    const { actions, names } = await analyzeGroup({ ...d, characterId: d.row.id, loadBuff })
    assert.deepEqual(actions[0].formulaScopes.map(scope => scope.id), [nested])
    const inspector = await inspectorGuide(actions[0], { ...d, loadBuff }, names)
    assert.equal(inspector.failed, false)
    assert.equal(inspector.scaling[0].sample(3)[0][1], '220%')
    assert.equal(d.reads.get('s/' + d.move), 1)
    assert.equal(d.reads.get('b/' + d.status), 1)
    const { guide } = await analyzeSelection(d)
    assert.deepEqual(guide.scaling[0].rows, inspector.scaling[0].rows)
    assert.equal(d.reads.get('b/' + d.status), 2)
})

test('search accepts whole-row tag text and checked tutorial steps only for the corresponding character', async () => {
    const d = fresh()
    const id = d.row.id
    const ref = { id: '923456789123456789', text: '风暴' }
    const step = { id: '-156789987654321345', text: '等待风暴结束' }
    d.tables.CharacterTable[id].charBattleTagIds = ['wind']
    Object.assign(d.tables, {
        CharBattleTagTable: { wind: ref, free: ref },
        CharId2DungeonIdTable: { [id]: 'lesson' }, DungeonTable: { lesson: { relatedCharId: id } },
        DungeonCharTutorialTable: { lesson: { tutorialStageData: [{ stepIds: ['go'] }] } },
        DungeonCharTutorialStepTable: { go: { stepDesc: step }, elsewhere: { stepDesc: step } }
    })
    const hits = ['$.wind', '$.wind.text', '$.free'].map(Path => ({ Table: 'CharBattleTagTable', Path, Id: ref.id }))
    for (const Path of ['$.go.stepDesc', '$.elsewhere.stepDesc.text']) hits.push({ Table: 'DungeonCharTutorialStepTable', Path, Id: step.id })
    hits.push({ ...hits[0], Id: step.id }, { ...hits[0], Path: '$.__proto__' })
    const { akeData, akeFetch, AKEV3 } = window
    try {
        ;(await import('../src/runtime/search-index.js')).default()
        ;(await import('../src/runtime/search-data.js')).default()
        window.akeData = { ...akeData, getModules: () => [{ id: 'combact' }], isTokenUnlocked: () => true }
        window.akeFetch = async () => ({ ok: true, text: async () => JSON.stringify(hits) })
        window.AKEV3 = { ...AKEV3, preloadTextTable: async () => ({}) }
        const { results, diagnostics } = await window.AKESearchData.search('synthetic')
        assert.deepEqual(diagnostics.issues, [])
        assert.deepEqual(results.map(r => r.targets.map(x => x.id)), [[id], [id], [], [id], [], [], []])
        assert.equal(results.at(-2).status, 'versionMismatch')
        assert.equal(results.at(-1).status, 'unsupportedPath')
    } finally {
        Object.assign(window, { akeData, akeFetch, AKEV3 })
        delete window.AKESearchIndex
        delete window.AKESearchData
    }
})

test('potential damage is restricted to the applicable ranks on a compound success path, not its disjunction on failure', async () => {
    const d = fresh('potential')
    d.tables.SkillPatchTable[d.move].SkillPatchDataBundle[1].blackboard.push({ key: 'opaque', value: 0 })
    d.root.blackboard.push({ key: 'opaque', valueDouble: 0 })
    d.tables.CharacterPotentialTable[d.row.id] = { potentialUnlockBundle: [{ level: 4, potentialEffectId: 'a' }] }
    d.tables.PotentialTalentEffectTable.a = { dataList: [{
        skillBbModifier: { skillId: d.move, bbKey: 'opaque', modifyType: 1, floatValue: 1.87 }
    }] }
    const gate = action('CompareFloat', { compare: 'GT', valueA: ref('opaque'), valueB: literal(0) })
    const extra = action('CheckHp', { compare: 'LT', isRatio: true, hpOwner: target('Target'), value: literal(0.6) })
    const branch = action('IfElseAction', { conditionAction: sequence(gate, extra),
        succeedActions: sequence(damage(ref('opaque'))), failActions: sequence(damage(literal(0.9))) })
    d.root.actionGroupData.timelineActions = [track(4, branch)]
    const hits = async () => (await analyzeSelection(d)).actions[0].steps.filter(s => s.kind === 'damage')
    const [yes, no] = await hits()
    assert.match(yes.sentence, /潜能 4.*60%.*187%/)
    assert.doesNotMatch(yes.sentence, / 0%/)
    assert.deepEqual(yes.variants, [])
    assert.match(no.sentence, /或.*90%/)
    branch.succeedActions = sequence(damage(literal(1)))
    branch.failActions = sequence(damage(ref('opaque')))
    assert.match((await hits())[1].variants.join(' '), /187%/)
    branch.conditionAction = sequence(action('NotNextCheckAction'), gate)
    assert.match((await hits())[1].sentence, /187%/)
})

test('secondary buff events explain cooldowns, markers and input gates without calling them extra damage', () => {
    const mark = action('CreateTimedMarker', { duration: literal(4) })
    const cooldown = action('AddGlobalCDTimer', { cdTime: literal(12) })
    const floor = action('SetHpFloor', { useRatio: true, floorRatio: literal(0.2) })
    const input = action('AttackClickListenerAction', { onlyWhenOwnerIsMainChar: true, actionOnClick: sequence(damage(literal(0.6))) })
    const model = describeBuff(buff('other', [sequence(mark, cooldown, floor, input)]))
    const lines = JSON.stringify(model.effects)
    assert.match(lines, /4 秒的标记/)
    assert.match(lines, /12 秒/)
    assert.match(lines, /20%/)
    assert.match(lines, /按下攻击键时.*60%/)
    assert.ok(!model.highlights.some(row => ['CreateTimedMarker', 'AddGlobalCDTimer'].includes(row.kind)))
})

test('display arithmetic pairs only matching, adjacent fields in the same action. Proven formulas take precedence', () => {
    const entry = (name, value, conditionId = '') => ({ name: { text: name }, desc: String(value), conditionId })
    const panel = (rows, resolved = []) => panelExamples([{ id: 'arbitrary', patch: { subDescDataList: rows } }], resolved)
    const base = entry('基础治疗值', 210)
    const plus = entry('每点敏捷增加的治疗值', 0.15)
    assert.equal(panel([base, plus])[0].sample(200)[0][1], '240')
    assert.deepEqual(panel([base, plus], [{ kind: 'heal' }]), [])
    assert.deepEqual(panel([base, { ...plus, conditionId: 'special' }]), [])
    assert.deepEqual(panel([base, entry('先决条件', 2), plus]), [])
    assert.deepEqual(panel([base, entry('检查：每点敏捷增加的治疗值', 1)]), [])
    assert.deepEqual(panel([base, plus, base, plus]), [])
    assert.deepEqual(panel([entry('基础治疗值', '{unresolved}'), plus]), [])
    const stages = panel([entry('最大叠加层数', 8), entry('每层暴击率增加', '2.5%')])[0]
    assert.equal(stages.max, 8)
    assert.equal(stages.sample(6)[0][1], '15%')
    const one = [entry('消耗每层附着额外伤害倍率', '80%')]
    assert.deepEqual(panel(one, [{ kind: 'damage' }]), [])
    assert.equal(panel(one)[0].sample(3)[0][1], '240%')
    lang = 'EN'
    try {
        const [guard] = panel([entry('Base Shield', 200), entry('Shield Increase per Defense', 3.17)])
        assert.equal(guard.input, 'Defense')
        assert.equal(guard.sample(100)[0][1], '517')
    } finally { lang = 'CH' }
})

test('a shared phrase needs a positive setup and a compatible follow-up, even for unnamed forms', () => {
    const d = fresh('made-up')
    const mark = '<@ba.key>水纹</>'
    const other = '<@ba.key>水纹石</>'
    const pair = (give, use) => {
        const groups = [{ ...d.group, key: 'a', ...give }, { ...d.group, key: 'b', skillGroupType: 2, ...use }]
        return characterBrief({ ...d.row, groups }, d.tables, 7).focus
    }
    const spend = { desc: '命中时消耗所有' + mark + '。' }
    const earn = { desc: '重击后获得2层' + mark + '。' }
    const route = pair(earn, spend)
    assert.deepEqual(route.steps.map(s => s.role), ['gain', 'spend'])
    assert.deepEqual(route.steps.map(s => s.line), ['重击后获得2层水纹。', '命中时消耗所有水纹。'])
    assert.match(route.title, /水纹/)
    assert.equal(pair({ desc: '获得' + other + '。' }, spend), undefined)
    assert.equal(pair({ desc: '获得水纹。' }, spend), undefined)
    assert.equal(pair({ desc: '不再获得' + mark + '。' }, spend), undefined)
    assert.equal(pair(earn, { desc: '不消耗' + mark + '。' }), undefined)
    const form = (id, fact) => ({ desc: '', conditionId3: id, conditionName3: id, conditionPostDesc3: fact.desc })
    assert.equal(pair(form('sky', earn), form('sea', spend)), undefined)
    assert.equal(pair(form('sky', earn), form('sky', spend)).steps.length, 2)
    const changed = pair({ desc: '战技替换为' + mark + '。' }, { desc: mark + '：消耗50技力。向前冲刺。' })
    assert.equal(changed.steps[1].line, '水纹：消耗50技力。向前冲刺。')
    const delayed = pair({ desc: '命中后附着' + mark + '。' }, { desc: '击碎' + mark + '并触发爆炸。' })
    assert.equal(delayed.steps[1].role, 'break')
})

test('an explicit prerequisite remains separate from the trigger and the glossary explains other ways to meet it', () => {
    const d = fresh('newcomer')
    const original = window.hyperlinkConfig
    const term = '<#any.effect>潮涌</>'
    try {
        window.hyperlinkConfig = { 'any.effect': { desc: '叠加同类印记可触发<@ba.key>潮涌</>。\n<image="icon"> = A' } }
        d.group.skillGroupType = 3
        d.group.desc = '在身上有护盾的情况下，当有敌人受到' + term + '伤害时可以发动。'
        const [trigger] = characterBrief(d.row, d.tables, 7).triggers
        assert.equal(trigger.text, '先要身上有护盾。在这个前提下，有敌人受到潮涌伤害时，就能接连携技。')
        assert.equal(trigger.terms[0].definition, '叠加同类印记可触发潮涌。')
        d.group.desc = 'COMBO TRIGGER: When an enemy has no stacks of ' + term + '.'
        assert.deepEqual(characterBrief(d.row, d.tables, 7).triggers[0].terms, [])
    } finally { window.hyperlinkConfig = original }
})

test('a stack slope is checked throughout the interval including a hidden step in a branch', async () => {
    const d = fresh('nonlinear')
    const [count, multiply, add, hit] = d.root.actionGroupData.timelineActions[0]._sequenceActionData.actionData
    const description = async () => (await analyzeSelection(d)).guide.scaling[0].description
    assert.match(await description(), /100%.*每多一层.*40 个百分点.*300%/)
    const status = d.files.get('b/' + d.status)
    status.stackingSettings.maxStackCnt = 10
    const condition = action('CompareFloat', { compare: 'EQ', valueA: ref(count.key), valueB: literal(3) })
    const branch = action('IfElseAction', { alwaysNext: true, conditionAction: sequence(condition),
        succeedActions: sequence(math(add.key, literal(3), 'Add', literal(2))), failActions: sequence() })
    d.root.actionGroupData.timelineActions = [track(0, count, multiply, add, branch, hit)]
    const guide = (await analyzeSelection(d)).guide.scaling[0]
    assert.equal(guide.sample(3)[0][1], '500%')
    assert.doesNotMatch(guide.description, /每多一层/)
})

test('potential-gated cooldown and status parameters use the same effective rank as a hit', async () => {
    const d = fresh('gated-effect')
    const flag = 'flag'
    d.root.blackboard.push({ key: flag, valueDouble: 0 })
    d.tables.CharacterPotentialTable[d.row.id] = { potentialUnlockBundle: [{ level: 3, potentialEffectId: 'effect' }] }
    d.tables.PotentialTalentEffectTable.effect = { dataList: [{ skillBbModifier: {
        skillId: d.move, bbKey: flag, modifyType: 3, floatValue: 0.3
    } }] }
    const gate = action('CompareFloat', { compare: 'GT', valueA: ref(flag), valueB: literal(0) })
    const cooldown = action('SetSkillCdAtOnce', { functionType: 'Reduce', value: ref(flag),
        useSkillType: true, skillTypeMask: 'ComboSkill', isPercentage: true })
    const active = apply(d.status, [assign('rate', flag)])
    d.root.actionGroupData.timelineActions = [track(5, action('IfElseAction', { conditionAction: sequence(gate),
        succeedActions: sequence(cooldown, active), failActions: sequence(structuredClone(cooldown)) }))]
    const out = await analyzeSelection(d)
    const [yes, no] = out.actions[0].steps.filter(s => s.actionType === 'SetSkillCdAtOnce')
    assert.match(yes.sentence, /潜能 3.*缩短 30%/)
    assert.equal(no.inactive, true)
    assert.doesNotMatch(JSON.stringify(out.guide.items[0].groups), /缩短 0%/)
    const record = (await analyzeGroup({ ...d, characterId: d.row.id })).actions[0].effects.find(e => e.buffId === d.status)
    assert.equal(record.assignments.rate.value, 0.3)
})

test('a checked attached status can supply a cooldown on the selected team member, with distinct ranks and no guessing', async () => {
    const d = fresh('rank')
    const passive = (level, status, value) => {
        const id = 'unlock-' + level
        d.tables.PotentialTalentEffectTable[id] = { dataList: [{ attachBuff: { buffId: status,
            blackboard: [{ key: 'k', value }] } }] }
        return { passiveSkillNodeInfo: { talentEffectId: id, name: '余波', index: 1, level } }
    }
    const nodes = d.tables.CharGrowthTable[d.row.id].talentNodeMap = {
        a: passive(1, d.status, -6), b: passive(2, 'second', -12)
    }
    const linked = buff(d.status)
    linked.blackboard = [{ key: 'k', valueDouble: 77 }]
    d.insert(d.buffs, d.status, linked)
    const settings = { checkType: 'Id', buffIdList: [d.status] }
    const found = action('CheckBuffStackNumAdvanced', { checkTarget: target('Source'), buffSettings: settings,
        buffStackNumType: 'BuffCount', compareType: 'GE', value: literal(1) })
    const read = action('GetTargetBuffBBAdvanced', { targetSettings: target('Source'), buffSettings: settings,
        desiredKey: 'k', blackboardKey: 'turns' })
    const apply = action('SetSkillCdAtOnce', { functionType: 'Reduce', useSkillType: true, skillTypeMask: 'ComboSkill',
        value: ref('turns'), target: { targetSource: 'Context', targetGroupKey: 'q' } })
    const locate = action('GetCharBySquadSlot', { slotIndex: literal(2), targetGroupKey: 'q' })
    const branch = action('IfElseAction', { conditionAction: sequence(found),
        succeedActions: sequence(read, math('turns', ref('turns'), 'Multiply', literal(-1)), apply) })
    d.root.actionGroupData.timelineActions = [track(9, locate, branch)]
    const text = async () => (await analyzeSelection(d)).actions[0].steps.find(e => e.actionType === 'SetSkillCdAtOnce').sentence
    assert.match(await text(), /余波 · 1 级.*第 3 位干员.*缩短 6 秒/)
    read.targetSettings = target('Target')
    assert.doesNotMatch(await text(), /缩短 6 秒|999|77/)
    read.targetSettings = target('Source')
    linked.blackboard[0].isDynamic = true
    assert.doesNotMatch(await text(), /缩短 6 秒/)
    linked.blackboard[0].isDynamic = false
    branch.conditionAction = sequence(action('NotNextCheckAction'), found)
    assert.doesNotMatch(await text(), /缩短 6 秒/)
    branch.conditionAction = sequence(found)
    nodes.b = passive(2, d.status, -12)
    assert.doesNotMatch(await text(), /缩短 6 秒|缩短 12 秒|余波 · 1 级/)
})

test('fixed damage and stagger are independent of ATK and unknown calculation defaults', async () => {
    const d = fresh('fixed')
    const definite = (value, scale) => action('DefiniteValueCalculation', {
        value: literal(value), valueScale: literal(scale), applyScale: true
    })
    const hit = damage(literal(89))
    Object.assign(hit.damageUnits[0], { damageType: 'Fixed', simpleCalculation: false,
        atkCalculation: definite(17, 2) })
    hit.damageUnits.push({ damageAttributeType: 'Poise', poiseCalculation: definite(5, 1.5) })
    d.root.actionGroupData.timelineActions = [track(7, hit)]
    const out = await analyzeSelection(d)
    assert.equal(out.guide.headline, null)
    assert.match(out.actions[0].steps[0].sentence, /34 点固定伤害.*7.5 点失衡/)
    const status = buff('fixed', [sequence(hit)])
    assert.match(JSON.stringify(describeBuff(status).effects), /34 点固定伤害.*7.5 点失衡/)
    hit.damageUnits[0].atkCalculation.value = ref('missing')
    hit.damageUnits[1].poiseCalculation = action('MultiplyAttributeCalculation', { value: literal(200) })
    const sentence = (await analyzeSelection(d)).actions[0].steps[0].sentence
    assert.match(sentence, /固定伤害.*取决于/)
    assert.doesNotMatch(sentence, /8900%|999|200/)
})

test('a flurry described as six sequences narrows an eight-trigger example without conflating separate targets or forms', async () => {
    const d = fresh('waves')
    d.group.desc.text = '发动6段连续攻击，并追加一次终结打击。'
    const focus = { ...target('Context'), targetGroupKey: 'current' }
    const loop = action('ChannelingAction', { maxCountPerTarget: 8, targetTriggerInterval: 0.1,
        triggerInterval: 0.1, targetSettings: focus, actionOnTick: sequence(damage(literal(0.5))) })
    const last = { ...damage(literal(4)), targetSettings: { ...focus } }
    const tracks = d.root.actionGroupData.timelineActions = [track(3, loop), track(28, last)]
    const example = async () => (await analyzeSelection(d)).guide.scaling.find(s => s.kind === 'channel')
    const first = await example()
    assert.equal(first.max, 6)
    assert.deepEqual(first.sample(6).map(r => r[1]), ['300%', '700%'])
    assert.deepEqual(first.sample(1).map(r => r[1]), ['50%', '450%'])
    last.targetSettings.targetGroupKey = 'unrelated'
    assert.deepEqual((await example()).sample(6).map(r => r[1]), ['300%'])
    last.targetSettings.targetGroupKey = focus.targetGroupKey
    tracks[1] = track(28, action('CheckHasMoveInput'), last)
    assert.equal((await example()).rows.length, 1)
    d.group.desc.text += '再次发动3段连续攻击。'
    assert.equal((await example()).max, 8)
    d.group.desc.text = '发动6段连续攻击。'
    d.group.skillIdList.push(d.move + '_other')
    d.insert(d.skills, d.group.skillIdList.at(-1), skill(d.group.skillIdList.at(-1)))
    assert.equal((await example()).max, 8)
})

test('the direction of an extra-status check must be explicit, including on a failed branch', () => {
    const board = combatValues({ blackboard: { byKey: {} } })
    const words = labels()
    const condition = action('CheckBuffIsExtra', { trueWhenExtra: false })
    const check = (pass = true) => conditionSequence([condition], board, words, pass)[0]
    assert.equal(check(), words.rule('normalStatus'))
    assert.equal(check(false), words.rule('extraStatus'))
    condition.trueWhenExtra = true
    assert.equal(check(), words.rule('extraStatus'))
    delete condition.trueWhenExtra
    assert.equal(check(), words.other)
})

test('panel examples distinguish levels, segments, and extra energy on each occurrence', () => {
    const entry = (name, value) => ({ name: { text: name }, desc: String(value) })
    const calculate = (rows, desc) => panelExamples([{ id: 'unit', patch: { subDescDataList: rows } }], [], [], { desc })
    const segments = [entry('每段恢复技力', 7.5)]
    assert.equal(calculate(segments, '挥出2段攻击，每段恢复技力。')[0].sample(2)[0][1], '15')
    assert.deepEqual(calculate(segments, '挥出多段攻击。'), [])
    assert.deepEqual(calculate(segments, '挥出2段攻击，每段恢复技力。追加4段攻击，每段恢复技力。'), [])
    const [boost, energy] = calculate([entry('消耗每级潮汐额外伤害倍率', '7%'),
        entry('觉醒期间消耗每级潮汐额外伤害倍率', '14%'), entry('每次回响额外终结技能量', 3)])
    assert.deepEqual(boost.sample(3).map(row => row[1]), ['21%', '42%'])
    assert.match(boost.description, /潮汐.*7%.*觉醒期间.*14%/)
    assert.equal(energy.sample(4)[0][1], '12')
})

test('rounding down is safe only for a known in-place operand', async () => {
    const d = fresh('round')
    const key = 'dynamic'
    const start = math(key, literal(2.4), 'Add', literal(0.2))
    const down = action('ModifyDynamicBlackboard', { operation: 'Floor', directValue: true, key, value: ref(key) })
    const hit = damage(ref(key))
    const compute = () => evaluateSequence({ group: sequence(start, down, hit), values: new Map() })
        .find(item => item.kind === 'damage')?.value
    assert.equal(compute(), 2)
    d.root.blackboard.push({ key, isDynamic: true, valueDouble: 0 })
    d.root.actionGroupData.timelineActions = [track(6, start, down, hit)]
    const result = async () => (await analyzeSelection(d)).actions[0].steps.find(s => s.actionType === 'DamageAction')
    assert.match((await result()).sentence, /200%/)
    down.value = ref(d.base)
    assert.equal(compute(), null)
    assert.doesNotMatch((await result()).sentence, /200%|260%|999/)
})

test('an interface notification with a typed selector does not imply a combat effect', () => {
    const notice = action('NotifyCharPassiveUIAction', { targetSettings: { $type: 'Example.Selector', targetSource: 'Owner' } })
    const raw = buff('display', [sequence(notice)])
    assert.equal(getBuffTitle(raw), t('modules.buff.v3.reading.visual'))
    assert.deepEqual(describeBuff(raw).highlights, [])
    assert.notEqual(getBuffTitle(buff('new', [sequence(action('UnexpectedChange'))])), getBuffTitle(raw))
})

test('a known potential branch can finish before the next hit without leaking into another track', async () => {
    const d = fresh('planes')
    const flag = 'phase'
    d.root.blackboard.push({ key: flag, valueDouble: 0 })
    d.tables.CharacterPotentialTable[d.row.id] = { potentialUnlockBundle: [{ level: 3, potentialEffectId: 'feature' }] }
    d.tables.PotentialTalentEffectTable.feature = { dataList: [{ skillBbModifier: {
        skillId: d.move, bbKey: flag, modifyType: 3, floatValue: 1
    } }] }
    const gate = action('CompareFloat', { compare: 'Equals', valueA: ref(flag), valueB: literal(1) })
    const update = (operation, n) => action('ModifyDynamicBlackboard', { key: d.base, directValue: true, operation, value: literal(n) })
    const branch = action('IfElseAction', { alwaysNext: true, conditionAction: sequence(gate),
        succeedActions: sequence(update('Add', 0.5)), failActions: sequence(update('Multiply', 0.5)) })
    const hit = damage(ref(d.base))
    const slides = d.root.actionGroupData.timelineActions = [track(0, damage(literal(1))), track(3, branch, hit)]
    const sum = async () => (await analyzeSelection(d)).guide.headline
    const known = await sum()
    assert.equal(known.total, 1.5)
    assert.equal(known.variants[0].value, 2.5)
    branch.alwaysNext = false
    assert.equal(await sum(), null)
    branch.alwaysNext = true
    branch.succeedActions.actionData.unshift(action('CheckHasMoveInput'))
    assert.equal(await sum(), null)
    branch.succeedActions.actionData.shift()
    branch.conditionAction = sequence(action('CheckHasMoveInput'), gate)
    assert.equal(await sum(), null)
    branch.conditionAction = sequence(gate)
    slides.splice(1, 1, track(3, branch), track(3, hit))
    assert.equal(await sum(), null)
})

test('a modifier affecting one hit is not part of the base multiplier or a persistent status', async () => {
    const d = fresh('meter')
    const boost = (bbKey, floatValue) => ({ skillBbModifier: { skillId: d.move, bbKey, floatValue, modifyType: 3 } })
    d.root.blackboard.push({ key: 'extra', valueDouble: 0 }, { key: 'gate', valueDouble: 0 }, { key: 'fraction', valueDouble: 0 })
    d.tables.CharacterPotentialTable[d.row.id] = { potentialUnlockBundle: [{ level: 2, potentialEffectId: 'added' }] }
    d.tables.PotentialTalentEffectTable.added = { dataList: [boost('extra', 0.25)] }
    const instant = (modifyTargetSide, attributeType, formulaItem, key) => action('InstantModifyAttribute', {
        modifyTargetSide, modifier: { modifyAttributeType: 'Specific', attributeType, formulaItem, param: ref(key) }
    })
    const first = damage(literal(1.5))
    first.damageUnits[0].damageProcessors = [instant('Attacker', 'CriticalRate', 'BaseAddition', 'extra')]
    const second = damage(literal(2))
    const tracks = d.root.actionGroupData.timelineActions = [track(1, first), track(8, second)]
    const sentences = async () => (await analyzeSelection(d)).actions[0].steps.filter(r => r.hpCount).map(r => r.sentence)
    assert.doesNotMatch((await sentences())[0], /25%/)
    const config = read('CH/maps')
    const code = (table, key) => Object.keys(table).find(id => table[id] === key)
    d.tables.AttributeShowConfigTable = {
        [code(config.ATTR_MAP_EN, 'CriticalRate')]: { list: [{
            attributeModifier: Number(code(config.MODIFIER_TYPE_MAP, 'BaseAddition')), showPercent: true, valueFormat: '{value:0%}'
        }] }
    }
    await prepareBuffAttributes()
    const [lead, end] = await sentences()
    assert.match(lead, /150%.*潜能 2.*暴击率.*25%/)
    assert.doesNotMatch(end, /潜能|暴击/)
    const nodes = d.tables.CharGrowthTable[d.row.id].talentNodeMap = {}
    for (const [rank, amount] of [[1, 1.1], [2, 1.4]]) {
        const key = 'train-' + rank
        nodes[key] = { passiveSkillNodeInfo: { talentEffectId: key, name: '增压', index: 2, level: rank } }
        d.tables.PotentialTalentEffectTable[key] = { dataList: [boost('gate', 1), boost('fraction', amount)] }
    }
    const test = action('CompareFloat', { compare: 'Equals', valueA: ref('gate'), valueB: literal(1) })
    const gate = action('IfElseAction', { conditionAction: sequence(test), succeedActions: sequence(second) })
    second.damageUnits[0].damageProcessors = [instant('Defender', 'NaturalVulnerableDmgIncrease', 'BaseFinalMultiplier', 'fraction')]
    tracks[1] = track(8, gate)
    assert.match((await sentences())[1], /200%.*自然脆弱.*1.1 倍.*1.4 倍/)
    gate.conditionAction = sequence(action('NotNextCheckAction'), test)
    assert.doesNotMatch((await sentences())[1], /1.1 倍|1.4 倍/)
})

test('cumulative panel examples require consecutive labels and replace only an enhanced finisher', () => {
    const field = (name, desc) => ({ name, desc })
    const rows = [field('第一段失衡值', '4'), field('第一段伤害倍率', '90%'), field('第二段失衡值', '8'),
        field('第二段伤害倍率', '115%'), field('强化第二段伤害倍率', '230%'), field('额外伤害倍率', '500%')]
    const panel = (rows, options = {}, complete = false) => panelExamples([{ id: 'move', patch: { subDescDataList: rows } }],
        [], [], options, complete)
    const [calc] = panel(rows)
    assert.equal(calc.max, 2)
    assert.deepEqual(calc.sample(1).map(r => r[1]), ['90%', '4', '—'])
    assert.deepEqual(calc.sample(2).map(r => r[1]), ['205%', '12', '320%'])
    assert.match(calc.short, /205%.*12 点失衡.*强化.*320%/)
    assert.deepEqual(panel(rows, {}, true), [])
    assert.deepEqual(panel(rows, { skillGroupType: 0 }), [])
    assert.deepEqual(panel(rows, { skillIdList: ['a', 'b'] }), [])
    assert.deepEqual(panel([...rows, rows[1]]), [])
    assert.deepEqual(panel([rows[1], field('第三段伤害倍率', '400%')]), [])
    assert.deepEqual(panel([rows[1], { ...rows[3], conditionId: 'x' }]), [])
    lang = 'EN'
    try {
        const [alt] = panel([field('SEQ 1 DMG Multiplier', '10%'), field('SEQ 2 DMG Multiplier', '40%')])
        assert.equal(alt.sample(2)[0][1], '50%')
    } finally { lang = 'CH' }
})

test('healing examples keep the trigger and the stat, and reject unbound or unrelated inputs', () => {
    const start = { stat: { attribute: '体魄', base: 60, scale: 0.4 }, trigger: '开始时' }
    const tick = { stat: { attribute: '体魄', base: 10, scale: 0.1 }, trigger: '每秒' }
    assert.deepEqual(healingGuide([start, tick]).sample(100), [['开始时', '100'], ['每秒', '20']])
    assert.equal(healingGuide([start, { ...tick, trigger: start.trigger }]), undefined)
    assert.equal(healingGuide([start, { ...tick, stat: { ...tick.stat, attribute: '力量' } }]), undefined)
    assert.equal(healingGuide([{ stat: { attribute: '体魄', base: 0, scale: Infinity } }]), undefined)
})

test('a hit on scenery is separate from enemy damage and a malformed hit still produces a warning', async () => {
    const d = fresh('objects')
    const hit = action('DamageAction', { damageUnits: [], hitEnvironment: true,
        hitEnvData: { valueCalculation: action('DefiniteValueCalculation', { value: literal(25) }) } })
    d.root.actionGroupData.timelineActions = [track(2, hit), track(6, damage(literal(1.25)))]
    const result = await analyzeSelection(d)
    assert.equal(result.guide.headline.count, 1)
    assert.equal(result.guide.headline.total, 1.25)
    assert.deepEqual(d.issues, [])
    assert.match(result.actions[0].steps.find(e => e.kind === 'environment').title, /场景物体/)
    const status = describeBuff(buff('wall', [sequence(hit)]))
    assert.match(JSON.stringify(status.effects), /场景物体/)
    assert.equal(status.highlights.length, 0)
    hit.hitEnvironment = false
    assert.equal((await analyzeSelection(d)).guide.headline, null)
    assert.ok(d.issues.some(([code]) => code === 'EMPTY_DAMAGE_ACTION'))
})

test('only a verified main-only last hit resolves the marked Final Strike value in a shared description', async () => {
    const d = fresh('basic')
    const first = 'opening', last = 'closing', key = 'amountQ'
    const groups = { ...d.group, skillGroupType: 0, skillIdList: [first, last],
        desc: { text: '<#ba.lastcombo>收尾</>会造成<@ba.poise>{amountQ:0}</>点失衡。其他数值为{amountQ:0}。' } }
    const endDamage = damage(literal(0.8))
    const poise = { damageAttributeType: 'Poise', onlyEnableForMainChar: true,
        poiseCalculation: action('DefiniteValueCalculation', { value: ref(key), applyScale: false }) }
    endDamage.damageUnits.push(poise)
    const moves = [first, last]
    for (const [index, id] of moves.entries()) {
        const link = action('ComboCacheAction', { mappingDataList: [{ cmdType: 'Attack', skillId: moves[1 - index] }] })
        const raw = skill(id, track(2, index ? endDamage : damage(literal(0.5))), track(10, link))
        raw.skillSpecification = 'CharacterNormalAttack'
        raw.blackboard = [{ key, valueDouble: 0 }]
        d.insert(d.skills, id, raw)
        d.tables.SkillPatchTable[id] = { SkillPatchDataBundle: [{ skillId: id, level: 7, blackboard: [{ key, value: index ? 23 : 0 }] }] }
    }
    const get = async () => {
        const data = await analyzeSelection({ ...d, group: groups })
        return getCombatGroup(groups, d.tables.SkillPatchTable, 7, {}, data.guide.finalStrike)
    }
    const model = await get()
    assert.match(model.description, /poise>23<.*其他数值为—/)
    assert.equal(model.unresolvedCount, 1)
    poise.onlyEnableForMainChar = false
    assert.match((await get()).description, /poise>—</)
    poise.onlyEnableForMainChar = true
    d.files.get('s/' + first).actionGroupData.timelineActions.pop()
    assert.match((await get()).description, /poise>—</)
})

function kitWithoutText(seed) {
    const d = fresh(seed)
    const gain = seed + '_build'
    const other = { key: gain, title: '', skillGroupType: 3, skillGroupId: gain, skillIdList: [gain] }
    d.group.title = d.group.name.text = d.group.desc.text = ''
    d.row.groups.unshift(other)
    d.tables.CharGrowthTable[d.row.id].skillGroupMap[gain] = other
    d.tables.SkillPatchTable[gain] = { SkillPatchDataBundle: [1, 7].map(level => ({ skillId: gain, level, blackboard: [] })) }
    for (const patch of d.tables.SkillPatchTable[d.move].SkillPatchDataBundle) patch.subDescDataList = []
    const producer = apply(d.status)
    d.insert(d.skills, gain, skill(gain, track(2, producer)))
    const clear = action('FinishBuffAction', { buffOwner: target('Owner'), buffIds: [d.status], finishAll: true })
    const sequence = d.root.actionGroupData.timelineActions[0]._sequenceActionData.actionData
    sequence.push(clear)
    return { ...d, gain, producer, clear, sequence }
}

test('a nameless kit links the actual stack source, counter, formula and removal at each level', async () => {
    const d = kitWithoutText('new-kit')
    const report = await actionSummary(d)
    assert.deepEqual(d.issues, [])
    assert.equal(d.reads.get('b/' + d.status), 1)
    assert.equal(report.items.length, 2)
    assert.ok(report.items.every(item => item.facts.length))
    assert.match(report.items[1].facts[0].line, /每多一层.*40 个百分点.*300%/)
    const [pair] = report.stacks
    assert.match(pair.title, /5 层/)
    assert.equal(pair.sources[0].group.key, d.gain)
    assert.match(pair.sources[0].line, /1 层.*6 秒/)
    assert.equal(pair.uses[0].group.key, d.group.key)
    assert.match(pair.uses[0].line, /自然伤害倍率.*清空/)
    const low = await actionSummary({ ...d, level: 1 })
    assert.match(low.items[1].facts[0].line, /20 个百分点.*200%/)
    assert.equal(d.reads.get('b/' + d.status), 2)
    d.tables.SkillPatchTable[d.gain] = { SkillPatchDataBundle: [{ skillId: d.gain, level: 1 }] }
    const wrong = await actionSummary(d)
    assert.equal(wrong.items[0].otherLevel, true)
    assert.equal(wrong.stacks.length, 0)
})

test('applying a lookalike to another target, a zero count or a runtime selection cannot prove a stack source', async () => {
    for (const variant of ['enemy', 'other', 'disabled', 'runtime', 'zero', 'unknown', 'cap', 'mixed', 'tag']) {
        const d = kitWithoutText('guarded-' + variant)
        const { producer, sequence } = d
        if (variant === 'enemy') producer.targetSettings = target('Target')
        if (variant === 'other') {
            producer.buffs[0].buffId = 'second'
            d.insert(d.buffs, 'second', { ...buff('second'), stackingSettings: { stackingType: 'Stack', maxStackCnt: 5 } })
        }
        if (variant === 'disabled') producer.isEnable = false
        if (variant === 'runtime') producer.buffs[0].readIdFromBlackboard = true
        if (variant === 'zero') producer.count = literal(0)
        if (variant === 'unknown') producer.count = ref('unset')
        if (variant === 'cap') d.files.get('b/' + d.status).stackingSettings.useMaxStackCntKey = true
        if (variant === 'mixed') sequence[0].buffSettings.buffIdList.push('second')
        if (variant === 'tag') sequence[0].buffSettings.checkType = 'Tag'
        const result = await actionSummary(d)
        assert.equal(result.stacks.length, 0, variant)
        if (variant === 'zero') assert.equal(result.items[0].facts.length, 0)
    }
})

test('a conditional, earlier, partial or simultaneous removal never becomes a guaranteed reset', async () => {
    for (const variant of ['branch', 'before', 'partial', 'simultaneous', 'enemy', 'jump']) {
        const d = kitWithoutText('gated-' + variant)
        const { sequence: actions, clear } = d
        actions.pop()
        const list = d.root.actionGroupData.timelineActions
        if (variant === 'branch') list.push(track(9, action('IfElseAction', {
            conditionAction: sequence(action('CheckSkillHasHit', {})),
            succeedActions: sequence(clear), failActions: sequence(), alwaysNext: true
        })))
        if (variant === 'before') list.unshift(track(1, clear))
        if (variant === 'partial') actions.push({ ...clear, finishAll: false, finishLayerCnt: literal(1) })
        if (variant === 'simultaneous') list.push(track(4, clear))
        if (variant === 'enemy') actions.push({ ...clear, buffOwner: target('Target') })
        if (variant === 'jump') list.push(track(6, action('JumpToAction', { destFrame: 13 })), track(8, clear))
        const report = await actionSummary(d)
        assert.equal(report.stacks.length, 1, variant)
        assert.doesNotMatch(report.stacks[0].uses[0].line, /清空/, variant)
    }
})

test('the formula selects its own counter, even with identically titled moves and independent timelines', async () => {
    const d = kitWithoutText('origin')
    const name = 'unrelated'
    d.insert(d.skills, name, skill(name, track(2, stack('u', d.status), structuredClone(d.clear))))
    d.group.skillIdList.unshift(name)
    d.sequence.pop()
    d.root.actionGroupData.timelineActions.unshift(track(1, stack('w', d.status), structuredClone(d.clear)))
    const report = await actionSummary(d)
    assert.equal(report.stacks.length, 1)
    assert.doesNotMatch(report.stacks[0].uses[0].line, /清空/)
    d.sequence.unshift(stack('unbound', d.status))
    assert.equal((await actionSummary(d)).stacks.length, 0)
})

test('an aborted or failed summary is not cached and a subsequent request can recover', async () => {
    const d = kitWithoutText('retry')
    const id = 'b/' + d.status
    const original = d.files.get(id)
    d.files.delete(id)
    const report = await actionSummary(d)
    assert.equal(report.retryable, true)
    assert.equal(report.stacks.length, 0)
    d.files.set(id, original)
    const cancel = new AbortController()
    const pending = actionSummary({ ...d, signal: cancel.signal })
    cancel.abort()
    await assert.rejects(pending, { name: 'AbortError' })
    const retry = await actionSummary(d)
    assert.equal(retry.retryable, false)
    assert.equal(retry.stacks.length, 1)
})

test('an inactive tag query next to an ID selector must not change the test or explain a nested branch', () => {
    const test = action('CheckBuffStackNumAdvanced', {
        checkTarget: target('Owner'), buffStackNumType: 'BuffCount', compareType: 'GE', value: literal(1),
        buffSettings: { checkType: 'Id', buffIdList: ['unknown'], tagQuery: { queryType: 'HasAny', tags: [{ tagId: 1 }, { tagId: 2 }] } }
    })
    const board = { value: field => field?.value, subject: () => '自身' }
    const ids = new Set()
    assert.deepEqual(conditionSequence([test], board, labels(), true, ids), ['自身已有所需状态时'])
    assert.deepEqual([...ids], ['unknown'])
    test.buffSettings.checkType = 'Tag'
    ids.clear()
    assert.notDeepEqual(conditionSequence([test], board, labels(), true, ids), ['自身已有所需状态时'])
    assert.deepEqual([...ids], [])
})


test('a positive requirement on another move must be satisfied by the same recipient', async () => {
    const d = kitWithoutText('conditional')
    d.files.get('b/' + d.status).stackingSettings.stackingType = 'Unique'
    const gate = action('CheckBuffStackNumAdvanced', {
        checkTarget: target('Owner'), buffSettings: { checkType: 'Id', buffIdList: [d.status] },
        buffStackNumType: 'BuffCount', compareType: 'GE', value: literal(1)
    })
    const branch = action('IfElseAction', { conditionAction: sequence(gate),
        succeedActions: sequence(damage(literal(2.5))), failActions: sequence(), alwaysNext: true })
    d.root.actionGroupData.timelineActions = [track(2, branch)]
    const links = async () => (await actionSummary(d)).links
    const [self] = await links()
    assert.equal(self.self, true)
    assert.match(self.sources[0].line, /自身.*6 秒/)
    assert.match(self.uses[0].line, /自身.*250%/)
    gate.checkTarget = target('Target')
    assert.deepEqual(await links(), [])
    d.producer.targetSettings = target('Target')
    const [enemy] = await links()
    assert.equal(enemy.self, false)
    assert.match(enemy.uses[0].line, /目标仍带有.*250%/)
    gate.compareType = 'LT'
    assert.deepEqual(await links(), [])
    branch.failActions = branch.succeedActions
    branch.succeedActions = sequence()
    assert.equal((await links()).length, 1)
    branch.conditionAction.actionData.push(action('CheckSkillHasHit', {}))
    assert.deepEqual(await links(), [])
    branch.conditionAction = sequence(action('OrConditionAction', {
        conditionList: [sequence(gate), sequence(action('CheckSkillHasHit', {}))]
    }))
    assert.deepEqual(await links(), [])
    gate.compareType = 'GE'
    branch.succeedActions = sequence(damage(literal(2.5)))
    branch.conditionAction = sequence(gate)
    assert.deepEqual(await links(), [])
    branch.failActions = sequence()
    gate.buffSettings.buffIdList.push({ readIdFromBlackboard: true, buffId: 'secondary' })
    assert.deepEqual(await links(), [])
})

test('standalone status checks, inverted tests, inactive sources and delayed re-selection stay distinct', async () => {
    const d = kitWithoutText('checked')
    const gate = action('CheckBuffStackNum', { buffId: { buffId: d.status }, checkTarget: target('Source'),
        compareType: 'GT', value: literal(0) })
    const hit = damage(literal(0.75))
    const get = async (...steps) => {
        d.root.actionGroupData.timelineActions = [track(1, ...steps)]
        return (await actionSummary(d)).links
    }
    assert.equal((await get(gate, hit)).length, 1)
    assert.deepEqual(await get(hit, gate), [])
    assert.deepEqual(await get(action('NotNextCheckAction'), gate, hit), [])
    gate.limitSkillCastId = true
    assert.deepEqual(await get(gate, hit), [])
    gate.limitSkillCastId = false
    d.producer.count = literal(0)
    assert.deepEqual(await get(gate, hit), [])
    d.producer.count = literal(1)
    d.producer.buffs[0].readIdFromBlackboard = true
    assert.deepEqual(await get(gate, hit), [])
})

test('only a verified local one-shot gate earns first-trigger wording', async () => {
    const d = fresh('flag')
    const key = 'opaqueSlot'
    const field = { key, isDynamic: true, valueDouble: 0 }
    d.root.blackboard.push(field)
    const gate = action('CompareFloat', { valueA: ref(key), valueB: literal(0), compare: 'Equals' })
    const write = action('ModifyDynamicBlackboard', { key, operation: 'Assign', directValue: true, value: literal(1) })
    const gain = action('ObtainCostAction', { costType: 'Atb', atbGainMethod: 'Gain', costValue: literal(15), coefficient: literal(1) })
    const line = async (...tracks) => {
        d.root.actionGroupData.timelineActions = tracks
        const result = await analyzeSelection(d)
        return result.actions[0].steps.find(s => s.kind === 'resource').sentence
    }
    assert.match(await line(track(4, gate, gain, write)), /第一次.*15/)
    const branch = action('IfElseAction', { conditionAction: sequence(gate),
        succeedActions: sequence(write, gain), failActions: sequence(), alwaysNext: true })
    assert.match(await line(track(4, branch)), /第一次/)
    assert.doesNotMatch(await line(track(4, gate, gain), track(4, write)), /第一次/)
    assert.doesNotMatch(await line(track(4, gate, gain, action('CheckSkillHasHit'), write)), /第一次/)
    assert.doesNotMatch(await line(track(4, gate, gain, write), track(6, { ...write, value: literal(0) })), /第一次/)
    assert.doesNotMatch(await line(track(4, action('NotNextCheckAction'), gate, gain, write)), /第一次/)
    field.valueDouble = 1
    assert.doesNotMatch(await line(track(4, gate, gain, write)), /第一次/)
})

test('context checks read only the enabled selector, including in a negative branch', () => {
    const names = { statuses: new Map([['active', '余音']]) }
    const test = action('CheckBuffIdInContextAdvanced', { checkType: 'Tag',
        query: { queryType: 'HasAny', tags: [{ tagId: 9 }] }, buffIdList: [{ buffId: 'active' }] })
    const ids = new Set()
    const checked = () => conditionSequence([test], { value: field => field?.value }, labels(names), false, ids).join()
    assert.doesNotMatch(checked(), /余音/)
    assert.equal(ids.size, 0)
    test.checkType = 'Id'
    assert.match(checked(), /余音/)
    assert.deepEqual([...ids], ['active'])
    ids.clear()
    test.buffIdList[0].readIdFromBlackboard = true
    assert.doesNotMatch(checked(), /余音/)
    assert.equal(ids.size, 0)
})

test('basic attack panel totals are separate from rounded per-hit results and exclude other moves', async () => {
    const d = fresh('sequences')
    const [start, finish, extra] = ['a0', 'a1', 'other']
    const next = id => action('ComboCacheAction', { mappingDataList: [{ cmdType: 'Attack', skillId: id }] })
    d.group.skillGroupType = 0
    d.group.skillIdList = [start, finish, extra]
    for (const [index, id] of d.group.skillIdList.entries()) {
        const root = skill(id, track(1, damage(literal(index ? 1.02 : 0.62))),
            track(4, ...index === 0 ? [damage(literal(0.62))] : []), track(6, next(index === 0 ? finish : start)))
        root.skillSpecification = id === extra ? 'CharacterPlungingAttack' : 'CharacterNormalAttack'
        d.insert(d.skills, id, root)
        d.tables.SkillPatchTable[id] = { SkillPatchDataBundle: [{ skillId: id, level: d.level, blackboard: [],
            subDescDataList: [{ name: '普攻第' + ('一二三'[index]) + '段倍率', desc: index === 0 ? '125%' : '102%' }] }] }
    }
    const data = await analyzeSelection(d)
    assert.equal(data.guide.basic.value, '227%')
    assert.equal(data.guide.items[1].through, '227%')
    assert.equal(data.guide.items[2].through, undefined)
    assert.equal(data.guide.combo.count, 3)
    assert.equal(data.guide.combo.total.toFixed(2), '2.26')
    assert.match((await actionSummary(d)).items[0].facts[0].details[0], /227%/)
    const first = d.files.get('s/' + start)
    first.actionGroupData.timelineActions.at(-1)._sequenceActionData.actionData.push(next(extra))
    assert.equal((await analyzeSelection(d)).guide.basic, undefined)
    const row = (name, value) => ({ values: [{ name, value }] })
    assert.equal(basicPanel([row('BATK SEQ 1 Multiplier', '75%'), row('BATK SEQ 2 Multiplier', '86%')]).value, '161%')
    assert.equal(basicPanel([row('普攻第一段倍率', '75%'), row('普攻第三段倍率', '86%')]), undefined)
    assert.equal(basicPanel([row('普攻第一段倍率', '75'), row('普攻第二段倍率', '86%')]), undefined)
})

test('a controlled projectile combines Stagger and SP only for the same confirmed launch', async () => {
    const d = fresh('paired')
    d.group.skillGroupType = 0
    d.root.skillSpecification = 'CharacterNormalAttack'
    const unit = { damageAttributeType: 'Poise', onlyEnableForMainChar: true,
        poiseCalculation: action('DefiniteValueCalculation', { value: literal(12), applyScale: false }) }
    const hit = damage(literal(1))
    hit.damageUnits.push(unit)
    const gain = action('ObtainCostAction', { target: target('Source'), costType: 'Atb',
        atbOnlyMainChar: true, atbGainMethod: 'Gain', costValue: literal(17), coefficient: literal(1) })
    const child = skill('child', track(0, hit, gain))
    d.insert(d.skills, 'child', child)
    d.root.actionGroupData.timelineActions = [track(1, projectile('child'))]
    const control = async () => (await analyzeSelection(d)).guide.items[0].control
    assert.match(await control(), /主控.*12 点失衡.*17 点技力/)
    gain.atbOnlyMainChar = false
    assert.equal(await control(), '')
    gain.atbOnlyMainChar = true
    child.actionGroupData.timelineActions = [track(0, hit)]
    d.insert(d.skills, 'other', skill('other', track(0, gain)))
    d.root.actionGroupData.timelineActions = [track(1, projectile('child'), projectile('other'))]
    assert.equal(await control(), '')
})

test('only effects in the same caller and branch may share a prerequisite in the short reading', async () => {
    const d = fresh('sibling')
    const gain = action('ObtainCostAction', { costType: 'Atb', atbGainMethod: 'Gain', costValue: literal(19), coefficient: literal(1) })
    const branch = (...moves) => action('IfElseAction', {
        conditionAction: sequence(action('CheckMainCharacterCondition', { checkTarget: target('Owner') })),
        succeedActions: sequence(...moves), failActions: sequence(), alwaysNext: true
    })
    const hit = damage(literal(1.25))
    const facts = async (...tracks) => {
        d.root.actionGroupData.timelineActions = tracks
        return (await actionSummary(d)).items[0].facts
    }
    const joined = await facts(track(1, branch(gain, hit)))
    assert.equal(joined.length, 1)
    assert.match(joined[0].route.lead, /主控/)
    assert.match(joined[0].line, /19 点技力/)
    assert.match(joined[0].details[0], /其中一击.*125%/)
    for (const tracks of [[track(1, branch(gain), branch(hit))], [track(1, branch(gain)), track(1, branch(hit))],
        [track(1, branch(gain)), track(4, branch(hit))]]) {
        const apart = await facts(...tracks)
        assert.equal(apart.length, 2)
        assert.ok(apart.every(f => f.line.includes('主控')))
    }
})

test('summons keep distinct parameters, explicit transfers and per-branch overrides', async () => {
    const child = skill('child')
    const spawn = (assignBlackboard, ...assignItems) => action('SpawnAbilityEntity', {
        abilityEntitySkillId: 'child', abilityEntityId: 'entity', assignBlackboard, assignItems
    })
    const parent = skill('parent', track(1,
        spawn(false, assign('out', 'input')),
        spawn(false, constant('out', 7)),
        spawn(true, constant('input', 12)),
        action('IfElseAction', {
            conditionAction: sequence(action('CheckMainCharacterCondition', { checkTarget: target('Owner') })),
            succeedActions: sequence(action('ModifyDynamicBlackboard', {
                key: 'input', operation: 'Assign', directValue: true, value: literal(8)
            }), spawn(false, assign('out', 'input'))),
            failActions: sequence(spawn(false, assign('out', 'input')))
        })
    ))
    const collect = async value => {
        const calls = []
        parent.blackboard = [{ key: 'input', valueDouble: value }, { key: 'extra', valueDouble: 6 }]
        await window.AKEV3SkillData.analyzeSkill(parent, null, {
            loadSkillData: async () => child, skipGraph: true,
            onSpatialScope(scope, data, events, board) {
                if (data === child) calls.push(Object.fromEntries(board.entries.map(e => [e.key, e.value])))
            }
        })
        return calls
    }
    for (const input of [3, 9]) {
        assert.deepEqual(await collect(input), [{ out: input }, { out: 7 }, { input: 12, extra: 6 }, { out: 8 }, { out: input }])
    }
})
