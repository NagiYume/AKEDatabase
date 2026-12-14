import { getBuffTitle, buffAttributeName, buffAttributeChange, buffStatusLabel } from './buff-title.js'
import { combatTarget } from './combat-targets.js'
import { labels, conditionsFor, conditionSequence, compactConditions, healDetails } from './combat-effects.js'

// Shared by the standalone Buff inspector and one occurrence in a skill group.
// Keep all inputs local to the call. Neither viewer needs to mount the other.
const buffT = (key, params, fallback) => window.akeI18n?.t?.(`modules.buff.${key}`, params, fallback) ?? fallback ?? key;
const combatT = (key, params, fallback) => window.akeI18n?.t?.(`modules.combat.${key}`, params, fallback) ?? fallback ?? key;
const t = (key, params, fallback) => buffT(`v3.${key}`, params, fallback);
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
    const attackAttributes = new Set(['physical', 'real', 'fire', 'pulse', 'cryst', 'crystal', 'lifedrain', 'natural', 'ether']);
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
    if (isPresent(lifeType)) (limited ? metrics : main).push(limited
        ? metric(t('metrics.lifeType'), localizedEnum('lifeTypes', lifeType))
        : metric(t('metrics.duration'), overview('untilRemoved')));

    const duration = numberValue(core.duration);
    if (limited && (core.duration?.resolved === false || duration !== null && duration >= 0)) main.push(sourcedMetric(state, t('metrics.duration', null, '持续时间'),
        formatNumber(duration), t('units.secondsLabel', null, '秒'), core.duration));

    const interval = numberValue(core.triggerInterval);
    if (core.triggerInterval?.resolved === false || interval !== null && interval >= 0) main.push(sourcedMetric(state, t('metrics.triggerInterval', null, '触发间隔'),
        formatNumber(interval), t('units.secondsLabel', null, '秒'), core.triggerInterval));
    if (core.waitFirstTriggerInterval === true) {
        if (interval > 0 && overviewValue(core.triggerInterval) !== null) main.push(metric(
            t('metrics.firstTriggerDelay'), formatNumber(interval), t('units.secondsLabel')));
        else metrics.push(metric(t('metrics.firstTriggerDelay'), t('values.yes')));
    }

    const maximumTriggers = numberValue(core.maxTriggerCnt);
    if (maximumTriggers !== null || core.maxTriggerCnt?.resolved === false) (maximumTriggers > 0 ? main : metrics).push(sourcedMetric(state,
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
    return parts.length ? overview('checked', { checks: parts.join(' · '), effect }) : effect;
}

function eventContext(state, event, board, words, previous) {
    const target = combatTarget(event.raw, event, state.currentRaw, {
        isBuff: true, character: state.source?.character, ownerTarget: state.source?.target
    });
    const qualifiers = conditionsFor(event, state.currentRaw, board, words);
    if (previous?.length) qualifiers.push(...conditionSequence(previous, board, words));
    return { target, conditions: compactConditions(qualifiers, words) };
}

function overviewAction(event, board, words, { target, conditions }) {
    const details = event.details || {};
    let text = buffStatusLabel(event.type, event.raw) || actionLabel(event);
    let phrase = '';
    if (event.category === 'damage' && details.units?.length) {
        text = details.units.map(unit => {
            const scale = overviewValue(unit.atkScale);
            if (unit.damageAttributeType === 'Poise') {
                const poise = overviewValue(unit.poiseValue);
                return poise === null ? overview('poise') : `${overview('poise')} ${formatNumber(poise)}`;
            }
            if (unit.damageAttributeType !== 'Hp') return fieldLabel(unit.damageAttributeType || 'damage');
            const type = formatFieldValue('damageType', unit.damageType) || text;
            return scale !== null && (unit.simpleCalculation || unit.atkCalculationType === 'AtkScaleCalculation')
                ? `${type} · ${overview('scale', { value: formatNumber(scale * 100) })}` : type;
        }).join(' / ');
        if (target) phrase = overview('damageTarget', { target, damage: text });
    } else if (event.type === 'HealAction') {
        const { value, formula } = healDetails(event.raw.healCalculation, board, words);
        phrase = target ? overview('healTarget', { target }) : overview('heal');
        if (formula || value !== null) phrase += ' · ' + overview('healAmount', { value: formula || formatNumber(value) });
    } else if (event.type === 'ObtainCostAction') {
        const amount = board.value(event.raw.costValue);
        const coefficient = event.raw.coefficient == null ? 1 : board.value(event.raw.coefficient);
        const resource = formatFieldValue('costType', event.raw.costType) || fieldLabel('costValue');
        const value = amount === null || coefficient !== 1 ? '' : event.raw.isPercentValue
            ? formatNumber(amount * 100) + '%' : formatNumber(amount);
        const gain = event.raw.atbGainMethod === 'Return' ? combatT('overview.refund') + ' ' + resource : overview('gain', { resource });
        text = [gain, value, event.raw.atbOnlyMainChar ? words.main : ''].filter(Boolean).join(' · ');
    } else if (event.type === 'CreateBuffAction' || event.type === 'AddBuffAction') {
        text = overview('apply');
        if (target) phrase = overview('applyTarget', { target });
    }
    return checkedEffect(phrase || [target, text].filter(Boolean).join(' · '), conditions, words);
}

function overviewModifier(key, item, byIndex, board, words) {
    const generic = overview(`modifiers.${key}`);
    if (key === 'attributes') {
        const name = buffAttributeName(item.attributeType) || splitIdentifier(item.attributeType || '');
        const value = overviewValue(item.value);
        const amount = buffAttributeChange(item, value, formatNumber);
        if (name && amount) return [name, amount].join(' ');
        // Some attributes (e.g. NormalAttackRange) have a named enum but no
        // display rule. Show the explicit operand, without inventing a unit.
        if (name && item.formulaItem === 'Addition' && Number.isFinite(value)) {
            return window.akeI18n.t('modules.combact.addition', {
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
        const amount = !item.infinityValue && item.calculation.type === 'DefiniteValueCalculation'
            && !item.calculation.applyScale ? overviewValue(item.value) : null;
        return amount === null ? generic : overview('shieldValue', { value: formatNumber(amount) });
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
    const effect = [side, ...names].join(' · ');
    return checkedEffect(effect, checks, words);
}

function overviewRows(state, includeLinks = false) {
    const { modifiers, eventGroups, timelineGroups, events, tags } = state.analysis;
    const rows = [];
    const unclassified = new Set();
    const words = labels(state.conditionNames);
    const board = {
        id(field) {
            const ref = window.AKEV3BuffData.resolveValue(field, state.analysis.blackboard);
            return ref.resolved && !ref.dynamic && (!ref.usesBlackboard || ref.status === 'skill-input') ? ref.value : null;
        },
        subject: field => combatTarget({ target: field }, null, state.currentRaw, {
            isBuff: true, character: state.source?.character, ownerTarget: state.source?.target
        }),
        value: field => overviewValue(window.AKEV3BuffData.resolveValue(field, state.analysis.blackboard))
    };
    const byIndex = new Map(events.map(event => [event.index, event]));
    const passive = new Set();
    for (const [key] of EFFECT_GROUPS) {
        for (const item of collection(modifiers[key])) passive.add(overviewModifier(key, item, byIndex, board, words));
    }
    if (tags.apply?.length) passive.add(overview('tags'));
    if (passive.size) rows.push([overview('active'), [...passive]]);
    const links = [];
    const references = new Map();
    if (includeLinks) {
        for (const link of state.analysis.links) {
            if (link.kind !== 'buff') continue;
            const event = byIndex.get(link.eventIndex);
            if (!event?.enabled || event.presentation || !event.raw) continue;
            if (!link.id || link.dynamic || link.resolvedId?.usesBlackboard && link.resolvedId.status !== 'skill-input') {
                unclassified.add([actionLabel(event), overview('unresolved')].join(' · '));
                continue;
            }
            // Modifier checks have no ordinary event group. Preserve the
            // reference without presenting the check as an applied status.
            if (event.source === 'modifier-condition') {
                const context = eventContext(state, event, board, words);
                const item = relatedStatus(link, event, context, eventGroupTitle(event));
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
        if (group.eventName === 'OnBuffTrigger' && interval > 0) label = overview('every', { seconds: formatNumber(interval) });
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
            if (references.has(index)) {
                context = eventContext(state, event, board, words, checks.get(sequence));
                for (const link of references.get(index)) {
                    const item = relatedStatus(link, event, context, label);
                    if (item) links.push(item);
                }
            }
            if (isCheck(event.type)) {
                const list = checks.get(sequence) || [];
                list.push(event.raw);
                checks.set(sequence, list);
                continue;
            }
            if (event.category === 'other' && !buffStatusLabel(event.type, event.raw)) {
                unclassified.add(actionLabel(event));
                continue;
            }
            if (['logic', 'targeting'].includes(event.category)
                || /^(Get|Save|Store|Record)/.test(event.type)) continue;
            context ??= eventContext(state, event, board, words, checks.get(sequence));
            lines.push(overviewAction(event, board, words, context));
        }
        if (group.finishAfterIgnited) lines.push(overview('finish'));
        if (!lines.length) continue;
        rows.push([label, [...new Set(lines)]]);
    }
    return { rows, unclassified, links };
}

// Associate a link with the exact creation slot, even when two slots refer to
// one Buff ID. A tag selector or an unresolved key cannot identify a Buff.
function relatedStatus(link, event, context, trigger) {
    const { id, path, relation, resolvedId } = link;
    const settings = event.raw.buffSettings;
    if (path.startsWith(event.path + '.buffSettings.') && (settings?.readIdFromBlackboard || settings?.useBlackboardKey
        || settings?.checkType && settings.checkType !== 'Id')) return null;
    if (path.startsWith(event.path + '.buffIdList') && event.raw.checkType && event.raw.checkType !== 'Id') return null;
    const slot = /\.buffs\[(\d+)\]\.buffId$/.exec(path);
    const assignments = Object.create(null);
    if (slot) {
        const index = Number(slot[1]);
        const config = event.raw.buffs?.[index];
        const entry = event.details?.buffs?.[index];
        if (config?.readIdFromBlackboard && !resolvedId?.usesBlackboard) return null;
        if (entry?.assignBlackboard) {
            for (const { key, value } of entry.assignments) {
                if (!key) continue;
                const resolved = value.resolved && (!value.usesBlackboard || value.status === 'skill-input');
                assignments[key] = { value: resolved ? value.value : null, resolved,
                    dynamic: value.dynamic, blackboardKey: value.blackboardKey };
            }
        }
    }
    return {
        id, path, relation, trigger, assignments, ...context,
        label: localizedEnum('relations', relation)
    };
}

export function describeBuff(raw, { assignments, target, character, names } = {}) {
    const result = window.AKEV3BuffData.analyzeBuff(raw, { skillInputs: assignments });
    const analysis = normalizeAnalysis(result, raw);
    const state = {
        currentRaw: raw, analysis, conditionNames: names,
        source: { character, target }, hasApplication: assignments != null
    };
    const { rows, unclassified, links } = overviewRows(state, true);
    const { main } = coreMetrics(state);
    const metrics = main.map(({ label, value, note }) => [label, [[value, note].filter(Boolean).join(' · ')]]);
    return {
        title: names?.statuses?.get(raw.id) || getBuffTitle(raw),
        rows: [...rows, ...metrics], unclassified: [...unclassified],
        links, warnings: analysis.warnings
    };
}

export {
    buffT, combatT, t, overview, EFFECT_GROUPS, isObject, collection, isPresent, splitIdentifier,
    enumKey, localizedEnum, unwrapped, numberValue, currentLocale, formatNumber, formatValue,
    formatCompactValue, formatFieldValue, resolvedUnit, showHidden, normalizeAnalysis, coreMetrics,
    fieldLabel, actionLabel, eventGroupTitle, overviewRows
}
