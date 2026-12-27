import { gameTextHtml } from './game-text.js';
import { RECIPE_TABLES, normalizeRecipes, entries, list, number, formatNumber } from './recipe-data.js';
import { itemRarityColor } from './item-rarity.js';

export default function createController(context) {
    'use strict';

    const DEFAULT_ITEM_ID = 'item_proc_battery_5';
    const MAX_DEPTH = 10;
    const TABLE_NAMES = [
        ...RECIPE_TABLES,
        'WikiDefaultCraftTable', 'WikiEntryDataReverseTable', 'WikiCraftJumpTable', 'DungeonSeriesTable', 'FactoryBuildingItemReverseTable'
    ];

    return mount(context);

    async function mount(context) {
        const root = context.root;
        const ui = window.AKEUI;
        const itemPlugin = context.onSwitchItem ? 'v3_item' : 'recipe_flow_viewer';
        const itemLink = id => window.__akeRouter.selectionAttributes(itemPlugin, id);
        const t = (key, params, fallback) => window.akeI18n?.t(
            'modules.misc.recipeFlowViewer.' + key, params, fallback
        ) || fallback || key;
        const actionText = (chinese, english) => ['CH', 'TC'].includes(window.akeI18n?.getLanguage?.())
            ? chinese : english;
        const escape = context.escapeHtml;
        const text = (value, fallback) => String(context.text(value, fallback) || fallback || '');
        const showHidden = () => window.akeData?.getConfig?.().showHidden === true;
        const search = root.querySelector('#recipeFlowViewerSearch');
        const resultsRoot = root.querySelector('#recipeFlowViewerResults');
        const optionsRoot = root.querySelector('#recipeFlowViewerOptions');
        const resultCount = root.querySelector('#recipeFlowViewerResultCount');
        const selectedRoot = root.querySelector('#recipeFlowViewerSelected');
        const upstreamRoot = root.querySelector('#recipeFlowViewerUpstream');
        const panel = selectedRoot.closest('.recipe-flow-panel');
        const zoomInfo = root.querySelector('#recipeFlowViewerZoom');
        const statusRoot = root.querySelector('#recipeFlowViewerStatus');
        const fullscreenButton = root.querySelector('#recipeFlowViewerFullscreen');
        const exportButton = root.querySelector('#recipeFlowViewerExport');
        const interactionButton = root.querySelector('[data-flow-interaction]');
        const compactViewport = window.matchMedia('(max-width: 800px)');
        const isCompactPanel = () => compactViewport.matches && document.fullscreenElement !== panel;
        const isReading = () => isCompactPanel() && !panel.hasAttribute('data-flow-interactive');
        fullscreenButton.append(ui.icon('fullscreen'));
        exportButton.append(ui.icon('download'));

        let itemTable = {};
        let allItems = [];
        let byOutput = new Map();
        let byInput = new Map();
        let defaultCraftTable = {};
        let wikiEntries, jumpTable, dungeonSeries, buildingItems;
        let inspected = null;
        let visibleRecipes = new Map();
        const preferencePrefix = 'ake.recipeFlow.default.';
        const sessionPreferences = new Map();
        let zoomTimer;
        let selectedId = DEFAULT_ITEM_ID;
        let expandedCraftKeys = new Set();
        let expandedRepeatedKeys = new Set();
        let graphZoom = isCompactPanel() ? .48 : .64;
        const GRAPH_ZOOM = { min: .5, max: 1, wheelStep: .1, hideDelay: 2 };
        const GRAPH_LAYOUT = {
            itemButtonWidth: 120,
            itemButtonHeight: 120,
            itemColumnWidth: 188,
            recipeWidth: 210,
            recipeHeight: 72,
            columnGap: 196,
            rowStep: 270,
            moreGap: 130,
            padding: 100,
            maxDepth: MAX_DEPTH
        };

        async function loadPanelLayout() {
            const path = '/public/Prefab/assets/beyond/dynamicassets/gameplay/ui/prefabs/wiki/wikicraftingtreepanel.prefab.json';
            const response = await window.akeFetch(path, { signal: context.signal, akeRevalidate: true });
            if (!response.ok) throw new Error('WikiCraftingTreePanel HTTP ' + response.status);
            const doc = await response.json();
            for (const { type, data } of Object.values(doc.objects)) {
                if (type === 'RectTransform' && data) {
                    const name = doc.objects[data.m_GameObject.m_PathID]?.data?.m_Name;
                    if (name === 'WikiCraftingTreeItemWidget') {
                        GRAPH_LAYOUT.itemColumnWidth = data.m_SizeDelta.x;
                    } else if (name === 'WikiCraftingTreeBuildingWidget') {
                        GRAPH_LAYOUT.recipeWidth = data.m_SizeDelta.x;
                    }
                }
                const settings = data?.itemList;
                if (!Array.isArray(settings) || !settings.some(entry => entry?.name === 'ZOOM_MIN')) continue;
                const values = Object.fromEntries(settings.map(entry => [entry.name, entry.floatValue]));
                GRAPH_ZOOM.min = values.ZOOM_MIN;
                GRAPH_ZOOM.max = values.ZOOM_MAX;
                GRAPH_ZOOM.hideDelay = values.ZOOM_RATIO_TIP_HIDE_DELAY;
                GRAPH_LAYOUT.rowStep = values.ITEM_CELL_HEIGHT_CT;
                GRAPH_LAYOUT.moreGap = values.MORE_CRAFT_CELL_GAP_HEIGHT;
                if (Number.isFinite(values.ALPHA_ANIM_TIME) && values.ALPHA_ANIM_TIME >= 0) {
                    panel.style.setProperty('--recipe-fade-duration', values.ALPHA_ANIM_TIME + 's');
                }
                if (Number.isFinite(values.EXPAND_ANIM_TIME) && values.EXPAND_ANIM_TIME >= 0) {
                    panel.style.setProperty('--recipe-expand-duration', values.EXPAND_ANIM_TIME + 's');
                }
            }
            panel.style.setProperty('--recipe-item-width', GRAPH_LAYOUT.itemButtonWidth + 'px');
            panel.style.setProperty('--recipe-item-height', GRAPH_LAYOUT.itemButtonHeight + 'px');
            const images = {
                main: 'icon_wiki_ct_skip',
                toggle: 'bg_wiki_crafting_tree_superfluity',
                expand: 'icon_wiki_crafting_tree_superfluity_open', collapse: 'icon_wiki_crafting_tree_superfluity_close',
                choice: 'bg_wiki_select_recipe', wiki: '../common/icon_tips_wiki', tutorial: '../factory/factechtree/deco_factechtree_icon'
            };
            for (const [key, name] of Object.entries(images)) {
                const path = new URL('/public/images/assets/beyond/arts/ui/sprites/wiki/' + name + '.png', location.origin).pathname;
                panel.style.setProperty('--recipe-' + key, 'url("' + window.akeDataSource.resolveUrl(path) + '")');
            }
        }

        function itemInfo(id) {
            const row = itemTable[id] || {};
            return {
                name: text(row.name, showHidden() ? id : t('unknownItem', null, 'Unknown item')),
                iconId: row.iconId || '',
                row
            };
        }

        function tableText(value, fallback) {
            return text(value, fallback || '');
        }

        function formatDuration(milliseconds) {
            const ms = number(milliseconds, 0);
            if (ms <= 0) return t('instant', null, 'Instant');
            let seconds = Math.max(0, Math.round(ms / 1000));
            const days = Math.floor(seconds / 86400);
            seconds %= 86400;
            const hours = Math.floor(seconds / 3600);
            seconds %= 3600;
            const minutes = Math.floor(seconds / 60);
            seconds %= 60;
            const parts = [];
            if (days) parts.push(t('durationDays', { count: days }, days + 'd'));
            if (hours) parts.push(t('durationHours', { count: hours }, hours + 'h'));
            if (minutes) parts.push(t('durationMinutes', { count: minutes }, minutes + 'm'));
            if (seconds) parts.push(t('durationSeconds', { count: seconds }, seconds + 's'));
            return parts.join(' ') || t('lessThanSecond', null, '<1s');
        }

        function itemIconSrc(iconId) {
            return iconId ? '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/' + iconId + '.png' : '';
        }

        function materialMarkup(entry) {
            const info = itemInfo(entry.id);
            const title = showHidden() ? info.name + ' [' + entry.id + ']' : info.name;
            return window.AKEUI.materialItem({
                variant: 'compact',
                rarity: itemTable[entry.id]?.rarity,
                element: 'a',
                className: 'ake-ui-button ake-ui-button--secondary recipe-flow-material',
                icon: itemIconSrc(info.iconId),
                name: info.name,
                count: formatNumber(entry.count),
                description: title,
                attributes: { ...itemLink(entry.id), 'data-recipe-flow-item': entry.id }
            })?.outerHTML || '';
        }

        function materialList(entriesToRender, emptyKey) {
            if (!entriesToRender.length) {
                return '<span class="ake-ui-muted">' + escape(t(emptyKey, null, 'None')) + '</span>';
            }
            return '<span class="ake-ui-material__items">' +
                entriesToRender.map(materialMarkup).join('') + '</span>';
        }

        function isDirectSource(id) {
            const row = itemTable[id] || {};
            return Array.isArray(row.obtainWayIds) && row.obtainWayIds.length > 0;
        }

        function indexRecipes(tableData, environmentTextTable) {
            const [defaults, entriesByItem, jumps, series, buildingItemRows] = tableData.slice(RECIPE_TABLES.length);
            itemTable = tableData[0] || {};
            wikiEntries = entriesByItem || {};
            jumpTable = jumps || {};
            dungeonSeries = series || {};
            buildingItems = buildingItemRows || {};
            const recipes = normalizeRecipes(tableData, environmentTextTable);
            defaultCraftTable = defaults || {};
            byOutput = new Map();
            byInput = new Map();
            recipes.forEach(recipe => {
                recipe.outputs.forEach(entry => {
                    if (!byOutput.has(entry.id)) byOutput.set(entry.id, []);
                    byOutput.get(entry.id).push(recipe);
                });
                recipe.inputs.forEach(entry => {
                    if (!byInput.has(entry.id)) byInput.set(entry.id, []);
                    if (!byInput.get(entry.id).includes(recipe)) byInput.get(entry.id).push(recipe);
                });
            });
        }

        function closePicker() {
            if (!resultsRoot) return;
            resultsRoot.hidden = true;
            search.setAttribute('aria-expanded', 'false');
            search.removeAttribute('aria-activedescendant');
            optionsRoot.replaceChildren();
        }

        function itemButton(item, index) {
            const button = ui.element('a', 'ake-ui-tree__item');
            button.href = window.__akeRouter.entryUrl(itemPlugin, item.id);
            button.dataset.akeLocalSelect = 'true';
            button.tabIndex = -1;
            button.id = 'recipeFlowViewerOption' + index;
            button.dataset.recipeFlowItem = item.id;
            button.dataset.akeShortcutId = item.id;
            button.title = showHidden() ? item.name + ' [' + item.id + ']' : item.name;
            button.setAttribute('role', 'option');
            button.setAttribute('aria-selected', 'false');
            button.append(ui.element('span', 'ake-ui-tree__item-title', item.name));
            if (showHidden()) button.append(ui.element('span', 'ake-ui-tree__item-subtitle', item.id));
            return button;
        }

        function renderPickerResults() {
            const query = search.value.trim().toLocaleLowerCase();
            if (!query) {
                closePicker();
                return;
            }
            const matches = allItems.filter(item =>
                window.AKEModuleSearch.matches(item.name, query) || window.AKEModuleSearch.matches(item.id, query)
            ).slice(0, 80);
            resultsRoot.hidden = false;
            search.setAttribute('aria-expanded', 'true');
            search.removeAttribute('aria-activedescendant');
            resultCount.textContent = formatNumber(matches.length);
            optionsRoot.replaceChildren(...matches.map(itemButton));
            const empty = resultsRoot.querySelector('.ake-ui-state');
            empty?.remove();
            if (!matches.length) resultsRoot.append(ui.stateView({ density: 'compact', message: t('noMatches', null, 'No matching items') }));
        }

        function movePickerOption(direction) {
            if (resultsRoot.hidden) renderPickerResults();
            const options = [...optionsRoot.children];
            if (!options.length) return;
            const currentIndex = options.findIndex(option => option.id === search.getAttribute('aria-activedescendant'));
            const nextIndex = currentIndex < 0 ? (direction > 0 ? 0 : options.length - 1)
                : Math.min(options.length - 1, Math.max(0, currentIndex + direction));
            options[currentIndex]?.setAttribute('aria-selected', 'false');
            const option = options[nextIndex];
            option.setAttribute('aria-selected', 'true');
            search.setAttribute('aria-activedescendant', option.id);
            option.scrollIntoView({ block: 'nearest' });
        }

        function setStatus(message) {
            statusRoot.replaceChildren(...(message ? [ui.badge({ label: message, tone: 'muted' })] : []));
        }

        function emptyState(message) {
            return ui.stateView({ density: 'compact', message }).outerHTML;
        }

        function closeInspector() {
            inspected = null;
            selectedRoot.hidden = true;
            selectedRoot.replaceChildren();
            panel.querySelector('.recipe-flow-chain-switch')?.remove();
            upstreamRoot.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
        }

        function showInspector(button, selection) {
            closeInspector();
            inspected = selection;
            button.setAttribute('aria-pressed', 'true');
            const { itemId, recipe } = selection;
            const info = itemId && itemInfo(itemId);
            if (itemId && button.closest('.recipe-flow-graph-node')) {
                const change = document.createElement('button');
                change.type = 'button';
                change.className = 'recipe-flow-chain-switch';
                change.dataset.flowSwitch = '';
                change.disabled = !wikiEntries[itemId] || itemId === selectedId;
                change.textContent = itemId === selectedId ? actionText('链路主体', 'Main item') :
                    actionText('切换制造链路', 'Switch production chain');
                button.after(change);
            }
            const title = info?.name || recipeFacilityLabel(recipe);
            const desc = info ? escape(text(info.row.desc)) : recipe?.isSummary ?
                escape(recipe.summaryText) : recipeFormula(recipe);
            const actions = [];
            const jump = jumpTable[itemId];
            if (showHidden() && jump?.blackboxId) {
                const series = entries(dungeonSeries).find(([, row]) => list(row.includeDungeonIds).includes(jump.blackboxId));
                if (series) actions.push('<a class="ake-ui-button ake-ui-button--secondary flow-tutorial" href="/?plugin=v3_dungeon&amp;id=' +
                    encodeURIComponent(series[0]) + '">' + escape(actionText('相关教学', 'Related tutorial')) + '</a>');
            }
            if (info) actions.push('<a class="ake-ui-button ake-ui-button--secondary flow-wiki" href="/?plugin=v3_item&amp;id=' + encodeURIComponent(itemId) +
                '">' + escape(actionText('查看百科', 'View encyclopedia')) + '</a>');
            const iconSrc = itemIconSrc(info?.iconId);
            const icon = info
                ? (iconSrc ? '<img src="' + escape(iconSrc) + '" alt="" loading="lazy" decoding="async">' : '')
                : facilityIcon(recipe);
            selectedRoot.style.setProperty('--flow-rarity', itemRarityColor(itemTable[itemId]?.rarity) ?? '#999');
            selectedRoot.innerHTML = icon +
                '<div class="flow-description"><h3>' + escape(title) + '</h3><div class="flow-description-text">' + desc +
                '</div></div>' + (actions.length ? '<nav class="flow-inspector-actions">' + actions.join('') + '</nav>' : '');
            selectedRoot.hidden = false;
        }

        function recipeFormula(recipe) {
            return '<div class="flow-recipe-formula">' +
                '<div><div class="ake-ui-card__subtitle">' +
                escape(t('inputs', null, 'Inputs')) + '</div>' + materialList(recipe.inputs, 'noMaterials') +
                '</div>' + ui.icon('arrow-right').outerHTML +
                '<div><div class="ake-ui-card__subtitle">' +
                escape(t('outputs', null, 'Outputs')) + '</div>' + materialList(recipe.outputs, 'noOutputs') +
                '</div></div>';
        }

        function facilityIcon(recipe) {
            if (!recipe?.facilityIconId) return '';
            return '<img class="recipe-flow-machine__icon-image" src="/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/factory/buildingpanelicon/' +
                escape(recipe.facilityIconId) + '.png" alt="" loading="lazy" decoding="async">';
        }

        function recipeFacilityLabel(recipe) {
            return recipe?.facilityName || recipe?.destination || recipe?.kind ||
                t('unnamedRecipe', null, 'Unnamed recipe');
        }

        function recipeSort(a, b) {
            return a.kindOrder - b.kindOrder || a.sortId1 - b.sortId1 ||
                a.sortId2 - b.sortId2 || a.recipeId.localeCompare(b.recipeId, 'en');
        }

        function producerList(itemId) {
            const producers = (byOutput.get(itemId) || []).slice().sort(recipeSort);
            let preference = sessionPreferences.get(itemId);
            if (!sessionPreferences.has(itemId)) {
                try { preference = localStorage.getItem(preferencePrefix + itemId); } catch { preference = null; }
                sessionPreferences.set(itemId, preference);
            }
            const preferredId = producers.some(recipe => recipe.recipeId === preference)
                ? preference : String(defaultCraftTable[itemId] || '');
            let preferredIndex = preferredId ? producers.findIndex(recipe => recipe.recipeId === preferredId) : -1;
            if (preferredIndex < 0) {
                preferredIndex = producers.findIndex(recipe => recipe.kindOrder !== 30);
            }
            if (preferredIndex > 0) {
                const preferred = producers.splice(preferredIndex, 1)[0];
                producers.unshift(preferred);
            }
            return producers;
        }

        function consumerSort(a, b) {
            return a.inputOrder - b.inputOrder || a.sortId1 - b.sortId1 ||
                a.sortId2 - b.sortId2 || a.recipeId.localeCompare(b.recipeId, 'en');
        }

        function consumerList(itemId) {
            return (byInput.get(itemId) || []).slice().sort(consumerSort);
        }

        function downstreamList(itemId) {
            const consumers = consumerList(itemId);
            const equipmentRecipes = consumers.filter(recipe => recipe.isEquipment);
            const visible = consumers.filter(recipe => !recipe.isEquipment);
            if (equipmentRecipes.length) {
                visible.push({
                    recipeId: 'summary:equipment:' + itemId,
                    kind: t('kinds.equipment', null, actionText('装备制造', 'Equipment manufacturing')),
                    name: t('kinds.equipment', null, actionText('装备制造', 'Equipment manufacturing')),
                    inputs: [],
                    outputs: [],
                    meta: '',
                    summaryText: actionText(
                        '已合并 ' + equipmentRecipes.length + ' 个装备配方',
                        equipmentRecipes.length + ' equipment recipes combined'
                    ),
                    isEquipment: true,
                    isSummary: true,
                    kindOrder: 40,
                    inputOrder: 70,
                    sortId1: 999999,
                    sortId2: 999999,
                    durationMs: 0,
                    destination: '',
                    facilityId: '',
                    facilityName: '',
                    facilityIconId: ''
                });
            }
            return visible.sort(consumerSort);
        }

        function graphItemMarkup(itemId, options) {
            const info = itemInfo(itemId);
            const title = showHidden() ? info.name + ' [' + itemId + ']' : info.name;
            const icon = itemIconSrc(info.iconId);
            const stateClasses = [
                options.isTarget ? 'is-target' : '',
                options.isRepeated ? 'is-repeated' : ''
            ].filter(Boolean).join(' ');
            const subtitle = options.reason || (isDirectSource(itemId)
                ? t('directSource', null, 'Directly obtainable') : '');
            const tile = window.AKEUI.materialItem({
                variant: 'square',
                element: 'a',
                className: 'recipe-flow-node',
                icon,
                iconPlaceholder: icon ? null : window.AKEUI.element('span', 'recipe-flow-node__icon-placeholder'),
                description: [title, subtitle].filter(Boolean).join(' · '),
                rarity: itemTable[itemId]?.rarity,
                attributes: {
                    ...itemLink(itemId),
                    draggable: 'false',
                    'aria-pressed': 'false',
                    'aria-label': title,
                    'data-recipe-flow-item': itemId
                }
            });
            if (options.isTarget) {
                const marker = window.AKEUI.element('span', 'recipe-flow-main-marker');
                marker.setAttribute('aria-hidden', 'true');
                tile.prepend(marker);
            }
            let html = '<div class="recipe-flow-graph-node recipe-flow-graph-node--item ' + stateClasses + '">' + tile.outerHTML;
            if (options.showRepeatToggle) {
                const label = options.repeatExpanded
                    ? t('collapse', null, actionText('收起', 'Collapse'))
                    : t('expand', null, actionText('展开', 'Expand'));
                html += '<button class="recipe-flow-toggle recipe-flow-toggle--repeat" type="button" ' +
                    'data-recipe-flow-repeat-toggle="' + escape(options.craftKey) + '" aria-expanded="' +
                    (options.repeatExpanded ? 'true' : 'false') + '" aria-label="' + escape(label) +
                    '" title="' + escape(label) + '"></button>';
            }
            return html + '</div>';
        }

        function recipeEnvironmentMarkup(environment) {
            if (!environment?.name) return '';
            const color = /^#[0-9a-f]{6}$/i.test(environment.color) ? environment.color : '#ffffff';
            return ' · <span style="color:' + escape(color) + '">' + escape(environment.name) + '</span>';
        }

        function graphRecipeMarkup(recipe, isAlternative, key, showDefault) {
            const stateClass = isAlternative ? ' is-alternative' : '';
            const detail = recipe.summaryText || formatDuration(recipe.durationMs);
            return '<div class="recipe-flow-graph-node recipe-flow-graph-node--recipe' + stateClass + '">' +
                '<button type="button" aria-pressed="false" data-flow-recipe="' + escape(key) + '" class="recipe-flow-machine"  title="' + escape(recipeFacilityLabel(recipe)) + '">' +
                '<span class="recipe-flow-machine__icon">' +
                (facilityIcon(recipe) || '<span class="recipe-flow-machine__icon-placeholder" aria-hidden="true"></span>') +
                '</span><span class="recipe-flow-machine__copy"><strong>' +
                escape(recipeFacilityLabel(recipe)) + '</strong><small>' + escape(detail) +
                recipeEnvironmentMarkup(recipe.environment) +
                '</small></span></button>' + (showDefault ?
                    '<button type="button" class="recipe-flow-set-default" data-flow-default-key="' + escape(key) +
                    '"' + (isAlternative ? '' : ' disabled') + '>' + escape(isAlternative ?
                        actionText('设为默认配方', 'Set as default recipe') : actionText('默认配方', 'Default recipe')) +
                    '</button>' : '') + '</div>';
        }

        function graphPath(from, to) {
            const direction = to.left < from.left ? 'left' : 'right';
            const startX = direction === 'left' ? from.anchorLeft : from.anchorRight;
            const endX = direction === 'left' ? to.anchorRight : to.anchorLeft;
            const middleX = (startX + endX) / 2;
            if (Math.abs(from.anchorY - to.anchorY) < 1) {
                return 'M ' + startX + ' ' + from.anchorY + ' H ' + endX;
            }
            const dx = Math.sign(endX - startX);
            const dy = Math.sign(to.anchorY - from.anchorY);
            const r = Math.min(24, Math.abs(endX - startX) / 4, Math.abs(to.anchorY - from.anchorY) / 2);
            return `M ${startX} ${from.anchorY} H ${middleX - dx*r} Q ${middleX} ${from.anchorY} ${middleX} ${from.anchorY + dy*r} V ${to.anchorY - dy*r} Q ${middleX} ${to.anchorY} ${middleX + dx*r} ${to.anchorY} H ${endX}`;
        }

        function renderProductionGraph(previousKeys) {
            const graph = { nodes: [], lines: [], seenItemIds: new Set() };
            visibleRecipes = new Map();

            function addNode(node) {
                graph.nodes.push(node);
                return node;
            }

            function addItemNode(itemId, left, centerRow, options) {
                const toggleCount = options.showRepeatToggle ? 1 : 0;
                const height = GRAPH_LAYOUT.itemButtonHeight + (toggleCount ? 7 : 0) + toggleCount * 30;
                const centerY = centerRow * GRAPH_LAYOUT.rowStep;
                const buttonLeft = left + (GRAPH_LAYOUT.itemColumnWidth - GRAPH_LAYOUT.itemButtonWidth) / 2;
                return addNode({
                    key: 'item:' + options.craftKey,
                    left,
                    top: centerY - GRAPH_LAYOUT.itemButtonHeight / 2,
                    width: GRAPH_LAYOUT.itemColumnWidth,
                    height,
                    anchorLeft: buttonLeft,
                    anchorRight: buttonLeft + GRAPH_LAYOUT.itemButtonWidth,
                    anchorY: centerY,
                    html: graphItemMarkup(itemId, options)
                });
            }

            function addRecipeNode(recipe, left, centerRow, options) {
                visibleRecipes.set(options.key, { recipe, owner: options.owner, itemId: buildingItems[recipe.facilityId]?.itemId });
                const centerY = centerRow * GRAPH_LAYOUT.rowStep;
                return addNode({
                    key: options.key,
                    left,
                    top: centerY - GRAPH_LAYOUT.recipeHeight / 2,
                    width: GRAPH_LAYOUT.recipeWidth,
                    height: GRAPH_LAYOUT.recipeHeight,
                    anchorLeft: left,
                    anchorRight: left + GRAPH_LAYOUT.recipeWidth,
                    anchorY: centerY,
                    html: graphRecipeMarkup(recipe, options.isAlternative, options.key, options.showDefault)
                });
            }

            function addLine(from, to, lineType) {
                if (from && to) graph.lines.push({ from, to, lineType });
            }

            function layoutUpstreamItem(itemId, left, startRow, path, craftKey, depth) {
                const producers = producerList(itemId);
                const cycle = path.includes(itemId);
                const depthLimited = depth > GRAPH_LAYOUT.maxDepth;
                const repeated = graph.seenItemIds.has(itemId);
                graph.seenItemIds.add(itemId);
                const repeatExpanded = expandedRepeatedKeys.has(craftKey);
                const canExpand = producers.length > 0 && !cycle && !depthLimited && (!repeated || repeatExpanded);
                if (!canExpand) {
                    const reason = cycle ? t('cycle', null, 'Cycle detected') :
                        depthLimited ? t('depthLimit', null, 'Depth limit reached') :
                        repeated ? t('repeatNode', null, 'Repeated item') : '';
                    const node = addItemNode(itemId, left, startRow + .5, {
                        craftKey,
                        isTarget: craftKey === 'original',
                        isRepeated: repeated,
                        reason,
                        showRepeatToggle: repeated && producers.length > 0 && !cycle && !depthLimited,
                        repeatExpanded
                    });
                    return { bottom: startRow + 1, row: startRow + .5, node };
                }

                const selectedProducers = expandedCraftKeys.has(craftKey) ? producers : producers.slice(0, 1);
                const recipeLeft = left - GRAPH_LAYOUT.recipeWidth - GRAPH_LAYOUT.columnGap;
                const childLeft = recipeLeft - GRAPH_LAYOUT.itemColumnWidth - GRAPH_LAYOUT.columnGap;
                const branches = [];
                let cursor = startRow;
                selectedProducers.forEach((recipe, producerIndex) => {
                    const branchStart = cursor;
                    const inputs = [];
                    recipe.inputs.forEach((input, inputIndex) => {
                        const childKey = craftKey + '/' + recipe.recipeId + '/' + inputIndex;
                        const child = layoutUpstreamItem(input.id, childLeft, cursor,
                            path.concat(itemId), childKey, depth + 1);
                        inputs.push(child);
                        cursor = child.bottom;
                    });
                    branches.push({ recipe, producerIndex, branchStart, inputs });
                    cursor = Math.max(cursor, branchStart + 1);
                });

                const itemRow = startRow + .5;
                const node = addItemNode(itemId, left, itemRow, {
                    craftKey,
                    isTarget: craftKey === 'original',
                    isRepeated: repeated,
                    repeatExpanded,
                    showRepeatToggle: repeated && !cycle && !depthLimited
                });
                branches.forEach(branch => {
                    const recipeRow = branch.branchStart + .5;
                    const recipeKey = craftKey + ':recipe:' + branch.recipe.recipeId + ':' + branch.producerIndex;
                    const recipeNode = addRecipeNode(branch.recipe, recipeLeft, recipeRow, {
                        key: recipeKey,
                        owner: itemId,
                        showDefault: expandedCraftKeys.has(craftKey),
                        isAlternative: branch.producerIndex > 0
                    });
                    const lineType = branch.producerIndex === 0 ? 'solid' : 'translucent';
                    addLine(recipeNode, node, lineType);
                    branch.inputs.forEach(input => addLine(input.node, recipeNode, lineType));
                });
                if (producers.length > 1) {
                    const expanded = expandedCraftKeys.has(craftKey);
                    const last = branches[branches.length - 1];
                    const top = (last.branchStart + .5) * GRAPH_LAYOUT.rowStep + GRAPH_LAYOUT.moreGap;
                    const label = expanded ? t('collapse', null, 'Collapse') : t('otherRecipes', null, 'Other recipes');
                    const more = addNode({ key: 'more:' + craftKey, left: recipeLeft, top: top - 27, width: GRAPH_LAYOUT.recipeWidth, height: 54,
                        anchorLeft: recipeLeft, anchorRight: recipeLeft + GRAPH_LAYOUT.recipeWidth, anchorY: top,
                        html: '<button type="button" class="recipe-flow-toggle recipe-flow-more" data-recipe-flow-craft-toggle="' +
                            escape(craftKey) + '" aria-expanded="' + expanded + '">' + escape(label) +
                            ' <span aria-hidden="true">⇆</span></button>' });
                    addLine(more, node, 'translucent');
                }
                return { bottom: cursor, row: itemRow, node };
            }

            function layoutDownstreamItem(itemId, rootResult) {
                const consumers = downstreamList(itemId);
                if (!consumers.length) return;
                const totalRows = consumers.reduce((sum, recipe) => sum + Math.max(1, recipe.outputs.length), 0);
                let cursor = rootResult.row - totalRows / 2;
                const recipeLeft = rootResult.node.left + GRAPH_LAYOUT.itemColumnWidth + GRAPH_LAYOUT.columnGap;
                const outputLeft = recipeLeft + GRAPH_LAYOUT.recipeWidth + GRAPH_LAYOUT.columnGap;
                consumers.forEach((recipe, index) => {
                    const groupStart = cursor;
                    const groupBottom = groupStart + Math.max(1, recipe.outputs.length);
                    const recipeRow = (groupStart + groupBottom) / 2;
                    const recipeKey = 'downstream:' + recipe.recipeId + ':' + index;
                    const recipeNode = addRecipeNode(recipe, recipeLeft, recipeRow, { key: recipeKey });
                    addLine(rootResult.node, recipeNode, 'dotted');
                    recipe.outputs.forEach((output, outputIndex) => {
                        const outputKey = recipeKey + ':output:' + outputIndex;
                        const outputNode = addItemNode(output.id, outputLeft, groupStart + outputIndex + .5, { craftKey: outputKey });
                        addLine(recipeNode, outputNode, 'dotted');
                    });
                    cursor = groupBottom;
                });
            }

            if (!itemTable[selectedId] && !byOutput.has(selectedId)) {
                return emptyState(t('unknownItem', null, 'Unknown item'));
            }
            const rootResult = layoutUpstreamItem(selectedId, 0, 0, [], 'original', 0);
            layoutDownstreamItem(selectedId, rootResult);

            const minX = Math.min(...graph.nodes.map(node => node.left));
            const maxX = Math.max(...graph.nodes.map(node => node.left + node.width));
            const minY = Math.min(...graph.nodes.map(node => node.top));
            const maxY = Math.max(...graph.nodes.map(node => node.top + node.height));
            const offsetX = GRAPH_LAYOUT.padding - minX;
            const offsetY = GRAPH_LAYOUT.padding - minY;
            const width = Math.ceil(maxX - minX + GRAPH_LAYOUT.padding * 2);
            const height = Math.ceil(maxY - minY + GRAPH_LAYOUT.padding * 2);
            const scaledWidth = Math.ceil(width * graphZoom);
            const scaledHeight = Math.ceil(height * graphZoom);
            const motionAttributes = key => ' data-flow-key="' + escape(key) + '"' +
                (previousKeys && !previousKeys.has(key) ? ' data-flow-new' : '');
            const lineMarkup = graph.lines.map(line => {
                const from = { ...line.from, left: line.from.left + offsetX, anchorLeft: line.from.anchorLeft + offsetX,
                    anchorRight: line.from.anchorRight + offsetX, anchorY: line.from.anchorY + offsetY };
                const to = { ...line.to, left: line.to.left + offsetX, anchorLeft: line.to.anchorLeft + offsetX,
                    anchorRight: line.to.anchorRight + offsetX, anchorY: line.to.anchorY + offsetY };
                // SVG presentation attributes travel with the graph into the PNG snapshot.
                const stroke = line.lineType === 'dotted' ? 'stroke-width="8" stroke-dasharray="2 13"' :
                    line.lineType === 'translucent' ? 'stroke-width="4" opacity=".46"' : 'stroke-width="6"';
                const key = JSON.stringify([line.from.key, line.to.key]);
                return '<path' + motionAttributes(key) + ' fill="none" stroke="#494a49" stroke-linecap="round" stroke-linejoin="round" ' + stroke + ' d="' +
                    graphPath(from, to) + '"/>';
            }).join('');
            const nodeMarkup = graph.nodes.map(node =>
                '<div class="recipe-flow-graph-node-position"' + motionAttributes(node.key) + ' style="left:' + (node.left + offsetX) + 'px;top:' +
                (node.top + offsetY) + 'px;width:' + node.width + 'px;height:' + node.height + 'px">' +
                node.html + '</div>'
            ).join('');
            return '<div class="recipe-flow-canvas" data-recipe-flow-canvas tabindex="0" aria-label="' +
                escape(t('upstream', null, 'Upstream production')) + '" data-recipe-flow-zoom="' + graphZoom +
                '" data-recipe-flow-base-width="' + width + '" data-recipe-flow-base-height="' + height +
                '"><div class="recipe-flow-track" style="min-width:0;width:' + scaledWidth + 'px;height:' +
                scaledHeight + 'px"><div class="recipe-flow-graph" style="width:' + width + 'px;height:' +
                height + 'px;transform:scale(' + graphZoom + ');transform-origin:0 0">' +
                '<svg class="recipe-flow-lines" width="' + width + '" height="' + height + '" viewBox="0 0 ' +
                width + ' ' + height + '" aria-hidden="true">' +
                lineMarkup + '</svg><div class="recipe-flow-nodes">' + nodeMarkup + '</div></div></div></div>';
        }

        function safeFilename(value) {
            const cleaned = String(value || '')
                .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
                .replace(/[. ]+$/g, '')
                .trim()
                .slice(0, 96);
            return cleaned || 'AKEData-recipe-flow';
        }

        function currentGraphCanvas() {
            return upstreamRoot.querySelector('[data-recipe-flow-canvas]');
        }

        function updateFullscreenState() {
            const canvas = currentGraphCanvas();
            const active = canvas && document.fullscreenElement === panel;
            const key = active ? 'exitFullscreen' : 'fullscreen';
            const label = t(key, null, active ? 'Exit full screen' : 'Full screen');
            fullscreenButton.dataset.i18nAriaLabel = 'modules.misc.recipeFlowViewer.' + key;
            fullscreenButton.title = label;
            fullscreenButton.setAttribute('aria-label', label);
            fullscreenButton.replaceChildren(ui.icon(active ? 'exit-fullscreen' : 'fullscreen'));
            fullscreenButton.disabled = !canvas;
            exportButton.disabled = !canvas || exportButton.hasAttribute('aria-busy');
            interactionButton.disabled = !canvas;
        }

        function setInteractionMode(enabled) {
            if (!enabled) cancelViewUpdate();
            panel.toggleAttribute('data-flow-interactive', enabled);
            interactionButton.setAttribute('aria-pressed', String(enabled));
        }

        async function exportGraphPng() {
            if (!exportButton || exportButton.disabled || context.signal.aborted) return;
            const sourceCanvas = currentGraphCanvas();
            const sourceGraph = sourceCanvas?.querySelector('.recipe-flow-graph');
            if (!sourceCanvas || !sourceGraph) {
                setStatus(actionText('没有可导出的配方链', 'No recipe flow to export'));
                return;
            }

            const width = number(sourceCanvas.dataset.recipeFlowBaseWidth, 0);
            const height = number(sourceCanvas.dataset.recipeFlowBaseHeight, 0);
            if (!width || !height) return;
            exportButton.disabled = true;
            exportButton.setAttribute('aria-busy', 'true');
            setStatus(actionText('正在导出 PNG...', 'Exporting PNG...'));
            try {
                const { toBlob } = await import('html-to-image');
                if (context.signal.aborted) return;
                if (sourceCanvas.dataset.flowMotion === 'expand') sourceCanvas.removeAttribute('data-flow-motion');
                const blob = await toBlob(sourceGraph, {
                    width,
                    height,
                    pixelRatio: width * height > 12000000 ? 1 : 2,
                    style: { transform: 'none', background: getComputedStyle(panel).background },
                    backgroundColor: '#e7e6e4'
                });
                if (!blob) throw new Error('PNG export failed');
                if (context.signal.aborted) return;
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.download = safeFilename(itemInfo(selectedId).name + '-recipe-flow') + '.png';
                link.href = url;
                link.rel = 'noopener';
                link.style.display = 'none';
                document.body.appendChild(link);
                link.click();
                link.remove();
                context.setTimeout(() => URL.revokeObjectURL(url), 30000);
                setStatus(actionText('PNG 导出完成', 'PNG exported'));
            } catch (error) {
                if (!context.signal.aborted) {
                    setStatus(actionText('PNG 导出失败：' + error.message, 'PNG export failed: ' + error.message));
                }
            } finally {
                exportButton.removeAttribute('aria-busy');
                exportButton.disabled = !currentGraphCanvas();
            }
        }

        function setGraphZoom(canvas, nextZoom, clientX, clientY) {
            const currentZoom = number(canvas.dataset.recipeFlowZoom, graphZoom);
            const baseWidth = Number(canvas.dataset.recipeFlowBaseWidth);
            const baseHeight = Number(canvas.dataset.recipeFlowBaseHeight);
            const inspectorHeight = selectedRoot.hidden || isCompactPanel() ? 0 : selectedRoot.offsetHeight;
            const visibleHeight = Math.max(1, canvas.clientHeight - inspectorHeight);
            const minimum = Math.min(GRAPH_ZOOM.min, Math.max(1, canvas.clientWidth - 2) / baseWidth,
                Math.max(1, visibleHeight - 2) / baseHeight);
            const zoom = Math.min(GRAPH_ZOOM.max, Math.max(minimum, nextZoom));
            if (zoom === currentZoom) return;
            const track = canvas.querySelector('.recipe-flow-track');
            const graph = canvas.querySelector('.recipe-flow-graph');
            if (!track || !graph) return;

            const rect = canvas.getBoundingClientRect();
            const focusX = Math.max(0, clientX - rect.left - canvas.clientLeft);
            const focusY = Math.max(0, clientY - rect.top - canvas.clientTop);
            const contentX = (canvas.scrollLeft + focusX) / currentZoom;
            const contentY = (canvas.scrollTop + focusY) / currentZoom;
            graphZoom = zoom;
            zoomInfo.hidden = false;
            zoomInfo.textContent = Math.round(graphZoom / GRAPH_ZOOM.max * 100) + '%';
            clearTimeout(zoomTimer);
            zoomTimer = setTimeout(() => { zoomInfo.hidden = true; }, GRAPH_ZOOM.hideDelay * 1000);
            canvas.dataset.recipeFlowZoom = graphZoom;
            track.style.width = Math.ceil(baseWidth * graphZoom) + 'px';
            track.style.height = Math.ceil(baseHeight * graphZoom) + 'px';
            graph.style.transform = 'scale(' + graphZoom + ')';
            canvas.scrollTo(contentX * graphZoom - focusX, contentY * graphZoom - focusY);
        }

        function bindFlowStripDrag() {
            let drag = null;
            const touches = new Map();
            let pinch;
            let wheel;
            let viewFrame = 0;
            let pendingViewUpdate;
            function flushViewUpdate() {
                cancelAnimationFrame(viewFrame);
                viewFrame = 0;
                const update = pendingViewUpdate;
                pendingViewUpdate = null;
                update?.();
            }
            function queueViewUpdate(update) {
                pendingViewUpdate = update;
                if (!viewFrame) viewFrame = requestAnimationFrame(flushViewUpdate);
            }
            function cancelViewUpdate() {
                cancelAnimationFrame(viewFrame);
                viewFrame = 0;
                pendingViewUpdate = null;
                wheel = null;
                const canvas = drag?.canvas || currentGraphCanvas();
                if (drag && canvas?.hasPointerCapture(drag.pointerId)) canvas.releasePointerCapture(drag.pointerId);
                for (const pointerId of touches.keys()) {
                    if (canvas?.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
                }
                canvas?.classList.remove('is-dragging');
                drag = null;
                pinch = null;
                touches.clear();
            }
            const touchPair = () => {
                const [a, b] = touches.values();
                return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
            };
            function applyWheelZoom() {
                const { canvas, steps, x, y } = wheel;
                wheel = null;
                const currentZoom = number(canvas.dataset.recipeFlowZoom, graphZoom);
                const nextZoom = Number((currentZoom + steps * GRAPH_ZOOM.wheelStep).toFixed(8));
                setGraphZoom(canvas, nextZoom, x, y);
            }

            context.on(root, 'wheel', event => {
                const canvas = event.target.closest('[data-recipe-flow-canvas]');
                if (!canvas || isReading() || !Number.isFinite(event.deltaY) || event.deltaY === 0) return;
                event.preventDefault();
                const direction = -Math.sign(event.deltaY);
                if (!wheel || wheel.canvas !== canvas || Math.sign(wheel.steps) !== direction) {
                    flushViewUpdate();
                    wheel = { canvas, steps: 0 };
                }
                wheel.steps += direction;
                wheel.x = event.clientX;
                wheel.y = event.clientY;
                queueViewUpdate(applyWheelZoom);
            }, true);

            context.on(root, 'pointerdown', event => {
                const canvas = event.target.closest('[data-recipe-flow-canvas]');
                if (!canvas || event.button !== 0) return;
                delete canvas.dataset.recipeFlowDragged;
                if (isReading()) return;
                flushViewUpdate();
                if (event.pointerType === 'touch') {
                    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
                    if (touches.size === 2) {
                        pinch = { ...touchPair(), zoom: graphZoom };
                        canvas.setPointerCapture(event.pointerId);
                        canvas.classList.remove('is-dragging');
                        canvas.dataset.recipeFlowDragged = 'true';
                        drag = null;
                        return;
                    }
                }
                if (event.target.closest('button, a') && event.pointerType !== 'touch') return;
                drag = {
                    canvas,
                    pointerId: event.pointerId,
                    startX: event.clientX,
                    startY: event.clientY,
                    startScrollLeft: canvas.scrollLeft,
                    startScrollTop: canvas.scrollTop,
                    moved: false
                };
                if (!event.target.closest('button, a')) canvas.setPointerCapture?.(event.pointerId);
            }, true);

            context.on(root, 'pointermove', event => {
                if (touches.has(event.pointerId)) touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
                if (pinch && touches.size >= 2) {
                    if (wheel) flushViewUpdate();
                    const canvas = currentGraphCanvas();
                    const pair = touchPair();
                    queueViewUpdate(() => {
                        canvas.scrollTo(canvas.scrollLeft + pinch.x - pair.x, canvas.scrollTop + pinch.y - pair.y);
                        setGraphZoom(canvas, pinch.zoom * pair.distance / Math.max(1, pinch.distance), pair.x, pair.y);
                        pinch.x = pair.x;
                        pinch.y = pair.y;
                    });
                    canvas.dataset.recipeFlowDragged = 'true';
                    return;
                }
                if (!drag || event.pointerId !== drag.pointerId) return;
                const deltaX = event.clientX - drag.startX;
                const deltaY = event.clientY - drag.startY;
                if (!drag.moved && Math.max(Math.abs(deltaX), Math.abs(deltaY)) < 4) return;
                if (wheel) flushViewUpdate();
                const { canvas, startScrollLeft, startScrollTop } = drag;
                if (!drag.moved || !canvas.hasPointerCapture(event.pointerId)) {
                    drag.moved = true;
                    canvas.setPointerCapture(event.pointerId);
                    canvas.classList.add('is-dragging');
                }
                event.preventDefault();
                queueViewUpdate(() => canvas.scrollTo(startScrollLeft - deltaX, startScrollTop - deltaY));
            }, true);

            const stopDrag = event => {
                if (touches.has(event.pointerId) || drag?.pointerId === event.pointerId) flushViewUpdate();
                touches.delete(event.pointerId);
                if (pinch && touches.size === 1) {
                    const [[pointerId, point]] = touches;
                    const canvas = currentGraphCanvas();
                    drag = { canvas, pointerId, startX: point.x, startY: point.y, startScrollLeft: canvas.scrollLeft,
                        startScrollTop: canvas.scrollTop, moved: true };
                    pinch = null;
                }
                if (!drag || event.pointerId !== drag.pointerId) return;
                if (drag.moved) drag.canvas.dataset.recipeFlowDragged = 'true';
                drag.canvas.classList.remove('is-dragging');
                if (drag.canvas.hasPointerCapture?.(drag.pointerId)) {
                    drag.canvas.releasePointerCapture(drag.pointerId);
                }
                drag = null;
            };
            context.on(root, 'pointerup', stopDrag, true);
            context.on(root, 'pointercancel', stopDrag, true);
            context.on(root, 'click', event => {
                const canvas = event.target.closest('[data-recipe-flow-canvas]');
                if (!canvas || canvas.dataset.recipeFlowDragged !== 'true') return;
                event.preventDefault();
                event.stopPropagation();
                delete canvas.dataset.recipeFlowDragged;
            }, true);
            context.signal.addEventListener('abort', cancelViewUpdate, { once: true });
            return cancelViewUpdate;
        }

        function updateUpstreamMarkup(markup, previousCanvas) {
            const template = document.createElement('template');
            template.innerHTML = markup;
            const nextCanvas = template.content.querySelector('[data-recipe-flow-canvas]');
            if (!previousCanvas || !nextCanvas) {
                upstreamRoot.replaceChildren(template.content);
                return;
            }
            const scrollLeft = previousCanvas.scrollLeft;
            const scrollTop = previousCanvas.scrollTop;
            Array.from(previousCanvas.attributes).forEach(attribute => previousCanvas.removeAttribute(attribute.name));
            Array.from(nextCanvas.attributes).forEach(attribute => previousCanvas.setAttribute(attribute.name, attribute.value));
            previousCanvas.replaceChildren(...Array.from(nextCanvas.childNodes));
            previousCanvas.scrollLeft = scrollLeft;
            previousCanvas.scrollTop = scrollTop;
        }

        function renderDetail({ motion = 'enter' } = {}) {
            cancelViewUpdate();
            const previousCanvas = currentGraphCanvas();
            const previousKeys = motion === 'expand' && previousCanvas
                ? new Set(Array.from(previousCanvas.querySelectorAll('[data-flow-key]'), node => node.dataset.flowKey))
                : null;
            closeInspector();
            root.querySelector('#recipeFlowViewerMainItem').innerHTML = gameTextHtml(itemInfo(selectedId).name);
            updateUpstreamMarkup(renderProductionGraph(previousKeys), previousCanvas);
            if (motion) currentGraphCanvas()?.setAttribute('data-flow-motion', motion);
            updateFullscreenState();
            setStatus('');
        }

        function toggleGraphBranch(button, attribute, keys) {
            const key = button.getAttribute(attribute);
            if (!key) return;
            const expanding = button.getAttribute('aria-expanded') !== 'true';
            const restoreFocus = document.activeElement === button;
            const anchorSelector = `[data-flow-key="${CSS.escape('item:' + key)}"]`;
            const previousBounds = currentGraphCanvas()?.querySelector(anchorSelector)?.getBoundingClientRect();
            if (expanding) keys.add(key);
            else keys.delete(key);
            renderDetail({ motion: expanding ? 'expand' : '' });
            const canvas = currentGraphCanvas();
            const bounds = canvas?.querySelector(anchorSelector)?.getBoundingClientRect();
            if (previousBounds && bounds) {
                canvas.scrollLeft += bounds.left - previousBounds.left;
                canvas.scrollTop += bounds.top - previousBounds.top;
            }
            if (restoreFocus) {
                canvas?.querySelector(`[${attribute}="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
            }
        }

        function centerMainItem() {
            const canvas = currentGraphCanvas();
            const button = canvas?.querySelector('.is-target .recipe-flow-node');
            if (!button) return;
            const node = button.getBoundingClientRect();
            const viewport = canvas.getBoundingClientRect();
            const width = canvas.clientWidth;
            const firstOutputOffset = GRAPH_LAYOUT.itemColumnWidth + GRAPH_LAYOUT.recipeWidth + GRAPH_LAYOUT.columnGap * 2;
            const downstreamSpace = (firstOutputOffset + GRAPH_LAYOUT.itemButtonWidth / 2) * graphZoom + 12;
            const focusX = Math.min(width * .60, Math.max(width / 2, width - downstreamSpace));
            canvas.scrollLeft += node.left - viewport.left + node.width / 2 - focusX;
            canvas.scrollTop += node.top - viewport.top + node.height / 2 - viewport.height * .23;
        }

        function selectItem(id, center = true) {
            const normalized = String(id || '').trim();
            if (!normalized) return;
            selectedId = normalized;
            context.navigate?.(selectedId);
            expandedCraftKeys.clear();
            expandedRepeatedKeys.clear();
            if (search) search.value = itemInfo(selectedId).name;
            closePicker();
            renderDetail();
            if (center) centerMainItem();
        }

        function resolveSearch() {
            const value = search.value.trim();
            if (!value) return;
            const option = optionsRoot.querySelector('[aria-selected="true"]');
            if (option) {
                selectItem(option.dataset.recipeFlowItem);
                return;
            }
            const lowered = value.toLocaleLowerCase();
            const exact = allItems.find(item =>
                item.id.toLocaleLowerCase() === lowered || item.name.toLocaleLowerCase() === lowered
            );
            if (exact) {
                selectItem(exact.id);
                return;
            }
            setStatus(t('itemNotFound', null, 'Item not found'));
        }

        const [tableData, loadedEnvironmentTextTable] = await Promise.all([
            Promise.all(TABLE_NAMES.map(name => context.table(name))),
            window.AKEV3?.preloadTextTable?.() || Promise.resolve({}),
            loadPanelLayout()
        ]);
        if (context.signal.aborted) return;
        indexRecipes(tableData, loadedEnvironmentTextTable);
        allItems = Object.entries(itemTable).filter(([id]) => byOutput.has(id) || byInput.has(id)).map(([id, row]) => ({
            id,
            name: tableText(row.name, showHidden() ? id : t('unknownItem', null, 'Unknown item'))
        })).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) ||
            a.id.localeCompare(b.id, 'en'));

        context.on(window, 'globalConfigChanged', () => {
            const button = upstreamRoot.querySelector('[aria-pressed="true"]');
            if (button && inspected) showInspector(button, inspected);
        });
        if (search) {
            search.disabled = false;
            context.on(search, 'input', renderPickerResults);
            context.on(search, 'keydown', event => {
                if (event.isComposing) return;
                if (event.key === 'Enter') resolveSearch();
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    movePickerOption(event.key === 'ArrowDown' ? 1 : -1);
                }
                if (event.key === 'Tab') closePicker();
            });
            const picker = search.closest('.recipe-flow-picker');
            context.on(document, 'click', event => {
                if (!picker.contains(event.target)) closePicker();
            });
        }
        exportButton.title = t('exportPng', null, 'Export PNG');
        context.on(interactionButton, 'click', () => setInteractionMode(isReading()));
        context.on(fullscreenButton, 'click', async () => {
            const canvas = currentGraphCanvas();
            if (!canvas) return;
            try {
                if (document.fullscreenElement === panel) {
                    await document.exitFullscreen();
                    return;
                }
                if (document.fullscreenElement) await document.exitFullscreen();
                if (typeof panel.requestFullscreen !== 'function') throw new Error('Fullscreen is unavailable');
                await panel.requestFullscreen();
            } catch (error) {
                setStatus(actionText('全屏显示失败：' + error.message, 'Full screen failed: ' + error.message));
            }
        });
        context.on(exportButton, 'click', () => void exportGraphPng());
        context.on(document, 'fullscreenchange', () => {
            setInteractionMode(false);
            updateFullscreenState();
        });
        context.on(root, 'click', event => {
            const switchChain = event.target.closest('[data-flow-switch]');
            const encyclopedia = event.target.closest('.flow-wiki');
            if (encyclopedia && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return;
            if (encyclopedia && inspected?.itemId && !context.onSwitchItem) {
                event.preventDefault();
                void window.__akeRouter.openItem(inspected.itemId, panel.getBoundingClientRect().top);
                return;
            }
            if (inspected?.itemId && (switchChain || encyclopedia)) {
                event.preventDefault();
                if (context.onSwitchItem) context.onSwitchItem(inspected.itemId);
                else selectItem(inspected.itemId);
                return;
            }
            const choice = event.target.closest('[data-flow-default-key]');
            if (choice) {
                const selection = visibleRecipes.get(choice.dataset.flowDefaultKey);
                if (!selection?.owner) return;
                const { owner, recipe } = selection;
                if (!producerList(owner).some(row => row.recipeId === recipe.recipeId)) return;
                sessionPreferences.set(owner, recipe.recipeId);
                try { localStorage.setItem(preferencePrefix + owner, recipe.recipeId); } catch {}
                renderDetail();
                return;
            }
            const machine = event.target.closest('[data-flow-recipe]');
            if (machine) {
                const entry = visibleRecipes.get(machine.dataset.flowRecipe);
                if (entry) showInspector(machine, entry);
                return;
            }
            const craftToggle = event.target.closest('[data-recipe-flow-craft-toggle]');
            if (craftToggle) {
                event.preventDefault();
                toggleGraphBranch(craftToggle, 'data-recipe-flow-craft-toggle', expandedCraftKeys);
                return;
            }
            const repeatToggle = event.target.closest('[data-recipe-flow-repeat-toggle]');
            if (repeatToggle) {
                event.preventDefault();
                toggleGraphBranch(repeatToggle, 'data-recipe-flow-repeat-toggle', expandedRepeatedKeys);
                return;
            }
            const item = event.target.closest('[data-recipe-flow-item]');
            if (item) {
                event.preventDefault();
                if (resultsRoot?.contains(item)) selectItem(item.dataset.recipeFlowItem);
                else showInspector(item, { itemId: item.dataset.recipeFlowItem });
            } else if (event.target.closest('[data-recipe-flow-canvas]')) {
                closeInspector();
            }
        });
        context.on(root, 'keydown', event => {
            if (event.key === 'Escape') {
                if (resultsRoot && !resultsRoot.hidden) {
                    event.preventDefault();
                    closePicker();
                } else if (isCompactPanel() && !isReading()) {
                    event.preventDefault();
                    setInteractionMode(false);
                    interactionButton.focus({ preventScroll: true });
                } else closeInspector();
            }
        });
        context.signal.addEventListener('abort', () => clearTimeout(zoomTimer), { once: true });
        const cancelViewUpdate = bindFlowStripDrag();

        selectedId = (context.routeId && itemTable[context.routeId])
            ? context.routeId : DEFAULT_ITEM_ID;
        if (!itemTable[selectedId]) selectedId = allItems[0]?.id || DEFAULT_ITEM_ID;
        if (search) search.value = itemInfo(selectedId).name;
        renderDetail();

        centerMainItem();
        return {
            selectItem: id => selectItem(id, false),
            onRoute(id) {
                if (!Object.hasOwn(itemTable, id)) return false;
                selectItem(id);
                return true;
            }
        };
    }

}
