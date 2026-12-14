import { gameTextHtml } from './game-text.js';
import { closeDirectoryDrawer } from './directory-drawer.js'
import { formatCnRange } from './game-time.js';

export default function initialize() {
    let pendingRouteId = window.__deepLinkId;
    window.__deepLinkId = null;
    const t = window.akeI18n.scope('modules.weapon');
    const commonT = window.akeI18n.scope('common');
    const narrowLayout = window.matchMedia('(max-width: 800px)');
    let allWeapons = [];
    let rawAllWeapons = [];
    let activeWeaponId = null;
    let isInitialized = false;
    let weaponLevelsToShow = null;
    let showAllWeaponLevels = false;
    let searchTerm = '';
    let detailRequest = 0;
    const selectedRarities = new Set();
    const selectedTypes = new Set();
    const selectedTagDimensions = [new Set(), new Set(), new Set()];

    const IMAGE_BASE_PATH = '/public/images/';
    const WEAPON_TYPE_KEY_MAP = { 1: 'oneHandedSword', 2: 'artsUnit', 3: 'twoHandedSword', 5: 'polearm', 6: 'handcannon' };

    function getCurrentShowHidden() {
        return window.akeData?.getConfig().showHidden ?? false;
    }
    function parseText(text) {
        const normalized = typeof text === 'string' ? text.replace(/\\r\\n|\\n|\\r/g, '\n') : text;
        return window.parseText(normalized, IMAGE_BASE_PATH);
    }
    function escapeHtml(str) {
        if (!str) return '';
        return str.replace(/[&<>]/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[m]));
    }
    function parseLevelInput(input, maxLevel = 90) {
        if (!input || !input.trim()) return [];
        return input.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n) && n >= 1 && n <= maxLevel);
    }

    function getWeaponTypeName(weaponType, unknownKey = 'unknown') {
        const key = WEAPON_TYPE_KEY_MAP[weaponType];
        return key ? t(`weaponTypes.${key}`) : t(unknownKey);
    }

    function weaponTagValues(weapon) {
        const dimensions = [new Set(), new Set(), new Set()];
        (weapon.weaponTags || []).forEach(tag => String(tag).split('+').forEach(value => {
            const dimension = Number(weapon.weaponTagMeta?.[value]?.dimension);
            if (Number.isInteger(dimension) && dimensions[dimension]) dimensions[dimension].add(value);
        }));
        return dimensions;
    }

    function filterWeapons(weapons) {
        return weapons.filter(w => {
            if (searchTerm) {
                const term = searchTerm.toLowerCase();
                if (!(w.name && window.AKEModuleSearch.matches(w.name, term)) &&
                    !(w.weaponId && window.AKEModuleSearch.matches(w.weaponId, term))) return false;
            }
            if (selectedRarities.size > 0 && !selectedRarities.has(w.rarity)) return false;
            if (selectedTypes.size > 0 && !selectedTypes.has(w.weaponType)) return false;
            if (w.rarity >= 4) {
                const dimensions = weaponTagValues(w);
                for (let index = 0; index < selectedTagDimensions.length; index++) {
                    const selected = selectedTagDimensions[index];
                    if (selected.size && ![...dimensions[index]].some(value => selected.has(value))) return false;
                }
            } else if (selectedTagDimensions.some(set => set.size)) return false;
            return true;
        });
    }

    function weaponTagLabel(value) {
        const source = allWeapons.find(weapon => weapon.weaponTagMeta?.[value]);
        return source?.weaponTagMeta?.[value]?.label || value;
    }

    function generateFilterButtons() {
        const rc = document.getElementById('v2wpnRarityFilter');
        const tc = document.getElementById('v2wpnTypeFilter');
        const tagContainers = [0, 1, 2].map(index => document.getElementById(`v2wpnTagFilter${index}`));
        if (!rc || !tc) return;
        const filterPanel = rc.closest('.ake-ui-filter');
        const updateFilterSummary = () => {
            const count = selectedRarities.size + selectedTypes.size + selectedTagDimensions.reduce((sum, set) => sum + set.size, 0);
            window.AKEUI?.updateFilterPanel(filterPanel, {
                summary: count ? commonT('filterCount', { count }) : commonT('filter')
            });
        };

        const existR = new Set(allWeapons.map(w => w.rarity));
        rc.innerHTML = '';
        for (let r = 1; r <= 6; r++) {
            if (!existR.has(r)) continue;
            const btn = window.AKEUI.filterButton({
                label: commonT('rarityStars', { rarity: r }),
                pressed: selectedRarities.has(r),
                attributes: { 'data-ake-filter-value': r },
                onChange: pressed => {
                    pressed ? selectedRarities.add(r) : selectedRarities.delete(r);
                    updateFilterSummary();
                    renderWeaponList();
                }
            });
            rc.appendChild(btn);
        }

        const existT = new Set(allWeapons.map(w => w.weaponType));
        tc.innerHTML = '';
        for (const [tid] of Object.entries(WEAPON_TYPE_KEY_MAP)) {
            const id = parseInt(tid, 10);
            if (!existT.has(id)) continue;
            const btn = window.AKEUI.filterButton({
                label: getWeaponTypeName(id),
                pressed: selectedTypes.has(id),
                attributes: { 'data-ake-filter-value': id },
                onChange: pressed => {
                    pressed ? selectedTypes.add(id) : selectedTypes.delete(id);
                    updateFilterSummary();
                    renderWeaponList();
                }
            });
            tc.appendChild(btn);
        }
        tagContainers.forEach((container, index) => {
            if (!container) return;
            const values = new Map();
            allWeapons.filter(w => w.rarity >= 4).forEach(w => weaponTagValues(w)[index].forEach(value => {
                const meta = w.weaponTagMeta?.[value] || {};
                if (!values.has(value)) values.set(value, meta);
            }));
            container.innerHTML = '';
            [...values.entries()].sort((a, b) => Number(a[1].sort || 0) - Number(b[1].sort || 0) || a[0].localeCompare(b[0])).forEach(([value]) => container.appendChild(window.AKEUI.filterButton({
                label: weaponTagLabel(value), attributes: { 'data-ake-filter-value': value }, pressed: selectedTagDimensions[index].has(value), onChange: pressed => {
                    pressed ? selectedTagDimensions[index].add(value) : selectedTagDimensions[index].delete(value);
                    updateFilterSummary(); renderWeaponList();
                }
            })));
        });
        updateFilterSummary();
    }


    function createWeaponDirectoryItem(weapon, options = {}) {
        const item = window.AKEUI.directoryItem({
            layout: 'entity',
            title: weapon.name,
            shortcutId: weapon.weaponId,
            id: weapon.weaponId,
            icon: { src: weapon.icon || '', alt: '' },
            meta: [{ label: getWeaponTypeName(weapon.weaponType), kind: 'weapon-type' }],
            accent: { type: 'rarity', value: weapon.rarity || 1 },
            active: options.active,
            attributes: { 'data-weapon-id': weapon.weaponId },
            onSelect: options.onSelect
        });
        window.AKEModuleOverview?.markVersionChange(item, weapon, t('foresight.badge'));
        return item;
    }


    async function loadWeaponManifest(showHidden) {
        try {
            const all = await window.AKEV3.manifest('weapon');
        rawAllWeapons = all;
            let weapons = showHidden ? all : all.filter(w => !w.hidden);
            weapons.sort((a, b) => (a.priority || 999) - (b.priority || 999));
            return weapons;
        } catch (err) {
            console.error('加载武器清单失败:', err);
            return [];
        }
    }

    function renderWeaponOverview(items, container) {
        window.AKEModuleOverview.render(container, {
            title: t('overview.title'), description: t('overview.description'),
            group: item => ({ id: String(item.weaponType), name: getWeaponTypeName(item.weaponType, 'unknownType'), order: Number(item.weaponType) }),
            onReset: () => {
                activeWeaponId = null;
                detailRequest++;
            },
            onSelect: item => { activeWeaponId = item.weaponId; renderWeaponList(); },
            sidebarSelector: item => `.ake-ui-directory__item[data-weapon-id="${CSS.escape(item.weaponId)}"]`,
            items: items.map(item => ({ ...item, id: item.weaponId, image: item.icon, fallback: t('overview.fallback'), cornerTag: item.isForesight ? t('foresight.badge') : '' }))
        });
    }

    function renderWeaponList() {
        const container = document.getElementById('v2wpnListItems');
        const detailContainer = document.getElementById('v2wpnDetail');
        if (!container) return;

        const filtered = filterWeapons(allWeapons);
        container.innerHTML = '';
        if (filtered.length === 0) {
            detailRequest++;
            container.innerHTML = `<div class="ake-ui-state">${t('noMatches')}</div>`;
            if (detailContainer) detailContainer.innerHTML = `<div class="ake-ui-state">${t('select')}</div>`;
            activeWeaponId = null;
            return;
        }

        filtered.forEach((w, index) => {
            const item = createWeaponDirectoryItem(w, {
                active: w.weaponId === activeWeaponId
                    || (!activeWeaponId && index === 0 && !window.AKEModuleOverview?.isActive('weapon')),
                onSelect: () => {
                    closeDirectoryDrawer(container);
                    window.AKEUI.setDirectoryItemActive(container, item);
                    activeWeaponId = w.weaponId;
                    if (window.__akeRouter) window.__akeRouter.updateUrl('v2_weapon', w.weaponId);
                    loadWeaponDetail(w, detailContainer);
                }
            });
            container.appendChild(item);
        });

        if (pendingRouteId) {
            const deepItem = filtered.find(c => c.weaponId === pendingRouteId);
            if (deepItem) {
                activeWeaponId = deepItem.weaponId;
            } else {
                const existsInRaw = rawAllWeapons.some(c => c.weaponId === pendingRouteId);
                if (window.__akeRouter && window.__akeRouter.onDeepLinkNotFound) {
                    window.__akeRouter.onDeepLinkNotFound(pendingRouteId, existsInRaw);
                }
            }
            pendingRouteId = null;
        }

        const activeExists = filtered.some(w => w.weaponId === activeWeaponId);
        if (!activeExists && filtered.length > 0) {
            if (window.AKEModuleOverview?.isActive('weapon')) {
                activeWeaponId = null;
                detailRequest++;
                renderWeaponOverview(filtered, detailContainer);
                return;
            }
            activeWeaponId = filtered[0].weaponId;
            const f = container.querySelector('.ake-ui-directory__item');
            if (f) window.AKEUI.setDirectoryItemActive(container, f);
            if (window.__akeRouter) window.__akeRouter.updateUrl('v2_weapon', activeWeaponId);
            loadWeaponDetail(filtered[0], detailContainer);
        } else if (activeExists) {
            const aw = filtered.find(w => w.weaponId === activeWeaponId);
            if (aw) {
            const ad = container.querySelector(`.ake-ui-directory__item[data-weapon-id="${CSS.escape(activeWeaponId)}"]`);
                if (ad) window.AKEUI.setDirectoryItemActive(container, ad);
                if (window.__akeRouter) window.__akeRouter.updateUrl('v2_weapon', activeWeaponId);
                loadWeaponDetail(aw, detailContainer);
            }
        }
    }

    function replacePlaceholders(desc, valueMap) {
        const lowerValueMap = {};
        for (const [key, val] of Object.entries(valueMap)) {
            lowerValueMap[key.toLowerCase()] = val;
        }
        return desc.replace(/\{([^}]+)\}/g, (match, p1) => {
            const parts = p1.split(':');
            const expr = parts[0].replace(/\s+/g, '');
            const format = parts[1] ? parts[1].trim() : '';
            const varNames = expr.match(/[a-zA-Z_][a-zA-Z0-9_]*/g) || [];
            const missingVar = varNames.find(name => !(name.toLowerCase() in lowerValueMap));
            if (missingVar) return match;
            let evalExpr = expr;
            for (const name of varNames) {
                const value = lowerValueMap[name.toLowerCase()];
                evalExpr = evalExpr.replace(new RegExp(`\\b${name}\\b`, 'g'), `(${value})`);
            }
            let result;
            try { result = new Function('return ' + evalExpr)(); } catch (e) { return match; }
            let formatted;
            if (format.includes('%')) formatted = (result * 100).toFixed(1) + '%';
            else if (format.includes('.')) {
                const precision = format.split('.')[1]?.length || 1;
                formatted = result.toFixed(precision);
            }
            else if (format.includes('0')) formatted = Math.round(result).toString();
            else formatted = result.toString();
            const bindings = Object.fromEntries(varNames.map(name => [name, lowerValueMap[name.toLowerCase()]]));
            const changed = !(varNames.length === 1 && expr.toLowerCase() === varNames[0].toLowerCase());
            const rawValue = varNames.length === 1 ? bindings[varNames[0]] : Object.entries(bindings).map(([key, value]) => `${key}=${value}`).join(', ');
            return window.renderRawValueTip ? window.renderRawValueTip(formatted, {
                rawValue, value: result, changed, expression: expr,
                formula: changed ? `${evalExpr} = ${result}` : undefined,
                bindings
            }) : formatted;
        });
    }

    function renderSkills(data) {
        const basicTable = data.weaponbasictable || {};
        const skillIds = basicTable.weaponSkillList || [];
        const skillPatch = data.skillpatchtable || {};
        if (skillIds.length === 0) return '';

        const skills = skillIds.map(skillId => {
            const bundle = skillPatch[skillId]?.SkillPatchDataBundle || [];
            if (!bundle.length) return null;
            return {
                name: bundle[0]?.skillName?.text || skillId,
                id: skillId,
                bundle
            };
        }).filter(Boolean);
        if (!skills.length) return '';

        const dataRanks = Array.from(new Set(skills.flatMap(skill => skill.bundle
            .map(rank => Number(rank.level))
            .filter(Number.isFinite)))).sort((a, b) => a - b);
        const rankCount = Math.max(...skills.map(skill => skill.bundle.length));
        const ranks = dataRanks.length
            ? dataRanks
            : Array.from({ length: rankCount }, (_, index) => index + 1);
        const rankRows = ranks.map((rankLevel, rankIndex) => `
            <tr>
                <th scope="row">${rankLevel}</th>
                ${skills.map(skill => {
                    const rank = dataRanks.length
                        ? skill.bundle.find(entry => Number(entry.level) === rankLevel)
                        : skill.bundle[rankIndex];
                    if (!rank) return '<td>-</td>';
                    const valueMap = {};
                    (rank.blackboard || []).forEach(entry => { valueMap[entry.key] = entry.value; });
                    const description = rank.description?.text || '';
                    const processed = parseText(replacePlaceholders(description, valueMap));
                    return `<td><div class="weapon-skill-rank-copy">${processed || '-'}</div></td>`;
                }).join('')}
            </tr>
        `).join('');

        const ui = window.AKEUI;
        const advancedLabel = commonT('viewAdvancedData');
        const shortLabel = window.akeI18n.t('modules.character.advancedDataShort');
        const skillHeaders = skills.map(skill => {
            const label = document.createDocumentFragment();
            label.append(
                ui.element('span', 'weapon-advanced-label--full', advancedLabel),
                ui.element('span', 'weapon-advanced-label--short', shortLabel)
            );
            const link = { plugin: 'v3_skill', id: skill.id };
            return `<th scope="col">
                <div class="ake-ui-card__header">
                    ${ui.entryLinkHtml({ ...link, label: skill.name, className: 'weapon-skill-name' })}
                    <div class="ake-ui-card__header-actions">${window.AKEAdvancedLinks.html([link], label)}</div>
                </div>
            </th>`;
        }).join('');

        return `
            <section class="ake-ui-section weapon-skill-section" id="weapon-skills">
                <div class="ake-ui-section__header">
                    <h3 class="ake-ui-section__title" id="weapon-skills-title">${t('sections.skillData')}</h3>
                </div>
                <div class="ake-ui-table-shell weapon-skill-table-shell" role="region" tabindex="0" aria-labelledby="weapon-skills-title">
                    <table class="ake-ui-table weapon-skill-table">
                        <thead>
                            <tr>
                                <th scope="col">${commonT('level')}</th>
                                ${skillHeaders}
                            </tr>
                        </thead>
                        <tbody>${rankRows}</tbody>
                    </table>
                </div>
            </section>
        `;
    }

    function weaponMaterialItem(item, itemTable, overrides = {}) {
        const itemData = itemTable[item.id] || {};
        const name = overrides.name || itemData.name?.text || item.id;
        return {
            variant: 'compact',
            rarity: itemData.rarity,
            icon: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${itemData.iconId || item.id}.png`,
            name,
            count: overrides.count ?? item.count,
            description: itemData.desc?.text || '',
            element: 'a',
            attributes: window.__akeRouter?.entryAttributes?.('v3_item', item.id, name)
        };
    }

    function weaponMaterialPopover(items) {
        const icons = [...new Map(items.map(({ variant, icon, rarity }) => [icon, { variant, icon, rarity }])).values()];
        return window.AKEUI.materialPopover({
            label: t('sections.breakthroughMaterials'),
            placement: 'top',
            items,
            icons
        });
    }

    function weaponSkillLabel(index) {
        const marker = '__AKE_SKILL_BOUND__';
        return t('skillLevelBounds', {
            skill: index,
            lower: marker,
            upper: marker
        }).split(marker)[0].replace(/[：:\s]+$/, '');
    }

    function weaponBreakthroughLabel() {
        const marker = '__AKE_BREAKTHROUGH_LEVEL__';
        return t('breakthroughLevel', { level: marker }).replace(marker, '').trim();
    }

    function trainingMaterialsHtml(stages, itemTable, sectionTitle) {
        if (!stages?.length) return '';
        const stageHtml = stages.map(stage => {
            const items = (stage.items || []).map(item => {
                const info = itemTable[item.id] || {};
                const name = info.name?.text || info.name || t('foresight.unknownMaterial');
                const iconId = info.iconId || item.id;
                return window.AKEUI.materialItem({
                    variant: 'compact', rarity: info.rarity, name, count: item.count,
                    icon: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${encodeURIComponent(iconId)}.png`
                })?.outerHTML || '';
            }).join('');
            return `<section class="ake-ui-section"><div class="ake-ui-section__header ake-ui-section__header--nested"><h4 class="ake-ui-section__title">${gameTextHtml(stage.name || t('foresight.stage', { stage: stage.stageId }))}</h4></div>${items ? `<div class="ake-ui-material__items">${items}</div>` : `<p>${t('none')}</p>`}</section>`;
        }).join('');
        return `<section class="ake-ui-section" id="weapon-training"><div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${escapeHtml(sectionTitle)}</h3></div>${stageHtml}</section>`;
    }

    function renderBreakthrough(data, itemTable) {
        const btTable = data.weaponbreakthroughtemplatetable;
        if (!btTable) return '';

        const templateId = data.weaponbasictable?.breakthroughTemplateId;
        const btData = btTable[templateId];
        if (!btData?.list?.length) return '';

        const upgradeTemplateId = data.weaponbasictable?.levelTemplateId;
        const upgradeLevels = data.weaponupgradetemplatetable?.[upgradeTemplateId]?.list || [];
        const maxLevelEntry = upgradeLevels[upgradeLevels.length - 1];
        const maxLevel = data.weaponbasictable?.maxLv || maxLevelEntry?.weaponLv || upgradeLevels.length;

        const stages = btData.list.map((bt, index) => {
            const lv = bt.breakthroughShowLv;
            const gold = bt.breakthroughGold || 0;
            const items = bt.breakItemList || [];
            const bounds = bt.skillLevelBounds || [];
            const startLevel = index === 0 ? 1 : Math.min(index * 20, maxLevel);
            const endLevel = index === btData.list.length - 1
                ? maxLevel
                : Math.min((index + 1) * 20, maxLevel);

            const costs = [];
            if (gold > 0) {
                costs.push({
                    id: 'item_gold',
                    count: gold.toLocaleString(),
                    overrides: { name: t('gold') }
                });
            }
            items.forEach(it => {
                if (it.count > 0) costs.push(it);
            });
            return {
                title: lv === 0 ? t('initial') : t('breakthroughLevel', { level: lv }),
                levelRange: `${startLevel}-${endLevel}`,
                bounds,
                materials: costs.map(cost => weaponMaterialItem(cost, itemTable, cost.overrides))
            };
        });
        const skillCount = Math.max(0, ...stages.map(stage => stage.bounds.length));
        const skillRows = Array.from({ length: skillCount }, (_, index) => `
            <tr>
                <th scope="row">${escapeHtml(weaponSkillLabel(index + 1))}</th>
                ${stages.map(stage => {
                    const bound = stage.bounds[index];
                    return `<td>${bound ? `${bound.lowerBound}-${bound.upperBound}` : '-'}</td>`;
                }).join('')}
            </tr>
        `).join('');

        const stageCosts = stages.filter(stage => stage.materials.length).map(stage => `
            <details class="ake-ui-details">
                <summary><span>${escapeHtml(stage.title)}</span>${window.AKEUI.icon('disclosure').outerHTML}</summary>
                <div class="ake-ui-details__body">${window.AKEUI.materialItems(stage.materials).outerHTML}</div>
            </details>
        `).join('');

        return `
            <section class="ake-ui-section weapon-breakthrough-section" id="weapon-breakthrough">
                <div class="ake-ui-section__header">
                    <h3 class="ake-ui-section__title" id="weapon-breakthrough-title">${t('sections.breakthroughMaterials')}</h3>
                </div>
                <div class="ake-ui-table-shell weapon-breakthrough-table-shell" role="region" tabindex="0" aria-labelledby="weapon-breakthrough-title">
                    <table class="ake-ui-table weapon-breakthrough-table" style="--weapon-stage-count: ${stages.length}">
                        <thead>
                            <tr>
                                <th scope="col">${escapeHtml(weaponBreakthroughLabel())}</th>
                                ${stages.map(stage => `<th scope="col">${escapeHtml(stage.title)}</th>`).join('')}
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <th scope="row">${commonT('level')}</th>
                                ${stages.map(stage => `<td>${stage.levelRange}</td>`).join('')}
                            </tr>
                            ${skillRows}
                            <tr class="weapon-breakthrough-material-row">
                                <th scope="row">${t('sections.breakthroughMaterials')}</th>
                                ${stages.map(stage => `<td>${weaponMaterialPopover(stage.materials)?.outerHTML || '-'}</td>`).join('')}
                            </tr>
                        </tbody>
                    </table>
                </div>
                ${stageCosts ? `<section class="ake-ui-section weapon-breakthrough-costs">
                    <div class="ake-ui-section__header ake-ui-section__header--nested">
                        <h4 class="ake-ui-section__title">${escapeHtml(t('sections.breakthroughMaterials'))}</h4>
                    </div>
                    ${stageCosts}
                </section>` : ''}
            </section>
        `;
    }

    function renderAtkTable(data) {
        const upgradeTable = data.weaponupgradetemplatetable;
        if (!upgradeTable) return '';
        const templateId = data.weaponbasictable?.levelTemplateId;
        const upgradeData = upgradeTable[templateId];
        if (!upgradeData || !upgradeData.list) return '';

        const levels = upgradeData.list;
        if (!levels.length) return '';
        const configured = Boolean(weaponLevelsToShow?.length);
        const lastLevel = Number(levels.at(-1).weaponLv);
        const preferredLevels = new Set(configured ? weaponLevelsToShow : [1, 20, 40, 60, 80, lastLevel]);
        if (!levels.some(entry => preferredLevels.has(Number(entry.weaponLv)))) preferredLevels.add(lastLevel);
        const hasExtraLevels = levels.some(entry => !preferredLevels.has(Number(entry.weaponLv)));
        const rows = levels.map(entry => {
            const level = window.renderRawValueTip ? window.renderRawValueTip(entry.weaponLv, entry.weaponLv) : entry.weaponLv;
            const atk = window.renderRawValueTip ? window.renderRawValueTip(entry.baseAtk, entry.baseAtk) : entry.baseAtk;
            const extra = preferredLevels.has(Number(entry.weaponLv)) ? '' : ' data-weapon-extra-level';
            return `<tr${extra}><td>${level}</td><td>${atk}</td></tr>`;
        }).join('');

        const toggle = hasExtraLevels ? window.AKEUI.disclosureButton({
            className: 'toggle-weapon-levels-btn',
            expanded: showAllWeaponLevels,
            expandLabel: commonT('expandAllLevels'),
            collapseLabel: commonT('collapseExtraLevels')
        }) : null;

        return `
            <section class="ake-ui-section detail-atk" id="weapon-growth"
                data-weapon-level-mode="${configured ? 'configured' : 'mobile'}"
                data-weapon-level-expanded="${showAllWeaponLevels}">
                <div class="ake-ui-section__header">
                    <h3 class="ake-ui-section__title">${t('baseAttackRange', { max: lastLevel })}</h3>
                    ${toggle?.outerHTML || ''}
                </div>
                <div class="ake-ui-table-shell">
                    <table class="ake-ui-table">
                        <thead><tr><th>${commonT('level')}</th><th>${commonT('attack')}</th></tr></thead>
                        <tbody>${rows}</tbody>
                    </table>
                </div>
            </section>
        `;
    }

    function renderDetail(data, weapon) {
        if (weapon.isForesight) return renderForesightWeaponDetail(data, weapon);
        const basicTable = data.weaponbasictable || {};
        const itemTable = data.itemtable || {};
        const weaponItem = itemTable[weapon.weaponId] || {};

        const name = weaponItem.name?.text || weapon.name;
        const desc = weaponItem.desc?.text || '';
        const decoDesc = weaponItem.decoDesc?.text || '';
        const weaponDesc = basicTable.weaponDesc?.text || '';
        const iconId = weaponItem.iconId || weapon.weaponId;
        const atkHtml = renderAtkTable(data);
        const skillHtml = renderSkills(data);
        const breakHtml = renderBreakthrough(data, itemTable);
        const trainingHtml = trainingMaterialsHtml(data.trainingmaterials, itemTable, t('sections.trainingMaterials'));
        const storyHtml = weaponDesc ? `
            <section class="ake-ui-section weapon-story-section" id="weapon-story">
                <div class="ake-ui-section__header">
                    <h3 class="ake-ui-section__title">${t('sections.story')}</h3>
                </div>
                <div class="weapon-desc">${parseText(weaponDesc)}</div>
            </section>
        ` : '';
        const ui = window.AKEUI;
        const navigation = ui.detailChapters(name, [
            [atkHtml, 'weapon-growth', commonT('attack')],
            [skillHtml, 'weapon-skills', t('sections.skillData')],
            [breakHtml, 'weapon-breakthrough', weaponBreakthroughLabel()],
            [trainingHtml, 'weapon-training', t('sections.trainingMaterials')],
            [storyHtml, 'weapon-story', t('sections.story')]
        ])?.outerHTML || '';
        const periods = (data.weaponPeriods || []).map(period => {
            const label = period.kind === 'exchange' ? t('exchangePeriod') : t('featuredPeriod');
            const name = period.name ? ` · ${gameTextHtml(period.name)}` : '';
            return `<div><dt>${escapeHtml(label)}${name}</dt><dd>${escapeHtml(formatCnRange(period.open, period.close))}</dd></div>`;
        }).join('');
        const summary = (desc || decoDesc) ? `
            <div class="ake-ui-detail-summary">
                ${desc ? `<div>${gameTextHtml(desc)}</div>` : ''}
                ${decoDesc ? `<div>${gameTextHtml(decoDesc)}</div>` : ''}
            </div>
        ` : '';
        const tags = [
            ui.filterBadge('v2wpnRarityFilter', weapon.rarity, { label: commonT('rarityStars', { rarity: weapon.rarity }) }),
            ui.filterBadge('v2wpnTypeFilter', weapon.weaponType, { label: getWeaponTypeName(weapon.weaponType) }),
            ...weaponTagValues(weapon).flatMap((values, index) => [...values].map(value =>
                ui.filterBadge('v2wpnTagFilter' + index, value, { label: weaponTagLabel(value) })))
        ].filter(Boolean);
        const headerContent = ui.element('div', 'weapon-detail-intro', ui.fragment(`
            <div class="ake-ui-detail-badges">${tags.map(tag => tag.outerHTML).join('')}</div>
            ${summary}
            ${periods ? `<dl class="character-detail-facts">${periods}</dl>` : ''}
        `));
        const artwork = ui.artworkPreview({
            src: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/gachaweapon/${iconId}.png`,
            name
        });
        const detailHeader = ui.detailHeader({
            layout: 'showcase',
            className: 'weapon-detail-hero',
            icon: {
                src: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${iconId}.png`
            },
            title: name,
            content: headerContent,
            mainAfter: ui.fragment(navigation + atkHtml),
            visual: { content: artwork }
        });
        layoutWeaponIntro(detailHeader);

        return `
            <article class="ake-ui-detail" data-detail-kind="weapon">
            ${detailHeader?.outerHTML || ''}
            ${skillHtml}
            ${breakHtml}
            ${trainingHtml}
            ${storyHtml}
            </article>
        `;
    }

    function renderForesightWeaponDetail(data, weapon) {
        const ui = window.AKEUI;
        const row = data.foresightweapontable || {};
        const wishlist = data.foresightweaponwishlisttable || {};
        const header = ui.detailHeader({
            className: 'weapon-preview-header',
            icon: { src: weapon.icon || '' },
            title: weapon.name
        });

        const gemLabels = Object.values(data.foresightgemtable || {})
            .map(gem => gem.tagName?.text || gem.tagName || gem.tagId).filter(Boolean);
        const gemBadges = ui.element('div', 'ake-ui-card__badges');
        gemLabels.forEach(label => {
            const badge = ui.badge(label);
            if (badge) gemBadges.appendChild(badge);
        });
        const gems = ui.section({
            title: t('foresight.gemTags'),
            content: gemBadges.childElementCount ? gemBadges : null
        });

        const skillLabels = row.skNames || wishlist.skNames || wishlist.skillNames || [];
        const skills = ui.section({
            title: t('foresight.skillNames'),
            content: ui.fragment(gameTextHtml(skillLabels.map(skill => skill?.text || skill).filter(Boolean).join(' / ')))
        });
        const stages = trainingMaterialsHtml(data.trainingmaterials, data.itemtable || {}, t('foresight.materials'));
        return `<article class="ake-ui-detail" data-detail-kind="weapon">${header.outerHTML}${gems?.outerHTML || ''}${skills?.outerHTML || ''}${stages}</article>`;
    }

    function bindWeaponLevelToggle(container) {
        const growth = container.querySelector('#weapon-growth');
        const toggle = growth?.querySelector('.toggle-weapon-levels-btn');
        if (!toggle) return;
        toggle.addEventListener('click', () => {
            showAllWeaponLevels = !showAllWeaponLevels;
            growth.dataset.weaponLevelExpanded = String(showAllWeaponLevels);
            window.AKEUI.setDisclosureButtonExpanded(toggle, showAllWeaponLevels);
        });
    }

    function layoutWeaponIntro(header) {
        if (!header) return;
        const intro = header.querySelector('.weapon-detail-intro');
        const visual = header.querySelector('.ake-ui-detail-visual');
        if (narrowLayout.matches) {
            const lead = header.querySelector('.ake-ui-detail-chapters') || header.querySelector('.ake-ui-detail-identity');
            if (intro) lead.after(intro);
            (intro || lead).after(visual);
        } else {
            if (intro) header.querySelector('.ake-ui-detail-copy').appendChild(intro);
            header.appendChild(visual);
        }
    }

    async function loadWeaponDetail(weapon, container) {
        if (!container) return;
        const request = ++detailRequest;
        container.innerHTML = `<div class="ake-ui-state" data-state="loading">${t('loading')}</div>`;
        try {
            const data = await window.AKEV3.detail('weapon', weapon.weaponId);
            if (request !== detailRequest || !container.isConnected) return;
            container.innerHTML = renderDetail(data, weapon);
            window.AKEModuleOverview?.renderVersionDiff(container, data, data.__versionDiff?.baseline ? renderDetail(data.__versionDiff.baseline, weapon) : '');
            bindWeaponLevelToggle(container);
            window.AKEUI.updateDetailChapters(container);
        } catch (err) {
            if (request !== detailRequest || !container.isConnected) return;
            const error = document.createElement('div');
            error.className = 'ake-ui-state';
            error.dataset.state = 'error';
            error.textContent = t('loadFailed', { message: err.message });
            container.replaceChildren(error);
        }
    }

    async function refreshModule() {
        const list = document.getElementById('v2wpnList');
        const detail = document.getElementById('v2wpnDetail');
        if (!list || !detail) return;
        const showHidden = getCurrentShowHidden();
        allWeapons = await loadWeaponManifest(showHidden);
        generateFilterButtons();
        renderWeaponList();
    }

    async function initModule() {
        if (isInitialized) return;
        isInitialized = true;
        if (window.configLoaded) await window.configLoaded;
        const settings = window.akeData?.getLevelSettings?.() || {};
        if (settings.enabled) {
            weaponLevelsToShow = parseLevelInput(settings.weaponLevels, 90);
        }

        window.addEventListener('globalConfigChanged', () => {
            searchTerm = '';
            const si = document.getElementById('v2wpnSearchInput');
            if (si) si.value = '';
            const settings = window.akeData?.getLevelSettings?.() || {};
            if (settings.enabled) {
                weaponLevelsToShow = parseLevelInput(settings.weaponLevels, 90);
            } else {
                weaponLevelsToShow = null;
            }
            showAllWeaponLevels = false;
            selectedRarities.clear();
            selectedTypes.clear();
            selectedTagDimensions.forEach(set => set.clear());
            refreshModule();
        });

        document.getElementById('v2wpnSearchInput')?.addEventListener('input', e => {
            searchTerm = e.target.value;
            renderWeaponList();
        });

        const detail = document.getElementById('v2wpnDetail');
        narrowLayout.addEventListener('change', () => {
            if (!detail) return;
            layoutWeaponIntro(detail.querySelector('.weapon-detail-hero'));
            window.AKEUI.updateDetailChapters(detail);
        });
        window.AKEUI.trackDetailChapters(detail);

        await refreshModule();
    }

    window.__akeRouter?.registerDirectoryEntrySelector('v3_weapon', id => allWeapons.find(entry => entry.weaponId === id), entry => {
        activeWeaponId = entry.weaponId;
        const list = document.getElementById('v2wpnListItems');
        closeDirectoryDrawer(list);
        const item = list?.querySelector(`[data-weapon-id="${CSS.escape(entry.weaponId)}"]`);
        if (item) window.AKEUI.setDirectoryItemActive(list, item);
        loadWeaponDetail(entry, document.getElementById('v2wpnDetail'));
    }, initModule());
}
