import { replaceEffectPlaceholders } from './display-effects.js';
import { changedTitle, fieldHtml } from './version-changes.js';
import { gamePlainText } from './game-text.js';
import { renderRecipeRow } from './recipe-row.js';
import { formatCnRange } from './game-time.js';
import { renderDropEntry } from './enemy-drop-data.js';

export function createItemDetailRenderer(itemTypeMap) {
        const t = window.akeI18n.scope('modules.item');
        const commonT = window.akeI18n.scope('common');
        const IMAGE_BASE_PATH = '/public/images/';

        function getCurrentShowHidden() {
            return window.akeData?.getConfig().showHidden ?? false;
        }

        function valueTip(displayValue, rawValue, variableName) {
            return window.renderRawValueTip ? window.renderRawValueTip(displayValue, rawValue, variableName) : displayValue;
        }

        function parseText(text) {
            return window.parseText(text, IMAGE_BASE_PATH);
        }

        function getTypeName(typeId, itemtypetable) {
            if (itemtypetable?.name?.text) return itemtypetable.name.text;
            return itemTypeMap[String(typeId)] || t('typeFallback', { type: typeId });
        }

        function renderObtainWays(data) {
            const it = data.itemtable || {};
            const sj = data.systemjumptable || {};
            const ids = it.obtainWayIds || [];
            const ways = ids.map(id => sj[id]).filter(Boolean);
            const enemyIds = data.dropEnemyIds || [];
            if (!ways.length && !enemyIds.length) return '';
            const enemyLinks = enemyIds.map(id =>
                renderDropEntry('v3_enemy', id, data.dropEnemies?.[id], getCurrentShowHidden())).join('');

            return `
                <div class="ake-ui-section">
                    <div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('sections.obtainWays')}</h3></div>
                    ${ways.length ? `<ul class="ake-ui-list ake-ui-item-list v2i-obtain-list">
                        ${ways.map(way => `<li class="ake-ui-item">
                            ${way.iconId ? `<img class="ake-ui-item__media" src="/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemtips/${encodeURIComponent(way.iconId)}.png" alt="" loading="lazy">` : ''}
                            <div class="ake-ui-item__copy">${parseText(way.desc?.text || way.id)}</div>
                        </li>`).join('')}
                    </ul>` : ''}
                    ${enemyLinks ? `<section class="ake-ui-section">
                        <div class="ake-ui-section__header ake-ui-section__header--nested">
                            <h4 class="ake-ui-section__title">${t('sections.enemyDrops')}</h4>
                        </div>
                        <div class="ake-ui-material__items">${enemyLinks}</div>
                    </section>` : ''}
                </div>
            `;
        }

        function renderPropertySection(title, props) {
            const ui = window.AKEUI;
            const grid = ui.metaGrid(props.map(({ label, value, raw, field, wide, previous }) => {
                const content = field ? ui.fragment(fieldHtml(previous, value, entry => String(valueTip(entry, entry === value ? raw : entry, field)))) : value;
                return { label, value: wide ? ui.element('span', 'v2i-property-wide', content) : content };
            }), { layout: 'auto' });
            return grid ? ui.section({ title, content: grid }).outerHTML : '';
        }

        function renderProperties(it, itt, periods, old) {
            const props = [];
            const add = (label, current, previous) => {
                if (current == null && previous == null) return;
                props.push({ label, value: current ?? '', previous: old ? previous ?? '' : undefined });
            };
            const stack = value => value === -1 ? undefined : value;
            add(t('properties.maxStack'), stack(it.maxStackCount), stack(old?.itemtable?.maxStackCount));
            add(t('properties.backpackStackLimit'), stack(it.maxBackpackStackCount), stack(old?.itemtable?.maxBackpackStackCount));
            add(t('properties.storageSpace'), itt.storageSpace, old?.itemtypetable?.storageSpace);
            for (const [key, range] of Object.entries(periods || {})) {
                const before = old?.periods?.[key];
                const value = formatCnRange(range?.open, range?.close);
                const previous = formatCnRange(before?.open, before?.close);
                if (value || previous) props.push({ label: t(key), value, wide: true, previous: old ? previous : undefined });
            }
            return renderPropertySection(t('sections.properties'), props.map(prop => ({ ...prop, raw: prop.value, field: prop.label })));
        }

        function renderUseEffects(data) {
            const useItem = data.useitemtable;
            const equipItem = data.equipitemtable;
            const old = data.__versionDiff?.baseline;
            const oldEquip = old?.equipitemtable;
            if (!useItem && !equipItem && !old?.useitemtable && !oldEquip) return '';
            let html = `<div class="ake-ui-section"><div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('sections.useEffects')}</h3></div><div class="ake-ui-card-grid" data-size="regular">`;
            if (useItem?.itemUseDesc?.text || old?.useitemtable?.itemUseDesc?.text) {
                const desc = fieldHtml(data.__versionDiff?.baseline, data, entry => parseText(replaceEffectPlaceholders(
                    entry.useitemtable?.itemUseDesc?.text || '', entry.useitemtable, entry.equipitemtable, valueTip)));
                html += `<div class="ake-ui-card" data-card-kind="item-effect" data-density="regular"><div class="ake-ui-card__title">${t('effects.afterUse')}</div><div class="ake-ui-card__body">${desc}</div>`;
                const duration = fieldHtml(old, data, entry => {
                    const use = entry.useitemtable;
                    if (!use?.itemUseDesc?.text || !(use.duration > 0)) return '';
                    return t('effects.duration', { duration: valueTip(commonT('time.seconds', { count: use.duration }), use.duration, 'duration') });
                });
                if (duration) html += `<div class="ake-ui-card__meta">${duration}</div>`;
                html += '</div>';
            }
            if (equipItem || oldEquip) {
                const descriptions = ['equipDesc', 'equipExtraDesc'].filter(key => equipItem?.[key]?.text || oldEquip?.[key]?.text);
                html += `<div class="ake-ui-card" data-card-kind="item-effect" data-density="regular"><div class="ake-ui-card__title">${t('effects.afterEquip')}</div><div class="ake-ui-card__body">`;
                descriptions.forEach(key => {
                    const diff = fieldHtml(data.__versionDiff?.baseline, data, entry => parseText(replaceEffectPlaceholders(
                        entry.equipitemtable?.[key]?.text || '', entry.useitemtable, entry.equipitemtable, valueTip)));
                    html += `<div>${diff}</div>`;
                });
                const meta = ['chargeCount', 'cooldown', 'castTime', 'recoverUpperCount', 'recoverTime'].map(key =>
                    fieldHtml(old, data, entry => {
                        const count = entry.equipitemtable?.[key];
                        if (key === 'chargeCount') return count === undefined ? '' : t('effects.useCount', { count });
                        if (!(count > 0)) return '';
                        if (key === 'recoverUpperCount') return t('effects.recoverCount', { count });
                        return t('effects.' + (key === 'recoverTime' ? 'recoveryInterval' : key),
                            { duration: commonT('time.seconds', { count }) });
                    })).filter(Boolean);
                html += '</div>';
                if (meta.length) html += `<div class="ake-ui-card__meta">${meta.join(' · ')}</div>`;
                html += '</div>';
            }
            return html + '</div></div>';
        }

        function renderCraftRecipes(data) {
            const recipes = data.craftrecipes || [];
            if (!recipes.length) return '';
            const itemTable = data.craftitemtable || {};
            const incoming = recipes.filter(recipe => recipe.outputs.some(entry => entry.id === data.itemId));
            const outgoing = recipes.filter(recipe => recipe.inputs.some(entry => entry.id === data.itemId));
            const formatDuration = durationMs => {
                if (!durationMs) return '';
                let seconds = Math.round(durationMs / 1000);
                const days = Math.floor(seconds / 86400);
                seconds %= 86400;
                const hours = Math.floor(seconds / 3600);
                seconds %= 3600;
                const minutes = Math.floor(seconds / 60);
                seconds %= 60;
                return [[days, 'days'], [hours, 'hours'], [minutes, 'minutes'], [seconds, 'seconds']]
                    .filter(([value]) => value).map(([value, unit]) => commonT(`time.${unit}`, { count: value })).join('') || commonT('time.lessThanSecond');
            };
            const group = (label, rows) => rows.length ? `<section class="industry-group">
                <header class="ake-ui-section__header"><h3 class="ake-ui-section__title">${label}</h3></header>
                <div class="ake-ui-card-grid industry-recipe-grid" data-size="wide">${rows.map(recipe =>
                    renderRecipeRow(recipe, itemTable, formatDuration, data.itemId)).join('')}</div>
            </section>` : '';
            return `<section class="ake-ui-section industry-recipes">${group(t('sections.obtainWays'), incoming)}${group(t('craft.participates'), outgoing)}</section>`;
        }

        function renderExtraTables(data) {
            let h = '';
            const showHidden = getCurrentShowHidden();

            if (showHidden && data.weaponpotentialuptable) {
                const wpns = data.weaponpotentialuptable.weaponIds || [];
                if (wpns.length) {
                    h += `<div class="ake-ui-section">
                        <div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('sections.applicableWeapons')}</h3></div>
                        <div class="ake-ui-detail-badges">${wpns.map(id => `<span class="ake-ui-badge">${id}</span>`).join('')}</div>
                    </div>`;
                }
            }

            if (showHidden && data.usableitemchesttable) {
                const ch = data.usableitemchesttable;
                const rwd = ch.rewardIdList || [];
                h += `<div class="ake-ui-section"><div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('sections.choiceBoxContents')}</h3></div>`;
                if (ch.selectedCount) h += `<div class="v2i-chest-meta">${t('choiceBox.selectableCount', { count: valueTip(ch.selectedCount, ch.selectedCount, 'selectedCount') })}</div>`;
                if (rwd.length) h += `<div class="ake-ui-detail-badges">${rwd.map(id => `<span class="ake-ui-badge">${id}</span>`).join('')}</div>`;
                h += `</div>`;
            }

            if (data.itemiconcompositetable) {
                const c = data.itemiconcompositetable;
                const props = [{ label: t('iconComposite.type'), value: c.iconTransType, raw: c.iconTransType, field: 'iconTransType' }];
                if (c.showRarity !== undefined) props.push({
                    label: t('iconComposite.showRarity'), value: commonT(c.showRarity ? 'yes' : 'no'), raw: c.showRarity, field: 'showRarity'
                });
                if (c.markIcon) props.push({ label: t('iconComposite.markIcon'), value: c.markIcon, wide: true });
                h += renderPropertySection(t('sections.iconComposite'), props);
            }

            if (showHidden && data.wikientrydatatable) {
                const w = data.wikientrydatatable;
                const props = [{ label: t('encyclopedia.entryId'), value: w.id, wide: true }];
                if (w.groupId) props.push({ label: t('encyclopedia.group'), value: w.groupId, wide: true });
                h += renderPropertySection(t('sections.encyclopediaEntry'), props);
            }

            return h;
        }

        function renderDetail(data, item) {
            const old = data.__versionDiff?.baseline.itemtable;
            const it = data.itemtable || {};
            const itt = data.itemtypetable || {};
            const name = it.name?.text || data.name || item.name;
            const rarity = it.rarity ?? item.rarity;
            const iconId = it.iconId || '';
            const iconBig = iconId ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${iconId}.png` : (item.icon || '');
            const typeName = getTypeName(it.type, itt);
            const showingType = data.itemshowingtypetable;
            const displayType = showingType?.name?.text || showingType?.type;
            const tags = window.AKEUI.element('div', 'ake-ui-detail-badges v2i-detail-badges');
            const categoryBadge = window.AKEUI.badge({
                element: 'button',
                label: typeName,
                className: 'v2i-header-filter',
                attributes: {
                    'data-item-category-filter': String(it.type ?? item.type),
                    type: 'button',
                    'aria-label': commonT('filter') + ': ' + gamePlainText(typeName)
                }
            });
            if (categoryBadge) tags.appendChild(categoryBadge);
            if (displayType != null && displayType !== typeName) {
                const displayBadge = window.AKEUI.badge({ label: displayType, title: t('sections.displayType') });
                if (displayBadge) tags.appendChild(displayBadge);
            }
            for (const entry of data.relatedEntries || []) {
                const action = t(`relatedEntries.${entry.kind}`);
                const label = entry.name ? t('relatedEntries.named', { action, name: entry.name }) : action;
                tags.appendChild(window.AKEUI.entryLink({
                    plugin: entry.plugin, id: entry.id, label, className: 'ake-ui-badge'
                }));
            }
            const headerContent = document.createDocumentFragment();
            if (tags.childElementCount) headerContent.appendChild(tags);
            if (data.businessCardTopicIds?.length) {
                const actions = window.AKEUI.element('div', 'v2i-detail-actions');
                const label = t('viewBusinessCardPreview');
                for (const topicId of data.businessCardTopicIds) {
                    actions.appendChild(window.AKEUI.entryLink({
                        plugin: 'businesscard',
                        id: topicId,
                        label,
                        className: 'ake-ui-button ake-ui-button--secondary'
                    }));
                }
                headerContent.appendChild(actions);
            }
            const desc = it.desc?.text || '';
            const decoDesc = it.decoDesc?.text || '';
            const showDeco = decoDesc && decoDesc !== desc;
            const iconTile = window.AKEUI.materialItem({
                variant: 'square',
                icon: iconBig,
                rarity
            });
            const detailHeader = window.AKEUI.detailHeader({
                icon: iconTile,
                iconClassName: 'ake-ui-detail-media ake-ui-detail-media--item',
                title: changedTitle(old?.name?.text, name),
                id: data.itemId || item.itemId,
                content: headerContent.childElementCount ? headerContent : undefined
            });

            let html = `
                <div class="ake-ui-detail" data-detail-kind="item" data-accent="rarity" data-accent-value="${rarity}">
                    ${detailHeader?.outerHTML || ''}
            `;

            const oldDeco = old?.decoDesc?.text === old?.desc?.text ? '' : old?.decoDesc?.text || '';
            if (desc || old?.desc?.text) html += `<div class="ake-ui-detail-description">${fieldHtml(old ? old.desc?.text || '' : undefined, desc, parseText)}</div>`;
            if (showDeco || oldDeco) html += `<div class="v2i-deco-desc">${fieldHtml(old ? oldDeco : undefined, showDeco ? decoDesc : '', parseText)}</div>`;
            html += renderUseEffects(data);
            html += renderProperties(it, itt, data.periods, data.__versionDiff?.baseline);
            html += renderCraftRecipes(data);
            html += renderObtainWays(data);
            html += renderExtraTables(data);
            html += '</div>';
            return html;
        }

    return renderDetail;
}
