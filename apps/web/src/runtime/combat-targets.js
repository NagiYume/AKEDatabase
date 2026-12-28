// A target group is local to an execution path. Its name is an opaque key,
// and the selector serialized beside a non-InstantSearch source can be stale.
const label = key => window.akeI18n?.t?.('modules.combat.targets.' + key, null, '') || ''
const type = node => String(node?.$type || '').split(/[+,]/, 1)[0].split('.').pop()
const selectorType = node => String(node?.$type || '').split(',', 1)[0].split('+')[1]
const isFinder = node => ['FindTargetAction', 'ContinuousFindTargetAction'].includes(type(node))
const list = value => Array.isArray(value) ? value : []

function teamTarget(selector, groups, context) {
    const validators = list(selector.validatorData)
    const processors = list(selector.postProcessorData)
    if (validators.some(item => selectorType(item) === 'MainCharacterValidator')) return 'main'
    if (!validators.length && !processors.length) return 'team'
    const filter = processors.at(-1)
    if (selectorType(filter) !== 'PriorityFilter' || filter.filterType !== 'CurHpRatioAsc'
        || !filter.limitMaxNum || filter.maxNum !== 1) return 'member'
    if (!validators.length && processors.length === 1) return 'lowest'
    if (!validators.length && processors.length === 2 && selectorType(processors[0]) === 'ExcludeTarget') {
        const exclude = processors[0].excludedTargetSettings
        if (exclude?.targetSource === 'MainCharacter'
            || (exclude?.targetSource === 'Context' && groups.get(exclude.targetGroupKey) === 'main')) return 'lowestSupport'
        if (exclude?.targetSource === 'Owner' && context.character && !context.isBuff) return 'lowestOther'
    }
    return 'lowestEligible'
}

function selectedTarget(settings, groups, context) {
    const selector = settings.selectorData
    const finder = selector?.finderData
    const kind = selectorType(finder)
    if (kind === 'CharacterTeamFinder') return teamTarget(selector, groups, context)
    if (kind === 'AllEnemyFinder' || kind === 'InFightEnemyFinder') return 'enemies'
    if (kind === 'MainTargetFinder') return 'locked'
    if (kind === 'OwnerSpawnedEntityFinder') return 'summon'
    if (['HitBoxFinder', 'ShapeFinder'].includes(kind) && finder.autoSetTargetFaction && finder.factionTarget === 'Anti') {
        // On a Buff, ActionOwner can be an enemy even when an operator applied it.
        const operator = settings.selectorOwner === 'MainCharacter'
            || (context.character && !context.isBuff && ['ActionSource', 'ActionOwner'].includes(settings.selectorOwner))
        return operator ? 'areaEnemies' : 'opposing'
    }
    return 'selected'
}

// Continuous searches may run in a separate timeline track while the skill
// channels. A track must cover the consumer's entire interval.
function activeSearches(timeline, index, groups, context) {
    const start = timeline[index]?._startFrame
    const end = timeline[index]?._endFrame
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return
    for (let i = 0; i < index && i < timeline.length; i++) {
        const track = timeline[i]
        if (!Number.isFinite(track?._startFrame) || !Number.isFinite(track?._endFrame)
            || track._startFrame > start || track._endFrame < end) continue
        for (const action of list(track?._sequenceActionData?.actionData)) {
            const key = action?.targetGroupKey
            if (!key || action.isEnable === false || type(action) !== 'ContinuousFindTargetAction') continue
            const value = selectedTarget(action, groups, context)
            groups.set(key, groups.has(key) && groups.get(key) !== value ? 'selected' : value)
        }
    }
}

function auraTarget(action, context) {
    const filter = action.targetFilter
    const faction = action.filterFactionSource?.targetSource
    const allies = filter?.autoSetTargetFaction && (faction === 'MainCharacter'
        || faction === 'Source' && context.character && !context.isBuff)
    if (allies && filter.factionTarget === 'Anti') return label(action.auraType === 'GlobalAura' ? 'enemies' : 'areaEnemies')
    if (allies && filter.factionTarget === 'Ally' && action.targetObjectType === 'Character') {
        return label(action.auraType === 'GlobalAura' ? 'member' : 'allyInRange')
    }
    return label('affected')
}

export function combatTarget(action, event, data, context = {}) {
    if (type(action) === 'AuraAction' && action.targetFilter) return auraTarget(action, context)
    const settings = [action?.targetSettings, action?.target, action?.buffOwner, action?.checkTarget,
        action?.dispelTargets, action?.defender, action?.hpOwner,
        action?.effectTargets?.length === 1 && action.effectTargets[0],
        action?.setAbilityEntityTarget ? action.abilityEntityTarget : null].find(field => field?.targetSource)
    if (!settings && !isFinder(action)) return ''
    const groups = new Map()
    let target = context.inheritedTarget || label('current')
    function resolve(field) {
        switch (field?.targetSource) {
            case 'Owner': return context.ownerTarget || label(context.isBuff ? 'holder' : context.character ? 'self' : 'owner')
            case 'Source': return context.sourceTarget || label(context.isBuff ? 'applier' : context.character ? 'self' : 'caster')
            case 'MainCharacter': return label('main')
            case 'Target': return target
            case 'InstantSearch': return label(selectedTarget(field, groups, context))
            case 'Context': {
                const key = groups.get(field.targetGroupKey)
                return key?.position ? window.akeI18n.t('modules.combat.targets.squadSlot', { n: key.position }) : label(key || 'selected')
            }
            default: return ''
        }
    }
    // In addition to active continuous searches, only preceding siblings
    // in the enclosing sequences can supply a group.
    if (['Context', 'Target', 'InstantSearch'].includes(settings?.targetSource) || !settings) {
        let node = data
        const path = String(event?.path || '')
        const relative = data?.actionGroupData ? path : path.replace(/^actionGroupData\./, '')
        let parent = ''
        for (const segment of relative.match(/[^.[\]]+/g) || []) {
            if (parent === 'timelineActions' && Array.isArray(node)) activeSearches(node, Number(segment), groups, context)
            if (parent === 'actionData' && Array.isArray(node)) {
                for (let i = 0; i < Number(segment) && i < node.length; i++) {
                    const previous = node[i]
                    const key = previous?.targetGroupKey
                    if (!key || previous.isEnable === false) continue
                    const slot = previous.slotIndex
                    if (isFinder(previous)) groups.set(key, selectedTarget(previous, groups, context))
                    else if (type(previous) === 'GetCharBySquadSlot' && !slot?.useBlackboardKey && !slot?.useCustomValue
                        && Number.isInteger(slot?.value) && slot.value >= 0) groups.set(key, { position: slot.value + 1 })
                    else groups.delete(key)
                }
            }
            if (segment === 'action' && type(node) === 'ForEachAction') {
                target = resolve(node.target) || label('selected')
            }
            if (segment === 'succeedActions' && type(node) === 'IfElseAction') {
                for (const test of list(node.conditionAction?.actionData)) {
                    if (test?.isEnable === false || type(test) !== 'CheckEnemyRank') continue
                    const field = test.target
                    if (field?.targetSource === 'Context' && field.targetGroupKey) groups.set(field.targetGroupKey, 'enemies')
                    if (field?.targetSource === 'Target') target = label('enemies')
                }
            }
            if (segment === 'actionInAura' && type(node) === 'AuraAction') target = auraTarget(node, context)
            if (segment === 'actionOnTick' && type(node) === 'ChannelingAction') {
                target = resolve(node.targetSettings) || label('selected')
            }
            parent = segment
            node = node?.[segment]
        }
    }
    return settings ? resolve(settings) : label(selectedTarget(action, groups, context))
}
