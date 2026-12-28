import { mechanicEffect, healEffect, resourceEffect, conditioned, lower, phraseList, prose } from './combat-prose.js'
import { getBuffTitle, buffAttributeName, buffAttributeChange, buffStatusLabel, tagNames } from './buff-title.js'
import { evaluateSequence, linearParts } from './combat-formulas.js'
import { combatValues, writtenKeys } from './combat-values.js'
import { actionWindow } from './combat-links.js'
import { combatTarget } from './combat-targets.js'
import { labels, conditionsFor, conditionSequence, compactConditions, definiteDamage, healDetails, poiseAmount } from './combat-effects.js'

// Shared by the standalone Buff inspector and one occurrence in a skill group.
// Keep all inputs local to the call. Neither viewer needs to mount the other.
const buffT = (key, params, fallback) => window.akeI18n?.t?.(`modules.buff.${key}`, params, fallback) ?? fallback ?? key;
const combatT = (key, params, fallback) => window.akeI18n?.t?.(`modules.combat.${key}`, params, fallback) ?? fallback ?? key;
const t = (key, params, fallback) => buffT(`v3.${key}`, params, fallback);
const reading = (key, params, fallback) => t('reading.' + key, params, fallback);
const overview = (key, params, fallback) => t(`overview.${key}`, params, fallback);
const EFFECT_GROUPS = Object.freeze([
    ['attributes', 'sections.attributes', '属性修改'],
    ['damage', 'sections.damage', '伤害修改'],
    ['heal', 'sections.heal', '治疗修改'],
    ['poise', 'sections.poise', '韧性修改'],
    ['global', 'sections.global', '全局战斗修改'],
    ['shields', 'sections.shields', '护盾']
]);

function isObject(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function collection(value) {
    if (Array.isArray(value)) return value.filter(item => item !== undefined && item !== null);
    if (!isObject(value)) return [];
    return Object.values(value).filter(item => item !== undefined && item !== null);
}

function isPresent(value) {
    return value !== undefined && value !== null && value !== '';
}

function splitIdentifier(value, trimAction) {
    let text = String(value || '')
        .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
        .replace(/([a-z\d])([A-Z])/g, '$1 $2')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (trimAction) text = text.replace(/(?:\s+Action)?(?:\s+Data)?$/i, '').trim();
    return text || String(value || '');
}

function enumKey(value) {
    const token = String(value ?? '').split(/[.+]/).pop().replace(/[^a-zA-Z0-9_-]/g, '');
    return token ? token[0].toLowerCase() + token.slice(1) : 'unknown';
}

function localizedEnum(group, value) {
    const token = String(value ?? '').split(/[.+]/).pop().replace(/[^a-zA-Z0-9_-]/g, '');
    const fallback = t(`${group}.${enumKey(token)}`, null, splitIdentifier(token, false));
    return token ? t(`${group}.${token}`, null, fallback) : fallback;
}

function unwrapped(value) {
    if (!isObject(value)) return value;
    if (value.status === 'unresolved-input') return null;
    if (Object.prototype.hasOwnProperty.call(value, 'value') && (
        Object.prototype.hasOwnProperty.call(value, 'usesBlackboard')
        || Object.prototype.hasOwnProperty.call(value, 'resolved')
        || Object.prototype.hasOwnProperty.call(value, 'fallbackValue')
        || Object.keys(value).length <= 3
    )) {
        return isPresent(value.value) ? value.value : value.fallbackValue;
    }
    return value;
}

function numberValue(value) {
    const scalar = unwrapped(value);
    if (!isPresent(scalar)) return null;
    const number = Number(scalar);
    return Number.isFinite(number) ? number : null;
}

function timeNumber(value) {
    const number = Number(value);
    return formatNumber(Number.isFinite(number) ? Number(number.toFixed(2)) || number : value);
}

function currentLocale() {
    return window.akeI18n?.getLanguageInfo?.().htmlLang || 'zh-CN';
}

function formatNumber(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return String(value ?? '');
    return new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: 4 }).format(number);
}

function formatValue(value, enumGroup) {
    const scalar = unwrapped(value);
    if (scalar === true) return t('values.yes', null, '是');
    if (scalar === false) return t('values.no', null, '否');
    if (scalar === null || scalar === undefined || scalar === '') return t('values.unknown', null, '未知');
    if (typeof scalar === 'number') return formatNumber(scalar);
    if (typeof scalar === 'string') {
        if (enumGroup) return localizedEnum(enumGroup, scalar);
        return scalar;
    }
    if (Array.isArray(scalar)) {
        const values = scalar.map(item => formatCompactValue(item)).filter(Boolean);
        return values.join(' · ');
    }
    if (isObject(scalar)) {
        if (isPresent(scalar.tagId)) return String(scalar.tagId);
        if (isPresent(scalar.id)) return String(scalar.id);
        if (isPresent(scalar.name)) return String(scalar.name);
        if (isPresent(scalar.type)) return splitIdentifier(scalar.type, false);
        if (isPresent(scalar.$type)) return splitIdentifier(String(scalar.$type).split(',')[0].split('+')[0], true);
    }
    return '';
}

function formatCompactValue(value) {
    const scalar = unwrapped(value);
    if (scalar === null || scalar === undefined || scalar === '') return '';
    if (typeof scalar === 'boolean') return formatValue(scalar);
    if (typeof scalar === 'number') return formatNumber(scalar);
    if (typeof scalar === 'string') return scalar;
    if (isObject(scalar)) {
        const type = scalar.type || scalar.processorType || scalar.$type;
        if (type) return splitIdentifier(String(type).split(',')[0].split('+')[0], true);
        if (isPresent(scalar.tagId)) return String(scalar.tagId);
        if (isPresent(scalar.id)) return String(scalar.id);
        if (isPresent(scalar.key) && isPresent(scalar.value)) return `${scalar.key}: ${formatValue(scalar.value)}`;
    }
    return '';
}

function formatFieldValue(key, value, enumGroup) {
    const scalar = unwrapped(value);
    if (typeof scalar !== 'string') return formatValue(value, enumGroup);
    const field = String(key || '').toLowerCase();
    const token = scalar.toLowerCase();
    const attackAttributes = new Set(['physical', 'real', 'fixed', 'fire', 'pulse', 'cryst', 'crystal', 'lifedrain', 'natural', 'ether']);
    if (attackAttributes.has(token) && (field.includes('damage') || field.includes('attack'))
        && (field.includes('attribute') || field === 'damagetype')) {
        return combatT(`enums.attackAttributes.${token}`, null, splitIdentifier(scalar, false));
    }
    if (['melee', 'ranged'].includes(token) && (field.includes('attackrange') || field === 'rangetype')) {
        return combatT(`enums.attackRanges.${token}`, null, splitIdentifier(scalar, false));
    }
    if (['atb', 'usp', 'ultimatesp'].includes(token) && (field.includes('costtype') || field.includes('resourcetype'))) {
        const resourceKey = token === 'atb' ? 'atb' : 'ultimateSp';
        return combatT(`enums.costTypes.${resourceKey}`, null, splitIdentifier(scalar, false));
    }
    return formatValue(value, enumGroup);
}

function resolvedUnit(value) {
    if (!isObject(value) || !value.usesBlackboard) return '';
    const key = String(value.blackboardKey || '');
    if (!key) return t('blackboardSources.empty-key-fallback', null, '空键回退值');
    const note = value.resolved === false ? overview('unresolved')
        : value.status === 'skill-input' ? overview(value.dynamic ? 'inputDynamic' : 'input')
        : value.status === 'local-default' ? overview('default')
        : t('values.dynamic', null, '动态值');
    return showHidden() ? `${note} · ${key}` : note;
}

function showHidden() {
    return window.akeData?.getConfig?.()?.showHidden === true;
}

function normalizeAnalysis(result, raw) {
    const source = isObject(result) ? result : {};
    const fallbackModifiers = {
        isConvertedAttribute: raw?.attributeModifier?.isConvertedAttribute === true,
        attributes: collection(raw?.attributeModifier?.attributeModifiers), damage: collection(raw?.damageModifier),
        heal: collection(raw?.healModifier), poise: collection(raw?.poiseModifier),
        global: collection(raw?.globalModifier), shields: collection(raw?.shieldConfigs)
    };
    const events = collection(source.events);
    const timelineGroups = collection(source.timelineGroups);
    const eventGroups = completeEventGroups(collection(source.eventGroups), timelineGroups, events);
    return {
        identity: isObject(source.identity) ? source.identity : { id: raw?.id, hasIcon: raw?.hasIcon, iconConfig: raw?.iconConfig },
        core: isObject(source.core) ? source.core : raw || {},
        stacking: isObject(source.stacking) ? source.stacking : (raw?.stackingSettings || {}),
        dispel: isObject(source.dispel) ? source.dispel : (raw?.dispelConfig || {}),
        modifiers: isObject(source.modifiers) ? source.modifiers : fallbackModifiers,
        tags: isObject(source.tags) ? source.tags : { apply: collection(raw?.applyTags), extendAfterTrigger: collection(raw?.tagsAfterTriggerExtendBuffAction) },
        eventGroups,
        timelineGroups,
        events,
        links: collection(source.links),
        blackboard: isObject(source.blackboard) ? source.blackboard : { entries: collection(raw?.blackboard), dependencies: [] },
        warnings: collection(source.warnings)
    };
}

function completeEventGroups(groups, timelineGroups, events) {
    const claimed = new Set();
    [...groups, ...timelineGroups].forEach(group => collection(group?.actionIndices).forEach(index => claimed.add(String(index))));
    const supplements = new Map();
    events.forEach((event, fallbackIndex) => {
        const index = String(event.index ?? fallbackIndex);
        if (claimed.has(index)) return;
        const source = String(event.source || event.eventKind || 'config');
        if (source === 'modifier-condition') return;
        const kind = String(event.eventKind || 'combat');
        const name = String(event.eventName || source);
        const groupIndex = event.groupIndex ?? '';
        const key = `${source}|${kind}|${name}|${groupIndex}`;
        if (!supplements.has(key)) supplements.set(key, {
            kind, source, eventName: name, groupIndex,
            actionIndices: [], actionCount: 0, presentationActionCount: 0
        });
        const group = supplements.get(key);
        group.actionIndices.push(event.index ?? fallbackIndex);
        group.actionCount += 1;
        if (event.presentation) group.presentationActionCount += 1;
    });
    return [...groups, ...supplements.values()];
}

function metric(label, value, unit, note) {
    if (!isPresent(value) && value !== 0) return null;
    return { label, value: unit ? `${value} ${unit}` : value, note };
}

function sourcedMetric(state, label, value, unit, source) {
    const note = resolvedUnit(source);
    if (source?.resolved === false) return metric(label, overview('unresolved'));
    if (source?.status === 'local-default' && (!state.source || state.hasApplication === false || source.dynamic)) {
        if (!source.dynamic && numberValue(source) > 0) {
            return metric(label, overview('baseValue', { value: [value, unit].filter(Boolean).join(' ') }), '', overview('depends'));
        }
        return metric(label, overview('depends'), '', overview('seeDefaults'));
    }
    return metric(label, value, unit, note);
}

function coreMetrics(state) {
    const core = state.analysis.core || {};
    const stacking = state.analysis.stacking || {};
    const dispel = state.analysis.dispel || {};
    const lifeType = unwrapped(core.lifeType);
    const limited = String(lifeType || '').toLowerCase() !== 'infinity';
    const main = [];
    const metrics = [];
    const bound = state.source?.actionBound;
    const seconds = state.source?.windowSeconds;
    const triggers = state.analysis.eventGroups.some(group => group.eventName === 'OnBuffTrigger' && group.actionIndices?.length);
    if (bound) main.push(metric(t('metrics.duration'), seconds > 0 ? reading('actionWindow', { n: formatNumber(seconds) }) : reading('immediate')));
    else if (isPresent(lifeType)) (limited ? metrics : main).push(limited
        ? metric(t('metrics.lifeType'), localizedEnum('lifeTypes', lifeType))
        : metric(t('metrics.duration'), overview('untilRemoved')));

    const duration = numberValue(core.duration);
    if (!bound && limited && (core.duration?.resolved === false || duration !== null && duration >= 0)) main.push(sourcedMetric(state, t('metrics.duration', null, '持续时间'),
        formatNumber(duration), t('units.secondsLabel', null, '秒'), core.duration));

    const interval = numberValue(core.triggerInterval);
    if (triggers && (core.triggerInterval?.resolved === false || interval > 0)) main.push(sourcedMetric(state, t('metrics.triggerInterval', null, '触发间隔'),
        formatNumber(interval), t('units.secondsLabel', null, '秒'), core.triggerInterval));
    if (triggers && core.waitFirstTriggerInterval === true) {
        if (interval > 0 && overviewValue(core.triggerInterval) !== null) main.push(metric(
            t('metrics.firstTriggerDelay'), formatNumber(interval), t('units.secondsLabel')));
        else metrics.push(metric(t('metrics.firstTriggerDelay'), t('values.yes')));
    }

    const maximumTriggers = numberValue(core.maxTriggerCnt);
    if (maximumTriggers !== null || core.maxTriggerCnt?.resolved === false) (triggers && maximumTriggers > 0 ? main : metrics).push(sourcedMetric(state,
        t('metrics.maxTriggerCount', null, '最大触发次数'),
        maximumTriggers < 0 ? buffT('unlimited') : formatNumber(maximumTriggers),
        maximumTriggers < 0 ? '' : t('units.timesLabel', null, '次'), core.maxTriggerCnt));

    const stackingType = unwrapped(stacking.stackingType);
    if (isPresent(stackingType)) main.push(metric(overview('whenReapplied'),
        overview(`repeat.${stackingType}`, null, localizedEnum('stackingTypes', stackingType))));
    const identifierType = unwrapped(stacking.identifierType);
    if (isPresent(identifierType)) {
        const identifier = localizedEnum('identifierTypes', identifierType);
        metrics.push(metric(t('metrics.stackingIdentifier', null, '叠加标识'),
            showHidden() && stacking.stackingKey ? `${identifier} · ${stacking.stackingKey}` : identifier));
    }
    const maximumStacks = numberValue(stacking.maxStackCnt);
    // A default maxStackCnt of 1 is also serialized for Unlimited and
    // Refresh. Keep inactive parameters out of the player summary.
    const stackMetrics = ['Stack', 'Enhance', 'EnhanceAndRefresh', 'EnhanceAndOverwriteDuration', 'HighPriorityWithMaxStack'].includes(stackingType)
        ? main : metrics;
    if (stacking.maxStackCnt?.resolved === false || (maximumStacks !== null && maximumStacks !== 0)) stackMetrics.push(sourcedMetric(state,
        stackMetrics === main ? t('metrics.maxStacks') : overview('configuredMax'),
        maximumStacks < 0 ? buffT('unlimited') : formatNumber(maximumStacks),
        maximumStacks < 0 ? '' : t('units.stacksLabel', null, '层'), stacking.maxStackCnt));
    const priority = numberValue(stacking.priority);
    if (priority !== null && priority !== 0) metrics.push(sourcedMetric(state, t('metrics.priority', null, '优先级'),
        formatNumber(priority), '', stacking.priority));

    if (Object.prototype.hasOwnProperty.call(dispel, 'canBeDispelled')) main.push(metric(t('metrics.dispel', null, '可驱散'),
        formatValue(dispel.canBeDispelled)));
    const addingCooldown = numberValue(core.addingCooldown);
    if (core.hasAddingCooldown === true && addingCooldown !== null && addingCooldown > 0) metrics.push(sourcedMetric(state,
        t('metrics.addingCooldown', null, '添加冷却'), formatNumber(addingCooldown),
        t('units.secondsLabel', null, '秒'), core.addingCooldown));
    if (core.ignoreTagImmune === true) metrics.push(metric(t('metrics.ignoreTagImmune', null, '忽略标签免疫'), t('values.yes', null, '是')));
    if (core.useTimeDilationDt === true) metrics.push(metric(t('metrics.timeDilation', null, '受时间膨胀影响'), t('values.yes', null, '是')));
    if (core.onlyUseSelfTimeDilation === true) metrics.push(metric(t('metrics.selfTimeDilationOnly', null, '仅使用自身时间膨胀'), t('values.yes', null, '是')));
    if (core.finishOnRepatriate === true) metrics.push(metric(t('metrics.finishOnRepatriate', null, '归还时结束'), t('values.yes', null, '是')));
    if (core.ignoreCooldownWhenAdding === true) metrics.push(metric(t('metrics.ignoreCooldownWhenAdding', null, '重复添加时忽略冷却'), t('values.yes', null, '是')));
    return { main: main.filter(Boolean), extra: metrics.filter(Boolean) };
}

function fieldLabel(key) {
    const fallback = combatT(`timeline.fields.${key}`, null, splitIdentifier(key, false));
    return t(`fields.${key}`, null, fallback);
}

function actionLabel(event) {
    const type = String(event.type || 'UnknownAction');
    return combatT(`timeline.actions.${type}`, null,
        t(`actions.${type}`, null, splitIdentifier(type, true)));
}

function eventGroupTitle(group) {
    if (group.source === 'modifier-condition') return t('eventNames.modifierCondition', null, '修饰器生效条件');
    if (group.source === 'stacking') return t('eventNames.stacking', null, '层数表现');
    if (group.source === 'config') return t('eventNames.otherConfigActions', null, '其他配置动作');
    const name = group.eventName ?? group.name ?? group.igniteType;
    if (isPresent(name)) return localizedEnum('eventNames', name);
    return t(`eventKinds.${enumKey(group.kind || 'buff')}`, null, splitIdentifier(group.kind || 'buff', false));
}

// Only display literal values or a named input from this exact application
// in the short explanation. The technical view retains defaults and fallbacks.
function overviewValue(value) {
    if (value?.resolved !== true || value.dynamic || (value.usesBlackboard && value.status !== 'skill-input')) return null;
    return numberValue(value);
}

const isCheck = type => /^(Check|Compare|Probablity|OrConditionAction|NotNextCheckAction)/.test(type);

function checkedEffect(effect, checks, words) {
    const parts = compactConditions(checks, words);
    return conditioned(parts, effect);
}

function eventContext(state, event, board, words, previous) {
    const matchesOwner = previous?.some((test, index) => test.$type?.split(/[+,]/)[0].endsWith('.CheckMainCharacterCondition')
        && test.checkTarget?.targetSource === 'Owner' && !previous[index - 1]?.$type?.includes('NotNextCheckAction'));
    const target = combatTarget(event.raw, event, state.currentRaw, {
        isBuff: true, character: state.source?.character,
        ownerTarget: matchesOwner ? combatT('targets.main') : state.source?.target
    });
    const qualifiers = conditionsFor(event, state.currentRaw, board, words);
    if (previous?.length) qualifiers.push(...conditionSequence(previous, board, words));
    return { target, conditions: compactConditions(qualifiers, words) };
}

// These actions track a later input or cooldown. They can explain why
// an effect cannot repeat, but are not an extra hit, heal or application.
function secondaryEffect(event, board) {
    const { type, raw } = event;
    if (type === 'AddGlobalCDTimer') {
        const n = board.value(raw.cdTime);
        return n > 0 ? reading(n >= 3600 ? 'longCooldown' : 'startsCooldown', { n: timeNumber(n) }) : reading('cooldown');
    }
    if (type === 'SetBuffDurationAction') {
        const n = board.value(raw.value);
        const key = { Assign: 'assignTime', Add: 'extendTime', Subtract: 'shortenTime' }[raw.operationType];
        return key && n > 0 && !raw.isFinishedEarly ? reading(key, { n: timeNumber(n) }) : reading('statusTime');
    }
    if (type === 'CreateTimedMarker') {
        if (raw.autoFinishByAction) return reading('markAction');
        const n = board.value(raw.duration);
        return n > 0 ? reading('markDuration', { n: timeNumber(n) }) : reading('temporaryMark');
    }
    if (type === 'AddTagAction') {
        const tags = !raw.useBlackboard && tagNames(raw.tags);
        if (tags.length && tags.length === raw.tags.length) return reading('markFor', { name: phraseList(tags) });
        return reading('tagMark');
    }
    if (type === 'OverrideMultiDashLimit') {
        const n = board.value(raw.dashCount);
        return Number.isInteger(n) && n > 0 ? reading('dashCount', { n }) : reading('dashLimit');
    }
    if (type === 'SwitchModeAction') return reading(raw.resetOnEnd ? 'modeUntilEnd' : 'changeMode');
    const key = {
        ComboCacheAction: 'combo', TagQueryListenerAction: 'tagWatch', AttackClickListenerAction: 'attackWatch',
        ApplySkillAffixAction: 'skillAffix', SkillAffixAction: 'skillAffix', RecoverLockOnEndIfNoLockAction: 'restoreLock',
        RefreshBuffAttrModifierValue: 'updateStats', ModifyCollectedBuffBbValue: 'changeStatus',
        FinishGlobalBuffAction: 'removeGlobal', PreventBuffConsumeAction: 'preventSpend',
        TerminateAddingBuff: 'noApplication', ReversePlayerMoveInputAction: 'reverseDirection',
        OverrideRawAttributeAction: 'overrideStat', MoveTickAction: 'moveTick',
        SendBattleSignalToLevel: 'levelSignal', RaiseTrainLevelEvent: 'trainEvent'
    }[type];
    return key && reading(key);
}

function overviewAction(event, board, words, { target, conditions }) {
    const details = event.details || {};
    let text = buffStatusLabel(event.type, event.raw) || actionLabel(event);
    let phrase = '';
    if (details.environmentOnly) return checkedEffect(prose('environment'), conditions, words);
    if (event.category === 'damage' && details.units?.length) {
        text = details.units.map(unit => {
            const scale = board.read(unit.atkScale);
            const withMain = line => unit.onlyEnableForMainChar ? conditioned([words.main], line) : line;
            if (unit.damageAttributeType === 'Poise') {
                const poise = poiseAmount(event.raw.damageUnits?.[unit.index], board);
                if (poise === 0 && details.units.length > 1) return '';
                return withMain(poise === null ? prose('variesPoise') : poise === 0 ? prose('noPoise') : prose('poise', { n: formatNumber(poise) }));
            }
            if (unit.damageAttributeType !== 'Hp') return fieldLabel(unit.damageAttributeType || 'damage');
            const type = formatFieldValue('damageType', unit.damageType) || text;
            const fixed = definiteDamage(event.raw.damageUnits?.[unit.index], board);
            const value = scale !== null && (unit.simpleCalculation || unit.atkCalculationType === 'AtkScaleCalculation')
                ? prose('ratio', { n: formatNumber(+(scale * 100).toFixed(3)) + '%' })
                : fixed !== null ? prose('points', { n: formatNumber(fixed) }) : '';
            return withMain(prose(target ? 'damageTo' : 'damage', { target: lower(target), damage: type, value }));
        }).filter(Boolean).join(prose('comma'));
    } else if (event.type === 'LaunchProjectile') {
        phrase = reading('projectile');
    } else if (event.type === 'CastSkill') {
        phrase = reading('cast');
    } else if (event.type === 'SpawnAbilityEntity') {
        const duration = event.raw.overrideDuration && board.value(event.raw.duration);
        phrase = duration > 0 ? reading('spawnTime', { n: timeNumber(duration) }) : reading('summon');
    } else if (event.type === 'HealAction') {
        const details = healDetails(event.raw.healCalculation, board, words);
        if (details.stat) board.healing.set(event.raw, details.stat);
        const stat = board.healing?.get(event.raw);
        if (stat && !details.formula && details.value == null) {
            details.formula = prose(stat.base ? 'healStat' : 'healStatOnly', {
                n: formatNumber(stat.base), stat: stat.attribute, k: formatNumber(stat.scale)
            });
        }
        phrase = healEffect({ ...details, target });
    } else if (event.type === 'ObtainCostAction') {
        const amount = board.value(event.raw.costValue);
        const coefficient = event.raw.coefficient == null ? 1 : board.value(event.raw.coefficient);
        const resource = formatFieldValue('costType', event.raw.costType) || fieldLabel('costValue');
        phrase = resourceEffect({ amount, coefficient, percent: !!event.raw.isPercentValue, target, method: event.raw.atbGainMethod }, resource);
        if (event.raw.atbOnlyMainChar) conditions = [...conditions, words.main];
    } else if (['CreateBuffAction', 'AddBuffAction', 'CreateBuffAttachingSkill'].includes(event.type)) {
        text = overview('apply');
        if (target) phrase = overview('applyTarget', { target });
    }
    return checkedEffect(phrase || text, conditions, words);
}

// Sum only explicitly additive entries for the same named attribute.
// Two identical rows can be intentional. De-duplicating the text first
// would silently discard the second contribution.
function attributeLines(modifiers, board) {
    const values = new Map();
    const other = [];
    for (const item of collection(modifiers.attributes)) {
        const amount = board.read(item.value);
        const name = buffAttributeName(item.attributeType);
        if (modifiers.isConvertedAttribute || item.modifyAttributeType !== 'Specific'
            || !['Addition', 'BaseAddition', 'FinalAddition'].includes(item.formulaItem)
            || !name || !buffAttributeChange(item, amount, formatNumber)) {
            other.push(item);
            continue;
        }
        const key = JSON.stringify([item.attributeType, item.formulaItem]);
        if (!values.has(key)) values.set(key, { item, name, total: 0 });
        values.get(key).total += amount;
    }
    const groups = new Map();
    for (const { item, name, total } of values.values()) {
        const value = buffAttributeChange(item, total, formatNumber);
        const key = JSON.stringify([item.formulaItem, total, value]);
        if (!groups.has(key)) groups.set(key, { names: [], value, total });
        groups.get(key).names.push(name);
    }
    const lines = [...groups.values()].map(({ names, value, total }) => ({
        line: names.length === 1 ? names[0] + ' ' + value
            : reading('eachChange', { names: names.join(prose('list')), value }),
        measurable: total !== 0
    }));
    return { lines, other };
}

function overviewModifier(key, item, byIndex, board, words) {
    const generic = overview(`modifiers.${key}`);
    if (key === 'attributes') {
        const name = buffAttributeName(item.attributeType) || splitIdentifier(item.attributeType || '');
        const value = board.read(item.value);
        const amount = buffAttributeChange(item, value, formatNumber);
        if (name && amount) return [name, amount].join(' ');
        // Some attributes (e.g. NormalAttackRange) have a named enum but no
        // display rule. Show the explicit operand, without inventing a unit.
        if (name && item.formulaItem === 'Addition' && Number.isFinite(value)) {
            return reading('numericChange', {
                name, value: (value > 0 ? '+' : '') + formatNumber(value)
            });
        }
        return name ? overview('changes', { name }) : overview('attributes');
    }
    if (key === 'global') {
        const name = t(`globalModifierTypes.${item.type}`, null, '');
        return name ? overview('changes', { name }) : generic;
    }
    if (key === 'shields') {
        const base = item.calculation.type === 'DefiniteValueCalculation' ? board.read(item.value) : null;
        const factor = item.calculation.applyScale ? board.read(item.calculation.valueScale) : 1;
        const n = !item.infinityValue && Number.isFinite(base) && Number.isFinite(factor) ? base * factor : null;
        const limit = board.read(item.absorbCnt);
        return phraseList([n === null ? generic : prose('shieldAmount', { n: formatNumber(n) }),
            limit > 0 && prose('absorb', { n: formatNumber(limit) }), item.removeBuffWhenConsume && prose('shieldBreak')]);
    }
    const checks = [];
    if (item.condition?.onlyExecuteWhenSourceIsMainChar) checks.push(words.main);
    if (item.condition?.onlyExecuteWhenSourceIsGuard) checks.push(words.guard);
    const tests = [];
    for (const index of item.condition?.actionIndices || []) {
        const event = byIndex.get(index);
        if (event?.enabled && event.raw && event.parentEventIndex == null && isCheck(event.type)) {
            tests.push(event.raw);
        }
    }
    if (tests.length) checks.push(...conditionSequence(tests, board, words));
    const side = overview(`modifiers.${key}${item.enableSide}`, null, generic);
    const names = new Set();
    for (const processor of item.processors || []) {
        const name = buffAttributeName(processor.attributeType);
        if (name) names.add(name);
    }
    const [processor] = item.processors || [];
    if (key === 'damage' && item.processors.length === 1 && processor.type === 'DamageScaleProcessor'
        && processor.zoneName === 'NormalCalcZone' && processor.valueField === 'addition'
        && ['Attacker', 'Defender'].includes(item.enableSide) && (!processor.side || processor.side === item.enableSide)) {
        const amount = board.read(processor.value);
        if (Number.isFinite(amount) && amount !== 0) {
            return checkedEffect(reading(amount > 0 ? 'scaleBy' : 'reduceBy', {
                side: reading(item.enableSide === 'Defender' ? 'incoming' : 'outgoing'), n: formatNumber(Math.abs(amount) * 100) + '%'
            }), checks, words);
        }
    }
    const effect = phraseList([side, ...names]);
    return checkedEffect(effect, checks, words);
}

// When a talent replaces a serialized skill default, that default may
// never be active in a fight. Show a labelled example at the last actual
// rank. Keep the original operands for source checks and technical views.
export function buffExample(assignments) {
    const titles = new Set();
    const inputs = Object.assign(Object.create(null), assignments);
    for (const [key, supplied] of Object.entries(inputs)) {
        const meta = supplied?.parameter;
        const last = meta?.talent?.assignments.at(-1);
        if (!last || !supplied.resolved || supplied.dynamic || meta.value !== supplied.value) continue;
        const rank = last.info;
        const name = window.AKEV3.text(rank.name, '');
        if (!name || !Number.isFinite(last.value)) continue;
        inputs[key] = { ...supplied, value: last.value };
        titles.add(reading('rankExample', { name, n: rank.level }));
    }
    return { inputs: assignments == null ? undefined : inputs, example: phraseList([...titles]) };
}

// Local defaults and externally supplied values are separate. A key
// modified by an event may no longer hold its initial value at the read.
function buffBoard(state) {
    const writes = new Set();
    for (const event of state.analysis.events) {
        if (!event.enabled || event.presentation || !event.raw) continue;
        for (const key of writtenKeys(event.type, event.raw)) writes.add(key);
    }
    const read = ref => ref?.usesBlackboard && writes.has(ref.blackboardKey) ? null : overviewValue(ref);
    const byKey = Object.create(null);
    const supplied = Object.create(null);
    for (const [key, entry] of Object.entries(state.analysis.blackboard.skillInputs || {})) {
        if (!entry?.resolved || entry.dynamic || writes.has(key)) continue;
        byKey[key] = { value: entry.value, source: 'inherited' };
        if (entry.parameter) supplied[key] = entry.parameter;
    }
    const gates = combatValues({ blackboard: { byKey } }, null, null, null, supplied);
    return {
        read,
        isBuff: true,
        parentDuration: overviewValue(state.analysis.core?.duration),
        actionBound: !!state.source?.actionBound,
        parameter: key => supplied[key],
        potential: action => gates.potentialGate(action),
        talent: gates.talentGate,
        id(field) {
            const ref = window.AKEV3BuffData.resolveValue(field, state.analysis.blackboard);
            return ref.resolved && !ref.dynamic && (!ref.usesBlackboard || ref.status === 'skill-input' && !writes.has(ref.blackboardKey))
                ? ref.value : null;
        },
        subject: field => combatTarget({ target: field }, null, state.currentRaw, {
            isBuff: true, character: state.source?.character, ownerTarget: state.source?.target
        }),
        value: field => read(window.AKEV3BuffData.resolveValue(field, state.analysis.blackboard))
    };
}

function healingFormulas(state) {
    const result = new Map();
    const events = state.analysis.events.filter(event => event.enabled && !event.presentation && event.raw);
    if (!events.some(e => e.type === 'HealAction') || !events.some(e => e.type === 'StoreAttributeValue')) return result;
    const supplied = state.analysis.blackboard.skillInputs;
    const values = new Map();
    for (const [key, field] of Object.entries(supplied || {})) {
        if (field.resolved && !field.dynamic && Number.isFinite(field.value)) values.set(key, field.value);
    }
    const sequences = new Set();
    for (const event of events) {
        if (event.type !== 'HealAction') continue;
        let container = state.currentRaw;
        const path = event.path.replace(/\.actionData\[\d+\]$/, '');
        for (const field of path.match(/[^.[\]]+/g) || []) container = container?.[field];
        if (!container?.actionData || sequences.has(container)) continue;
        sequences.add(container);
        const rows = evaluateSequence({ group: container, values, inBuff: true, character: state.characterData });
        for (const row of rows) {
            const stat = linearParts(row.value);
            if (!stat || row.kind !== 'heal') continue;
            for (const raw of row.origins || []) result.set(raw, stat);
        }
    }
    return result;
}

function overviewRows(state, includeLinks = false, expandApplications = false) {
    const { modifiers, eventGroups, timelineGroups, events, tags } = state.analysis;
    const rows = [];
    const unclassified = new Set();
    const words = labels(state.conditionNames);
    const board = buffBoard(state);
    board.healing = healingFormulas(state);
    const highlights = [];
    const byIndex = new Map(events.map(event => [event.index, event]));
    const passive = new Set();
    const attrs = attributeLines(modifiers, board);
    const numbers = attrs.lines.filter(row => row.measurable).map(row => row.line);
    const owner = state.source?.target;
    for (const { line } of attrs.lines) passive.add(line);
    if (numbers.length) {
        const info = phraseList(numbers);
        const line = owner ? reading('forUnit', { target: owner, changes: info }) : info;
        highlights.push({ kind: 'attributes', line, trigger: overview('active'), immediate: true, target: owner, measurable: true });
    }
    for (const [key] of EFFECT_GROUPS) {
        for (const item of key === 'attributes' ? attrs.other : collection(modifiers[key])) {
            const line = overviewModifier(key, item, byIndex, board, words);
            passive.add(line);
            const processor = item.processors?.[0];
            const measurable = key === 'attributes' && Number.isFinite(board.read(item.value)) && board.read(item.value) !== 0
                || key === 'shields' && !item.infinityValue && board.read(item.value) > 0
                || key === 'damage' && processor?.type === 'DamageScaleProcessor' && board.read(processor.value) != null;
            if (measurable && /\d/.test(line)) highlights.push({ kind: key, line, trigger: overview('active'), immediate: true, measurable });
        }
    }
    for (const label of tagNames(tags.apply)) passive.add(label);
    if (passive.size) rows.push([overview('active'), [...passive]]);
    const links = [];
    const references = new Map();
    if (includeLinks) {
        for (const link of state.analysis.links) {
            if (link.kind !== 'buff') continue;
            const event = byIndex.get(link.eventIndex);
            if (!event?.enabled || event.presentation || !event.raw) continue;
            if (!link.id || link.dynamic || link.resolvedId?.usesBlackboard && link.resolvedId.status !== 'skill-input') {
                const hint = isCheck(event.type) ? 'dynamicCheck' : 'dynamicApplication';
                unclassified.add(reading(hint));
                continue;
            }
            // Modifier checks have no ordinary event group. Preserve the
            // reference without presenting the check as an applied status.
            if (event.source === 'modifier-condition') {
                const context = eventContext(state, event, board, words);
                const item = relatedStatus(link, event, context, eventGroupTitle(event), board);
                if (item) links.push(item);
                continue;
            }
            if (!references.has(link.eventIndex)) references.set(link.eventIndex, []);
            references.get(link.eventIndex).push(link);
        }
    }
    for (const group of [...eventGroups, ...timelineGroups]) {
        const interval = overviewValue(state.analysis.core?.triggerInterval);
        let label = eventGroupTitle(group);
        if (group.eventName === 'OnBuffTrigger' && interval > 0) {
            const once = overviewValue(state.analysis.core?.maxTriggerCnt) === 1;
            if (!once) label = overview('every', { seconds: timeNumber(interval) });
            else if (state.analysis.core.waitFirstTriggerInterval) label = reading('after', { n: timeNumber(interval) });
        }
        else if (group.kind === 'ignite') label = overview('triggered', { trigger: localizedEnum('overview.triggers', group.igniteType) });
        else if (group.startFrame != null) label = overview('frame', { frame: group.startFrame });
        const lines = [];
        const checks = new Map();
        for (const index of group.actionIndices || []) {
            const event = byIndex.get(index);
            if (!event?.enabled || event.presentation || !event.raw) continue;
            // Sibling checks describe only this sequence. Nested branch
            // conditions come from their controller via conditionsFor.
            const sequence = event.path.replace(/\[\d+\]$/, '');
            let context;
            const applications = [];
            if (references.has(index)) {
                context = eventContext(state, event, board, words, checks.get(sequence));
                for (const link of references.get(index)) {
                    const item = relatedStatus(link, event, context, label, board);
                    if (item) {
                        links.push(item);
                        if (item.relation === 'create' || item.relation === 'aura') applications.push(item);
                    }
                }
            }
            if (isCheck(event.type)) {
                const list = checks.get(sequence) || [];
                list.push(event.raw);
                checks.set(sequence, list);
                continue;
            }
            if (['HitStopAction', 'TimeDilationAction', 'NotifyCharPassiveUIAction', 'AddDynamicCcsAction',
                'PlayBuffTriggerTextAction', 'PlayBuffTriggerText', 'ShowBuffTriggerTextAction', 'TemporaryUnlockAction', 'SelfRotateAction', 'ChangeMoveAction'].includes(event.type)) continue;
            const statusLabel = buffStatusLabel(event.type, event.raw);
            if (!statusLabel && (/^(Get|Save|Store|Record|Check)/.test(event.type)
                || ['SimpleCalcBBAction', 'ReadSkillSettingData', 'ModifyDynamicBlackboard', 'CurveEvaluateFloat',
                    'ExecuteDelayTriggerBuffActions', 'ExecuteIntervalAction', 'SwitchAction', 'TogglableAction',
                    'TickIntervalAction', 'TickIntervalActionV2', 'ChannelingAction', 'ChannelingActionV2'].includes(event.type))) continue;
            const secondary = !statusLabel && secondaryEffect(event, board);
            if (!statusLabel && !secondary && event.category === 'other') {
                unclassified.add(actionLabel(event));
                continue;
            }
            if (!statusLabel && !secondary && ['logic', 'targeting'].includes(event.category)) continue;
            context ??= eventContext(state, event, board, words, checks.get(sequence));
            if (event.type === 'OnSpellAbnormalStartFinish' && (event.raw.abnormalType === 'Burst'
                || event.raw.isStart === false && statusLabel)) continue;
            if (event.type === 'OnSpellAbnormalStartFinish' && !statusLabel) {
                unclassified.add(actionLabel(event));
                continue;
            }
            const detail = mechanicEffect(event.type, event.raw, board, context.target, words.names);
            if (detail?.inactive) continue;
            if (event.type === 'ObtainCostAction' && (board.value(event.raw.costValue) === 0
                || board.value(event.raw.coefficient) === 0)) continue;
            const line = secondary || detail ? checkedEffect(secondary || detail.text, context.conditions, words)
                : overviewAction(event, board, words, context);
            // Interactive views can ask for addressable slots to fill
            // in after resolving each child's actual input parameters.
            const slots = event.details?.buffs?.length;
            if (expandApplications && applications.length && applications.length === slots
                && ['CreateBuffAction', 'AddBuffAction', 'CreateBuffAttachingSkill'].includes(event.type)) {
                for (const link of applications) lines.push({ link, fallback: line });
            } else lines.push(line);
            const important = detail?.polarity || ['ChangeSkillAction', 'SetSkillCdAtOnce',
                'TriggerComboSkillAction', 'TriggerSpellBurstEventAction', 'SetHpFloor', 'RecoverDashEnergy'].includes(event.type);
            if (important || ['HealAction', 'ObtainCostAction'].includes(event.type)
                || event.category === 'damage' && event.details?.units?.length) {
                highlights.push({ kind: event.type, line, trigger: label, target: context.target,
                    immediate: ['DuringBuffEnable', 'OnBuffStart', 'OnBuffEnable'].includes(group.eventName),
                    conditions: context.conditions, detail, stat: board.healing.get(event.raw),
                    loss: event.type === 'ObtainCostAction' && board.value(event.raw.costValue) < 0,
                    measurable: detail?.amount != null || board.healing.has(event.raw)
                        || event.type === 'ObtainCostAction' && board.value(event.raw.costValue) != null
                        || event.details?.units?.some(unit => unit.damageAttributeType === 'Hp'
                            && ((unit.simpleCalculation || unit.atkCalculationType === 'AtkScaleCalculation') && board.read(unit.atkScale) != null
                                || definiteDamage(event.raw.damageUnits?.[unit.index], board) != null)) });
            }
        }
        if (group.finishAfterIgnited) lines.push(overview('finish'));
        if (!lines.length) continue;
        rows.push([label, [...new Set(lines)]]);
    }
    return { rows, unclassified, links, highlights };
}

// Associate a link with the exact creation slot, even when two slots refer to
// one Buff ID. A tag selector or an unresolved key cannot identify a Buff.
function relatedStatus(link, event, context, trigger, board) {
    const { id, path, relation, resolvedId } = link;
    const settings = event.raw.buffSettings;
    if (path.startsWith(event.path + '.buffSettings.') && (settings?.readIdFromBlackboard || settings?.useBlackboardKey
        || settings?.checkType && settings.checkType !== 'Id')) return null;
    if (path.startsWith(event.path + '.buffIdList') && event.raw.checkType && event.raw.checkType !== 'Id') return null;
    const slot = /\.(buffs|buffInput)\[(\d+)\]\.buffId$/.exec(path);
    const assignments = Object.create(null);
    if (slot) {
        const index = Number(slot[2]);
        const config = event.raw[slot[1]]?.[index];
        const offset = slot[1] === 'buffInput' ? event.raw.buffs?.length || 0 : 0;
        const entry = event.details?.buffs?.[index + offset];
        if (config?.readIdFromBlackboard && !resolvedId?.usesBlackboard) return null;
        if (entry?.assignBlackboard) {
            for (const { key, value } of entry.assignments) {
                if (!key) continue;
                const resolved = value.resolved && (!value.usesBlackboard || value.status === 'skill-input' && !value.dynamic
                    && (typeof value.value !== 'number' || board.read(value) !== null));
                assignments[key] = { value: resolved ? value.value : null, resolved,
                    dynamic: value.dynamic, blackboardKey: value.blackboardKey,
                    parameter: resolved && value.usesBlackboard ? board.parameter(value.blackboardKey) : null };
            }
        }
    }
    return {
        id, path, relation, trigger, assignments, ...context, ...actionWindow(event),
        label: localizedEnum('relations', relation)
    };
}

export function buffTiming(state) {
    const { core, stacking, eventGroups, dispel } = state.analysis;
    const seconds = state.source?.windowSeconds;
    const sentences = [];
    const add = (key, n) => sentences.push(reading(key, { n: n == null ? '' : timeNumber(n) }));
    const duration = overviewValue(core.duration);
    if (state.source?.actionBound) add(seconds > 0 ? 'automatic' : 'untilAction', seconds);
    else if (core.lifeType === 'Infinity') add('endless');
    else if (core.lifeType === 'Limited') {
        if (duration > 0) add('life', duration);
        else if (duration == null) add('timeDepends');
    }
    if (eventGroups.some(group => group.eventName === 'OnBuffTrigger' && group.actionIndices?.length)) {
        const interval = overviewValue(core.triggerInterval);
        const max = overviewValue(core.maxTriggerCnt);
        if (interval > 0 && core.waitFirstTriggerInterval && max === 1) add('onceAfter', interval);
        else {
            if (interval > 0) add(core.waitFirstTriggerInterval ? 'wait' : 'tick', interval);
            if (max > 0) add('limited', max);
        }
    }
    const cooldown = overviewValue(core.addingCooldown);
    if (core.hasAddingCooldown && cooldown > 0 && !core.ignoreCooldownWhenAdding) add('adding', cooldown);
    const policy = stacking.stackingType;
    const repeat = overview('repeat.' + policy, null, '');
    if (policy === 'Unique') add('single');
    else if (policy === 'Unlimited') add('coexist');
    else if (policy === 'Stack' && overviewValue(stacking.maxStackCnt) === 1) add('single');
    else if (repeat) sentences.push(reading('whenAgain', { text: repeat }));
    const max = overviewValue(stacking.maxStackCnt);
    if (max > 1 && ['Stack', 'Enhance', 'EnhanceAndRefresh', 'EnhanceAndOverwriteDuration', 'HighPriorityWithMaxStack'].includes(policy)) add('cap', max);
    if (dispel?.canBeDispelled) add('dispel');
    return sentences;
}

// A later tick, removal or event effect must not be promised at creation.
// Only summarize the child instance linked to this exact application.
export function applicationPreview(link, child) {
    if (!child?.highlights || !['create', 'aura'].includes(link.relation)) return ''
    const effects = child.highlights.filter(row => row.immediate)
    const first = effects.find(row => row.measurable) || effects[0]
    const timing = first && ['attributes', 'damage', 'shields'].includes(first.kind) ? child.briefTiming : ''
    const title = child.title && link.target ? reading('receives', { target: link.target, effect: child.title }) : child.title
    const outcome = first ? phraseList([first.line, timing]) : title
    if (!outcome) return ''
    return phraseList([conditioned(link.conditions, outcome), first && child.example,
        effects.length > 1 && reading('otherGains', { n: effects.length - 1 })])
}

export function describeBuff(raw, { assignments, target, character, names, actionBound, windowSeconds, characterData,
    expandApplications = false } = {}) {
    const { inputs, example } = buffExample(assignments);
    const result = window.AKEV3BuffData.analyzeBuff(raw, { skillInputs: inputs });
    const analysis = normalizeAnalysis(result, raw);
    const state = {
        currentRaw: raw, analysis, conditionNames: names, characterData,
        source: { character, target, actionBound, windowSeconds }, hasApplication: assignments != null
    };
    const { rows, unclassified, links, highlights } = overviewRows(state, true, expandApplications);
    const { main } = coreMetrics(state);
    const timing = buffTiming(state);
    const duration = !actionBound && analysis.core.lifeType === 'Limited' && overviewValue(analysis.core.duration);
    const max = ['Stack', 'Enhance', 'EnhanceAndRefresh', 'EnhanceAndOverwriteDuration', 'HighPriorityWithMaxStack']
        .includes(analysis.stacking.stackingType) && overviewValue(analysis.stacking.maxStackCnt);
    const briefTiming = phraseList([duration > 0 && reading('shortDuration', { n: timeNumber(duration) }),
        max > 1 && reading('shortLimit', { n: timeNumber(max) })]);
    const metrics = main.map(({ label, value, note }) => [label, [[value, note].filter(Boolean).join(' · ')]]);
    return {
        title: names?.statuses?.get(raw.id) || getBuffTitle(raw),
        rows: [...rows, ...metrics], effects: rows, metrics, unclassified: [...unclassified],
        timing, example, briefTiming, links, highlights, warnings: analysis.warnings, analysis,
        addsStacks: analysis.stacking.stackingType === 'Stack',
        stackLimit: ['Stack', 'Enhance', 'EnhanceAndRefresh', 'EnhanceAndOverwriteDuration'].includes(analysis.stacking.stackingType)
            && !raw.stackingSettings?.useMaxStackCntKey && Number.isInteger(max) && max > 1 ? max : null
    };
}

export {
    buffT, combatT, t, overview, EFFECT_GROUPS, isObject, collection, isPresent, splitIdentifier,
    enumKey, localizedEnum, unwrapped, numberValue, currentLocale, formatNumber, formatValue,
    formatCompactValue, formatFieldValue, resolvedUnit, showHidden, normalizeAnalysis, coreMetrics,
    fieldLabel, actionLabel, eventGroupTitle, overviewRows
}
