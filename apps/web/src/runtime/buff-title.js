// JsonData names the attribute and formula. TableCfg stores their numeric
// counterparts, with a separate display rule for each pair.
let attributes = new Map();
let formulaIds = new Map();

export async function prepareBuffAttributes() {
    const [maps, config] = await Promise.allSettled([
        window.akeLoadMaps?.(),
        window.AKEV3?.table?.('AttributeShowConfigTable', undefined, { optional: true })
    ]);
    const names = maps.value?.ATTR_MAP || {};
    attributes = new Map(Object.entries(maps.value?.ATTR_MAP_EN || {}).map(([id, key]) => [
        key, { name: names[id], rules: config.value?.[id]?.list }
    ]));
    formulaIds = new Map(Object.entries(maps.value?.MODIFIER_TYPE_MAP || {}).map(([id, key]) => [key, Number(id)]));
}

export function buffAttributeName(key) {
    return attributes.get(key)?.name || window.akeI18n?.t?.(`modules.combat.cardAttributes.attributes.${key}`, null, '') || '';
}

export function buffAttributeChange(item, value, format) {
    if (!Number.isFinite(value)) return '';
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
    const preview = () => [...labels].slice(0, 2).join(' / ');
    if (labels.size >= 2) return preview();

    const hasPassive = labels.size > 0 || raw.applyTags?.length;
    const events = new Set();
    const secondary = new Set();
    function visit(node, depth) {
        if (!node || typeof node !== 'object' || node.isEnable === false || depth > 64) return;
        if (node.$type) {
            const action = String(node.$type).split(/[+,]/, 1)[0].split('.').pop();
            if (action === 'DamageAction' || action === 'ChannelingDamageAction') {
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
                labels.add(node.atbGainMethod === 'Return' ? combat('overview.refund') + ' ' + resource : t('overview.gain', { resource }));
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
    if (!labels.size) {
        if (raw.applyTags?.length) labels.add(t('overview.tags'));
        secondary.forEach(label => labels.add(label));
    }
    const eventLabel = !hasPassive && events.size === 1 && !raw.igniteEventAction?.length && !raw.timelineActions?.length
        ? [...events][0] : '';
    return [eventLabel && labels.size ? eventLabel : '', preview()].filter(Boolean).join(' · ');
}
