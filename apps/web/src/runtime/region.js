import { cnRange, formatCnRange } from './game-time.js';

export default function initialize() {
    let pendingRouteId = window.__deepLinkId;
    window.__deepLinkId = null;
    const t = window.akeI18n.scope('modules.region');
    const commonT = window.akeI18n.scope('common');
    const equipT = window.akeI18n.scope('modules.equip');
    const IMAGE_BASE_PATH = '/public/images/';
    let domains = [];
    let activeDomainId = null;
    let searchTerm = '';
    const showTechnicalIds = () => window.akeData?.getConfig?.().showHidden === true;

    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
    const formatNumber = value => Number.isInteger(Number(value)) ? String(Number(value)) : Number(value || 0).toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
    const itemIcon = (id, itemTable) => {
        const iconId = itemTable?.[id]?.iconId || (showTechnicalIds() ? id : '');
        return iconId ? `${IMAGE_BASE_PATH}assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${iconId}.png` : '';
    };
    const itemName = (id, itemTable) => itemTable?.[id]?.name?.text || (showTechnicalIds() ? id : t('unknownItem', null, '未命名物品'));
    const levelIdFromPath = path => String(path || '').match(/(?:^|\/)LevelData\/([^/]+)/i)?.[1] || '';
    const factoryT = (key, params) => t(`factory.${key}`, params);
    const tableText = (ref, id, fallback = factoryT('unavailable')) => window.AKEV3.text(ref, (showTechnicalIds() && id) || fallback);
    const localizedNumber = new Intl.NumberFormat(window.akeI18n.getLanguageInfo().htmlLang);
    const factoryNumber = value => localizedNumber.format(value);
    function availability(tables, id) {
        if (!id) return '';
        const range = cnRange(tables.timeRanges, id);
        return range && (range.open || range.close) ? formatCnRange(range.open, range.close) : '';
    }
    function levelTime(tables, id) {
        const value = availability(tables, id);
        return value ? `<div class="ake-ui-card__meta">${escapeHtml(t('availability', { value }))}</div>` : '';
    }
    const factoryTable = (label, headers, rows) => `<div class="ake-ui-table-wrap"><table class="ake-ui-table" aria-label="${escapeHtml(label)}"><thead><tr>${headers.map(header => `<th scope="col">${escapeHtml(header)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;

    function parseDensity(mine) {
        const values = Array.isArray(mine?.densityLevel) ? mine.densityLevel : [];
        const purityByLevel = new Map();
        for (let index = 0; index + 1 < values.length; index += 2) {
            const requiredLevel = Number(values[index]);
            const purity = Number(values[index + 1]);
            if (Number.isFinite(requiredLevel) && Number.isFinite(purity)) purityByLevel.set(requiredLevel, purity);
        }
        return Array.from(purityByLevel, ([requiredLevel, purity]) => ({ requiredLevel, purity }))
            .sort((a, b) => a.requiredLevel - b.requiredLevel);
    }

    function baseMineOutputPerMinute(itemId, tables) {
        const producers = [tables.factoryMinerTable, tables.factoryGasMinerTable].flatMap(table => Object.values(table || {}));
        const miner = producers.find(row => (row.mineable || []).some(entry => entry.miningItemId === itemId));
        const mineable = (miner?.mineable || []).find(entry => entry.miningItemId === itemId);
        const roundMs = Number(miner?.msPerRound);
        const produceRate = Number(mineable?.produceRate);
        if (!(roundMs > 0) || !Number.isFinite(produceRate)) return 0;
        return 60000 / roundMs * produceRate;
    }

    function outputPerMinute(purity, itemId, tables) {
        return baseMineOutputPerMinute(itemId, tables) * Math.max(0, Number(purity) || 0) / 100;
    }

    function stageAtDomainLevel(mine, domainLevel) {
        const stages = parseDensity(mine);
        return stages.filter(stage => stage.requiredLevel <= domainLevel).at(-1) || null;
    }

    function stageRangeText(stages, stageIndex) {
        const start = stages[stageIndex]?.requiredLevel;
        const end = stages[stageIndex + 1]?.requiredLevel;
        if (stageIndex === 0 && start <= 1 && end != null) return t('ranges.before', { end }, `地区等级 < ${end}`);
        if (start != null && end != null) return t('ranges.between', { start, end }, `${start} <= 地区等级 < ${end}`);
        if (start != null) return t('ranges.after', { start }, `地区等级 >= ${start}`);
        return '-';
    }

    function rewardItems(rewardId, tables) {
        const reward = tables.rewardTable?.[rewardId] || {};
        return [...(reward.itemBundles || []), ...(reward.probItemBundles || [])];
    }

    function renderItems(items, itemTable, empty = '-', displayNumber = formatNumber) {
        if (!items?.length) return empty;
        return items.map(item => {
            const name = itemName(item.id, itemTable);
            return window.AKEUI.entryLinkHtml({ plugin: 'v3_item', id: item.id, label: name, className: 'ake-ui-badge', contentHtml: `<img class="ake-ui-inline-icon" src="${itemIcon(item.id, itemTable)}" alt="">${escapeHtml(name)}${item.count == null ? '' : ` × ${displayNumber(item.count)}`}` });
        }).join(' ');
    }

    function renderItemLines(items, itemTable, empty = '-') {
        if (!items?.length) return empty;
        return `<div class="region-cell-list">${items.map(item => `<div>${renderItems([item], itemTable)}</div>`).join('')}</div>`;
    }

    function buildArcheryData(domain, tables) {
        const constants = tables.typhoeaConst || {};
        if (String(constants.shootingRangeDomainId || '') !== String(domain.domainId || '')) return null;
        return {
            costItemId: domain.domainGoldItemId || '',
            mapLevel: constants.shootingRangeLevelId || '',
            levels: Object.values(tables.typhoeaLevelTable || {}).sort((a, b) => Number(a.level || 0) - Number(b.level || 0))
        };
    }

    function describeDomainLevel(domain, row, previous, levelNames) {
        const general = [];
        const facilities = [];
        if (!previous || Number(row.moneyLimit) !== Number(previous.moneyLimit)) {
            general.push(t('effects.moneyLimit', { value: formatNumber(row.moneyLimit) }, `调度券持有上限：${formatNumber(row.moneyLimit)}`));
        }
        Object.entries(row.domainDevelopmentLevelEffect || {}).forEach(([levelId, effect]) => {
            const before = previous?.domainDevelopmentLevelEffect?.[levelId] || {};
            const name = levelNames[levelId] || (showTechnicalIds() ? levelId : t('unknownFacility', null, '未命名设施'));
            const changes = [];
            if (effect.isMineOutputUp) changes.push(t('effects.mineOutput', null, '矿物产量与纯度提升'));
            if (!previous || Number(effect.bandwidth) !== Number(before.bandwidth)) changes.push(t('effects.bandwidth', { value: effect.bandwidth }, `协议容量上限 ${effect.bandwidth}`));
            if (!previous || Number(effect.battleBuildingLimit) !== Number(before.battleBuildingLimit)) changes.push(t('effects.battleBuilding', { value: effect.battleBuildingLimit }, `战斗设施上限 ${effect.battleBuildingLimit}`));
            if (!previous || Number(effect.travelPoleLimit) !== Number(before.travelPoleLimit)) changes.push(t('effects.travelPole', { value: effect.travelPoleLimit }, `滑索架上限 ${effect.travelPoleLimit}`));
            if (changes.length) facilities.push({ name, changes });
        });
        return { general, facilities };
    }

    function buildDomain(domain, mineEntries, currentVersion, tables) {
        const comparison = window.akeDataSource?.getState?.()?.comparison;
        const newTagScope = window.akeDataSource?.getNewTagScope?.() || 'major';
        const mines = new Map();
        mineEntries.forEach(entry => (entry.meta?.factoryMines || []).forEach(rawMine => {
            const key = String(rawMine.logicMineDataId);
            if (mines.has(key)) return;
            const levelId = levelIdFromPath(entry.path);
            mines.set(key, {
                ...rawMine,
                levelId,
                levelName: tables.levelDescTable?.[levelId]?.showName?.text || (showTechnicalIds() ? levelId : t('unknownRegion', null, '未命名地区')),
                sourcePath: entry.path || '',
                isNew: Boolean(comparison?.baseline && newTagScope !== 'none' && rawMine.addedVersion &&
                    (newTagScope === 'major'
                        ? window.akeDataSource.compareMajorVersions(rawMine.addedVersion, currentVersion) === 0
                        : rawMine.addedVersion === currentVersion))
            });
        }));
        const developmentRows = [...(domain.domainDevelopmentLevel || [])].sort((a, b) => Number(a.domainDevelopmentLevel) - Number(b.domainDevelopmentLevel));
        const levelNames = Object.fromEntries((domain.levelGroup || []).map(levelId => [levelId, tables.levelDescTable?.[levelId]?.showName?.text || (showTechnicalIds() ? levelId : t('unknownFacility', null, '未命名设施'))]));
        const levels = developmentRows.map((row, index) => {
            const level = Number(row.domainDevelopmentLevel);
            const outputs = new Map();
            Array.from(mines.values()).forEach(mine => {
                const stage = stageAtDomainLevel(mine, level);
                if (!stage) return;
                outputs.set(mine.itemId, (outputs.get(mine.itemId) || 0) + outputPerMinute(stage.purity, mine.itemId, tables));
            });
            return {
                row,
                level,
                growth: row.levelUpExp,
                outputs: Array.from(outputs, ([id, output]) => ({ id, output })),
                effects: describeDomainLevel(domain, row, developmentRows[index - 1], levelNames),
                rewards: rewardItems(row.rewardId, tables)
            };
        });
        return { ...domain, name: window.AKEV3.text(domain.domainName, showTechnicalIds() ? domain.domainId : t('unknownRegion', null, '未命名地区')), itemTable: tables.itemTable, mines: Array.from(mines.values()), levels, levelNames, archery: buildArcheryData(domain, tables) };
    }

    function domainListItem(domain, active) {
        return window.AKEUI.directoryItem({
            layout: 'entity', title: domain.name, id: showTechnicalIds() ? domain.domainId : undefined,
            shortcutId: domain.domainId,
            icon: { src: '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/mainhud/btn_Domain.png', alt: '' },
            active, attributes: { 'data-region-id': domain.domainId }, onSelect: () => selectDomain(domain.domainId, true)
        });
    }

    function renderLists() {
        const filtered = domains.filter(domain => !searchTerm || window.AKEModuleSearch.matches(`${domain.name} ${domain.domainId}`, searchTerm));
        const list = document.getElementById('regionList');
        const mobile = document.getElementById('regionMobileListContent');
        if (!list || !mobile) return;
        list.innerHTML = '';
        mobile.innerHTML = '';
        filtered.forEach(domain => {
            list.appendChild(domainListItem(domain, domain.domainId === activeDomainId));
            mobile.appendChild(domainListItem(domain, domain.domainId === activeDomainId));
        });
        if (activeDomainId && !filtered.some(domain => domain.domainId === activeDomainId)) selectDomain(filtered[0]?.domainId || null, false);
    }

    function renderCollapsibleSection(title, content, id = '') {
        return `<details class="ake-ui-section region-mine-details"${id ? ` id="${id}"` : ''}><summary class="region-section-summary"><span class="ake-ui-section__title">${title}</span><span class="region-section-summary__chevron" aria-hidden="true"></span></summary><div class="region-mine-details__body">${content}</div></details>`;
    }

    async function loadFactoryAreas(domain) {
        const names = ['FactoryMainRegionTable', 'FactoryLevelRegionTable', 'FactoryPanelStoreTable', 'FacPanelStoreActionDescTable', 'FacPanelStoreConditionDescTable', 'FactoryFreeBusTable', 'FacSTTNodeTable'];
        const values = await Promise.all(names.map(name => window.AKEV3.table(name, undefined, { optional: true })));
        const tables = Object.fromEntries(names.map((name, index) => [name, values[index]]));
        const goods = Object.values(tables.FactoryPanelStoreTable);
        const areas = [];
        for (const levelId of domain.levelGroup || []) {
            const mainRegions = tables.FactoryMainRegionTable[levelId]?.list || [];
            const regionIds = tables.FactoryLevelRegionTable[levelId]?.list || [];
            for (const main of mainRegions) {
                const upgrades = goods.filter(good => good.regionId === main.id && good.regionIndex === main.index)
                    .sort((a, b) => a.sortId - b.sortId);
                areas.push({ levelId, regionIds, main, upgrades });
            }
        }
        const displayedGoods = new Set(areas.flatMap(area => area.upgrades));
        const unlinkedGoods = goods.filter(good => !displayedGoods.has(good) && good.currencyType === domain.domainGoldItemId);
        if (unlinkedGoods.length) console.warn('Unlinked factory upgrades', domain.domainId, unlinkedGoods.map(good => good.id));
        const sceneIds = new Set(areas.map(area => area.levelId));
        const files = domain.factoryFiles.filter(file => sceneIds.has(levelIdFromPath(file.path)));
        const loaded = await Promise.allSettled(files.map(async file => {
            const response = await (window.akeFetch || fetch)(file.contentFile);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            if (!Array.isArray(data.factoryRegions)) throw new Error('Invalid factoryRegions');
            return data.factoryRegions;
        }));
        const regionsByScene = new Map();
        loaded.forEach((result, index) => {
            const path = files[index].path;
            const levelId = levelIdFromPath(path);
            if (result.status === 'rejected') {
                console.warn('Failed to load factory LevelData', path, result.reason);
                return;
            }
            if (!regionsByScene.has(levelId)) regionsByScene.set(levelId, []);
            regionsByScene.get(levelId).push(...result.value);
        });
        for (const area of areas) {
            const matches = (regionsByScene.get(area.levelId) || []).filter(region => area.regionIds.includes(region.regionId))
                .flatMap(region => (region.areas || []).filter(row => row.index === area.main.index));
            const definitions = new Map(matches.map(match => [JSON.stringify(match.levelData), match]));
            const levelData = definitions.size === 1 ? definitions.values().next().value.levelData : null;
            if (Array.isArray(levelData) && levelData.length) area.levelData = levelData;
            else console.warn('Missing or ambiguous factory area bounds', area.levelId, area.main.index, matches);
        }
        return { areas, tables, partial: loaded.some(result => result.status === 'rejected') };
    }

    function factoryUpgradeName(good) {
        const name = tableText(good.name, good.id, '');
        if (!name) return factoryT('upgrade', { stage: good.sortId });
        return good.goodType === 2 ? factoryT('namedStage', { stage: good.sortId, name }) : name;
    }

    function factoryConditionLines(good, tables) {
        return (good.conditions || []).map((type, index) => {
            const [id] = good.conditionParamsList?.[index]?.conditionParams || [];
            const description = tables.FacPanelStoreConditionDescTable[type]?.conditionDesc;
            if (type === 5003 || type === 5046) {
                const target = type === 5003 ? tables.FacSTTNodeTable[id] : tables.FactoryPanelStoreTable[id];
                if (!target) console.warn('Missing factory upgrade prerequisite', good.id, type, id);
                const fallback = factoryT(type === 5003 ? 'research' : 'purchase');
                const template = window.AKEV3.text(description, fallback);
                const name = type === 5046 && target ? factoryUpgradeName(target) : tableText(target?.name, id);
                return template.replace(/%s|\{0\}/, () => name);
            }
            console.warn('Unsupported factory upgrade condition', good.id, type);
            return [factoryT('unknownCondition', { type }), window.AKEV3.text(description)].filter(Boolean).join(' · ');
        });
    }

    function renderFactoryArea(domain, area, tables) {
        const levelName = tableText(domain.tables.levelDescTable?.[area.levelId]?.showName, area.levelId);
        const settlements = Object.values(domain.tables.settlementTable).filter(row => row.domainId === domain.domainId
            && row.domainLevelId === area.levelId && row.facRegionIndex === area.main.index);
        const subtitle = settlements.map(row => tableText(row.settlementName, row.settlementId)).join(' / ');
        const lines = values => values.length ? `<div class="region-cell-list">${values.map(value => `<div>${escapeHtml(value)}</div>`).join('')}</div>` : '–';

        const geometry = new Map((area.levelData || []).map(level => [level.level, level.levelBounds]));
        const bounds = level => {
            const sizes = (geometry.get(level) || []).map(bound => bound.size).filter(size => size?.x > 0 && size?.z > 0);
            return sizes.length ? sizes.map(({ x, z }) => `${factoryNumber(x)} × ${factoryNumber(z)} = ${factoryNumber(x * z)} m²`) : [factoryT('unavailable')];
        };
        const sizeStages = new Set();
        const counts = new Map();
        const upgradeRows = (good, effectLines, totalLines) => {
            const name = factoryUpgradeName(good);
            const cost = good.currencyType && Number.isFinite(good.cost)
                ? renderItems([{ id: good.currencyType, count: good.cost }], domain.itemTable, '–', factoryNumber) : '–';
            const result = totalLines ? `<td>${lines(totalLines)}</td>` : '';
            return `<tr><th scope="row">${escapeHtml(name)}</th><td>${cost}</td><td>${lines(effectLines)}</td>${result}<td>${lines(factoryConditionLines(good, tables))}</td></tr>`;
        };
        const areaRows = [];
        const busRows = [];
        const otherRows = [];
        for (const good of area.upgrades) {
            const effects = [];
            const dimensions = [];
            let changesFreeBus = false;
            if (good.goodType !== 1 && good.goodType !== 2) {
                effects.push(factoryT('unknownUpgrade', { type: good.goodType }));
                console.warn('Unsupported factory upgrade type', good.id, good.goodType);
            }
            (good.actions || []).forEach((type, index) => {
                const params = good.actionParamsList?.[index]?.actionParams || [];
                const description = tables.FacPanelStoreActionDescTable[type]?.actionDesc;
                if (type === 3000 && params[0] === area.main.id && Number(params[2]) === area.main.index && Number(params[1]) > 0) {
                    const level = Number(params[1]);
                    sizeStages.add(level);
                    dimensions.push(`Lv.${level}`, ...bounds(level));
                    effects.push(window.AKEV3.text(description, factoryT('expand')));
                } else if (type === 5122 && params[0] === area.main.id && params[1] && params[3] && Number.isFinite(Number(params[3]))) {
                    const device = params[1];
                    const name = tableText(tables.FactoryFreeBusTable[device]?.name, device);
                    const change = Number(params[3]);
                    const before = good.busFreeShowCounts?.[index] ?? counts.get(device)?.total;
                    effects.push(`${name} ${change >= 0 ? '+' : ''}${factoryNumber(change)}`);
                    counts.set(device, { name, total: Number.isFinite(before) ? before + change : null });
                    changesFreeBus = true;
                } else if (type === 5114 && params[0] === area.main.id && params[1]) {
                    effects.push(window.AKEV3.text(description, factoryT('constructBus')));
                } else {
                    effects.push(factoryT('unknownAction', { type }));
                    const text = window.AKEV3.text(description);
                    if (text) effects.push(text);
                    console.warn('Unsupported factory upgrade action', good.id, type, params);
                }
            });
            const totals = changesFreeBus ? Array.from(counts.values(), ({ name, total }) => `${name} ${total == null ? '–' : factoryNumber(total)}`) : [];
            if (good.goodType === 1) areaRows.push(upgradeRows(good, effects, dimensions));
            else if (good.goodType === 2) busRows.push({ good, effects, totals });
            else otherRows.push(upgradeRows(good, effects, [...dimensions, ...totals]));
        }
        const levels = geometry.size ? [...geometry.keys()].sort((a, b) => a - b) : [1];
        const baseRows = levels.filter(level => !sizeStages.has(level)).map(level =>
            `<tr><th scope="row">${escapeHtml(level === 1 ? factoryT('initial') : `Lv.${level}`)}</th><td>–</td><td>–</td><td>${lines([`Lv.${level}`, ...bounds(level)])}</td><td>–</td></tr>`);
        const headers = [factoryT('stage'), factoryT('cost'), factoryT('effect')];
        const areaTable = factoryTable(factoryT('area'), [...headers, factoryT('area'), factoryT('conditions')], [...baseRows, ...areaRows].join(''));
        const hasBusTotals = busRows.some(row => row.totals.length);
        const busHeaders = [factoryT('bus'), ...headers.slice(1), ...(hasBusTotals ? [factoryT('freeLimit')] : []), factoryT('conditions')];
        const busTable = busRows.length ? factoryTable(factoryT('bus'), busHeaders, busRows.map(({ good, effects, totals }) =>
            upgradeRows(good, effects, hasBusTotals ? totals : null)).join('')) : '';
        const otherTable = otherRows.length ? factoryTable(factoryT('other'), [...headers, factoryT('result'), factoryT('conditions')], otherRows.join('')) : '';
        return `<article class="ake-ui-card" data-ake-component="card"><div class="ake-ui-card__content"><header class="ake-ui-card__header"><div class="ake-ui-card__heading"><h4 class="ake-ui-card__title">${escapeHtml(levelName)}</h4>${subtitle ? `<div class="ake-ui-card__id">${escapeHtml(subtitle)}</div>` : ''}</div></header>${areaTable}${busTable}${otherTable}</div></article>`;
    }

    function bindFactorySection(section, domain) {
        const body = section.querySelector('.region-mine-details__body');
        section.addEventListener('toggle', async () => {
            if (!section.open || !section.isConnected || section.dataset.loaded) return;
            section.dataset.loaded = 'true';
            body.innerHTML = `<div class="ake-ui-state" data-state="loading" data-layout="compact">${escapeHtml(factoryT('loading'))}</div>`;
            try {
                domain.factoryAreas ??= loadFactoryAreas(domain).catch(error => {
                    delete domain.factoryAreas;
                    throw error;
                });
                const { areas, tables, partial } = await domain.factoryAreas;
                if (!section.isConnected) {
                    if (partial) delete domain.factoryAreas;
                    return;
                }
                const cards = areas.map(area => renderFactoryArea(domain, area, tables)).join('');
                body.innerHTML = cards ? `<div class="ake-ui-card-grid" data-size="wide">${cards}</div>`
                    : `<div class="ake-ui-state" data-state="empty" data-layout="compact">${escapeHtml(factoryT('empty'))}</div>`;
                if (partial) {
                    body.insertAdjacentHTML('afterbegin', `<div class="ake-ui-state" data-state="error" data-layout="compact">${escapeHtml(factoryT('partial'))}</div>`);
                    delete domain.factoryAreas;
                    delete section.dataset.loaded;
                }
            } catch (error) {
                console.warn('Failed to load factory areas', error);
                body.innerHTML = `<div class="ake-ui-state" data-state="error" data-layout="compact">${escapeHtml(factoryT('failed'))}</div>`;
                delete section.dataset.loaded;
            }
        });
    }

    function renderLevelOutput(domain) {
        const rows = domain.levels.map(level => {
            const production = level.outputs.length ? `<div class="region-cell-list">${level.outputs.map(item => `<div>${window.AKEUI.entryLinkHtml({ plugin: 'v3_item', id: item.id, label: itemName(item.id, domain.itemTable), className: 'ake-ui-badge', contentHtml: `<img class="ake-ui-inline-icon" src="${itemIcon(item.id, domain.itemTable)}" alt="">${escapeHtml(itemName(item.id, domain.itemTable))} ${formatNumber(item.output)}/min` })}</div>`).join('')}</div>` : '-';
            const general = level.effects.general.map(description => `<div class="region-level-effects__key">${escapeHtml(description)}</div>`).join('');
            const facilities = level.effects.facilities;
            const facilityDetails = facilities.length ? `<details class="region-level-effects"><summary>${escapeHtml(t('facilityChanges', { count: facilities.length }))}<span class="region-level-effects__chevron" aria-hidden="true"></span></summary><div class="region-level-effects__list">${facilities.map(facility => `<div class="region-level-effects__facility"><strong>${escapeHtml(facility.name)}</strong><ul>${facility.changes.map(change => `<li>${escapeHtml(change)}</li>`).join('')}</ul></div>`).join('')}</div></details>` : '';
            const descriptions = general || facilityDetails ? `${general}${facilityDetails}` : '-';
            const rewards = renderItemLines(level.rewards, domain.itemTable);
            const growth = Number(level.growth) < 0 ? t('maxLevel', null, '满级') : formatNumber(level.growth);
            return `<tr><th scope="row">${level.level}${levelTime(domain.tables, level.row.timeId)}</th><td>${growth}</td><td>${production}</td><td>${descriptions}</td><td>${rewards}</td></tr>`;
        }).join('');
        return renderCollapsibleSection(t('levelOutput'), `<div class="ake-ui-table-shell" data-variant="embedded"><table class="ake-ui-table region-level-table"><thead><tr><th>${commonT('level')}</th><th>${t('growth')}</th><th>${t('output')}</th><th>${t('levelDescription', null, '等级说明')}</th><th>${t('levelRewards', null, '等级奖励')}</th></tr></thead><tbody>${rows}</tbody></table></div>`);
    }

    function renderMineDetails(domain) {
        const showIds = showTechnicalIds();
        const areas = new Map();
        domain.mines.forEach(mine => {
            const areaId = mine.levelId || mine.levelName;
            if (!areas.has(areaId)) areas.set(areaId, { name: mine.levelName, mines: [] });
            areas.get(areaId).mines.push(mine);
        });
        const groups = Array.from(areas.values()).map((area, areaIndex) => {
            const configurations = new Map();
            area.mines.forEach(mine => {
                const stages = parseDensity(mine);
                const key = showIds ? mine.logicMineDataId : JSON.stringify([mine.itemId, stages]);
                if (!configurations.has(key)) configurations.set(key, { mine, stages, count: 0 });
                configurations.get(key).count++;
            });
            const rows = Array.from(configurations.values()).map(({ mine, stages, count }) => {
                const mineralName = itemName(mine.itemId, domain.itemTable);
                const mineral = window.AKEUI.entryLinkHtml({ plugin: 'v3_item', id: mine.itemId, label: mineralName, contentHtml: `<img class="ake-ui-inline-icon" src="${itemIcon(mine.itemId, domain.itemTable)}" alt="">${escapeHtml(mineralName)}` });
                const intervals = stages.length ? `<div class="region-mine-intervals">${stages.map((stage, index) => `<div class="region-mine-interval"><span>${escapeHtml(stageRangeText(stages, index))}</span><strong>${formatNumber(outputPerMinute(stage.purity, mine.itemId, domain.tables))}/min</strong><span>${formatNumber(stage.purity)}%</span></div>`).join('')}</div>` : '-';
                const oemUrl = showIds ? window.AKEV3?.pointShareUrl?.(mine.logicMineDataId) || '' : '';
                const oemLink = oemUrl ? `<a class="v2eq-oem-link" href="${escapeHtml(oemUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(equipT('acquisition.oemMapLink', null, '在 OEM 查看'))}</a>` : '';
                const idCell = showIds ? `<td class="region-mine-id">${escapeHtml(mine.logicMineDataId)}${mine.isNew ? ` <span class="ake-ui-badge">${t('new', null, '新增')}</span>` : ''}${oemLink}</td>` : '';
                return `<tr><td>${mineral}</td>${showIds ? idCell : `<td>${count}</td>`}<td>${intervals}</td></tr>`;
            }).join('');
            const label = `${escapeHtml(area.name)} <span class="region-mine-group__count">${escapeHtml(t('mineCount', { count: area.mines.length }))}</span>`;
            return `<details class="region-mine-group"${areaIndex === 0 ? ' open' : ''}><summary><strong>${label}</strong><span class="region-section-summary__chevron" aria-hidden="true"></span></summary><div class="ake-ui-table-wrap"><table class="ake-ui-table region-mine-table"><thead><tr><th>${t('mineral')}</th><th>${showIds ? t('mineId') : t('minePoints')}</th><th>${t('stageIntervals', null, '地区等级区间、产量与纯度')}</th></tr></thead><tbody>${rows}</tbody></table></div></details>`;
        }).join('');
        return renderCollapsibleSection(t('mineDetails'), `<div class="region-mine-groups">${groups}</div>`);
    }

    function renderSettlementSection(domain) {
        const settlements = Object.values(domain.tables.settlementTable || {}).filter(row => row.domainId === domain.domainId);
        if (!settlements.length) return '';
        const showIds = showTechnicalIds();
        const cards = settlements.map(settlement => {
            const traits = (settlement.wantTagIdGroup || []).map(id => domain.tables.settlementTagTable?.[id]).filter(Boolean)
                .map(tag => `<span class="ake-ui-badge">${escapeHtml(tag.settlementTagName?.text || (showIds ? tag.settlementTagId : t('unknownTag', null, '未命名标签')))}${tag.desc?.text ? `：${escapeHtml(tag.desc.text)}` : ''}</span>`).join(' ');
            const levels = Object.entries(settlement.settlementLevelMap || {}).sort(([a], [b]) => Number(a) - Number(b)).map(([levelKey, level]) => {
                const trades = Object.values(level.settlementTradeItemMap || {});
                const tradeLines = trades.length ? `<div class="region-cell-list">${trades.map(item => {
                    const name = itemName(item.itemId, domain.itemTable);
                    const tradeTime = item.timeId !== level.timeId ? levelTime(domain.tables, item.timeId) : '';
                    return `<div>${window.AKEUI.entryLinkHtml({ plugin: 'v3_item', id: item.itemId, label: name, className: 'ake-ui-badge', contentHtml: `<img class="ake-ui-inline-icon" src="${itemIcon(item.itemId, domain.itemTable)}" alt="">${escapeHtml(name)} → ${formatNumber(item.rewardMoneyCount)} ${t('dispatchCoupon', null, '调度券')} / ${formatNumber(item.stmExp)} ${t('developmentValue', null, '发展值')}` })}${tradeTime}</div>`;
                }).join('')}</div>` : '-';
                const capacity = Number.isFinite(level.bandwidth) ? factoryNumber(level.bandwidth) : '–';
                return `<tr><th scope="row">Lv.${escapeHtml(levelKey)}${levelTime(domain.tables, level.timeId)}</th><td>${level.isFinalMaxLevel || Number(level.levelUpExp) <= 0 ? t('maxLevel', null, '满级') : formatNumber(level.levelUpExp)}</td><td>${capacity}</td><td>${tradeLines}</td><td>${escapeHtml(level.desc?.text || '-')}</td></tr>`;
            }).join('');
            return `<article class="ake-ui-card" data-ake-component="card"><div class="ake-ui-card__content"><header class="ake-ui-card__header"><div class="ake-ui-card__heading"><h4 class="ake-ui-card__title">${escapeHtml(settlement.settlementName?.text || (showIds ? settlement.settlementId : t('unknownSettlement', null, '未命名据点')))}</h4><div class="ake-ui-card__badges">${traits}</div></div></header><div class="ake-ui-table-wrap"><table class="ake-ui-table region-settlement-table"><thead><tr><th>${commonT('level')}</th><th>${t('requiredDevelopment', null, '升级所需发展值')}</th><th>${escapeHtml(factoryT('settlementBandwidth'))}</th><th>${t('materialExchange', null, '物资兑换调度券')}</th><th>${t('traitDescription', null, '等级说明')}</th></tr></thead><tbody>${levels}</tbody></table></div></div></article>`;
        }).join('');
        return renderCollapsibleSection(t('settlements', null, '据点'), `<div class="ake-ui-card-grid" data-size="wide">${cards}</div>`);
    }

    function shopGoodsItems(goodsId, tables) {
        const rewardId = tables.shopGoodsTable?.[goodsId]?.rewardId;
        return rewardItems(rewardId, tables);
    }

    function facilityCard(title, subtitle, rows, effectTitle = null, route = null) {
        const heading = route?.plugin ? window.AKEUI.entryLinkHtml({ plugin: route.plugin, id: route.id, moduleOnly: !route.id, label: title, className: 'ake-ui-card__title', contentHtml: escapeHtml(title) }) : `<h4 class="ake-ui-card__title">${escapeHtml(title)}</h4>`;
        return `<article class="ake-ui-card" data-ake-component="card"><div class="ake-ui-card__content"><header class="ake-ui-card__header"><div class="ake-ui-card__heading">${heading}${subtitle ? `<div class="ake-ui-card__id">${escapeHtml(subtitle)}</div>` : ''}</div></header><div class="ake-ui-table-wrap"><table class="ake-ui-table"><thead><tr><th>${commonT('level')}</th><th>${t('upgradeCost', null, '升级消耗调度券')}</th><th>${effectTitle || t('facilityEffect', null, '说明、奖励或解锁内容')}</th></tr></thead><tbody>${rows}</tbody></table></div></div></article>`;
    }

    function renderFacilitySection(domain) {
        const tables = domain.tables;
        const cards = [];
        Object.values(tables.shopChannelTable || {}).filter(row => row.shopGroupId === domain.domainShopGroupId).forEach(channel => {
            const rows = Object.entries(channel.channelLevelMap || {}).sort(([a], [b]) => Number(a) - Number(b)).map(([level, data]) => {
                const costs = (data.costItemIdList || []).map((id, index) => ({ id, count: data.costItemNumList?.[index] || 0 }));
                const goods = (data.newGoodsList || []).flatMap(shopGoodsId => shopGoodsItems(shopGoodsId, tables));
                return `<tr><th scope="row">Lv.${level}${levelTime(tables, data.timeId)}</th><td>${renderItems(costs, domain.itemTable)}</td><td>${escapeHtml(data.channelDesc?.text || data.upgradeDesc?.text || '')}${goods.length ? `<br>${renderItemLines(goods, domain.itemTable)}` : ''}</td></tr>`;
            }).join('');
            cards.push(facilityCard(channel.channelName?.text || (showTechnicalIds() ? channel.levelId || channel.shopGroupId : t('unknownFacility', null, '未命名设施')), t('facilityTypes.shop', null, '物资调度'), rows, null, { plugin: 'v3_shop', id: channel.shopGroupId }));
        });
        Object.values(tables.domainDepotTable || {}).filter(row => row.domainId === domain.domainId).forEach(depot => {
            const levels = tables.domainDepotLevelTable?.[depot.domainDepotId]?.levelList || {};
            const rows = Object.values(levels).sort((a, b) => Number(a.level) - Number(b.level)).map(data => `<tr><th scope="row">Lv.${data.level}</th><td>${data.isFinalMaxLevel ? t('maxLevel', null, '满级') : formatNumber(data.costDomainMoney)}</td><td>${escapeHtml(data.levelDesc?.text || '-')}</td></tr>`).join('');
            cards.push(facilityCard(depot.depotName?.text || (showTechnicalIds() ? depot.domainDepotId : t('unknownFacility', null, '未命名设施')), t('facilityTypes.depot', null, '仓储节点'), rows));
        });
        Object.values(tables.kiteStationTable || {}).filter(row => row.domainId === domain.domainId).forEach(station => {
            const rows = Object.values(station.list || {}).sort((a, b) => Number(a.level) - Number(b.level)).map(data => `<tr><th scope="row">Lv.${data.level}</th><td>${data.isFinalMaxLevel ? t('maxLevel', null, '满级') : formatNumber(data.costItemCount?.[0] || 0)}</td><td>${escapeHtml(data.levelDesc?.text || '-')}</td></tr>`).join('');
            cards.push(facilityCard(station.name?.text || (showTechnicalIds() ? station.kiteStation : t('unknownFacility', null, '未命名设施')), t('facilityTypes.kite', null, '环境监测'), rows));
        });
        Object.values(tables.recycleBinTable || {}).filter(row => row.domainId === domain.domainId).forEach(bin => {
            const rows = Object.values(bin.levelData || {}).sort((a, b) => Number(a.lv) - Number(b.lv)).map(data => `<tr><th scope="row">Lv.${data.lv}</th><td>${Number(data.lvUpCost) < 0 ? t('maxLevel', null, '满级') : formatNumber(data.lvUpCost)}</td><td>${escapeHtml(data.desc?.text || '')}${data.rewardId ? `<br>${renderItems(rewardItems(data.rewardId, tables), domain.itemTable)}` : ''}</td></tr>`).join('');
            cards.push(facilityCard(`${t('facilityTypes.recycle', null, '资源回收站')}${showTechnicalIds() ? ` #${bin.serialId}` : ''}`, showTechnicalIds() ? bin.levelId : '', rows));
        });
        Object.values(tables.sewageTable || {}).filter(row => row.domainId === domain.domainId).forEach(plant => {
            const rows = (plant.levelList || []).map(data => `<tr><th scope="row">Lv.${data.level}</th><td>${Number(data.cost) <= 0 ? '-' : formatNumber(data.cost)}</td><td>${escapeHtml(data.levelTitle?.text || '')}${data.levelDesc?.text ? `<br>${escapeHtml(data.levelDesc.text)}` : ''}</td></tr>`).join('');
            cards.push(facilityCard(plant.name?.text || (showTechnicalIds() ? plant.id : t('unknownFacility', null, '未命名设施')), t('facilityTypes.sewage', null, '净水节点'), rows));
        });
        if ((domain.domainPoiTypeGroup || []).includes(130)) {
            const rows = Object.values(tables.simulationTable || {}).sort((a, b) => Number(a.gamblingBattleLevel) - Number(b.gamblingBattleLevel)).map(data => `<tr><th scope="row">Lv.${data.gamblingBattleLevel}</th><td>${data.isFinalMaxLevel ? t('maxLevel', null, '满级') : formatNumber(data.costDomainMoney)}</td><td>${escapeHtml(data.desc?.text || '-')}</td></tr>`).join('');
            if (rows) cards.push(facilityCard(t('facilityTypes.simulation', null, '选剑演武'), t('facilityTypes.simulationTraining', null, '演武平台'), rows));
        }
        if (domain.archery) {
            const archery = domain.archery;
            const rows = archery.levels.map(row => {
                const rewardId = row.levelReward || row.levelRewardPreview;
                const cost = Number(row.costItemCount) > 0 && archery.costItemId
                    ? renderItems([{ id: archery.costItemId, count: row.costItemCount }], domain.itemTable)
                    : '-';
                return `<tr><th scope="row">Lv.${formatNumber(row.level)}</th><td>${cost}</td><td>${renderItems(rewardItems(rewardId, tables), domain.itemTable)}</td></tr>`;
            }).join('');
            const limited = tables.activityTable?.[tables.typhoeaConst?.shootingRangeLimitedActivityId];
            const period = availability(tables, limited?.timeId);
            const subtitle = [period && t('limitedActivity', { value: period }), showTechnicalIds() && archery.mapLevel && t('archery.mapLevel', { level: archery.mapLevel })].filter(Boolean).join(' · ');
            if (rows) cards.push(facilityCard(t('archery.title', null, '提弗洛斯的靶场'), subtitle, rows, t('levelRewards', null, '等级奖励'), { plugin: 'typhoea_archery' }));
        }
        if (!cards.length) return '';
        return renderCollapsibleSection(t('facilities', null, '地区设施等级'), `<div class="ake-ui-card-grid" data-size="wide">${cards.join('')}</div>`);
    }

    function renderDetail(domain) {
        const detail = document.getElementById('regionDetail');
        if (!detail) return;
        const header = window.AKEUI.detailHeader({ className: 'region-detail-hero', icon: { src: '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/mainhud/btn_Domain.png' }, title: domain.name, badges: [t('mineCount', { count: domain.mines.length })] });
        const factorySection = renderCollapsibleSection(escapeHtml(factoryT('title')), '', 'regionFactoryAreas');
        detail.innerHTML = `<article class="ake-ui-detail" data-detail-kind="region">${header?.outerHTML || ''}${factorySection}${renderLevelOutput(domain)}${renderMineDetails(domain)}${renderSettlementSection(domain)}${renderFacilitySection(domain)}</article>`;
        bindFactorySection(detail.querySelector('#regionFactoryAreas'), domain);
    }

    function selectDomain(id, updateUrl = false) {
        const domain = domains.find(item => item.domainId === id);
        if (!domain) return false;
        activeDomainId = id;
        renderLists();
        renderDetail(domain);
        if (updateUrl) window.__akeRouter?.updateUrl?.('region', domain.domainId);
        return true;
    }

    async function load() {
        const tableNames = {
            domainTable: 'DomainDataTable', itemTable: 'ItemTable', rewardTable: 'RewardTable', levelDescTable: 'LevelDescTable',
            settlementTable: 'SettlementBasicDataTable', settlementTagTable: 'SettlementTagTable', shopChannelTable: 'ShopChannelDevelopmentTable',
            shopGoodsTable: 'ShopGoodsTable', domainDepotTable: 'DomainDepotTable', domainDepotLevelTable: 'DomainDepotLevelTable',
            kiteStationTable: 'KiteStationLevelTable', recycleBinTable: 'RecycleBinTable', sewageTable: 'FactorySewageTreatPlantStoreTable',
            simulationTable: 'SimulationTrainingLevelTable', factoryMinerTable: 'FactoryMinerTable', factoryGasMinerTable: 'FactoryGasMinerTable',
            typhoeaConst: 'TyphoeaArcheryConst', typhoeaLevelTable: 'TyphoeaArcheryLevelTable',
            timeRanges: 'TimeRangeTable', activityTable: 'ActivityTable'
        };
        const values = await Promise.all(Object.entries(tableNames).map(([key, name]) =>
            window.AKEV3.table(name, undefined, { optional: key.startsWith('typhoea') || key === 'activityTable' || key === 'timeRanges' })));
        const tables = Object.fromEntries(Object.keys(tableNames).map((key, index) => [key, values[index]]));
        const currentVersion = window.akeDataSource?.getState?.()?.selected?.id || '';
        const entries = [];
        for (const domain of Object.values(tables.domainTable || {})) {
            const levelEntries = [];
            const factoryFiles = [];
            for (const levelId of domain.levelGroup || []) {
                const files = await window.akeAssetIndex.listJsonFiles(`LevelData/${levelId}`);
                files.filter(file => Array.isArray(file.meta?.factoryMines)).forEach(file => levelEntries.push(file));
                factoryFiles.push(...files.filter(file => /_lv_data(?:_sub_(?:factory[^/]*|fac))?\.json$/i.test(file.path)));
            }
            entries.push({ ...buildDomain(domain, levelEntries, currentVersion, tables), tables, factoryFiles });
        }
        domains = entries.sort((a, b) => (a.sortId || 0) - (b.sortId || 0));
        const deepId = pendingRouteId;
        pendingRouteId = null;
        const deepDomain = deepId ? domains.find(domain => domain.domainId === deepId) : null;
        if (deepId && !deepDomain) window.__akeRouter?.onDeepLinkNotFound?.(deepId, false);
        activeDomainId = deepDomain?.domainId || domains[0]?.domainId || null;
        renderLists();
        if (activeDomainId) renderDetail(deepDomain || domains[0]);
    }

    function init() {
        document.getElementById('regionSearchInput')?.addEventListener('input', event => { searchTerm = event.target.value; renderLists(); });
        const mobileButton = document.getElementById('regionMobileListBtn');
        const overlay = document.getElementById('regionMobileListOverlay');
        mobileButton?.addEventListener('click', () => { renderLists(); overlay?.classList.add('is-open'); overlay?.setAttribute('aria-hidden', 'false'); });
        overlay?.addEventListener('click', event => { if (event.target === overlay) { overlay.classList.remove('is-open'); overlay.setAttribute('aria-hidden', 'true'); } });
        return load().catch(error => {
            const detail = document.getElementById('regionDetail');
            if (detail) detail.innerHTML = `<div class="ake-ui-state" data-state="error">${t('loadFailed', { message: error.message })}</div>`;
        });
    }

    window.__akeRouter?.registerEntrySelector('region', id => selectDomain(id), init());
}
