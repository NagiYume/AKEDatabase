import { snapshot, itemList, rewardList, textOf } from './section-changes.js'
import { cnRange, formatCnRange } from './game-time.js'

const entries = object => Object.entries(object || {})
const values = object => Object.values(object || {})
const period = (T, id) => {
    const range = cnRange(T.TimeRangeTable, id)
    return formatCnRange(range.open, range.close)
}

function baker(T) {
    const topics = new Map()
    for (const topic of values(T.SNSDialogTopicTable)) for (const id of topic.includeDialogIds || []) topics.set(id, topic)
    const contacts = new Set(Object.keys(T.SNSChatTable))
    const rows = []
    for (const dialog of values(T.SNSDialogTable)) {
        if (!dialog.chatId) continue
        contacts.delete(dialog.chatId)
        const chat = T.SNSChatTable[dialog.chatId]
        const topic = T.SNSDialogTopicTable[dialog.topicId] || topics.get(dialog.dialogId)
        const name = textOf(chat?.name)
        const title = textOf(topic?.topicName) || textOf(topic?.topicStartOptionDesc)
        const row = snapshot(dialog.dialogId, [name, title].filter(Boolean).join(' · '), { chat, dialog, topic })
        row.put('name', name)
        row.put('topic', title)
        const nodes = values(dialog.dialogContentData).filter(node => Number(node.contentId) >= 0)
            .sort((a, b) => Number(a.contentId) - Number(b.contentId))
        const start = nodes.find(n => Number(n.preContentId) === 0) || nodes[0]
        const pending = start ? [start] : []
        const seen = new Set()
        while (pending.length) {
            const node = pending.pop()
            if (!node || seen.has(node.contentId)) continue
            seen.add(node.contentId)
            const type = Number(node.contentType || 1)
            const param = node.contentParam?.[0]
            const put = row.child('message/' + node.contentId)
            if (type !== 9) put('message/' + node.contentId, textOf(node.content), 'text', name)
            if (type === 6 || type === 8) put('attachment/' + node.contentId,
                textOf((type === 6 ? T.ItemTable : T.SNSChatTable)[param]?.name), 'relation', name)
            const options = (node.dialogOptionIds || []).filter(id => T.SNSDialogOptionTable[id])
            for (const id of options) {
                const option = T.SNSDialogOptionTable[id]
                row.child('option/' + id)('option/' + id, textOf(option.optionDesc), 'text', title)
                pending.push(dialog.dialogContentData[option.optionNextContentId])
            }
            if (!options.length) pending.push(Number(node.nextContentId) !== 0
                ? dialog.dialogContentData[node.nextContentId]
                : nodes.find(n => Number(n.preContentId) === Number(node.contentId) && !seen.has(n.contentId)))
        }
        rows.push(row)
    }
    for (const id of contacts) {
        const chat = T.SNSChatTable[id]
        const row = snapshot(id, textOf(chat.name), chat)
        row.put('name', row.name)
        rows.push(row)
    }
    return rows
}

export const WEEKLY_ACTIVITY = 'activity_weekly_task_1'
export function weeklyTarget(task) {
    const value = Number(task.progressToCompare || 0) * Number(task.displayFactor ?? 1)
    return Number.isInteger(value) ? value.toLocaleString() : value.toLocaleString(undefined, { maximumFractionDigits: 3 })
}
function weekly(T) {
    const t = window.akeI18n.scope('modules.misc.weeklyTasks')
    const weeks = new Map()
    for (const task of values(T.ActivityWeeklyTaskTable)) {
        if (task.activityId !== WEEKLY_ACTIVITY) continue
        const week = Number(/^week(\d+)_/.exec(task.taskId)?.[1])
        if (!week) continue
        if (!weeks.has(week)) weeks.set(week, snapshot('week' + week, t('weekOption', { week }), {}))
        const view = weeks.get(week)
        view.config[task.taskId] = task
        const target = weeklyTarget(task)
        const name = textOf(task.desc).replace(/%[-+0-9.]*[dfs]/g, () => target)
        const key = 'task/' + task.taskId + '/'
        const put = view.child(key)
        put(key + 'name', name, 'text', view.name)
        put(key + 'target', target, 'number', name)
        put(key + 'score', task.score, 'number', name)
    }
    const milestones = T.ActivityWeeklyTaskMileStoneTable[WEEKLY_ACTIVITY]?.mileStones
    const common = snapshot('milestones', t('milestones'), milestones)
    for (const [id, milestone] of entries(milestones)) {
        const put = common.child(id)
        put(id + '/score', milestone.score, 'number', common.name)
        put(id + '/reward', rewardList(T, milestone.rewardId), 'reward', common.name)
    }
    common.put('period', period(T, T.ActivityTable[WEEKLY_ACTIVITY]?.timeId), 'time', t('title'))
    return weeks.size ? [...weeks.values(), common] : []
}

export function passName(task, conditions, fallback = '') {
    const targets = (task.conditionIds || []).map(id => Number(conditions[id]?.progressToCompare || 0).toLocaleString())
    let index = 0
    return (textOf(task.name) || fallback).replace(/%[-+0-9.]*[dfs]/g, () => targets[index++] || targets[0] || '?')
}
export function passLevels(season, levels, overrideLevels) {
    const base = levels[season.levelGroupId]?.levelInfos
    const overrides = overrideLevels[season.ovrLvRewardGroupId]?.levelInfos
    return entries(base).map(([key, level]) => ({ ...level, ...overrides?.[key] }))
        .filter(level => Number(level.level || 0) <= Number(season.maxLevel || 0) || level.isRecurring)
        .sort((a, b) => Number(a.level || 0) - Number(b.level || 0))
}
export const passRewards = ['freeRewardId', 'originiumRewardId', 'payRewardId']
function pass(T) {
    const t = window.akeI18n.scope('modules.misc.protocolPassTasks')
    return values(T.BattlePassSeasonTable).map(season => {
        const levels = passLevels(season, T.BattlePassLevelTable, T.BattlePassOverrideLevelTable)
        const groups = new Set(values(T.BattlePassTaskGroupTable).filter(g => g.groupId?.startsWith(season.id + '_')).map(g => g.groupId))
        const tasks = values(T.BattlePassTaskTable).filter(task => groups.has(task.groupId))
        const row = snapshot(season.id, textOf(season.name), { season, levels, tasks })
        row.put('name', row.name)
        row.put('period', period(T, 'time_' + season.id), 'time', row.name)
        row.put('max', season.maxLevel, 'number', t('levelColumn'))
        for (const task of tasks) {
            const prefix = 'task/' + task.taskId + '/'
            const name = passName(task, T.BattlePassConditionTable)
            const put = row.child(prefix)
            put(prefix + 'name', name, 'text', row.name)
            put(prefix + 'exp', Number(task.addexp || 0), 'number', name + ' · EXP')
            put(prefix + 'op', t('operationType', { type: task.opType }), 'relation', name)
            put(prefix + 'gate', !task.defaultEnable ? t('conditionGated') : '', 'relation', name)
            const group = T.BattlePassTaskGroupTable[task.groupId]
            put(prefix + 'label', textOf(T.BattlePassTaskLabelTable[group?.labelId]?.name), 'relation', name)
        }
        for (const level of levels) {
            const label = t('level', { level: level.level })
            const prefix = 'level/' + level.level + '/'
            const put = row.child(prefix)
            put(prefix + 'exp', Number(level.levelExp || 0), 'number', label + ' · EXP')
            put(prefix + 'milestone', level.isMilestone ? t('milestone') : '', 'relation', label)
            for (const key of passRewards) put(prefix + key, rewardList(T, level[key]), 'reward', label)
        }
        return row
    })
}

export function fillParams(value, params) {
    const map = Object.fromEntries((params || []).map(param => [param.key, param.valueStr || param.value]));
    return String(value || '').replace(/\{([+-]?)([^}:]+)(?::([^}]+))?\}/g, (match, operator, key, format) => {
        if (!(key in map)) return match;
        const raw = operator === '-' ? -Number(map[key]) : map[key];
        return format?.includes('%') ? `${Math.round(Number(raw) * 100)}%` : String(raw);
    });
}

function tower(T) {
    const t = window.akeI18n.scope('modules.seasonTower')
    return entries(T.SeasonTowerTable).map(([id, season]) => {
        const row = snapshot(id, textOf(season.name) || t('season', { id }), season)
        row.put('name', row.name)
        entries(T.SeasonTowerRankTable).filter(([id]) => Number(id) > 0 && Number(id) < 6).forEach(([id, rank], index) => {
            row.put('rank/' + id, textOf(rank.rankName), 'text', t('ranks'))
            row.put('star/' + id, T.SeasonTowerConst.rankStarNum?.[index], 'number', textOf(rank.rankName))
        })
        row.put('rank/6', textOf(T.SeasonTowerRankTable[6]?.rankName))
        for (const [weekId, week] of entries(season.weeks)) {
            const prefix = 'week/' + weekId + '/'
            const title = textOf(week.weekShowName) || t('rotation', { id: weekId })
            const put = row.child(prefix)
            put(prefix + 'name', title)
            put(prefix + 'period', period(T, 'time_activity_seasontower_season_' + id + '_week_' + weekId), 'time', title)
            for (const groupId of week.includeGameIdList || []) {
                const group = T.SeasonTowerGameGroupTable[groupId]
                if (!group) throw new Error('Missing season tower group')
                const key = prefix + groupId + '/'
                const name = textOf(T.GameMechanicGroupTable[groupId]?.gameGroupName) || title
                const put = row.child(key)
                put(key + 'name', name, 'relation', title)
                for (const [star, info] of entries(group.stars)) {
                    const stage = T.DungeonTable[info.gameId]
                    if (!stage) throw new Error('Missing season tower stage')
                    const level = key + star + '/'
                    const put = row.child(level)
                    const label = title + ' · ' + name + ' · ' + star + '★'
                    put(level + 'lv', stage.recommendLv || '-', 'number', label)
                    put(level + 'goal', textOf(T.GameMechanicTable[info.gameId]?.desc) || t('defeatAll'), 'text', label)
                    put(level + 'feature', fillParams(textOf(stage.featureDesc), stage.paramList), 'effect', label)
                    put(level + 'special', fillParams(textOf(T.SeasonTowerDungeonTable[info.gameId]?.specialBuffDesc), stage.paramList), 'effect', label)
                    put(level + 'reward', rewardList(T, info.rewardId, false), 'reward', label)
                }
            }
        }
        return row
    })
}

export function levelEffects(row, previous, formatNumber) {
    const t = window.akeI18n.scope('modules.region')
    const facilities = []
    for (const [levelId, effect] of entries(row.domainDevelopmentLevelEffect)) {
        const before = previous?.domainDevelopmentLevelEffect?.[levelId]
        const changes = []
        if (effect.isMineOutputUp) changes.push(['mineOutput', t('effects.mineOutput')])
        for (const [field, message] of [['bandwidth','bandwidth'], ['battleBuildingLimit','battleBuilding'], ['travelPoleLimit','travelPole']]) {
            if (!previous || Number(effect[field]) !== Number(before?.[field])) {
                changes.push([field, t('effects.' + message, { value: formatNumber(effect[field]) })])
            }
        }
        if (changes.length) facilities.push({ levelId, changes })
    }
    return facilities
}

function region(T) {
    const t = window.akeI18n.scope('modules.region')
    const number = new Intl.NumberFormat(window.akeI18n.getLanguageInfo().htmlLang, { maximumFractionDigits: 2 })
    return values(T.DomainDataTable).map(domain => {
        const settlements = values(T.SettlementBasicDataTable).filter(r => r.domainId === domain.domainId)
        const row = snapshot(domain.domainId, textOf(domain.domainName), { domain, settlements })
        row.put('name', row.name)
        const levels = [...(domain.domainDevelopmentLevel || [])].sort((a,b) => a.domainDevelopmentLevel - b.domainDevelopmentLevel)
        levels.forEach((level, i) => {
            const label = 'Lv.' + level.domainDevelopmentLevel
            const key = label + '/'
            const put = row.child(key)
            const prev = levels[i - 1]
            put(key + 'growth', level.levelUpExp < 0 ? t('maxLevel') : level.levelUpExp, 'number', label + ' · ' + t('growth'))
            put(key + 'time', period(T, level.timeId), 'time', label)
            put(key + 'reward', rewardList(T, level.rewardId), 'reward', label)
            if (!prev || Number(prev.moneyLimit) !== Number(level.moneyLimit))
                put(key + 'money', level.moneyLimit, 'number', label + ' · ' + t('levelDescription'))
            for (const { levelId, changes } of levelEffects(level, prev, number.format)) {
                const name = textOf(T.LevelDescTable[levelId]?.showName)
                for (const [field, message] of changes) put(key + 'area/' + levelId + '/' + field, message, 'number', label + ' · ' + name)
            }
        })
        for (const settlement of settlements) {
            const prefix = 'settlement/' + settlement.settlementId + '/'
            const name = textOf(settlement.settlementName)
            const put = row.child(prefix)
            put(prefix + 'name', name)
            const traits = (settlement.wantTagIdGroup || []).map(id => T.SettlementTagTable[id]).filter(Boolean)
            put(prefix + 'traits', traits.map(tag => [textOf(tag.settlementTagName), textOf(tag.desc)].filter(Boolean).join(' · ')).join(' / '), 'text', name)
            for (const [id, level] of entries(settlement.settlementLevelMap)) {
                const key = prefix + id + '/'
                const put = row.child(key)
                const label = name + ' · Lv.' + id
                put(key + 'exp', level.isFinalMaxLevel || level.levelUpExp <= 0 ? t('maxLevel') : level.levelUpExp, 'number', label)
                put(key + 'capacity', level.bandwidth, 'number', label)
                put(key + 'desc', textOf(level.desc), 'text', label)
                put(key + 'time', period(T, level.timeId), 'time', label)
                for (const trade of values(level.settlementTradeItemMap)) {
                    put(key + 'trade/' + trade.itemId, trade.rewardMoneyCount + ' / ' + trade.stmExp, 'reward', label + ' · ' + itemList(T, [trade.itemId]))
                }
            }
        }
        for (const [id, channel] of entries(T.ShopChannelDevelopmentTable)) {
            if (channel.shopGroupId !== domain.domainShopGroupId) continue
            for (const [lv, level] of entries(channel.channelLevelMap)) {
                const prefix = 'shop/' + id + '/' + lv + '/'
                const put = row.child(prefix)
                const label = textOf(channel.channelName) + ' · Lv.' + lv
                put(prefix + 'cost', itemList(T, (level.costItemIdList || []).map((id,i) => ({ id, count: level.costItemNumList?.[i] || 0 }))), 'reward', label)
                put(prefix + 'time', period(T, level.timeId), 'time', label)
                put(prefix + 'goods', (level.newGoodsList || []).map(id => rewardList(T, T.ShopGoodsTable[id]?.rewardId)).filter(Boolean).join(' · '), 'reward', label)
                put(prefix + 'desc', textOf(level.channelDesc) || textOf(level.upgradeDesc), 'text', label)
            }
        }
        for (const [id, plant] of entries(T.FactorySewageTreatPlantStoreTable)) {
            if (plant.domainId !== domain.domainId) continue
            for (const level of plant.levelList || []) {
                const key = 'water/' + id + '/' + level.level + '/'
                const put = row.child(key)
                const label = textOf(plant.name) + ' · Lv.' + level.level
                put(key + 'cost', level.cost > 0 ? number.format(level.cost) : '-', 'reward', label)
                put(key + 'title', textOf(level.levelTitle), 'text', label)
                put(key + 'desc', textOf(level.levelDesc), 'text', label)
            }
        }
        if (domain.domainPoiTypeGroup?.includes(130)) for (const level of values(T.SimulationTrainingLevelTable)) {
            const key = 'training/' + level.gamblingBattleLevel + '/'
            const put = row.child(key)
            const label = t('facilityTypes.simulation') + ' · Lv.' + level.gamblingBattleLevel
            put(key + 'cost', level.isFinalMaxLevel ? t('maxLevel') : level.costDomainMoney, 'reward', label)
            put(key + 'desc', textOf(level.desc), 'text', label)
        }
        if (String(T.TyphoeaArcheryConst?.shootingRangeDomainId || '') === String(domain.domainId)) {
            for (const level of values(T.TyphoeaArcheryLevelTable)) {
                const label = t('archery.title') + ' · Lv.' + level.level
                const key = 'archery/' + level.level + '/'
                const put = row.child(key)
                if (level.costItemCount > 0 && domain.domainGoldItemId)
                    put(key + 'cost', itemList(T, [{ id: domain.domainGoldItemId, count: level.costItemCount }]), 'reward', label)
                put(key + 'reward', rewardList(T, level.levelReward || level.levelRewardPreview), 'reward', label)
            }
        }
        for (const [source, list] of [['DomainDepotTable', r => T.DomainDepotLevelTable[r.domainDepotId]?.levelList],
            ['KiteStationLevelTable', r => r.list], ['RecycleBinTable', r => r.levelData]]) {
            for (const [id, facility] of entries(T[source])) {
                if (facility.domainId !== domain.domainId) continue
                for (const level of values(list(facility))) {
                    const lv = level.level ?? level.lv
                    const key = source + '/' + id + '/' + lv + '/'
                    const put = row.child(key)
                    const label = (textOf(facility.name || facility.depotName) || t('facilityTypes.recycle')) + ' · Lv.' + lv
                    put(key + 'cost', level.isFinalMaxLevel || level.lvUpCost < 0 ? t('maxLevel')
                        : level.costDomainMoney ?? level.lvUpCost ?? level.costItemCount?.[0], 'reward', label)
                    put(key + 'desc', textOf(level.levelDesc || level.desc), 'text', label)
                    if (level.rewardId) put(key + 'reward', rewardList(T, level.rewardId), 'reward', label)
                }
            }
        }
        return row
    })
}

export const playViews = { baker, weekly_tasks: weekly, protocol_pass_tasks: pass, season_tower: tower, region }
