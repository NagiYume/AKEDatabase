// Keep directory and cross-page links in sync without loading the combat inspector.
export function visibleCombatSkill(item, hidden) {
    return !!item?.id && (hidden || !item.hidden) && !/^(?:chr_9000_endmin|eny_0057_dog)(?:_|$)/i.test(item.id);
}

export function combactEntryIssue(id, growth) {
    if (!visibleCombatSkill({ id })) return 'excluded';
    if (!Object.keys(growth?.skillGroupMap || {}).length) return 'missing-group';
    return null;
}
