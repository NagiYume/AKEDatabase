export function renderRecipeRow(recipe, itemTable, rarityColors, formatDuration) {
    const escape = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
    const itemHref = id => '/?plugin=v3_item&amp;id=' + encodeURIComponent(id);
    const tile = entry => {
        const item = itemTable[entry.id] || {};
        const name = item.name?.text || window.akeI18n.t('common.unknown');
        const color = rarityColors?.[item.rarity]?.color;
        const accent = /^[0-9a-f]{6}$/i.test(color) ? '#' + color : '#999';
        const title = window.akeData?.getConfig().showHidden ? name + ' [' + entry.id + ']' : name;
        return `<a class="v2i-craft-item industry-tile" href="${itemHref(entry.id)}" data-item-id="${escape(entry.id)}" title="${escape(title)}" style="--item-accent:${accent}">
            <img src="/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${encodeURIComponent(item.iconId || entry.id)}.png" alt="${escape(name)}" loading="lazy" decoding="async">
            <span>${escape(String(entry.count ?? 1))}</span></a>`;
    };
    const side = rows => rows.map(tile).join('<span class="industry-plus" aria-hidden="true">+</span>');
    const title = escape(recipe.facilityName || recipe.kind);
    const icon = recipe.facilityIconId ? `<img alt="" src="/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/factory/buildingpanelicon/${encodeURIComponent(recipe.facilityIconId)}.png">` : '';
    const heading = recipe.facilityItem ?
        `<a class="industry-facility v2i-craft-item" data-item-id="${escape(recipe.facilityItem)}" href="${itemHref(recipe.facilityItem)}">${icon}${title}<span aria-hidden="true">»</span></a>` :
        `<div class="industry-facility">${icon}${title}</div>`;
    const note = [recipe.name && recipe.name !== recipe.recipeId && recipe.name !== recipe.meta ? recipe.name : '', recipe.environment?.name, !recipe.facilityId && recipe.meta].filter(Boolean).join(' · ');
    return `<div class="industry-recipe">${heading}${note ? '<small>' + escape(note) + '</small>' : ''}
        <div class="industry-equation">${side(recipe.inputs)}<span class="industry-time">${escape(formatDuration?.(recipe.durationMs))}<b aria-hidden="true">▸▸</b></span>${side(recipe.outputs)}</div></div>`;
}
