import { legacyResistances } from './version-views.js';
import { changedTitle, fieldHtml, changeLabel, compareChanges } from './version-changes.js';
import { closeDirectoryDrawer } from './directory-drawer.js'
import { renderDropEntry } from './enemy-drop-data.js';

export default function initialize() {
        let pendingRouteId = window.__deepLinkId;
        window.__deepLinkId = null;
        const t = window.akeI18n.scope('modules.enemy');
        const commonT = window.akeI18n.scope('common');
        let allEnemies = [];
        let rawAllEnemies = [];
        let activeEnemyId = null;
        let manifestRequestGeneration = 0;
        let detailRequestGeneration = 0;
        let enemyLevelsToShow = null;
        let searchTerm = '';
        const selectedRarities = new Set();
        const selectedFactions = new Set();
        const listeners = new AbortController();
        let attrMap = {};
        let attrEnMap = {};
        let attrNameToId = {};
        let modifierTypeMap = {};
        const buffCache = {};

        const IMAGE_BASE_PATH = '/public/images/';
        const ELEMENT_RESISTANCE_ATTR_TYPES = Object.freeze({
            physicalResistance: 94,
            naturalResistance: 95,
            crystResistance: 96,
            pulseResistance: 97,
            fireResistance: 98,
            etherResistance: 99
        });

        function getCurrentShowHidden() {
            return window.akeData?.getConfig().showHidden ?? false;
        }

        function parseText(text) {
            return window.parseText(text, IMAGE_BASE_PATH);
        }

        function parseLevelInput(input, maxLevel = 100) {
            if (!input || input.trim() === '') return [];
            const parts = input.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n) && n >= 1 && n <= maxLevel);
            return parts.length ? parts : [maxLevel];
        }

        async function loadMaps() {
            try {
                const data = await window.akeLoadMaps();
                attrMap = data.ATTR_MAP || {};
                attrEnMap = data.ATTR_MAP_EN || {};
                attrNameToId = Object.fromEntries(Object.entries(attrEnMap).map(([id, name]) => [name, Number(id)]));
                modifierTypeMap = data.MODIFIER_TYPE_MAP || {};
            } catch (err) {
                console.error('加载映射数据失败:', err);
                attrMap = {};
                attrEnMap = {};
                attrNameToId = {};
            }
        }

        function getAttrName(attrType) {
            return attrMap[attrType] || t('attributeFallback', { type: attrType });
        }

        function formatAttrModifiers(modifiers) {
            if (!Array.isArray(modifiers) || modifiers.length === 0) return '';
            const showHidden = getCurrentShowHidden();
            return modifiers.filter(m => !legacyResistances.includes(m.attrType)).map(m => {
                const name = getAttrName(m.attrType);
                const val = m.attrValue;
                const isMult = (m.modifierType === 1 || m.modifierType === 4 ||
                    m.modifierType === 6 || m.modifierType === 8);
                const displayVal = (m.modifierType === 4 || m.modifierType === 8) ? val - 1 : val;
                const displayText = `${displayVal > 0 ? '+' : ''}${(displayVal * 100).toFixed(1)}%`;
                const converted = m.modifierType === 4 || m.modifierType === 8;
                const displayHtml = window.renderRawValueTip ? window.renderRawValueTip(displayText, converted ? {
                    name,
                    rawValue: val,
                    value: displayVal,
                    changed: true,
                    formula: `${val} - 1 = ${displayVal}`
                } : val) : displayText;
                let text = isMult
                    ? `${name} ${displayHtml}`
                    : `${name} ${val > 0 ? '+' : ''}${val}`;
                if (showHidden) {
                    const modName = modifierTypeMap[String(m.modifierType)] || '';
                    if (modName) text += ` <span class="v2e-modifier-type-tag">${modName}</span>`;
                }
                return text;
            }).join(', ');
        }

        function renderModifierSummary(content, label = '') {
            if (!content) return '';
            const labelHtml = label
                ? `<span class="ake-ui-badge" data-tone="muted">${label}</span>`
                : '';
            return `<div class="v2e-variant-modifier">${labelHtml}<span class="v2e-variant-modifier__value">${content}</span></div>`;
        }

        async function loadEnemyBuffData(rawData) {
            const ids = new Set();
            for (const snapshot of [rawData, rawData.__versionDiff?.baseline]) {
                if (!snapshot) continue;
                Object.values(snapshot.enemytable || {}).forEach(enemy => (enemy.bornBuffs || []).forEach(id => ids.add(id)));
                Object.values(snapshot.enemyattributetemplatetable || {}).forEach(attr => (attr.poiseKnotBuffList || []).forEach(id => ids.add(id)));
            }
            await Promise.all(Array.from(ids).map(async id => {
                if (Object.prototype.hasOwnProperty.call(buffCache, id)) return;
                try {
                    buffCache[id] = await window.akeDataLoader.loadJson(`/public/Json/BuffData/${encodeURIComponent(id)}.json`, { revalidate: true });
                } catch { /* The shared loader reports missing data and permits a later attempt. */ }
            }));
        }

        function getBuffModifiers(buffId) {
            const buff = buffCache[buffId];
            if (!buff?.attributeModifier?.attributeModifiers?.length) return [];
            const blackboard = {};
            (buff.blackboard || []).forEach(row => {
                blackboard[row.key] = row.valueFloat ?? row.valueDouble ?? row.value ?? 0;
            });
            return buff.attributeModifier.attributeModifiers.map(modifier => {
                const attrType = attrNameToId[modifier.attributeType];
                const modifierType = window.AKEStats.FORMULA_TO_MODTYPE[modifier.formulaItem];
                if (attrType === undefined || modifierType === undefined) return null;
                const param = modifier.param || {};
                const value = param.useBlackboardKey && param.blackboardKey
                    ? blackboard[param.blackboardKey] ?? param.value
                    : param.value;
                return { attrType, modifierType, attrValue: value };
            }).filter(Boolean);
        }

        function buffModifierSummary(buffIds) {
            return formatAttrModifiers((buffIds || []).flatMap(getBuffModifiers));
        }

        function matchesDirectoryFilters(enemy) {
            const term = searchTerm.toLowerCase();
            return (!term || window.AKEModuleSearch.matches(enemy.name, term) || window.AKEModuleSearch.matches(enemy.templateId, term))
                && (!selectedRarities.size || selectedRarities.has(enemy.displayType))
                && (!selectedFactions.size || enemyFactions(enemy.factions).some(faction => selectedFactions.has(faction.id)));
        }

        function enemyFactions(factions) {
            if (!factions) return [];
            return factions.length ? factions : [{ id: null, name: t('factionUnassigned'), order: Infinity }];
        }

        function factionLabels(factions) {
            return factions
                ? enemyFactions(factions).map(faction => faction.name || commonT('unknown'))
                : [t('factionUnavailable')];
        }

        function updateFilterSummary() {
            const count = selectedRarities.size + selectedFactions.size;
            window.AKEUI.updateFilterPanel(document.getElementById('v2enemyFilterBar'), {
                summary: count ? commonT('filterCount', { count }) : commonT('filter')
            });
        }

        function renderEnemyFilters() {
            const rarities = new Map();
            const factions = new Map();
            for (const enemy of allEnemies) {
                rarities.set(enemy.displayType, {
                    id: enemy.displayType, name: getEnemyTypeName(enemy), order: enemy.rarity
                });
                for (const faction of enemyFactions(enemy.factions)) factions.set(faction.id, faction);
            }
            for (const [containerId, options, selected] of [
                ['v2enemyRarityFilter', rarities, selectedRarities],
                ['v2enemyFactionFilter', factions, selectedFactions]
            ]) {
                const buttons = [...options.values()].sort((a, b) => a.order - b.order).map(({ id, name }) =>
                    window.AKEUI.filterButton({
                        label: name || commonT('unknown'), pressed: selected.has(id),
                        attributes: { 'data-ake-filter-value': String(id) }, onChange: pressed => {
                            if (pressed) selected.add(id);
                            else selected.delete(id);
                            updateFilterSummary();
                            renderEnemyList();
                        }
                    })
                );
                document.getElementById(containerId).replaceChildren(...buttons);
            }
            document.getElementById('v2enemyFactionGroup').hidden = !factions.size;
            document.getElementById('v2enemyFilterBar').hidden = !rarities.size;
            updateFilterSummary();
        }

        function resetDirectoryFilters() {
            searchTerm = '';
            const input = document.getElementById('v2enemySearchInput');
            if (input) input.value = '';
            selectedRarities.clear();
            selectedFactions.clear();
        }

        function buildBaseAttrSnapshot(rawData, attrTemplateId) {
            const attrData = rawData.enemyattributetemplatetable?.[attrTemplateId] || {};
            const li = attrData.levelIndependentAttributes?.attrs || [];
            const m = {};
            li.forEach(a => { m[a.attrType] = a.attrValue; });

            return {
                executionDamageScalar: m[27],
                physicalDamageTakenScalar: m[4],
                fireDamageTakenScalar: m[5],
                electroDamageTakenScalar: m[6],
                coldDamageTakenScalar: m[7],
                naturalDamageTakenScalar: m[48],
                etherDamageTakenScalar: m[60],
                physicalResistance: m[ELEMENT_RESISTANCE_ATTR_TYPES.physicalResistance],
                naturalResistance: m[ELEMENT_RESISTANCE_ATTR_TYPES.naturalResistance],
                crystResistance: m[ELEMENT_RESISTANCE_ATTR_TYPES.crystResistance],
                pulseResistance: m[ELEMENT_RESISTANCE_ATTR_TYPES.pulseResistance],
                fireResistance: m[ELEMENT_RESISTANCE_ATTR_TYPES.fireResistance],
                etherResistance: m[ELEMENT_RESISTANCE_ATTR_TYPES.etherResistance],
                normalAttackRange: m[12],
                maxPoise: m[20],
                poiseRecTime: m[21],
                zeroPoiseSuperArmor: attrData.zeroPoiseSuperArmor,
                breakingAttackedAtbObtain: attrData.breakingAttackedAtbObtain,
                weight: m[8],
                attackValueAgainstTower: attrData.attackValueAgainstTower,
                initialSuperArmor: attrData.initialSuperArmor,
                maxResilience: attrData.maxResilience,
                pushedBackCoefficient: attrData.pushedBackCoefficient,
                resilienceDecreaseWhenHurt: attrData.resilienceDecreaseWhenHurt,
                resilienceFullRecoverTime: attrData.resilienceFullRecoverTime,
                resilienceRecover: attrData.resilienceRecover,
                resilienceRecoverInterval: attrData.resilienceRecoverInterval,
                superArmorWhenResilienceZero: attrData.superArmorWhenResilienceZero,
                criticalRate: m[9],
                criticalDamage: m[10],
                hatred: m[11],
                attackSpeed: m[15]
            };
        }

        function normalizeV2ToLegacy(baseInfo, rawData) {
            const displayInfo = rawData.enemytemplatedisplayinfotable || {};
            const attrTemplateId = baseInfo.templateId;
            const attrData = rawData.enemyattributetemplatetable?.[attrTemplateId] || {};
            const abilityDescs = rawData.enemyabilitydesctable || {};
            const displayType = rawData.displayenemytypetable?.name?.text || '';

            const skillDescs = [];
            (displayInfo.abilityDescIds || []).forEach(id => {
                const ability = abilityDescs[id];
                if (ability?.description?.text) skillDescs.push(ability.description.text);
            });

            const baseSnapshot = buildBaseAttrSnapshot(rawData, attrTemplateId);

            const legacy = {
                templateId: baseInfo.templateId,
                name: displayInfo.name?.text || baseInfo.name || rawData.name || '',
                icon: baseInfo.icon || '',
                iconbig: `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/monstericonbig/${baseInfo.templateId}.png`,
                enemyTag: displayType,
                factions: rawData.factions ? enemyFactions(rawData.factions) : [{ name: t('factionUnavailable') }],
                displayType: baseInfo.displayType,
                rarity: baseInfo.rarity || 1,
                description: displayInfo.description?.text || '',
                skillDescriptions: skillDescs,
                ...baseSnapshot,
                poiseKnotPct: attrData.poiseKnotPctList?.join(', '),
                poiseKnotBuffList: attrData.poiseKnotBuffList || [],
                poiseKnotBuffModifiersStr: buffModifierSummary(attrData.poiseKnotBuffList || []),
                enemySources: rawData.enemySources || [],
                dropIds: rawData.dropIds || [],
                dropItems: rawData.dropItems || {},
                baseSnapshot: baseSnapshot,
                variants: []
            };

            const enemyTable = rawData.enemytable || {};
            const attrTypeReverse = {};
            Object.entries(ELEMENT_RESISTANCE_ATTR_TYPES).forEach(([key, attrType]) => {
                attrTypeReverse[key] = attrType;
            });

            Object.keys(enemyTable).forEach(enemyId => {
                const entry = enemyTable[enemyId];
                const variantAttrTemplateId = entry.attrTemplateId || attrTemplateId;
                const variantAttrData = rawData.enemyattributetemplatetable?.[variantAttrTemplateId] || {};
                const levelDepAttrs = variantAttrData.levelDependentAttributes || [];

                const levels = [], hpArr = [], atkArr = [], defArr = [];
                const hpDetails = [], atkDetails = [], defDetails = [];
                const inlineModifiers = entry.attrModifiers || [];
                const bornBuffModifiers = (entry.bornBuffs || []).flatMap(getBuffModifiers);
                const mods = [...inlineModifiers, ...bornBuffModifiers];
                levelDepAttrs.forEach(ld => {
                    const attrs = ld.attrs || [];
                    let lv = 0, hp = 0, atk = 0, def = 0;
                    attrs.forEach(a => {
                        if (a.attrType === 0) lv = a.attrValue;
                        if (a.attrType === 1) hp = a.attrValue;
                        if (a.attrType === 2) atk = a.attrValue;
                        if (a.attrType === 3) def = a.attrValue;
                    });
                    if (lv > 0) {
                        levels.push(lv);
                        const hpDetail = window.AKEStats.analyzeAttrWithModifiers(hp, bornBuffModifiers, 1, inlineModifiers);
                        const atkDetail = window.AKEStats.analyzeAttrWithModifiers(atk, bornBuffModifiers, 2, inlineModifiers);
                        const defDetail = window.AKEStats.analyzeAttrWithModifiers(def, bornBuffModifiers, 3, inlineModifiers);
                        hpArr.push(hpDetail.value); atkArr.push(atkDetail.value); defArr.push(defDetail.value);
                        hpDetails.push({ ...hpDetail, name: getAttrName(1) });
                        atkDetails.push({ ...atkDetail, name: getAttrName(2) });
                        defDetails.push({ ...defDetail, name: getAttrName(3) });
                    }
                });

                const isBase = enemyId === attrTemplateId;

                const variantFullAttrs = buildBaseAttrSnapshot(rawData, variantAttrTemplateId);
                const variantFullAttrDetails = {};
                if (mods.length > 0) {
                    Object.keys(variantFullAttrs).forEach(key => {
                        const at = attrTypeReverse[key];
                        if (at !== undefined && mods.some(m => m.attrType === at)) {
                            const detail = window.AKEStats.analyzeAttrWithModifiers(variantFullAttrs[key], bornBuffModifiers, at, inlineModifiers);
                            variantFullAttrs[key] = detail.value;
                            variantFullAttrDetails[key] = { ...detail, name: getMetaLabel(key) };
                        }
                    });
                }

                legacy.variants.push({
                    enemyId,
                    attrTemplateId: variantAttrTemplateId,
                    templateId: entry.templateId || baseInfo.templateId,
                    attrModifiers: inlineModifiers,
                    attrModifiersStr: formatAttrModifiers(inlineModifiers),
                    buffModifiers: bornBuffModifiers,
                    buffModifiersStr: formatAttrModifiers(bornBuffModifiers),
                    aiTemplateId: entry.aiTemplateId || '',
                    bornBuffs: entry.bornBuffs || [],
                    isDangerous: entry.isDangerous || false,
                    showBigEffect: entry.showBigEffect || false,
                    showBigHeadbar: entry.showBigHeadbar || false,
                    isBase,
                    levels, hp: hpArr, atk: atkArr, def: defArr,
                    hpDetails, atkDetails, defDetails,
                    fullAttrs: variantFullAttrs,
                    fullAttrDetails: variantFullAttrDetails
                });
            });

            legacy.variants.sort((a, b) => (a.isBase ? 0 : 1) - (b.isBase ? 0 : 1));
            return legacy;
        }

        const META_GROUPS = [
            {
                key: 'poiseAndArmor',
                fallback: 'Poise and Super Armor',
                fields: ['initialSuperArmor', 'zeroPoiseSuperArmor', 'superArmorWhenResilienceZero', 'maxPoise', 'poiseRecTime', 'poiseKnotPct']
            },
            {
                key: 'damageAndResistance',
                fallback: 'Execution and Resistance',
                fields: [
                    'executionDamageScalar', 'breakingAttackedAtbObtain', 'physicalDamageTakenScalar', 'naturalDamageTakenScalar',
                    'coldDamageTakenScalar', 'electroDamageTakenScalar', 'fireDamageTakenScalar',
                    'etherDamageTakenScalar', 'physicalResistance', 'naturalResistance',
                    'crystResistance', 'pulseResistance', 'fireResistance', 'etherResistance'
                ]
            },
            {
                key: 'resilienceAndMovement',
                fallback: 'Resilience and Displacement',
                fields: [
                    'weight', 'maxResilience', 'pushedBackCoefficient', 'resilienceDecreaseWhenHurt',
                    'resilienceFullRecoverTime', 'resilienceRecover', 'resilienceRecoverInterval'
                ]
            },
            {
                key: 'combatBehavior',
                fallback: 'Combat Parameters',
                fields: [
                    'normalAttackRange', 'attackValueAgainstTower', 'criticalRate', 'criticalDamage',
                    'hatred', 'attackSpeed'
                ]
            }
        ];
        const META_FIELDS = META_GROUPS.flatMap(group => group.fields);

        function getMetaLabel(key) {
            const attrType = ELEMENT_RESISTANCE_ATTR_TYPES[key];
            return attrType === undefined ? t(`meta.${key}`) : getAttrName(attrType);
        }

        function renderMeta(data) {
            return META_GROUPS.map(group => {
                const items = group.fields.flatMap(key => {
                    const value = data[key];
                    return value === undefined || value === null || value === ''
                        ? []
                        : [{ label: getMetaLabel(key), value }];
                });
                const grid = window.AKEUI.metaGrid(items);
                if (!grid) return '';
                grid.classList.add('v2e-meta-grid');
                return `<section class="v2e-meta-group">
                    <h4 class="v2e-meta-group__title">${t(`metaGroups.${group.key}`, null, group.fallback)}</h4>
                    ${grid.outerHTML}
                </section>`;
            }).filter(Boolean).join('');
        }

        function renderSkillDesc(arr, previous) {
            const count = Math.max(arr.length, previous?.length || 0);
            if (!count) return '';
            return `<div class="v2e-trait-list">${Array.from({ length: count }, (_, index) => `
                <div class="v2e-trait-item">
                    <span class="v2e-trait-index">${String(index + 1).padStart(2, '0')}</span>
                    <div class="v2e-trait-copy">${fieldHtml(previous ? previous[index] || '' : undefined, arr[index] || '', parseText)}</div>
                </div>
            `).join('')}</div>`;
        }

        function renderDistributionTags(data) {
            return data.enemySources.map(source => {
                const label = source.areaName?.text || (source.pointId ? window.akeI18n.t('modules.energy_point.title') : '');
                if (!label) return '';
                return source.pointId
                    ? window.AKEUI.entryLinkHtml({ plugin: 'energy_point', id: source.pointId, label, className: 'ake-ui-badge' })
                    : window.AKEUI.badge({ label }).outerHTML;
            }).join('');
        }

        function renderVariantDiff(variant, baseSnapshot) {
            const fa = variant.fullAttrs;
            if (!fa) return '';

            const items = [];
            META_FIELDS.forEach(key => {
                const bv = baseSnapshot[key];
                const nv = fa[key];
                if (bv === undefined && nv === undefined) return;
                if (bv === nv) return;
                if (typeof bv === 'number' && typeof nv === 'number' && Math.abs(bv - nv) < 0.0001) return;
                const d = (nv || 0) - (bv || 0);
                const sign = d > 0 ? '+' : '';
                const fmt = Number.isInteger(d) ? d : d.toFixed(2);
                const bvHtml = window.renderRawValueTip ? window.renderRawValueTip(bv ?? '-', bv) : (bv ?? '-');
                const nvHtml = window.renderRawValueTip ? window.renderRawValueTip(nv ?? '-', variant.fullAttrDetails?.[key] || nv) : (nv ?? '-');
                const diffHtml = window.renderRawValueTip ? window.renderRawValueTip(sign + fmt, {
                    name: getMetaLabel(key),
                    rawValue: bv ?? 0,
                    value: d,
                    changed: true,
                    formula: `${nv ?? 0} - ${bv ?? 0} = ${d}`
                }) : sign + fmt;
                items.push(`<div class="v2e-diff-item"><span class="v2e-diff-label">${getMetaLabel(key)}:</span><span class="v2e-diff-val ${d < 0 ? 'neg' : ''}">${bvHtml} → ${nvHtml} (${diffHtml})</span></div>`);
            });

            if (!items.length) return '';
            return `<div class="v2e-diff"><strong>${t('variantDifference')}</strong>${items.join('')}</div>`;
        }

        function renderVariantTooltip(variant, showHidden) {
            const fa = variant.fullAttrs;
            if (!fa) return '';
            const fields = META_FIELDS.filter(key => fa[key] !== undefined && fa[key] !== null);
            if (!fields.length) return '';

            const grid = window.AKEUI.element('span', 'v2e-tooltip-grid');
            fields.forEach(key => {
                const val = fa[key];
                const valueHtml = window.renderRawValueTip ? window.renderRawValueTip(val, variant.fullAttrDetails?.[key] || val) : val;
                const item = window.AKEUI.element('span', 'v2e-tooltip-item');
                item.appendChild(window.AKEUI.element('span', 'v2e-tooltip-label', getMetaLabel(key)));
                const value = window.AKEUI.element('span', 'v2e-tooltip-value');
                value.appendChild(window.AKEUI.fragment(String(valueHtml)));
                item.appendChild(value);
                grid.appendChild(item);
            });

            return window.AKEUI.popover({
                label: showHidden ? variant.attrTemplateId : t('sections.combatStats', null, 'Combat Parameters'),
                placement: 'top',
                className: 'v2e-variant-template',
                triggerClassName: showHidden ? 'ake-ui-badge ake-ui-badge--technical v2e-tag-id' : 'ake-ui-badge v2e-tag-id',
                panelClassName: 'v2e-tooltip',
                content: grid
            })?.outerHTML || '';
        }

        function getEnemyTypeName(enemy) {
            const typeNames = { 0: t('enemyTypes.normal'), 1: t('enemyTypes.elite'), 2: t('enemyTypes.boss'), 3: t('enemyTypes.special'), 4: t('enemyTypes.dangerous') };
            return enemy.displayTypeName || typeNames[enemy.displayType] || t('enemyTypes.other');
        }

        function createEnemyDirectoryItem(enemy, options = {}) {
            const item = window.AKEUI.directoryItem({
                layout: 'entity',
                title: enemy.name,
                plugin: 'v3_enemy',
                shortcutId: enemy.templateId,
                id: enemy.templateId,
                icon: { src: enemy.icon || '', alt: '' },
                meta: [{ label: getEnemyTypeName(enemy), kind: 'enemy-type' },
                    ...factionLabels(enemy.factions).map(label => ({ label, kind: 'enemy-faction' }))],
                accent: { type: 'rarity', value: enemy.rarity || 1 },
                active: options.active,
                attributes: { 'data-enemy-id': enemy.templateId },
                onSelect: options.onSelect
            });
            window.AKEModuleOverview?.markVersionChange(item, enemy);
            return item;
        }

        function renderEnemyOverview(items, container) {
            window.AKEModuleOverview.render(container, {
                title: t('overview.title'), description: t('overview.description'),
                group: item => ({ id: String(item.displayType ?? 'unknown'), name: getEnemyTypeName(item), order: -(item.rarity || 1) }),
                onSelect: item => { activeEnemyId = item.templateId; renderEnemyList(); },
                sidebarSelector: item => `.ake-ui-directory__item[data-enemy-id="${CSS.escape(item.templateId)}"]`,
                items: items.slice().sort((a, b) => (b.rarity || 1) - (a.rarity || 1) || (a.priority || 999) - (b.priority || 999)).map(item => ({ ...item, id: item.templateId, image: item.icon, fallback: t('overview.fallback'),
                    tags: [...factionLabels(item.factions), item.variantCount ? t('overview.variantCount', { count: item.variantCount }) : ''] }))
            });
        }

        function renderEnemyList() {
            const container = document.getElementById('v2enemyList');
            const detailContainer = document.getElementById('v2enemyDetail');
            if (!container) return;

            const filtered = allEnemies.filter(matchesDirectoryFilters);
            container.innerHTML = '';

            if (!filtered.length) {
                detailRequestGeneration++;
                container.innerHTML = `<div class="ake-ui-state">${t('noMatches')}</div>`;
                if (detailContainer) window.AKEUI.setState(detailContainer, { message: t('noMatches') });
                if (activeEnemyId) window.__akeRouter?.updateUrl('v3_enemy');
                activeEnemyId = null;
                return;
            }

            filtered.forEach((enemy, index) => {
                const item = createEnemyDirectoryItem(enemy, {
                    active: enemy.templateId === activeEnemyId
                        || (index === 0 && !activeEnemyId && !window.AKEModuleOverview?.isActive('enemy')),
                    onSelect: () => {
                        closeDirectoryDrawer(container);
                        window.AKEUI.setDirectoryItemActive(container, item);
                        activeEnemyId = enemy.templateId;
                        if (window.__akeRouter) window.__akeRouter.updateUrl('v2_enemy', enemy.templateId);
                        loadEnemyDetail(enemy, detailContainer);
                    }
                });

                container.appendChild(item);
            });

            if (pendingRouteId) {
                const deepItem = filtered.find(c => c.templateId === pendingRouteId);
                if (deepItem) {
                    activeEnemyId = deepItem.templateId;
                } else {
                    const existsInRaw = rawAllEnemies.some(c => c.templateId === pendingRouteId);
                    if (window.__akeRouter && window.__akeRouter.onDeepLinkNotFound) {
                        window.__akeRouter.onDeepLinkNotFound(pendingRouteId, existsInRaw);
                    }
                }
                pendingRouteId = null;
            }

            const activeExists = filtered.some(e => e.templateId === activeEnemyId);
            if (!activeExists && filtered.length > 0) {
                if (window.AKEModuleOverview?.isActive('enemy')) {
                    activeEnemyId = null;
                    detailRequestGeneration++;
                    renderEnemyOverview(filtered, detailContainer);
                    return;
                }
                activeEnemyId = filtered[0].templateId;
                if (window.__akeRouter) window.__akeRouter.updateUrl('v2_enemy', activeEnemyId);
                const firstItem = container.querySelector('.ake-ui-directory__item');
                if (firstItem) window.AKEUI.setDirectoryItemActive(container, firstItem);
                loadEnemyDetail(filtered[0], detailContainer);
            } else if (activeExists) {
                const activeEnemy = filtered.find(e => e.templateId === activeEnemyId);
                if (activeEnemy) {
                    if (window.__akeRouter) window.__akeRouter.updateUrl('v2_enemy', activeEnemyId);
                    const activeItem = container.querySelector(`.ake-ui-directory__item[data-enemy-id="${CSS.escape(activeEnemyId)}"]`);
                    if (activeItem) window.AKEUI.setDirectoryItemActive(container, activeItem);
                    loadEnemyDetail(activeEnemy, detailContainer);
                }
            }
        }

        async function loadEnemyDetail(enemy, container) {
            if (!container) return;
            const generation = ++detailRequestGeneration;
            const isCurrent = () => generation === detailRequestGeneration && container.isConnected
                && activeEnemyId === enemy.templateId;
            container.innerHTML = `<div class="ake-ui-state" data-state="loading">${t('loading')}</div>`;
            try {
                const rawData = await window.AKEV3.detail('enemy', enemy.templateId);
                if (!isCurrent()) return;
                await loadEnemyBuffData(rawData);
                if (!isCurrent()) return;
                const data = normalizeV2ToLegacy(enemy, rawData);
                const baselineData = rawData.__versionDiff?.baseline
                    ? normalizeV2ToLegacy(rawData.__versionDiff.previous || enemy, rawData.__versionDiff.baseline)
                    : null;
                data.previous = baselineData;
                if (baselineData) {
                    const before = new Map(baselineData.variants.filter(v => v.levels.length).map(v => [v.enemyId, v]));
                    const modifiedIds = new Set(rawData.__versionDiff.changes.map(change => change.entityId).filter(Boolean));
                    for (const variant of data.variants) {
                        if (!variant.levels.length) continue;
                        variant.previous = before.get(variant.enemyId);
                        variant.changeType = !variant.previous ? 'added' : modifiedIds.has(variant.enemyId) ? 'modified' : '';
                        before.delete(variant.enemyId);
                    }
                    data.removedVariants = [...before.values()];
                }
                container.innerHTML = renderDetail(data);
                window.AKEModuleOverview?.renderVersionDiff(container, rawData);

                container.querySelectorAll('[data-enemy-level-toggle]').forEach(button => {
                    button.addEventListener('click', () => {
                        const card = button.closest('[data-card-kind="enemy-variant"]');
                        const expanded = card.dataset.enemyLevelExpanded !== 'true';
                        card.dataset.enemyLevelExpanded = String(expanded);
                        window.AKEUI.setDisclosureButtonExpanded(button, expanded);
                    });
                });
                window.AKEUI.updateDetailChapters(container);
            } catch (err) {
                if (!isCurrent()) return;
                container.textContent = '';
                const error = document.createElement('div');
                error.className = 'ake-ui-state';
                error.dataset.state = 'error';
                error.textContent = t('loadFailed', { message: err.message });
                container.appendChild(error);
            }
        }

        function buildVariantRows(variant, preferredLevels) {
            const count = variant.levels.length;
            let allRows = '';
            for (let i = 0; i < count; i++) {
                const oldIndex = variant.previous?.levels.indexOf(variant.levels[i]);
                const cell = key => fieldHtml(variant.previous?.[key]?.[oldIndex], variant[key][i], value => {
                    const display = typeof value === 'number' && !Number.isInteger(value) ? value.toFixed(2) : value;
                    const details = value === variant[key][i] ? variant[key + 'Details']?.[i] : variant.previous?.[key + 'Details']?.[oldIndex];
                    return window.renderRawValueTip ? window.renderRawValueTip(display, details || value) : display;
                });
                const lvHtml = window.renderRawValueTip ? window.renderRawValueTip(variant.levels[i], variant.levels[i]) : variant.levels[i];
                const hpHtml = cell('hp'), atkHtml = cell('atk'), defHtml = cell('def');
                const extra = oldIndex === -1 ? ' data-version-block="added"'
                    : preferredLevels.has(Number(variant.levels[i])) ? '' : ' data-enemy-extra-level';
                allRows += `<tr${extra}><th scope="row">${lvHtml}</th><td>${hpHtml}</td><td>${atkHtml}</td><td>${defHtml}</td></tr>`;
            }
            return allRows;
        }

        function renderVariants(variants, baseSnapshot) {
            if (!variants.length) return `<p>${t('noVariants')}</p>`;
            return variants.map((variant, idx) => ({ variant, idx }))
                .sort((a, b) => compareChanges(a.variant, b.variant)).map(({ variant, idx }) => {
                if (!variant.levels.length) return '';

                const showHidden = getCurrentShowHidden();
                const titleExtra = !variant.isBase ? renderVariantTooltip(variant, showHidden) : '';
                const modifierHtml = renderModifierSummary(fieldHtml(variant.previous?.attrModifiersStr, variant.attrModifiersStr, html => html));
                const buffHtml = showHidden
                    ? (variant.bornBuffs.length > 0 ? `<div class="v2e-buffs">${variant.bornBuffs.map(b => window.AKEUI.entryLinkHtml({ plugin: 'v3_buff', id: b, label: b, className: 'ake-ui-badge ake-ui-badge--technical' })).join('')}</div>` : '')
                    : renderModifierSummary(variant.buffModifiersStr, t('modifierLabels.buffBonus', null, 'Buff Bonus'));

                const flags = [];
                if (variant.isDangerous) flags.push(`<span class="ake-ui-badge" data-tone="danger">${t('flags.dangerous')}</span>`);
                if (variant.showBigEffect) flags.push(`<span class="ake-ui-badge" data-tone="accent">${t('flags.globalEffect')}</span>`);
                if (variant.showBigHeadbar) flags.push(`<span class="ake-ui-badge" data-tone="muted">${t('flags.pinnedHealthBar')}</span>`);
                const flagsHtml = flags.length ? `<div class="v2e-flags">${flags.join('')}</div>` : '';

                const diffHtml = !variant.isBase ? renderVariantDiff(variant, baseSnapshot) : '';

                const levels = variant.levels.map(Number);
                const configured = Boolean(enemyLevelsToShow?.length);
                const lastLevel = levels.at(-1);
                const preferredLevels = new Set(configured ? enemyLevelsToShow : [levels[0], 20, 40, 60, 80, lastLevel]);
                if (!levels.some(level => preferredLevels.has(level))) preferredLevels.add(lastLevel);
                const hasExtraLevels = levels.some(level => !preferredLevels.has(level));

                const variantId = showHidden && variant.enemyId
                    ? variant.enemyId
                    : t('variantFallback', { number: idx + 1 });
                const toggle = hasExtraLevels ? window.AKEUI.disclosureButton({
                    expandLabel: commonT('expandAllLevels'),
                    collapseLabel: commonT('collapseExtraLevels'),
                    attributes: { 'data-enemy-level-toggle': '' }
                }) : null;
                const toggleButton = toggle?.outerHTML || '';

                return `
                    <div class="ake-ui-card" data-card-kind="enemy-variant" data-density="regular"${variant.changeType === 'added' ? ' data-version-block="added"' : ''}
                        data-enemy-level-mode="${configured ? 'configured' : 'mobile'}" data-enemy-level-expanded="false">
                        <div class="ake-ui-card__header v2e-variant-header">
                            <div class="ake-ui-card__title" id="enemy-variant-${idx}">${variantId}${titleExtra}${variant.changeType ? ` <span class="ake-ui-badge" data-tone="${variant.changeType}">${changeLabel(variant.changeType === 'added' ? 'variantAdded' : 'modified')}</span>` : ''}</div>
                            <div class="ake-ui-card__header-actions">${window.AKEAdvancedLinks.html(variant.bornBuffs.map(id => ({ plugin: 'v3_buff', id })))}${toggleButton}</div>
                        </div>
                        <div class="ake-ui-card__body">${modifierHtml}${buffHtml}${flagsHtml}${diffHtml}<div class="ake-ui-table-shell" role="region" tabindex="0" aria-labelledby="enemy-variant-${idx}">
                            <table class="ake-ui-table enemy-variant-table">
                                <thead><tr><th scope="col">${commonT('level')}</th><th scope="col">${t('columns.maxHp')}</th><th scope="col">${commonT('attack')}</th><th scope="col">${t('columns.defense')}</th></tr></thead>
                                <tbody>${buildVariantRows(variant, preferredLevels)}</tbody>
                            </table>
                        </div></div>
                    </div>
                `;
            }).filter(Boolean).join('');
        }

        function renderDetail(data) {
            const ui = window.AKEUI;
            const skillDescriptionsHtml = renderSkillDesc(data.skillDescriptions, data.previous?.skillDescriptions);
            const distribution = renderDistributionTags(data);
            const headerContent = ui.fragment(`
                ${data.enemyTag || data.factions.length || distribution ? `
                <div class="ake-ui-detail-badges">
                    ${data.enemyTag ? ui.filterBadge('v2enemyRarityFilter', data.displayType, { label: data.enemyTag }).outerHTML : ''}
                    ${data.factions.map(({ id, name }) => ui.filterBadge('v2enemyFactionFilter', id, { label: name || commonT('unknown') }).outerHTML).join('')}
                    ${distribution}
                </div>` : ''}
                ${data.description || data.previous?.description ? `<div class="ake-ui-detail-summary"><div>${fieldHtml(data.previous?.description, data.description, parseText)}</div></div>` : ''}
            `);
            const detailHeader = ui.detailHeader({
                layout: 'showcase',
                className: 'enemy-detail-hero',
                title: changedTitle(data.previous?.name, data.name),
                icon: { src: data.icon || '' },
                content: headerContent,
                visual: {
                    content: ui.artworkPreview({ src: data.iconbig || data.icon, name: data.name }),
                    className: 'enemy-detail-visual'
                }
            });
            const traitsHtml = ui.section({
                title: t('sections.enemyTraits', null, 'Enemy Traits'),
                content: skillDescriptionsHtml ? ui.fragment(skillDescriptionsHtml) : null
            });
            if (traitsHtml) traitsHtml.id = 'enemy-traits';
            const metaHtml = renderMeta(data);

            const showHidden = getCurrentShowHidden();
            const poiseBuffHtml = data.poiseKnotBuffList.length > 0 ? `
                <section class="ake-ui-section" id="enemy-poise-buffs">
                    <div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('sections.poiseBreakBuffs')}</h3><div class="ake-ui-card__header-actions">${window.AKEAdvancedLinks.html(data.poiseKnotBuffList.map(id => ({ plugin: 'v3_buff', id })))}</div></div>
                    ${showHidden ? `<div class="v2e-buffs">${data.poiseKnotBuffList.map(b => window.AKEUI.entryLinkHtml({ plugin: 'v3_buff', id: b, label: b, className: 'ake-ui-badge ake-ui-badge--technical' })).join('')}</div>` : renderModifierSummary(data.poiseKnotBuffModifiersStr, t('modifierLabels.buffBonus', null, 'Buff Bonus'))}
                </section>
            ` : (!showHidden && data.poiseKnotBuffModifiersStr ? `
                <section class="ake-ui-section" id="enemy-poise-buffs">
                    <div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('sections.poiseBreakBuffs')}</h3></div>
                    ${renderModifierSummary(data.poiseKnotBuffModifiersStr, t('modifierLabels.buffBonus', null, 'Buff Bonus'))}
                </section>
            ` : '');

            const variantsHtml = renderVariants(data.variants, data.baseSnapshot) +
                (data.removedVariants || []).map(variant => {
                    const number = data.previous.variants.indexOf(variant) + 1;
                    return `<div class="ake-ui-card" data-version-block="removed"><del>${t('variantFallback', { number })}</del> · ${changeLabel('variantRemoved')}</div>`;
                }).join('');
            const dropsHtml = data.dropIds.length ? `<section class="ake-ui-section enemy-drops" id="enemy-drops">
                <div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('sections.drops')}</h3></div>
                <div class="ake-ui-material__items">${data.dropIds.map(id =>
                    renderDropEntry('v3_item', id, data.dropItems[id], showHidden)).join('')}</div>
            </section>` : '';

            const navigation = ui.detailChapters(data.name, [
                [traitsHtml, 'enemy-traits', t('sections.enemyTraits', null, 'Enemy Traits')],
                [dropsHtml, 'enemy-drops', t('sections.drops')],
                [metaHtml, 'enemy-combat-stats', t('sections.combatStats', null, 'Combat Parameters')],
                [poiseBuffHtml, 'enemy-poise-buffs', t('sections.poiseBreakBuffs')],
                [variantsHtml, 'enemy-variants', t('sections.variantAttributes')]
            ]);
            return `<article class="ake-ui-detail" data-detail-kind="enemy">
                ${detailHeader?.outerHTML || ''}
                ${navigation?.outerHTML || ''}
                ${traitsHtml?.outerHTML || ''}
                ${dropsHtml}
                ${metaHtml ? `<section class="ake-ui-section v2e-meta" id="enemy-combat-stats">
                    <div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('sections.combatStats', null, 'Combat Parameters')}</h3></div>
                    <div class="v2e-meta-groups">${metaHtml}</div>
                </section>` : ''}
                ${poiseBuffHtml}
                <section class="ake-ui-section" id="enemy-variants">
                    <div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${t('sections.variantAttributes')}</h3></div>
                    ${variantsHtml}
                </section>
                </article>
            `;
        }



        async function refreshModule() {
            const list = document.getElementById('v2enemyList');
            const detail = document.getElementById('v2enemyDetail');
            if (!list || !detail) return;
            const generation = ++manifestRequestGeneration;
            const isCurrent = () => generation === manifestRequestGeneration && list.isConnected;
            let enemies;
            try {
                [enemies] = await Promise.all([window.AKEV3.manifest('enemy'), mapsReady, window.configLoaded]);
            } catch (error) {
                if (!isCurrent()) return;
                rawAllEnemies = allEnemies = [];
                activeEnemyId = null;
                renderEnemyFilters();
                list.replaceChildren();
                window.AKEUI.setState(detail, { state: 'error', message: t('loadFailed', { message: error.message }) });
                return;
            }
            if (!isCurrent()) return;
            rawAllEnemies = enemies;
            allEnemies = (getCurrentShowHidden() ? enemies.slice() : enemies.filter(enemy => !enemy.hidden))
                .sort((a, b) => (a.priority || 999) - (b.priority || 999));
            renderEnemyFilters();
            renderEnemyList();
        }

        async function initModule() {
            if (listeners.signal.aborted) return;
            const listenerOptions = { signal: listeners.signal };

            const settings = window.akeData?.getLevelSettings?.() || {};
            if (settings.enabled) {
                enemyLevelsToShow = parseLevelInput(settings.enemyLevels, 100);
            }

            window.addEventListener('globalConfigChanged', () => {
                resetDirectoryFilters();
                renderEnemyFilters();
                const s = window.akeData?.getLevelSettings?.() || {};
                enemyLevelsToShow = s.enabled ? parseLevelInput(s.enemyLevels, 100) : null;
                refreshModule();
            }, listenerOptions);

            document.getElementById('v2enemySearchInput')?.addEventListener('input', (e) => {
                searchTerm = e.target.value;
                renderEnemyList();
            }, listenerOptions);

            window.AKEUI.trackDetailChapters(document.getElementById('v2enemyDetail'));
            await refreshModule();
        }

        const mapsReady = loadMaps();
        const ready = initModule();
        window.AKEModuleOverview.registerHome(() => {
            ++detailRequestGeneration;
            activeEnemyId = null;
            renderEnemyList();
        }, ready);
        window.__akeRouter?.registerDirectoryEntrySelector('v3_enemy', id => allEnemies.find(entry => entry.templateId === id), entry => {
            if (!matchesDirectoryFilters(entry)) {
                resetDirectoryFilters();
                renderEnemyFilters();
            }
            activeEnemyId = entry.templateId;
            closeDirectoryDrawer(document.getElementById('v2enemyList'));
            renderEnemyList();
        }, ready);
        return () => listeners.abort();
    }

