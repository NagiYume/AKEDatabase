import { sharedLoad } from './shared-request.js'

// The same projectile slots appear in SkillData and BuffData. A serialized
// file name in a disabled slot is not an instruction to cast that skill.
export const projectileSlots = [
    ['skillIdOnLaunch', 'projectileLaunch', 'castSkillOnLaunch'],
    ['projectileSkillId', 'projectileHit', 'castSkillOnHit'],
    ['skillIdOnBlock', 'projectileBlock', 'castSkillOnBlock'],
    ['skillIdOnReach', 'projectileReach', 'castSkillOnReach'],
    ['skillIdOnFinish', 'projectileFinish', 'castSkillOnFinish']
]

export function callbackSlots(type, action) {
    if (type.includes('LaunchProjectile')) return projectileSlots
    if (type === 'CastSkill') return [[action.skillId != null ? 'skillId' : 'castSkillId', 'castSkill']]
    if (type === 'SpawnAbilityEntity') return [['abilityEntitySkillId', 'abilityEntitySkill']]
    return []
}

// A separate hit against the environment may have no combat units at all.
// Only the explicit empty list is evidence. A missing list stays diagnostic.
export function environmentOnly(action) {
    return Array.isArray(action.damageUnits) && !action.damageUnits.length
        && action.hitEnvironment === true && !!action.hitEnvData?.valueCalculation
}

export function actionWindow(event) {
    const { startFrame, endFrame } = event
    const actionBound = event.raw.autoFinishByAction === true
    const known = actionBound && Number.isFinite(startFrame) && endFrame > startFrame && endFrame < 999999
    return { actionBound, windowSeconds: known ? (endFrame - startFrame) / 30 : null }
}

// Scope the cache to one selection. The inspector, the guide and the
// callbacks may need the same status, each with different arguments.
export function createBuffReader(index, signal) {
    const files = new Map()
    return id => sharedLoad(files, id, async () => {
        const url = index?.get(id)?.contentFile
        if (!url) throw new Error('MISSING_BUFF')
        const response = await (window.akeFetch || fetch)(url, { signal })
        if (!response.ok) throw new Error('BUFF_HTTP_' + response.status)
        const raw = await response.json()
        if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.id && raw.id !== id) throw new Error('INVALID_BUFF')
        return raw
    }, signal)
}
