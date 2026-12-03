export function renderRecipeRow(recipe, itemTable, rarityColors, formatDuration, currentItemId) {
    const escape = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
    const itemHref = id => '/?plugin=v3_item&id=' + encodeURIComponent(id);
    const tile = entry => {
        const item = itemTable[entry.id] || {};
        const name = item.name?.text || window.akeI18n.t('common.unknown');
        const color = rarityColors?.[item.rarity]?.color;
        const title = window.akeData?.getConfig()?.showHidden ? name + ' [' + entry.id + ']' : name;
        return window.AKEUI.materialItem({
            variant: 'square',
            element: 'a',
            className: 'v2i-craft-item',
            name,
            description: title,
            icon: '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/' + encodeURIComponent(item.iconId || entry.id) + '.png',
            count: entry.count ?? 1,
            rarityColor: /^[0-9a-f]{6}$/i.test(color) ? '#' + color : undefined,
            attributes: {
                href: itemHref(entry.id),
                'data-item-id': entry.id,
                'aria-current': entry.id === currentItemId ? 'true' : undefined
            }
        }).outerHTML;
    };
    const side = rows => `<div class="industry-side">${rows.map(tile).join('')}</div>`;
    const title = escape(recipe.facilityName || recipe.kind);
    const icon = recipe.facilityIconId ? `<img alt="" src="/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/factory/buildingpanelicon/${encodeURIComponent(recipe.facilityIconId)}.png">` : '';
    const heading = recipe.facilityItem ?
        `<a class="industry-facility v2i-craft-item" data-item-id="${escape(recipe.facilityItem)}" href="${escape(itemHref(recipe.facilityItem))}">${icon}${title}${window.AKEUI.icon('chevron-right').outerHTML}</a>` :
        `<div class="industry-facility">${icon}${title}</div>`;
    const note = [recipe.name && recipe.name !== recipe.recipeId && recipe.name !== recipe.meta ? recipe.name : '', recipe.environment?.name, !recipe.facilityId && recipe.meta].filter(Boolean).join(' · ');
    const duration = formatDuration?.(recipe.durationMs);
    return `<article class="industry-recipe">
        <div class="industry-recipe__heading">${heading}${note ? '<small>' + escape(note) + '</small>' : ''}</div>
        <div class="industry-equation">
            ${side(recipe.inputs)}
            <span class="industry-time">
                ${duration ? '<span>' + escape(duration) + '</span>' : ''}
                <svg class="industry-connector" viewBox="0 0 40 12" aria-hidden="true" focusable="false">
                    <path d="M2 6h35m-4-4 4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
            </span>
            ${recipe.outputs.length ? side(recipe.outputs) : `<small class="industry-empty">${escape(window.akeI18n.t('modules.misc.recipeFlowViewer.noOutputs', null, 'No output'))}</small>`}
        </div>
    </article>`;
}
