import { mechanicName } from './combat-prose.js'

// JsonData names the attribute and formula. TableCfg stores their numeric
// counterparts, with a separate display rule for each pair.
let attributes = new Map();
let formulaIds = new Map();
let attributeKeys = {};
let professions = {};
let predefined = new Map();
let revision = 0;

export function tagNames(tags) {
    const words = [];
    for (const tag of Array.isArray(tags) ? tags : []) {
        const key = predefined.get(tag?.tagId);
        const name = key && window.akeI18n.t('modules.buff.v3.reading.tag.' + key, null, '');
        if (name && !words.includes(name)) words.push(name);
    }
    return words;
}

export function operatorStats(row) {
    const profession = Object.hasOwn(professions, row?.profession) ? professions[row.profession] : '';
    return { profession, main: buffAttributeName(buffAttributeKey(row?.mainAttrType)),
        secondary: buffAttributeName(buffAttributeKey(row?.subAttrType)) };
}

export function buffAttributeKey(id) {
    return Object.hasOwn(attributeKeys, id) ? attributeKeys[id] : '';
}

export async function prepareBuffAttributes() {
    const current = ++revision;
    const [maps, config, tags] = await Promise.allSettled([
        window.akeLoadMaps?.(),
        window.AKEV3?.table?.('AttributeShowConfigTable', undefined, { optional: true }),
        window.akeDataLoader?.loadJson?.('/public/Json/GameplayConfig/GameplayTagPredefineTable.json', {
            priority: 'dependency', optional: true, revalidate: true
        })
    ]);
    if (current !== revision) return;
    predefined = new Map();
    for (const [key, tag] of Object.entries(tags.value?.predefinedTags || {})) {
        const id = tag?.tagId;
        if (id == null) continue;
        predefined.set(id, predefined.has(id) && predefined.get(id) !== key ? '' : key);
    }
    const names = maps.value?.ATTR_MAP || {};
    professions = maps.value?.profession_id_map || {};
    attributeKeys = maps.value?.ATTR_MAP_EN || {};
    attributes = new Map(Object.entries(attributeKeys).map(([id, key]) => [
        key, { name: names[id], rules: config.value?.[id]?.list }
    ]));
    formulaIds = new Map(Object.entries(maps.value?.MODIFIER_TYPE_MAP || {}).map(([id, key]) => [key, Number(id)]));
}

export function buffAttributeName(key) {
    return attributes.get(key)?.name || window.akeI18n?.t?.(`modules.combat.cardAttributes.attributes.${key}`, null, '') || '';
}

export function buffAttributeChange(item, value, format) {
    if (!Number.isFinite(value)) return '';
    const vulnerable = /^([A-Za-z]+)VulnerableDmgIncrease$/.exec(item.attributeType);
    if (vulnerable && item.formulaItem === 'BaseAddition'
        && mechanicName('VulnerableAction', { subType: vulnerable[1] })) {
        return (value > 0 ? '+' : '') + format(value * 100) + '%';
    }
    const rules = attributes.get(item.attributeType)?.rules;
    const id = formulaIds.get(item.formulaItem);
    if (id == null || !Array.isArray(rules)) return '';
    const rule = rules.find(entry => entry.attributeModifier === id);
    // Display only a direct additive contribution or a configured percentage.
    // Reduction formulas such as 1 - value describe the resulting stat.
    if (!rule || rule.isReduce) return '';
    const sign = value > 0 ? '+' : '';
    if (rule.showPercent && /^\{value:[0.]+%\}$/.test(rule.valueFormat)) return sign + format(value * 100) + '%';
    if (rule.valueFormat === '{value}' && item.formulaItem.endsWith('Addition')) return sign + format(value);
    return '';
}

export function buffStatusLabel(action, raw) {
    const combat = window.akeI18n.scope('modules.combat');
    const name = mechanicName(action, raw);
    if (name) return name;
    if (action === 'CreateAdditionalBattleShape' || action === 'TimeDilationAction') {
        return combat('timeline.actions.' + action);
    }
    if (action === 'SpellInfliction' || action === 'SpellInflictionOnChar') {
        const element = combat(`overview.status.${raw.inflictionType}`, null, '');
        return [combat('overview.operations.infliction'), element].filter(Boolean).join(' · ');
    }
    if (['CrushAction', 'FractureAction', 'AirborneAction', 'KnockDownAction'].includes(action)) {
        return combat(`overview.status.${action.replace(/Action$/, '')}`, null, '');
    }
    if (['FinishBuffAction', 'FinishBuffAdvanced', 'FinishBuffByTag'].includes(action)) return combat('overview.operations.finish');
    if (action === 'DispelAction') return combat('overview.operations.dispel');
    if (action === 'ExtendBuffAction') return combat('overview.operations.extend');
    return '';
}

// Describe the function of the resource, not a guessed in-game name. This
// lightweight pass is shared by the skill preview and the Buff detail page.
export function getBuffTitle(raw) {
    if (!raw || !window.akeI18n) return '';
    const t = window.akeI18n.scope('modules.buff.v3');
    const combat = window.akeI18n.scope('modules.combat');
    const labels = new Set();
    const modifiers = raw.attributeModifier?.attributeModifiers;
    if (Array.isArray(modifiers)) {
        for (const attr of modifiers) {
            const name = buffAttributeName(attr?.attributeType);
            labels.add(name ? t('overview.changes', { name }) : t('overview.attributes'));
        }
    }
    for (const [field, section] of [
        ['shieldConfigs', 'shields'], ['damageModifier', 'damage'], ['healModifier', 'heal'],
        ['poiseModifier', 'poise'], ['globalModifier', 'global']
    ]) {
        if (raw[field]?.length) labels.add(t(`overview.modifiers.${section}`));
    }
    const preview = () => [...labels].slice(0, 3).join(combat('prose.comma'));
    if (labels.size >= 2) return preview();

    const events = new Set();
    const secondary = new Set();
    const actions = new Set();
    const reactions = new Set();
    function visit(node, depth) {
        if (!node || typeof node !== 'object' || node.isEnable === false || depth > 64) return;
        if (node.$type) {
            const action = String(node.$type).split(/[+,]/, 1)[0].split('.').pop();
            if ('isEnable' in node || /(?:Action|UIEvent)$/.test(action)) actions.add(action);
            const effect = mechanicName(action, node);
            if (effect && action === 'OnSpellAbnormalStartFinish' && node.isStart) reactions.add(effect);
            if (effect && action === 'TriggerSpellBurstEventAction') reactions.add(effect);
            if (effect && !['OnSpellAbnormalStartFinish', 'TriggerSpellBurstEventAction', 'PauseBuffTime', 'FinishCurBuff'].includes(action)) {
                labels.add(effect);
            } else if (action === 'DamageAction' || action === 'ChannelingDamageAction') {
                for (const unit of Array.isArray(node.damageUnits) ? node.damageUnits : []) {
                    if (unit?.damageAttributeType !== 'Hp') continue;
                    const type = String(unit.damageType || '').toLowerCase();
                    labels.add(combat(`enums.attackAttributes.${type}`, null, combat('timeline.actions.DamageAction')));
                }
            } else if (action === 'HealAction') {
                labels.add(t('overview.heal'));
            } else if (action === 'ObtainCostAction') {
                const kind = { Atb: 'atb', UltimateSp: 'ultimateSp', Usp: 'ultimateSp' }[node.costType] || 'resource';
                const resource = combat(`enums.costTypes.${kind}`);
                const literal = field => field?.useBlackboardKey || field?.useCustomValue ? null : field?.value ?? field;
                const amount = literal(node.costValue);
                const coefficient = node.coefficient == null ? 1 : literal(node.coefficient);
                const sign = Number.isFinite(amount) && Number.isFinite(coefficient) ? Math.sign(amount * coefficient) : null;
                labels.add(sign < 0 ? t('reading.spend', { resource })
                    : node.atbGainMethod === 'Return' ? combat('overview.refund') + ' ' + resource
                        : sign === 1 || node.atbGainMethod === 'Gain' ? t('overview.gain', { resource }) : t('reading.resource', { resource }));
            } else if (action === 'CreateBuffAction' || action === 'AddBuffAction') {
                secondary.add(t('overview.apply'));
            } else {
                const status = buffStatusLabel(action, node);
                if (status) secondary.add(status);
            }
        }
        for (const value of Object.values(node)) visit(value, depth + 1);
    }
    for (const field of ['buffEventAction', 'abilityEventAction', 'igniteEventAction', 'timelineActions']) {
        for (const group of Array.isArray(raw[field]) ? raw[field] : []) {
            const event = group?.abilityEvent || group?.buffEvent;
            if (event && group?.isEnable !== false) events.add(t(`eventNames.${event}`, null, ''));
            visit(group, 0);
        }
    }
    if (reactions.size) return [...reactions].join(combat('prose.comma'));
    const tags = tagNames(raw.applyTags);
    if (tags.length) {
        // Two immunity flags protect from different damage paths. Don't
        // describe their combination as unconditional invincibility.
        for (const name of tags) labels.add(name);
    }
    if (!labels.size) {
        for (const [action, key] of Object.entries({
            LaunchProjectile: 'projectile', CastSkill: 'cast', SpawnAbilityEntity: 'summon',
            AuraAction: 'area', ExecuteDelayTriggerBuffActions: 'delay', CreateTimedMarkerAction: 'timer', CreateTimedMarker: 'timer',
            SetAbilityEntityDuration: 'setDuration', ComboCacheAction: 'combo', AddTagAction: 'tagMark',
            ApplySkillAffixAction: 'skillAffix', SkillAffixAction: 'skillAffix', SetBuffDurationAction: 'statusTime', AddGlobalCdAction: 'cooldown', AddGlobalCDTimer: 'cooldown',
            ListenTagQueryAction: 'tagWatch', TagQueryListenerAction: 'tagWatch', AttackClickListenerAction: 'attackWatch',
            SwitchModeAction: 'changeMode', OverrideMultiDashLimit: 'dashLimit'
        })) {
            if (actions.has(action)) {
                labels.add(t('reading.' + key));
                break;
            }
        }
        if (!labels.size) secondary.forEach(label => { if (label) labels.add(label); });
    }
    if (!labels.size) {
        const stack = raw.stackingSettings;
        const multiple = ['Stack', 'Enhance', 'EnhanceAndRefresh', 'EnhanceAndOverwriteDuration', 'HighPriorityWithMaxStack'];
        if (multiple.includes(stack?.stackingType) && !stack.useMaxStackCntKey && stack.maxStackCnt > 1) {
            return t('reading.stackCount', { n: stack.maxStackCnt });
        }
        if (raw.applyTags?.length) return t('reading.mark');
        if (!actions.size) return t('reading.stateOnly');
        if ([...actions].every(action => /Effect|Sound|Camera|Animation|HitStop|Visible|Voice|Debug|NotifyCharPassiveUI|Ccs|SFX|Audio|UI(?:Action|Event)$/.test(action))) {
            return t('reading.visual');
        }
        if (raw.waitFirstTriggerInterval && raw.triggerInterval) return t('reading.timer');
        if ([...actions].some(action => /^(Check|Save|Store|Get|ModifyDynamicBlackboard)/.test(action))) return t('reading.mark');
        return events.size ? t('reading.follow') : t('reading.unknown');
    }
    return preview();
}
