import { spaceshipRecipeItems } from './recipe-data.js';
import { renderRecipeEquation } from './recipe-row.js';

import { snapshot, paint, itemList, rewardList } from './section-changes.js';

export default function initialize() {
    window.AKECatalog.mount(catalogSpec());
}

export function catalogSpec() {
    'use strict';
    const t = window.akeI18n.scope('modules.spaceship');
    // Explicit page scope requested for the Dijiang module; levels remain table-driven.
    const visibleRoomTypes = new Set(['0', '1', '2', '5']);
    // User-specified presentation overrides for the four retained rooms.
    const roomIcons = {
        '0': { file: 'icon_sapceship_room_icon_control_console', background: 'rgb(30, 145, 253)' },
        '1': { file: 'icon_sapceship_room_icon_manufacturing_station', background: 'rgb(255, 225, 22)' },
        '2': { file: 'icon_sapceship_room_icon_grow_cabin', background: 'rgb(153, 241, 32)' },
        '5': { file: 'icon_sapceship_room_icon_guest_room_clue', background: 'rgb(158, 138, 249)' }
    };
    const roomIconUrl = file => `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/spaceship/spaceshiproom/${file}.png`;
    const creditIcon = '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/item_spaceship_credit.png';
    const levelTables = ['SpaceshipControlCenterLvTable', 'SpaceshipManufacturingStationLvTable', 'SpaceshipGrowCabinLvTable', 'SpaceshipGuestRoomLvTable', 'SpaceshipGuestRoomClueLvTable', 'SpaceshipCommandCenterLvTable'];
    const levelFields = ['stationMaxCount', 'machineCapacity', 'manufacturingStationMaxCount', 'growCabinMaxCount',
        'commandCenterMaxCount', 'baseCreditReward', 'baseInfoReward', 'extraCreditPerRole', 'extraInfoPerRole',
        'maxCalcRoleCount', 'maxExtraCredit', 'maxExtraInfo', 'creditFriendJoinExchangeGain'];
    return {
        id: 'spaceship',
        showRaw: false,
        itemIcons: true,
        tables: ['SpaceshipRoomTypeTable', 'SpaceshipRoomLvTable', 'SpaceshipRoomLvHelperTable', ...levelTables,
            'SpaceshipCreditTable', 'SpaceshipDomainMoneyExchangeRateDataTable',
            'SpaceshipGrowCabinFormulaTable', 'SpaceshipGrowCabinSeedFormulaTable', 'SpaceshipManufactureFormulaTable',
            'SpaceshipSkillTable', 'SpaceshipCharSkillTable', 'CharacterTable', 'SpaceshipRoomAttrTypeTable',
            'SpaceshipGrowCabinFormulaShowingTypeTable', 'SpaceshipClueDataIndex2IdTable'],
        optional: ['SpaceshipCommandCenterLvTable'],
        primary: ['SpaceshipRoomTypeTable', 'SpaceshipRoomLvTable', 'SpaceshipCharSkillTable', 'SpaceshipSkillTable', ...levelTables],
        build(c) {
            const T = c.tables;
            const levels = new Map();
            for (const [key, row] of c.entries(T.SpaceshipRoomLvTable)) levels.set(key, { ...row, key });
            for (const source of levelTables) for (const [key, row] of c.entries(T[source])) {
                const id = row.id || key;
                const helper = T.SpaceshipRoomLvHelperTable[id] || {};
                const previous = levels.get(id) || {};
                levels.set(id, { ...previous, ...helper, ...row, key: id, refs: [...(previous.refs || []), { table: source, key }] });
            }
            for (const [id, row] of levels) {
                const helper = T.SpaceshipRoomLvHelperTable[id];
                if (row.roomType === undefined && helper) Object.assign(row, helper);
            }
            const roomTypes = new Set([...Object.keys(T.SpaceshipRoomTypeTable), ...[...levels.values()].map(row => String(row.roomType ?? 'unassigned'))]);
            const rows = [...roomTypes].filter(id => {
                if (visibleRoomTypes.has(id)) return true;
                c.issue('excluded-by-page-scope', 'SpaceshipRoomTypeTable', id, 'Room detail pages only include room:0, room:1, room:2 and room:5; logistics filtering includes all room types.');
                for (const level of levels.values()) if (String(level.roomType ?? 'unassigned') === id) {
                    if (T.SpaceshipRoomLvTable[level.key]) c.issue('excluded-by-page-scope', 'SpaceshipRoomLvTable', level.key, `room:${id}`);
                    for (const ref of level.refs || []) c.issue('excluded-by-page-scope', ref.table, ref.key, `room:${id}`);
                }
                return false;
            }).sort((a, b) => Number(a) - Number(b)).map(id => {
                const room = T.SpaceshipRoomTypeTable[id] || {};
                const roomLevels = [...levels.values()].filter(row => String(row.roomType ?? 'unassigned') === id).sort((a, b) => (a.level || 0) - (b.level || 0));
                if (!T.SpaceshipRoomTypeTable[id]) c.issue('unmapped-room', 'SpaceshipRoomTypeTable', id);
                const roomName = c.name(room.name, id);
                return { id: `room:${id}`, key: id, kind: 'room', name: roomName, group: '', raw: room, levels: roomLevels,
                    icon: roomIconUrl(roomIcons[id].file), iconBackground: roomIcons[id].background,
                    subtitle: c.t('levelCount', { count: roomLevels.length }),
                    search: [c.text(room.desc), c.text(room.helpDesc)].join(' '), sources: [
                        ...(T.SpaceshipRoomTypeTable[id] ? [{ table: 'SpaceshipRoomTypeTable', key: id }] : []),
                        ...roomLevels.filter(row => T.SpaceshipRoomLvTable[row.key]).map(row => ({ table: 'SpaceshipRoomLvTable', key: row.key })),
                        ...roomLevels.flatMap(row => row.refs || [])
                    ] };
            });
            rows.push({ id: 'credit', kind: 'credit', name: c.t('creditExchange'), group: '', raw: {}, icon: creditIcon });
            rows.push({ id: 'logistics', kind: 'logistics', name: window.akeI18n.t('modules.spaceship.skills.title'), group: '', raw: {},
                icon: roomIconUrl('spaceship_room_icon_friend_help'), iconBackground: 'var(--accent-color)', iconOriginalColors: true,
                sources: ['SpaceshipCharSkillTable', 'SpaceshipSkillTable'].flatMap(table => c.entries(T[table]).map(([key]) => ({ table, key }))) });
            return rows;
        },
        snapshot(entry, c) {
            const T = c.tables;
            const view = snapshot(entry.id, entry.name, entry.kind === 'credit'
                ? { credit: T.SpaceshipCreditTable, rates: T.SpaceshipDomainMoneyExchangeRateDataTable }
                : entry.kind === 'logistics' ? { skills: T.SpaceshipSkillTable, operators: T.SpaceshipCharSkillTable }
                : { room: entry.raw, levels: entry.levels });
            const { put } = view;
            put('name', entry.name);
            if (entry.kind === 'credit') {
                for (const [id, row] of c.entries(T.SpaceshipCreditTable)) {
                    const put = view.child('credit/' + id);
                    put('price/' + id, row.totalPrice, 'number', c.t('totalPrice'));
                    put('credit/' + id, row.creditRewardCnt, 'reward', c.t('creditRewards'));
                }
                for (const [id, row] of c.entries(T.SpaceshipDomainMoneyExchangeRateDataTable))
                    view.child('rate/' + id)('rate/' + id, row.exchangeRate, 'number', itemList(T, [row.id || id]));
                return view;
            }
            for (const key of ['desc', 'helpDesc', 'extraDesc1']) put(key, c.text(entry.raw[key]));
            for (const level of entry.levels || []) {
                const prefix = level.key + '/';
                const put = view.child(prefix);
                const upgrade = T.SpaceshipRoomLvTable[level.key];
                const label = c.t('levelValue', { value: level.level }) + ' · ';
                for (const key of levelFields) put(prefix + key, level[key], 'number', label + c.t('fields.' + key));
                put(prefix + 'cost', itemList(T, upgrade?.costItems), 'reward', label + c.t('cost'));
                put(prefix + 'condition', c.text(upgrade?.conditionDesc), 'text', label + c.t('cost'));
                put(prefix + 'area', c.text(level.unlockAreaText), 'relation', label + t('unlockedArea'));
                put(prefix + 'room', c.text(T.SpaceshipRoomTypeTable[level.unlockRoomType]?.name), 'relation', label + t('unlockedRoom'));
                put(prefix + 'slots', c.list(level.unlockPlantingField).length || null, 'number', label + t('unlockedPlantingSlots'));
                put(prefix + 'reward', rewardList(T, level.rewardId), 'reward', label + c.t('rewards'));
                for (const id of c.list(level.unlockRecipe)) {
                    const grow = T.SpaceshipGrowCabinFormulaTable[id], manufacture = T.SpaceshipManufactureFormulaTable[id];
                    const row = grow || manufacture || T.SpaceshipGrowCabinSeedFormulaTable[id];
                    if (!row) continue;
                    const equation = (source, kind) => {
                        const recipe = spaceshipRecipeItems(source, kind);
                        return [itemList(T, recipe.inputs), itemList(T, recipe.outputs)].filter(Boolean).join(' → ');
                    };
                    const seed = T.SpaceshipGrowCabinSeedFormulaTable[grow?.seedFormulaId];
                    view.child(prefix + 'recipe/' + id)(prefix + 'recipe/' + id, equation(row, grow ? 'grow' : manufacture ? 'manufacture' : 'seed')
                        + (seed ? ' · ' + equation(seed, 'seed') : ''), 'reward', label + c.t('recipes'));
                }
            }
            for (const [id, skill] of c.entries(T.SpaceshipSkillTable)) {
                if (entry.kind !== 'logistics' && String(skill.roomType) !== entry.key) continue;
                const put = view.child('skill/' + id);
                put('skill/' + id, c.text(skill.desc), 'effect', c.text(skill.name));
                put('skillName/' + id, c.text(skill.name), 'text', c.t('logisticsSkills'));
            }
            for (const [char, record] of c.entries(T.SpaceshipCharSkillTable)) for (const slot of record.skillList || []) {
                const skill = T.SpaceshipSkillTable[slot.skillId];
                if (entry.kind !== 'logistics' && String(skill?.roomType) !== entry.key) continue;
                view.child('skill/' + slot.skillId)('hint/' + char + '/' + slot.skillId, c.text(slot.unlockHint), 'relation', c.text(skill?.name));
            }
            put('products', itemList(T, entry.raw.previewProductItemIds), 'relation', c.t('products'));
            return view;
        },
        mountDetail(entry, c, detail) {
            detail.scrollTop = 0;
            if (entry.kind === 'logistics') return window.AKESpaceshipSkills.mount(detail.querySelector('[data-spaceship-skills]'), c, roomIcons, entry.diff);
            const levelNav = detail.querySelector('[data-room-level-nav]');
            if (!levelNav) return;
            const jumpToLevel = event => {
                const button = event.target.closest('[data-room-level-jump]');
                if (!button) return;
                const target = detail.querySelector(`[data-room-level-heading="${CSS.escape(button.dataset.roomLevelJump)}"]`);
                if (!target) return;
                target.focus({ preventScroll: true });
                target.scrollIntoView({ block: 'start' });
            };
            levelNav.addEventListener('click', jumpToLevel);
            return () => levelNav.removeEventListener('click', jumpToLevel);
        },
        render(entry, c) {
            if (entry.kind === 'logistics') return '<div data-spaceship-skills></div>';
            const mark = (key, html, format) => paint(entry.diff, key, html, format);
            const section = (title, content, { nested = false, levelIndex } = {}) => {
                const heading = nested ? 'h4' : 'h3';
                const headerClass = nested ? 'ake-ui-section__header ake-ui-section__header--nested' : 'ake-ui-section__header';
                const target = levelIndex == null ? '' : ` data-room-level-heading="${levelIndex}" tabindex="-1"`;
                return `<section class="ake-ui-section"><header class="${headerClass}"><${heading} class="ake-ui-section__title"${target}>${c.h(title)}</${heading}></header><div class="ake-ui-section__body">${content || c.state()}</div></section>`;
            };
            const T = c.tables, r = entry.raw;
            const roomLink = type => {
                const label = c.name(T.SpaceshipRoomTypeTable[type]?.name, type);
                const presentation = roomIcons[type];
                if (!presentation) return c.h(label);
                const content = window.AKEUI.materialItem({ name: label, icon: roomIconUrl(presentation.file) });
                const image = content.querySelector('img');
                const media = document.createElement('span');
                media.className = 'ake-ui-material__item-icon';
                image.replaceWith(media);
                media.appendChild(window.AKECatalog.iconTile(image, presentation.background));
                return window.AKEUI.entryLinkHtml({ plugin: 'spaceship', id: `room:${type}`, label, contentHtml: content.outerHTML });
            };
            if (entry.kind === 'credit') {
                const creditTable = (kind, headings, rows) => {
                    if (!rows.length) return c.state();
                    const shell = window.AKEUI.dataTable({
                        columns: headings.map(key => c.t(key)),
                        rows: rows.map(row => row.map(value => window.AKEUI.fragment(value)))
                    });
                    shell.querySelector('table').dataset.tableKind = kind;
                    return shell.outerHTML;
                };
                const rewards = c.entries(T.SpaceshipCreditTable).map(([id, row]) => [mark('price/' + id, c.number(row.totalPrice), c.number), mark('credit/' + id, c.item('item_spaceship_credit', row.creditRewardCnt))]);
                const rates = c.entries(T.SpaceshipDomainMoneyExchangeRateDataTable).map(([id, row]) => [c.item(row.id || id), mark('rate/' + id, c.number(row.exchangeRate), c.number)]);
                return section(c.t('creditExchange'), creditTable('spaceship-credit-rewards', ['totalPrice', 'creditRewards'], rewards))
                    + section(c.t('exchangeRate'), creditTable('spaceship-credit-rates', ['item', 'exchangeRate'], rates));
            }
            let html = ['desc', 'helpDesc', 'extraDesc1'].map(key => mark(key, c.rich(r[key]))).filter(Boolean).map(content => `<div class="ake-ui-section ake-ui-section__body">${content}</div>`).join('');
            const levelTitle = level => c.t('levelValue', { value: level.level ?? '—' });
            if (entry.levels.length > 1) {
                const buttons = entry.levels.map((level, index) => `<button type="button" class="ake-ui-button ake-ui-button--secondary" data-room-level-jump="${index}">${c.h(levelTitle(level))}</button>`);
                html += `<nav class="ake-ui-filter__options" data-room-level-nav aria-label="${c.h(t('levelNavigation'))}">${buttons.join('')}</nav>`;
            }
            const equation = (row, kind) => {
                const recipe = spaceshipRecipeItems(row, kind);
                for (const item of [...recipe.inputs, ...recipe.outputs]) {
                    if (!T.ItemTable[item.id]) c.issue('missing-reference', 'ItemTable', item.id);
                }
                return renderRecipeEquation(recipe, T.ItemTable, {
                    showConnector: recipe.inputs.length > 0,
                    entryLinks: true
                });
            };
            const formula = (id, prefix) => {
                const grow = T.SpaceshipGrowCabinFormulaTable[id];
                const manufacture = T.SpaceshipManufactureFormulaTable[id];
                const seed = T.SpaceshipGrowCabinSeedFormulaTable[id];
                const row = grow || manufacture || seed;
                if (!row) {
                    c.issue('missing-recipe', 'spaceship', id);
                    return c.state(c.t('unavailable'));
                }
                const kind = grow ? 'grow' : manufacture ? 'manufacture' : 'seed';
                let content = kind === 'seed' ? `<span class="ake-ui-badge">${c.h(c.t('seedExtraction'))}</span>` : '';
                content += equation(row, kind);
                if (grow?.seedFormulaId) {
                    const relatedSeed = T.SpaceshipGrowCabinSeedFormulaTable[grow.seedFormulaId];
                    if (!relatedSeed) c.issue('missing-reference', 'SpaceshipGrowCabinSeedFormulaTable', grow.seedFormulaId, id);
                    content += `<div class="ake-ui-section"><span class="ake-ui-badge">${c.h(c.t('seedExtraction'))}</span>${relatedSeed
                        ? equation(relatedSeed, 'seed') : c.state(c.t('unavailable'))}</div>`;
                }
                return `<article class="ake-ui-card" data-card-kind="spaceship-recipe">${mark(prefix + 'recipe/' + id, content)}</article>`;
            };
            const nested = { nested: true };
            for (const [levelIndex, level] of entry.levels.entries()) {
                const upgrade = T.SpaceshipRoomLvTable[level.key];
                const prefix = level.key + '/';
                const recipes = c.list(level.unlockRecipe);
                const recipeGrid = recipes.length ? `<div class="ake-ui-card-grid" data-room-recipes data-size="narrow">${recipes.map(id => formula(id, prefix)).join('')}</div>` : '';
                const costs = c.list(upgrade?.costItems).length
                    ? section(c.t('cost'), mark(prefix + 'cost', c.items(upgrade.costItems, { layout: 'wrap' })), nested) : '';
                const properties = window.AKEUI.metaGrid(levelFields.filter(key => level[key] != null).map(key => ({
                    label: c.t(`fields.${key}`),
                    value: window.AKEUI.fragment(typeof level[key] === 'boolean'
                        ? c.h(c.t(level[key] ? 'yes' : 'no')) : mark(prefix + key, c.number(level[key]), c.number))
                })), { layout: 'auto' });
                const overview = costs || properties ? `<div data-room-level-overview>${costs}${properties
                    ? section(c.t('property'), properties.outerHTML, nested) : ''}</div>` : '';
                const plantingSlots = c.list(level.unlockPlantingField).length;
                const unlocks = [
                    { label: t('unlockedArea'), html: mark(prefix + 'area', c.rich(level.unlockAreaText)) },
                    { label: t('unlockedRoom'), html: level.unlockRoomType == null ? '' : mark(prefix + 'room', roomLink(level.unlockRoomType)) },
                    { label: t('unlockedPlantingSlots'), html: plantingSlots ? mark(prefix + 'slots', c.number(plantingSlots)) : '' }
                ].filter(({ html }) => html).map(({ label, html }) =>
                    `<div class="ake-ui-badge"><dt>${c.h(label)}</dt><dd>${html}</dd></div>`).join('');
                const unlockSummary = unlocks ? `<section data-room-unlocks>
                    <h4>${c.h(c.t('unlocks'))}</h4><dl class="ake-ui-material__items">${unlocks}</dl>
                </section>` : '';
                const content = mark(prefix + 'condition', c.rich(upgrade?.conditionDesc))
                    + overview
                    + unlockSummary
                    + (recipeGrid ? section(c.t('recipes'), recipeGrid, nested) : '')
                    + (level.rewardId ? section(c.t('rewards'), mark(prefix + 'reward', c.reward(level.rewardId)), nested) : '');
                html += section(levelTitle(level), content, { levelIndex });
            }
            if (!entry.levels.length) html += c.state(c.t('noLevels'));
            const skills = c.entries(T.SpaceshipSkillTable).filter(([, skill]) => String(skill.roomType) === entry.key);
            if (skills.length) {
                const rows = skills.map(([id, skill]) => {
                    const operators = c.entries(T.SpaceshipCharSkillTable).flatMap(([charId, row]) => (row.skillList || [])
                        .filter(slot => slot.skillId === id).map(slot => {
                            const operator = c.link('v3_character', charId, c.name(T.CharacterTable[charId]?.name, charId));
                            return `<div data-room-skill-unlock>${operator}<div>${mark('hint/' + charId + '/' + id, c.rich(slot.unlockHint)) || '—'}</div></div>`;
                        }));
                    return [window.AKEUI.fragment(mark('skillName/' + id, c.rich(c.name(skill.name, id)))), window.AKEUI.fragment(mark('skill/' + id, c.rich(skill.desc))), operators.length
                        ? window.AKEUI.fragment(`<div data-room-skill-operators>${operators.join('')}</div>`) : '—'];
                });
                const table = window.AKEUI.dataTable({ columns: ['name', 'effect', 'characters'].map(key => c.t(key)), rows });
                table.querySelector('table').dataset.tableKind = 'spaceship-room-skills';
                html += section(c.t('logisticsSkills'), table.outerHTML);
            } else {
                html += section(c.t('logisticsSkills'), c.state());
            }
            if (r.previewProductItemIds?.length) html += section(c.t('products'), mark('products', r.previewProductItemIds.map(id => c.item(id)).join(' ')));
            return html;
        }
    };
}
