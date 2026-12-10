export function enemyDropIds(enemyId, enemies, drops) {
    const templateId = enemies[enemyId]?.templateId;
    return drops[enemyId]?.dropItemIds ?? drops[templateId]?.dropItemIds ?? [];
}

export function enemyDropRelations(enemies, drops) {
    return Object.entries(drops).flatMap(([enemyId, row]) => {
        const templateId = enemies[enemyId]?.templateId || enemyId;
        return (row.dropItemIds || []).map(itemId => ({ enemyId, templateId, itemId }));
    });
}

export function renderDropEntry(plugin, id, row, showId = false) {
    const name = row?.name?.text || (showId ? id : window.akeI18n.t('common.unknown'));
    const sprites = '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites';
    const icon = row && (plugin === 'v3_enemy'
        ? `${sprites}/monstericonbig/${encodeURIComponent(id)}.png`
        : `${sprites}/itemiconbig/${encodeURIComponent(row.iconId || id)}.png`);
    const itemStyle = plugin === 'v3_item' ? { variant: 'compact', rarity: row?.rarity } : {};
    const content = window.AKEUI.materialItem({ name, icon, ...itemStyle }).outerHTML;
    return row ? window.AKEUI.entryLinkHtml({ plugin, id, label: name, contentHtml: content }) : content;
}
