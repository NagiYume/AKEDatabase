import { bindings, conditionSequence, labels } from './combat-effects.js'
import { destination, location, measurements, priority, readDimension } from './combat-range.js'
import { formatNumber as number } from './combact-buffs.js'

const t = (key, params) => window.akeI18n.t('modules.combact.guideRange.' + key, params)
const range = (key, params) => window.akeI18n.t('modules.combat.rangeGuide.' + key, params)
const join = parts => parts.filter(Boolean).join(' · ')
const list = value => Array.isArray(value) ? value : []

// ATTR_MAP in maps.json identifies 90 as NormalAttackStartRange and 12
// as NormalAttackRange. Never pick a breakthrough stage on the user's behalf.
function basicReach(character) {
    const stages = list(character?.attributes)
    const distance = type => {
        const values = stages.map(stage => list(stage?.Attribute?.attrs).find(row => row.attrType === type)?.attrValue)
        if (values[0] > 0 && values.every(n => Number.isFinite(n) && n === values[0])) return number(values[0])
    }
    const start = distance(90)
    const reach = distance(12)
    if (start && start === reach) return t('basic', { n: reach })
    return join([start && t('start', { n: start }), reach && t('reach', { n: reach })])
}

function area(fact) {
    const dimensions = fact.geometry.dimensions
    const height = readDimension(dimensions.height || dimensions.sizeY)
    const radius = dimensions.radius
    const profile = radius?.profile
    const size = !dimensions.angle && (profile?.base ?? readDimension(radius)) > 0
        ? t('radius', { n: number(profile?.base ?? readDimension(radius)) }) : measurements(fact.geometry)
    const upgrade = profile && profile.upgraded !== profile.base
        ? range('upgradedRadius', { n: number(profile.upgraded), level: profile.level }) : ''
    return join([size || range('unknown'), upgrade, height > 0 && t('height', { n: number(height) }),
        !profile && fact.resolution === 'conditional' && range('variable')])
}

// The field action can outlast its owner. A parent's lifetime override takes
// precedence over the child's animation length and its local defaults.
function lifetime(fact, scopes, boardAt) {
    const origin = fact.origin
    const parent = scopes.get(origin?.parentScopeId)
    const spawn = parent?.events[origin?.spawnEventIndex]
    const frames = fact.timing?.durationFrames
    if (spawn?.raw.overrideDuration) {
        const duration = boardAt(parent, spawn).value(spawn.raw.duration)
        if (Number.isFinite(duration) && duration > 0) return t('lifetime', { n: number(duration) })
    }
    if (!origin && fact.eventSource === 'timeline' && frames > 0) {
        return t('window', { n: number(frames / 30) })
    }
    return ''
}

function pullDetails(pull, scope, boardAt) {
    const event = scope?.events[pull.eventIndex]
    const action = event?.raw
    if (!action) return ''
    const board = boardAt(scope, event)
    const speed = action.pullSpeedUseBb ? board.value(action.pullSpeedBb) : action.pullSpeed
    const stop = action.stopTolerance
    const tiers = []
    if (pull.attenuation) {
        for (const entry of list(action.attenuationValues)) {
            if (!entry?.superArmorValue?.useCustomValue) continue
            const resistance = board.value(entry.superArmorValue)
            const factor = entry.attenuationFactor
            if (!Number.isFinite(resistance) || !Number.isFinite(factor)) continue
            tiers.push(t(factor === 0 ? 'immune' : 'attenuation', { n: number(resistance), rate: number(factor * 100) }))
        }
    }
    return join([
        !action.fixedDistanceMode && Number.isFinite(speed) && speed > 0 && t('speed', { n: number(speed) }),
        Number.isFinite(stop) && stop > 0 && t('stop', { n: number(stop) }),
        ...tiers, !tiers.length && pull.attenuation && range('resistance')
    ])
}

export function guideRange(item, character) {
    const { analysis, raw, spatialScopes: scopes } = item
    const spatial = analysis?.spatial
    if (!spatial || !scopes) return []
    const rows = new Set()
    const boards = new Map()
    function boardAt(scope, event) {
        if (!boards.has(scope)) boards.set(scope, bindings(scope, scope.potentials, scope.data, scope.talents))
        const board = boards.get(scope)
        board.at(event)
        return board
    }
    function add(parts, ...facts) {
        const conditions = new Set()
        for (const condition of facts.flatMap(fact => fact?.conditions || [])) {
            const scope = scopes.get(condition.controllerScope)
            const controller = scope?.events[condition.controllerEventIndex]
            if (condition.type !== 'branch' || controller?.type !== 'IfElseAction') {
                conditions.add(t('conditional'))
                continue
            }
            const captions = conditionSequence(controller.raw.conditionAction?.actionData, boardAt(scope, controller),
                labels(scope.names), condition.outcome === 'success')
            for (const caption of captions) conditions.add(caption)
        }
        rows.add(join([...conditions, ...parts]))
    }
    if (raw.skillSpecification === 'CharacterNormalAttack') rows.add(basicReach(character))
    for (const fact of spatial.castLimits) {
        if (fact.origin || !['FromLeader', 'FromCaster'].includes(fact.checkType)) continue
        const distance = readDimension(fact.geometry.dimensions.distance)
        if (!(distance > 0)) continue
        const cast = raw.castData
        const scope = scopes.get(fact.scopeId)
        const limit = cast?.checkHeightDiff && scope && boardAt(scope, null).value(cast.heightDiffLimit)
        add([t(fact.custom ? 'cast' : 'aim', { n: number(distance) }),
            range(fact.checkType === 'FromLeader' ? 'leaderDistance' : 'casterDistance'),
            Number.isFinite(limit) && t('heightLimit', { n: number(limit) })], fact)
    }
    const directSearches = new Set()
    for (const fact of spatial.impactVolumes) {
        if (fact.consumers.every(entry => entry.actionType === 'PullAction')) continue
        const damage = fact.consumers.some(entry => entry.category === 'damage')
        if (damage && !fact.origin && !fact.conditions?.length && fact.eventSource === 'timeline'
            && fact.actionType === 'FindTargetAction' && fact.unrestrictedSearch
            && Number.isFinite(fact.timing?.startFrame)) directSearches.add(fact.timing.startFrame)
        add([t(damage ? 'damage' : 'effect'), area(fact), location(fact),
            priority(fact) || (fact.unrestrictedSearch && t('uncapped'))], fact)
    }
    for (const fact of spatial.persistentFields) {
        add([t('field'), area(fact), lifetime(fact, scopes, boardAt), location(fact),
            fact.anchor.fixedWhenStart && range('fixed')], fact)
    }
    const searches = new Map(spatial.targetSearches.map(fact => [fact.id, fact]))
    for (const pull of spatial.pulls) {
        const scope = scopes.get(pull.scopeId)
        const matches = pull.searchIds.map(id => searches.get(id)).filter(Boolean)
        for (const fact of matches.length ? matches : [null]) {
            const interval = fact?.continuous && scope?.events[fact.eventIndex]?.raw.findInterval
            add([range('pull'), fact ? area(fact) : range('unknown'), destination(pull), fact && priority(fact),
                interval > 0 && t('interval', { n: number(interval) }), pullDetails(pull, scope, boardAt)], pull, fact)
            if (pull.targetType === 'Enemy' && pull.origin && fact && directSearches.size) {
                rows.add(t('separate'))
            }
        }
    }
    if (directSearches.size > 1) rows.add(t('reselect'))
    for (const fact of spatial.selectionHints) {
        if (!fact.origin && measurements(fact.geometry)) add([range('hint'), area(fact)], fact)
    }
    return [...rows].filter(Boolean)
}
