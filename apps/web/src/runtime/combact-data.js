import {
    bindings, collectCombatEffects, conditionNames,
    conditionsFor, isCombatCallback, labels
} from './combat-effects.js'
import { createBuffReader } from './combat-links.js'
import { combatTarget } from './combat-targets.js'
import { potentialChanges, talentChanges } from './combat-values.js'
import { gamePlainText } from './game-text.js'
import { sharedLoad } from './shared-request.js'

const list = value => Array.isArray(value) ? value : []

// Cache and permission windows are separate. Neither proves that a player
// selected the next action, and a cycle back to the opener is not a callback.
function collectRelations(action, context) {
    const { id, raw, analysis, windows, links } = action
    const { potentials, talents, names } = context
    const board = bindings(analysis, potentials.get(id), raw, talents.get(id))
    const words = labels(names)
    const at = event => {
        board.at(event)
        board.subject = field => combatTarget({ target: field }, event, raw, { character: true })
        const ids = new Set()
        const conditions = conditionsFor(event, raw, board, words, ids)
        return {
            eventIndex: event.index, path: event.path, startFrame: event.startFrame,
            endFrame: event.endFrame, conditions, checkBuffIds: [...ids]
        }
    }
    const active = event => event?.enabled && !event.presentation
        && (event.source === 'timeline' || event.source === 'passive')

    for (const event of analysis.events) {
        if (!active(event)) continue
        const details = event.details
        // Use original mappings rather than the deduplicated link list:
        // two commands at the same event may lead to the same action.
        if (details?.mappings || details?.allowedSkillIds) {
            const source = at(event)
            for (const mapping of list(details.mappings)) {
                if (mapping.skillId) windows.push({
                    ...source, id: mapping.skillId, command: mapping.command, relation: 'comboCache'
                })
            }
            for (const target of list(details.allowedSkillIds)) {
                windows.push({ ...source, id: target, command: '', relation: 'allowNextSkill' })
            }
        }
    }
    for (const link of analysis.links) {
        if (!isCombatCallback(link)) continue
        const event = analysis.events[link.eventIndex]
        if (!active(event)) continue
        const source = at(event)
        if (link.resolvedId && board.value(link.resolvedId) !== link.id) continue
        links.push({ ...source, id: link.id, relation: link.relation, command: '' })
    }
}

// Keep callback arguments for calculation only. Repeated launches with
// different arguments are separate examples, including in the Skill page.
export function captureFormulas(action) {
    action.formulaScopes = []
    const instances = new Map()
    return scope => {
        if (!instances.has(scope.analysis)) {
            const canScale = scope.analysis.events?.some(e => e.enabled && !e.presentation
                && (e.type.startsWith('SaveBuffStackNum') || e.type === 'StoreAttributeValue'))
            instances.set(scope.analysis, canScale ? new Set() : null)
        }
        const seen = instances.get(scope.analysis)
        if (!seen) return
        const key = JSON.stringify([scope.supplied, scope.chain.map(c => c.relation)])
        if (seen.has(key)) return
        seen.add(key)
        action.formulaScopes.push(scope)
    }
}

// One selection owns its raw files and cancellation signal. The shared
// collector analyses each callback with the parameters of its own caller.
export async function analyzeGroup({ characterId, group, level, tables, skills, buffs, loadBuff, isCurrent = () => true, signal }) {
    const current = () => !signal?.aborted && isCurrent()
    function assertCurrent() {
        if (!current()) throw new DOMException('The operation was aborted.', 'AbortError')
    }
    assertCurrent()
    const patches = tables.SkillPatchTable
    const growth = tables.CharGrowthTable?.[characterId]
    const unlocks = tables.CharacterPotentialTable?.[characterId]
    const effects = tables.PotentialTalentEffectTable
    const owners = growth ? [growth] : []
    const ranks = unlocks ? [unlocks] : []
    const names = conditionNames(owners, ranks, effects)
    // skillReference may fall back to a shortened technical ID. A group name
    // alone cannot tell which of its actions was checked.
    if (window.akeData?.getConfig?.().showHidden !== true) {
        names.skills.clear()
        for (const owner of Object.values(growth?.skillGroupMap || {})) {
            const ids = list(owner?.skillIdList)
            const name = ids.length === 1 ? gamePlainText(window.AKEV3.text(owner.name, '')) : ''
            for (const id of ids) {
                names.skills.set(id, names.skills.has(id) && names.skills.get(id) !== name ? '' : name)
            }
        }
    }
    const context = {
        names, patches, level, character: true, isCurrent: current, includeChecks: true,
        loadBuff: loadBuff || (buffs ? createBuffReader(buffs, signal) : null),
        rootSkills: new Set(Object.values(growth?.skillGroupMap || {}).flatMap(item => list(item.skillIdList))),
        potentials: potentialChanges(ranks, effects), talents: talentChanges(owners, effects),
        analyzeSkill: window.AKEV3SkillData.analyzeSkill
    }
    const files = new Map()
    function loadSkill(id) {
        assertCurrent()
        const url = skills.get(id)?.contentFile
        if (!url) return null
        return sharedLoad(files, id, async () => {
            assertCurrent()
            const response = await (window.akeFetch || fetch)(url, { signal })
            if (!response.ok) throw new Error('SkillData HTTP ' + response.status)
            const data = await response.json()
            if (!data || typeof data !== 'object' || Array.isArray(data) || (data.skillId && data.skillId !== id)) {
                throw new Error('Invalid SkillData')
            }
            return data
        }, signal)
    }
    const ids = list(group?.skillIdList)
    const actions = ids.map(id => ({
        id, raw: null, analysis: null, patch: null,
        effects: [], links: [], windows: [], warnings: []
    }))
    let cursor = 0
    async function worker() {
        while (cursor < actions.length) {
            assertCurrent()
            const action = actions[cursor++]
            const { id, warnings } = action
            try {
                const raw = await loadSkill(id)
                assertCurrent()
                if (!raw) {
                    warnings.push({ code: 'MISSING_SKILL', skillId: id })
                    continue
                }
                action.raw = raw
                const bundle = list(patches?.[id]?.SkillPatchDataBundle)
                const patch = bundle.find(row => row?.level != null && Number(row.level) === Number(level)) ?? null
                action.patch = patch
                if (!patch) warnings.push({ code: bundle.length ? 'MISSING_LEVEL' : 'MISSING_PATCH', skillId: id })
                // Keep each summon tied to its own caller. Repeated spawns of the
                // same skill can inherit different sizes and lifetimes.
                action.spatialScopes = new Map()
                const analysis = await context.analyzeSkill(raw, patch, {
                    level, characterId, group, skipGraph: true, loadSkillData: loadSkill,
                    tables: { patches, potentialTalents: effects, potentials: context.potentials },
                    onSpatialScope(scopeId, data, events, blackboard) {
                        action.spatialScopes.set(scopeId, {
                            data, events, blackboard, names,
                            potentials: context.potentials.get(data.skillId), talents: context.talents.get(data.skillId)
                        })
                    }
                })
                assertCurrent()
                action.analysis = analysis
                for (const warning of analysis.spatial?.warnings || []) {
                    warnings.push({ code: warning.code, skillId: warning.skillId || id, path: warning.path })
                }
                collectRelations(action, context)
                const result = await collectCombatEffects({ ...context, skillId: id, raw, analysis, loadSkill,
                    onScope: captureFormulas(action) })
                assertCurrent()
                action.effects = result.effects
                warnings.push(...result.warnings)
            } catch (error) {
                assertCurrent()
                if (error?.name === 'AbortError') throw error
                warnings.push({ code: action.raw ? 'ANALYSIS_FAILED' : 'LOAD_FAILED', skillId: id })
            }
        }
    }
    await Promise.all(Array.from({ length: Math.min(3, actions.length) }, worker))
    assertCurrent()
    return { actions, names, incomplete: !actions.length || actions.some(action => action.warnings.length) }
}
