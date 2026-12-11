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
                    ${ways.length ? `<div class="ake-ui-card-grid" data-size="regular">
                        ${ways.map(w => `
                            <div class="ake-ui-card has-media" data-ake-component="card" data-card-kind="item-obtain" data-density="compact">
                                <div class="ake-ui-card__content"><header class="ake-ui-card__header"><div class="ake-ui-card__media"><img src="/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemtips/${w.iconId}.png" alt=""></div><div class="ake-ui-card__heading"><div class="ake-ui-card__body">${parseText(w.desc?.text || w.id)}</div></div></header></div>
                            </div>
                        `).join('')}
                    </div>` : ''}
                    ${enemyLinks ? `<section class="ake-ui-section">
                        <div class="ake-ui-section__header ake-ui-section__header--nested">
                            <h4 class="ake-ui-section__title">${t('sections.enemyDrops')}</h4>
                        </div>
                        <div class="ake-ui-material__items">${enemyLinks}</div>
                    </section>` : ''}
                </div>
            `;
        }

        function renderProperties(it, itt, periods) {
            const props = [];
            if (it.maxStackCount !== undefined && it.maxStackCount !== -1)
                props.push({ label: t('properties.maxStack'), value: it.maxStackCount });
            if (it.maxBackpackStackCount !== undefined && it.maxBackpackStackCount !== -1)
                props.push({ label: t('properties.backpackStackLimit'), value: it.maxBackpackStackCount });
            if (itt.storageSpace !== undefined)
                props.push({ label: t('properties.storageSpace'), value: itt.storageSpace });
            for (const [key, range] of Object.entries(periods || {})) {
                if (range?.open || range?.close) props.push({ label: t(key), value: formatCnRange(range.open, range.close) });
            }
            if (!props.length) return '';

            const grid = window.AKEUI.metaGrid(props.map(({ label, value }) => ({
                label,
                value: window.AKEUI.fragment(String(valueTip(value, value, label)))
            })), { layout: 'auto' });
            return `
                <section class="ake-ui-section">
                    <header class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('sections.properties')}</h3></header>
                    ${grid.outerHTML}
                </section>
            `;
        }

        function replaceEffectPlaceholders(desc, useItem, equipItem) {
            const values = {};
            const scopedValues = {};
            (useItem?.useActions || []).forEach(action => {
                [action.buffBBData, action.skillBBData].forEach(data => {
                    (data?.blackboard || []).forEach(row => {
                        const key = String(row.key).toLowerCase();
                        const value = row.valueStr || row.value;
                        values[key] = value;
                        const scopeId = data.buffId || data.skillId;
                        if (scopeId) scopedValues[`${String(scopeId).toLowerCase()}\\${key}`] = value;
                    });
                });
            });
            (equipItem?.condParams || []).forEach((value, index) => {
                const numeric = Number(value);
                if (Number.isFinite(numeric)) values[`param${index + 1}`] = numeric;
            });
            if (equipItem?.chargeCount !== undefined) values.count = equipItem.chargeCount;
            return String(desc || '').replace(/\{([^}]+)\}/g, (match, expression) => {
                const parts = expression.split(':');
                let source = parts[0].replace(/\s+/g, '');
                const format = parts[1] || '';
                let missingScopedValue = false;
                source = source.replace(/([a-zA-Z_][a-zA-Z0-9_]*)\\([a-zA-Z_][a-zA-Z0-9_]*)/g, (scopedMatch, scopeId, key) => {
                    const scopedKey = `${scopeId.toLowerCase()}\\${key.toLowerCase()}`;
                    if (!(scopedKey in scopedValues)) {
                        missingScopedValue = true;
                        return scopedMatch;
                    }
                    return `(${Number(scopedValues[scopedKey])})`;
                });
                if (missingScopedValue) return match;
                const names = source.match(/[a-zA-Z_][a-zA-Z0-9_]*/g) || [];
                if (names.some(name => !(name.toLowerCase() in values))) return match;
                let resolved = source;
                names.forEach(name => { resolved = resolved.replace(new RegExp(`\\b${name}\\b`, 'g'), `(${Number(values[name.toLowerCase()])})`); });
                let result;
                try {
                    result = Function(`"use strict"; return (${resolved});`)();
                } catch {
                    return match;
                }
                if (!Number.isFinite(result)) return match;
                let formatted;
                if (format.includes('%')) {
                    const precision = format.includes('.') ? format.split('.')[1].replace('%', '').length : 0;
                    formatted = `${(result * 100).toFixed(precision)}%`;
                } else {
                    const precision = format.includes('.') ? format.split('.')[1].length : 0;
                    formatted = precision ? result.toFixed(precision) : String(result);
                }
                const originalExpr = parts[0].replace(/\s+/g, '');
                const changed = resolved !== originalExpr && /[+\-*/()]/.test(originalExpr);
                return valueTip(formatted, {
                    rawValue: changed ? originalExpr : result,
                    value: result,
                    changed,
                    expression: originalExpr,
                    formula: changed ? `${resolved} = ${result}` : undefined
                });
            });
        }

        function renderUseEffects(data) {
            const useItem = data.useitemtable;
            const equipItem = data.equipitemtable;
            if (!useItem && !equipItem) return '';
            let html = `<div class="ake-ui-section"><div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('sections.useEffects')}</h3></div><div class="ake-ui-card-grid" data-size="regular">`;
            if (useItem?.itemUseDesc?.text) {
                const desc = replaceEffectPlaceholders(useItem.itemUseDesc.text, useItem, equipItem);
                html += `<div class="ake-ui-card" data-card-kind="item-effect" data-density="regular"><div class="ake-ui-card__title">${t('effects.afterUse')}</div><div class="ake-ui-card__body">${parseText(desc)}</div>`;
                if (useItem.duration > 0) html += `<div class="ake-ui-card__meta">${t('effects.duration', { duration: valueTip(commonT('time.seconds', { count: useItem.duration }), useItem.duration, 'duration') })}</div>`;
                html += '</div>';
            }
            if (equipItem) {
                const descriptions = [equipItem.equipDesc?.text, equipItem.equipExtraDesc?.text].filter(Boolean);
                html += `<div class="ake-ui-card" data-card-kind="item-effect" data-density="regular"><div class="ake-ui-card__title">${t('effects.afterEquip')}</div><div class="ake-ui-card__body">`;
                descriptions.forEach(desc => {
                    html += `<div>${parseText(replaceEffectPlaceholders(desc, useItem, equipItem))}</div>`;
                });
                const meta = [];
                if (equipItem.chargeCount !== undefined) meta.push(t('effects.useCount', { count: equipItem.chargeCount }));
                if (equipItem.cooldown > 0) meta.push(t('effects.cooldown', { duration: commonT('time.seconds', { count: equipItem.cooldown }) }));
                if (equipItem.castTime > 0) meta.push(t('effects.castTime', { duration: commonT('time.seconds', { count: equipItem.castTime }) }));
                if (equipItem.recoverUpperCount > 0) meta.push(t('effects.recoverCount', { count: equipItem.recoverUpperCount }));
                if (equipItem.recoverTime > 0) meta.push(t('effects.recoveryInterval', { duration: commonT('time.seconds', { count: equipItem.recoverTime }) }));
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
                h += `<div class="ake-ui-section"><div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('sections.iconComposite')}</h3></div><div class="v2i-props-grid">`;
                h += `<div class="v2i-prop-item"><span class="v2i-prop-label">${t('iconComposite.type')}</span><span class="v2i-prop-value">${valueTip(c.iconTransType, c.iconTransType, 'iconTransType')}</span></div>`;
                if (c.showRarity !== undefined) h += `<div class="v2i-prop-item"><span class="v2i-prop-label">${t('iconComposite.showRarity')}</span><span class="v2i-prop-value">${valueTip(c.showRarity ? commonT('yes') : commonT('no'), c.showRarity, 'showRarity')}</span></div>`;
                if (c.markIcon) h += `<div class="v2i-prop-item"><span class="v2i-prop-label">${t('iconComposite.markIcon')}</span><span class="v2i-prop-value">${c.markIcon}</span></div>`;
                h += `</div></div>`;
            }

            if (showHidden && data.wikientrydatatable) {
                const w = data.wikientrydatatable;
                h += `<div class="ake-ui-section"><div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('sections.encyclopediaEntry')}</h3></div><div class="v2i-props-grid">`;
                h += `<div class="v2i-prop-item"><span class="v2i-prop-label">${t('encyclopedia.entryId')}</span><span class="v2i-prop-value">${w.id}</span></div>`;
                if (w.groupId) h += `<div class="v2i-prop-item"><span class="v2i-prop-label">${t('encyclopedia.group')}</span><span class="v2i-prop-value">${w.groupId}</span></div>`;
                h += `</div></div>`;
            }

            return h;
        }

        function renderDetail(data, item) {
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
                title: name,
                id: data.itemId || item.itemId,
                content: tags.childElementCount ? tags : undefined
            });

            let html = `
                <div class="ake-ui-detail" data-detail-kind="item" data-accent="rarity" data-accent-value="${rarity}">
                    ${detailHeader?.outerHTML || ''}
            `;

            if (desc) html += `<div class="ake-ui-detail-description">${parseText(desc)}</div>`;
            if (showDeco) html += `<div class="v2i-deco-desc">${parseText(decoDesc)}</div>`;
            html += renderUseEffects(data);
            html += renderProperties(it, itt, data.periods);
            html += renderCraftRecipes(data);
            html += renderObtainWays(data);
            html += renderExtraTables(data);
            const cardTopics = data.businessCardTopicIds || [];
            if (cardTopics.length) {
                const label = t('viewBusinessCardPreview');
                const links = cardTopics.map(topicId => window.AKEUI.entryLinkHtml({
                    plugin: 'businesscard',
                    id: topicId,
                    label,
                    className: 'ake-ui-button'
                }));
                html += '<div>' + links.join(' ') + '</div>';
            }
            html += '</div>';
            return html;
        }

    return renderDetail;
}
