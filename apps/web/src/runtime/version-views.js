import { formatCharacter, formatPatch, replaceEffectPlaceholders } from './display-effects.js'
import { formatCnRange } from './game-time.js'

// Store only values presented by the corresponding view. Keys are for joins,
// never diff entire source records or expose a path from a table.
const text = ref => typeof ref === 'string' ? ref : ref?.text || ''
const positive = value => value > 0 ? value : undefined
export const period = range => range ? formatCnRange(range.open ?? range.openTime, range.close ?? range.closeTime) : ''
export const bundles = rows => (rows || []).map(({id, count}) => ({ id, count }))
export const tagsFor = (ids, meta) => ids.map(id => meta[id]?.label).filter(Boolean).sort()

export function itemView(row, type, showing, periods, use, equip) {
    const describe = ref => replaceEffectPlaceholders(text(ref), use, equip)
    const typeName = text(type?.name) || row.type
    const displayName = text(showing?.name) || showing?.type
    const stack = value => value === -1 ? undefined : value
    return {
        name: text(row.name), rarity: row.rarity, icon: row.iconId, desc: text(row.desc),
        decoDesc: text(row.decoDesc) === text(row.desc) ? '' : text(row.decoDesc),
        typeName, displayName: displayName === typeName ? undefined : displayName,
        maxStack: stack(row.maxStackCount), backpack: stack(row.maxBackpackStackCount), storage: type?.storageSpace,
        periods: Object.fromEntries(Object.entries(periods).map(([key, value]) => [key, period(value)])),
        effects: { use: describe(use?.itemUseDesc), duration: text(use?.itemUseDesc) ? positive(use.duration) : undefined,
            equip: describe(equip?.equipDesc), extra: describe(equip?.equipExtraDesc), charges: equip?.chargeCount,
            cooldown: positive(equip?.cooldown), cast: positive(equip?.castTime),
            recoverCount: positive(equip?.recoverUpperCount), recover: positive(equip?.recoverTime) }
    }
}

export function patchView(patches, ids) {
    return (ids || []).map(id => {
        const rows = patches?.[id]?.SkillPatchDataBundle || []
        return { key: id, name: text(rows[0]?.skillName), ranks: rows.map(row => ({
            level: row.level, effect: formatPatch(text(row.description), Object.fromEntries(
                (row.blackboard || []).map(entry => [entry.key, entry.value])))
        })) }
    }).filter(skill => skill.ranks.length)
}

export function weaponView(row, item, tags, patches, breaks, upgrades) {
    return {
        name: text(item.name), icon: item.iconId, rarity: row.rarity, type: row.weaponType, tags,
        desc: text(item.desc), decoDesc: text(item.decoDesc), storyText: text(row.weaponDesc),
        skills: patchView(patches, row.weaponSkillList),
        growth: (upgrades?.list || []).map(({ weaponLv, baseAtk }) => ({ weaponLv, baseAtk })),
        materials: (breaks?.list || []).map(stage => ({
            level: stage.breakthroughShowLv, gold: positive(stage.breakthroughGold),
            items: bundles(stage.breakItemList?.filter(item => item.count > 0)),
            bounds: (stage.skillLevelBounds || []).map(bound => [bound.lowerBound, bound.upperBound])
        }))
    }
}

export function equipStats(mod) {
    if (!mod) return
    return { key: [mod.modifierType, mod.attrType, mod.compositeAttr || ''].join(':'),
        value: mod.attrValue, enhanced: mod.attrIndex > 0 ? mod.enhancedAttrValues?.slice(0, 3) : undefined }
}

const growthKeys = new Set([2, 3, 39, 40, 41, 42, 49, 25])
function characterGrowth(rows) {
    const levels = new Map()
    for (const row of rows || []) {
        const attrs = row.Attribute?.attrs || []
        const level = attrs.find(attr => attr.attrType === 0)?.attrValue
        if (level == null || levels.get(level)?.stage > (row.breakStage ?? 0)) continue
        // HP is derived from the level. The raw HP field is only used in a tooltip.
        const values = Object.fromEntries(attrs.filter(a => growthKeys.has(a.attrType)).map(a =>
            [a.attrType, Number(a.attrValue).toFixed([25,49].includes(a.attrType) ? 3 : 2)]))
        levels.set(level, { stage: row.breakStage ?? 0, values })
    }
    return Object.fromEntries(Array.from(levels, ([level, row]) => [level, row.values]))
}

function skillEffect(effect, maps, fallback) {
    const desc = text(effect?.desc) || text(fallback?.description)
    const data = !text(effect?.desc) && fallback?.blackboard?.length ? [{ attachSkill: fallback }] : effect?.dataList || []
    const values = {}
    for (const item of data) {
        for (const source of [item.attachSkill, item.attachBuff]) {
            for (const param of source?.blackboard || []) values[param.key] = param.value
        }
        const bb = item.skillBbModifier
        if (bb?.bbKey) values[bb.bbKey] = bb.floatValue
        const param = item.skillParamModifier
        const attr = item.attrModifier
        if (param?.paramValue && maps.param_type_map?.[param.paramType]) values[maps.param_type_map[param.paramType]] = param.paramValue
        if (attr?.attrValue && maps.ATTR_MAP_EN?.[attr.attrType]) values[maps.ATTR_MAP_EN[attr.attrType]] = attr.attrValue
    }
    return formatCharacter(desc, values)
}

export function characterView(row, grow, patches, potential, effects, schedule, profile, profession, logistics, maps) {
    const skills = Object.values(grow.skillGroupMap || {}).map(group => {
        const lists = (group.skillIdList || []).map(id => patches?.[id]?.SkillPatchDataBundle).filter(list => list?.length)
        if (!lists.length && patches?.[group.skillGroupId]) lists.push(patches[group.skillGroupId].SkillPatchDataBundle || [])
        const conditions = [1, 2].filter(i => group['conditionId' + i])
        const names = Object.fromEntries(conditions.map(i => [group['conditionId' + i], text(group['conditionName' + i])]))
        const values = Object.fromEntries(lists.flatMap(list => (list.at(-1)?.blackboard || []).map(bb => [bb.key, bb.value])))
        const render = ref => formatCharacter(text(ref), values)
        const sub = lists.some(list => list.some(row => row.subDescDataList?.some(entry => text(entry.name))))
        const number = value => typeof value === 'number' ? value.toFixed(2) : value
        return { key: group.skillGroupId || group.skillIdList?.[0], name: text(group.name), desc: render(group.desc), icon: group.icon,
            conditions: conditions.map(i => [text(group['conditionName' + i]), render(group['conditionDesc' + i]), render(group['conditionPostDesc' + i])]),
            levels: lists.map((list, index) => list.map(patch => ({
                cooldown: index === 0 ? number(patch.coolDown ?? 0) : undefined, cost: index === 0 ? number(patch.costValue ?? 0) : undefined,
                descriptions: (patch.subDescDataList || []).filter(entry => text(entry.name))
                    .map(entry => [names[entry.conditionId] || '', text(entry.name), entry.desc ?? '']),
                values: sub ? [] : Object.fromEntries((patch.blackboard || []).filter(bb => bb.key).map(bb => [bb.key, number(bb.value ?? 0)]))
            }))) }
    })
    const talents = Object.values(grow.talentNodeMap || {}).filter(node => node.nodeType === 4 && effects?.[node.passiveSkillNodeInfo?.talentEffectId])
        .map(node => {
            const info = node.passiveSkillNodeInfo
            const effect = effects?.[info.talentEffectId]
            return { key: [info.index, info.level].join('/'), name: text(info.name) || text(effect?.name), level: info.level, effect: skillEffect(effect, maps), materials: bundles(node.requiredItem) }
        })
    return { name: text(row.name), rarity: row.rarity, profile: text(profile), profession: text(profession),
        type: grow.charTypeId, role: grow.profession, weapon: grow.weaponType, tags: grow.charBattleTag,
        main: row.mainAttrType, sub: grow.subAttrType ?? row.subAttrType,
        growth: characterGrowth(row.attributes), skills, talents, logistics,
        potentials: (potential?.potentialUnlockBundle || []).map(entry => ({
            name: text(entry.name), level: entry.level, materials: (entry.itemIds || []).map((id, i) => [id, entry.itemCnts?.[i] || 0]),
            effect: skillEffect(effects?.[entry.potentialEffectId], maps,
                patches?.[entry.potentialEffectId]?.SkillPatchDataBundle?.[0])
        })),
        castNames: ['ChiCVName', 'JapCVName', 'EngCVName', 'KorCVName'].map(key => text(row.cvName?.[key])).filter(Boolean),
        records: (row.profileRecord || []).map(entry => [text(entry.recordTitle), text(entry.recordDesc)]),
        voice: (row.profileVoice || []).map(entry => ({ key: entry.voId, title: text(entry.voiceTitle), desc: text(entry.voiceDesc) })),
        schedule: { trials: schedule?.trials.map(period), pools: schedule?.pools.map(pool => pool.name),
            gifts: schedule?.gifts.map(gift => [gift.name, period(gift)]) } }
}

export const legacyResistances = Object.freeze([80, 81, 82, 83, 84, 85])

export function enemyView(row, type, variants, attrs, abilities, id) {
    return {
        name: text(row.name), desc: text(row.description), typeName: text(type?.name),
        skills: (row.abilityDescIds || []).map(key => text(abilities?.[key]?.description)).filter(Boolean),
        variants: Object.fromEntries(Object.entries(variants || {}).flatMap(([enemyId, entry]) => {
            const levels = attrs?.[entry.attrTemplateId || id]?.levelDependentAttributes || []
            const stats = {}
            for (const level of levels) {
                const values = Object.fromEntries((level.attrs || []).map(a => [a.attrType, a.attrValue]))
                if (!(values[0] > 0)) continue
                stats[values[0]] = [1, 2, 3].map(type => values[type] || 0)
            }
            if (!Object.keys(stats).length) return []
            const modifiers = (entry.attrModifiers || []).filter(mod => !legacyResistances.includes(mod.attrType))
                .map(mod => [mod.attrType, mod.attrValue, mod.modifierType])
            return [[enemyId, { stats, modifiers }]]
        }))
    }
}

export function stageView(row, dungeons, schedules, range) {
    return { name: text(row.name), desc: text(row.desc), category: row.gameCategory, image: row.dungeonPicPath,
        periods: period(range), stages: (row.includeDungeonIds || []).map(id => {
            const stage = dungeons[id] || {}
            return { key: id, name: text(stage.dungeonName), desc: text(stage.dungeonDesc), featureDesc: text(stage.featureDesc),
                level: text(stage.dungeonLevelDesc) === text(stage.dungeonName) ? '' : text(stage.dungeonLevelDesc), main: text(stage.mainGoalDesc), extra: text(stage.extraGoalDesc),
                stamina: positive(stage.costStamina), recommended: stage.recommendLv || '?', image: stage.dungeonPicPath, icon: stage.dungeonImg,
                schedule: (schedules[id] || []).map(slot => [period(slot), slot.hours, slot.name]) }
        }) }
}

export function activityView(row, tags, range, recommended, instruction, reward) {
    return { name: text(row.name), desc: text(row.desc), image: row.tabImg,
        tags: tags.map(tag => [tag.name, tag.bgColor]), time: period(range), recommendedTime: period(recommended),
        conditions: (row.conditions || []).map(entry => text(entry.desc)),
        instruction: text(instruction?.content) ? [text(instruction.title), text(instruction.content)] : [],
        rewards: bundles(reward?.itemBundles) }
}
