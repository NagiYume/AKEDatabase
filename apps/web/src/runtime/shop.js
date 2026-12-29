import { changeAttributes, changeTypes, compareChanges, fieldHtml } from './version-changes.js';
import { gameTextHtml } from './game-text.js';
import { closeDirectoryDrawer } from './directory-drawer.js'
import { cnRange, cnTimestamp, formatCnRange, formatCnTime } from './game-time.js';
import { weeklyShopTimeId } from './shop-rotation.js';
import { shopGoodsPrice } from './shop-price.js';
import { cashShopSalePeriod, cashShopExpired } from './shop-sale-periods.js';
import { arsenalShopIndex, gachaEntryId } from './gacha-periods.js';

export default function initialize() {
    let pendingRouteId = window.__deepLinkId;
    window.__deepLinkId = null;
    const MODULE_ID = 'v3_shop';
    const root = document.getElementById('akeShopModule');
    if (!root || !window.AKEV3) return;

    window.__akeShopController?.destroy?.();

    const t = window.akeI18n.scope('modules.shop');
    const list = document.getElementById('akeShopGroupList');
    const content = document.getElementById('akeShopContent');
    const search = document.getElementById('akeShopSearch');
    const PACKAGE_VALUE_URL = 'https://ef.yituliu.cn/material-profit/package-value';
    const ROTATION_START = Date.parse('2026-01-22T00:00:00+08:00');
    const DAY_MS = 24 * 60 * 60 * 1000;
    const DAILY_REFRESH_OFFSET = 4 * 60 * 60 * 1000;

    // Legacy observed schedule, not derivable from ShopGoodsTable order. See data-contracts.md.
    const DAILY_ROTATION = [
        ['wpn_claym_0011', 'wpn_pistol_0004'], ['wpn_sword_0007', 'wpn_pistol_0006'],
        ['wpn_claym_0014', 'wpn_sword_0018'], ['wpn_funnel_0014', 'wpn_lance_0006'],
        ['wpn_funnel_0004', 'wpn_sword_0020'], ['wpn_lance_0004', 'wpn_sword_0018'],
        ['wpn_funnel_0005', 'wpn_pistol_0012'], ['wpn_sword_0005', 'wpn_claym_0015'],
        ['wpn_pistol_0012', 'wpn_sword_0020'], ['wpn_funnel_0005', 'wpn_claym_0012'],
        ['wpn_sword_0007', 'wpn_lance_0013'], ['wpn_claym_0011', 'wpn_lance_0006'],
        ['wpn_sword_0005', 'wpn_funnel_0012'], ['wpn_funnel_0007', 'wpn_claym_0014'],
        ['wpn_funnel_0007', 'wpn_sword_0015'], ['wpn_lance_0004', 'wpn_sword_0015'],
        ['wpn_pistol_0004', 'wpn_claym_0012'], ['wpn_funnel_0004', 'wpn_sword_0019'],
        ['wpn_funnel_0014', 'wpn_claym_0015'], ['wpn_pistol_0006', 'wpn_lance_0013'],
        ['wpn_funnel_0012', 'wpn_sword_0019']
    ];
    const state = {
        tables: null,
        channelUnlocks: new Map(),
        baseline: null,
        comparisonVersion: '',
        changes: { normal: {}, cash: {}, groups: {} },
        groups: [],
        weeklyCalendar: [],
        weeklyRotations: [],
        activeGroupId: '',
        activeShopId: '',
        activeGoodsId: '',
        arsenalEntries: new Map(),
        query: ''
    };

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
    }

    function gameText(ref, fallback) {
        return window.AKEV3.text(ref, fallback || '');
    }

    function parseGameText(value) {
        return gameTextHtml(value);
    }

    function currentLocale() {
        return window.akeI18n?.getLanguageInfo?.().htmlLang || 'zh-CN';
    }

    function showIds() {
        return window.akeData?.getConfig?.().showHidden === true;
    }

    function renderPoolContent(pool, poolContent) {
        if (!poolContent || !poolContent.list?.length) return '';
        const groups = new Map();
        poolContent.list.forEach(entry => {
            const rarity = state.tables.weapons[entry.itemId]?.rarity || 0;
            if (!groups.has(rarity)) groups.set(rarity, []);
            groups.get(rarity).push(entry);
        });
        const rarityNames = { 6: '六星', 5: '五星', 4: '四星', 3: '三星' };
        let html = `<div class="akeshop-pool-content"><b>${parseGameText(gameText(pool?.name, showIds() ? pool?.id : t('weaponClaim')))}</b>`;
        const entries = Array.from(groups.entries()).sort((a, b) => b[0] - a[0]);
        entries.forEach(([rarity, items], idx) => {
            const isFirst = idx === 0;
            const label = rarityNames[rarity] || `${rarity}星`;
            const rows = items.map(entry => {
                const weaponId = entry.itemId;
                const weight = entry.randomWeight;
                return `<div class="akeshop-pool-row">${weaponIconCell(weaponId)}<span class="akeshop-pool-weight">${escapeHtml(String(weight))}</span></div>`;
            }).join('');
            if (isFirst) {
                html += `<div class="akeshop-pool-rarity"><span>${escapeHtml(label)}</span><div class="akeshop-pool-items">${rows}</div></div>`;
            } else {
                html += `<details class="ake-ui-details akeshop-pool-rarity">
                    <summary><span>${escapeHtml(label)} <small>(${items.length})</small></span>${window.AKEUI.icon('disclosure').outerHTML}</summary>
                    <div class="ake-ui-details__body"><div class="akeshop-pool-items">${rows}</div></div>
                </details>`;
            }
        });
        html += '</div>';
        return html;
    }

    function configuredRange(timeId) {
        if (!timeId) return '';
        const { open, close } = cnRange(state.tables.times, timeId);
        return formatCnRange(open, close);
    }

    function formatNumber(value) {
        return new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: 2 }).format(Number(value || 0));
    }

    function itemInfo(itemId) {
        return state.tables.items[itemId] || { id: itemId, name: { text: itemId }, iconId: '' };
    }

    function resolveReward(rewardId) {
        const reward = state.tables.rewards[rewardId];
        if (!reward) return [];
        return (reward.itemBundles || []).map(bundle => ({
            id: bundle.id,
            count: bundle.count,
            item: itemInfo(bundle.id)
        }));
    }

    function rewardSearchText(items) {
        return items.map(entry => `${entry.id} ${gameText(entry.item.name, entry.id)}`).join(' ');
    }

    function rewardContents(tables, id) {
        return (tables.rewards?.[id]?.itemBundles || []).map(item => [item.id, item.count]);
    }

    function visibleConditions(row) {
        return [gameText(row.lockDesc), ...conditionRows(row).map(condition => gameText(condition.desc)).filter(Boolean)];
    }

    function normalGoodsSignature(tables, goodsId) {
        const goods = tables.goods?.[goodsId];
        if (!goods) return '';
        const { current, original, discountPercent } = shopGoodsPrice(goods);
        const pool = tables.weaponPools?.[goods.weaponGachaPoolId];
        const tag = tables.goodsTags?.[goods.goodsTagId] || tables.commonGoodsTags?.[goods.goodsTagId];
        return JSON.stringify([
            goods.moneyId, formatNumber(current), formatNumber(original), discountPercent || '',
            limitLabel({ goods }), visibleConditions(goods), gameText(tag?.tagName), rewardContents(tables, goods.rewardId),
            gameText(pool?.name), pool?.upWeaponIds?.[0], cnRange(tables.times, weeklyShopTimeId(goods)),
            cnRange(tables.times, pool?.clientTopTimeId)
        ]);
    }

    function cashGoodsSignature(tables, goodsId) {
        const goods = tables.cashGoods?.[goodsId];
        if (!goods) return '';
        const meta = tables.cashGoodsMeta?.[goodsId] || {};
        const product = { goods, meta, kind: 'cash' };
        const monthly = tables.monthlyRewards?.[goodsId];
        const sale = tables.salePeriods.get(goodsId);
        return JSON.stringify([
            gameText(goods.goodsName), cashAmount(product), limitLabel(product), visibleConditions(goods),
            rewardContents(tables, goods.rewardId), rewardContents(tables, tables.cashRecharge?.[goodsId]?.bonusRewardId),
            [1, 2, 3].filter(i => monthly?.['rewardId' + i]).map(i => [monthly['rewardId' + i], monthly['rewardCount' + i]]),
            meta.hideInGame === true || tables.cashHidden?.[goodsId]?.hideInGame === true,
            gameText(tables.cashHints?.[goodsId]?.hintText), formatCnRange(sale?.open, sale?.close)
        ]);
    }

    function rawGroupProducts(group, tables) {
        if (group.shopGroupId === 'shop_pay_recommend') {
            return Object.values(tables.recommendations || {}).flatMap(row => {
                let ids = row.cashGoodsIdList || [];
                if (!ids.length && row.type === 'BattlePass') ids = tables.cashShops?.BP?.cashGoodsIds || [];
                return ids.map(id => ({ kind: tables.cashGoods?.[id] ? 'cash' : 'normal', id }));
            });
        }
        const cashGroup = tables.cashGroups?.[group.shopGroupId];
        if (cashGroup) return (cashGroup.cashShopIds || []).flatMap(shopId =>
            (tables.cashShops?.[shopId]?.cashGoodsIds || []).map(id => ({ kind: 'cash', id })));
        return (group.shopIds || []).flatMap(shopId =>
            (tables.shops?.[shopId]?.shopGoodsIds || []).map(id => ({ kind: 'normal', id })));
    }

    function groupSignature(group, tables) {
        if (!group) return '';
        const id = group.shopGroupId;
        const activity = groupActivity(group, tables)?.activity;
        const levels = Object.entries(tables.channels).filter(([, channel]) => channel.shopGroupId === id)
            .flatMap(([channelId, channel]) => Object.entries(channel.channelLevelMap || {})
                .filter(([, row]) => row.timeId)
                .map(([level, row]) => [channelId, level, cnRange(tables.times, row.timeId)]))
            .sort(([idA, a], [idB, b]) => idA.localeCompare(idB) || Number(a) - Number(b));
        return JSON.stringify([gameText(group.shopGroupName), group.shopGroupType, visibleConditions(group),
            cnRange(tables.times, activity?.timeId), levels]);
    }

    function prepareVersionChanges() {
        state.changes = { normal: {}, cash: {}, groups: {} };
        if (!state.baseline) return;
        const includeModified = window.akeData?.getConfig?.().showVersionChanges === true;
        const includeAdded = window.akeDataSource?.getState?.()?.comparison?.showAdded !== false;
        Object.keys(state.tables.goods).forEach(id => {
            if (!state.baseline.goods?.[id]) {
                if (includeAdded) state.changes.normal[id] = 'added';
            }
            else if (includeModified && normalGoodsSignature(state.tables, id) !== normalGoodsSignature(state.baseline, id)) state.changes.normal[id] = 'modified';
        });
        Object.keys(state.tables.cashGoods).forEach(id => {
            if (!state.baseline.cashGoods?.[id]) {
                if (includeAdded) state.changes.cash[id] = 'added';
            }
            else if (includeModified && cashGoodsSignature(state.tables, id) !== cashGoodsSignature(state.baseline, id)) state.changes.cash[id] = 'modified';
        });
        state.groups.forEach(group => {
            const baselineGroup = state.baseline.shopGroups?.[group.shopGroupId];
            const products = rawGroupProducts(group, state.tables);
            const previous = baselineGroup ? rawGroupProducts(baselineGroup, state.baseline) : [];
            const productKey = product => product.kind + '/' + product.id;
            const previousIds = new Set(previous.map(productKey));
            const currentIds = new Set(products.map(productKey));
            const added = includeAdded && (!baselineGroup || products.some(product => !previousIds.has(productKey(product))));
            const modified = includeModified && baselineGroup && (
                groupSignature(group, state.tables) !== groupSignature(baselineGroup, state.baseline) ||
                previous.some(product => !currentIds.has(productKey(product))) ||
                products.some(product => previousIds.has(productKey(product)) && state.changes[product.kind]?.[product.id] === 'modified')
            );
            state.changes.groups[group.shopGroupId] = { changeTypes: changeTypes(added, modified) };
        });
    }

    function conditionRows(row) {
        return Array.isArray(row?.unlockConditions)
            ? row.unlockConditions.filter(condition => condition?.conditionId || gameText(condition?.desc))
            : [];
    }

    function conditionSearchText(row) {
        const conditions = conditionRows(row).map(condition =>
            `${condition.conditionId || ''} ${gameText(condition.desc)}`);
        return `${conditions.join(' ')} ${gameText(row?.lockDesc)}`.trim();
    }

    function renderUnlockRequirements(row, label) {
        const hiddenDetails = label === 'group' || label === 'shop';
        if (hiddenDetails && !showIds()) return '';
        const conditions = conditionRows(row);
        const lockText = gameText(row?.lockDesc);
        if (!conditions.length && !lockText) return '';
        const revealIds = window.akeData?.getConfig?.().showHidden === true;
        const policy = typeof row?.isShowWhenLock === 'boolean'
            ? (row.isShowWhenLock ? t('unlock.visibleWhenUnmet', null, 'Shown when conditions are unmet') : t('unlock.hiddenWhenUnmet', null, 'Hidden when conditions are unmet'))
            : '';
        const conditionHtml = conditions.map(condition => {
            const id = condition.conditionId || '';
            const description = gameText(condition.desc);
            const visibleText = description ? parseGameText(description) : escapeHtml(revealIds ? id : t('unlock.unexposedCondition', null, 'Contains a condition not exposed by the configuration'));
            return `<div>${visibleText}${description && id && revealIds ? ` <small>${escapeHtml(id)}</small>` : ''}</div>`;
        }).join('');
        const scope = t(`unlock.scopes.${label}`, null, label);
        return `<div class="akeshop-note"><b>${escapeHtml(t('unlock.title', { scope }, `${scope} availability conditions`))}</b>${policy ? ` <small>${escapeHtml(policy)}</small>` : ''}
            ${lockText ? `<div>${parseGameText(lockText)}</div>` : ''}${conditionHtml}</div>`;
    }

    function normalProduct(goodsId, recommendation) {
        const goods = state.tables.goods[goodsId];
        if (!goods) return null;
        const rewards = resolveReward(goods.rewardId);
        const pool = goods.weaponGachaPoolId ? state.tables.weaponPools[goods.weaponGachaPoolId] : null;
        const poolContent = goods.weaponGachaPoolId ? state.tables.weaponPoolContents[goods.weaponGachaPoolId] : null;
        const weaponId = pool?.upWeaponIds?.[0] || '';
        const weapon = weaponId ? state.tables.weapons[weaponId] : null;
        const name = rewards.length
            ? rewards.map(entry => gameText(entry.item.name, entry.id)).join(' + ')
            : gameText(pool?.name, showIds() ? goods.goodsId : t('unknown'));
        const currency = itemInfo(goods.moneyId);
        const tag = state.tables.goodsTags[goods.goodsTagId] || state.tables.commonGoodsTags[goods.goodsTagId];
        return {
            id: goods.goodsId,
            kind: 'normal',
            name,
            goods,
            rewards,
            bonusRewards: [],
            monthlyRewards: [],
            pool,
            poolContent,
            weapon,
            currency,
            tagName: gameText(tag?.tagName),
            hint: '',
            recommendation,
            hidden: false,
            previous: state.changes.normal[goodsId] === 'modified' ? state.baseline.goods[goodsId] : undefined,
            changeType: state.changes.normal[goodsId] || '',
            changeBaseVersion: state.comparisonVersion,
            searchText: `${goods.goodsId} ${name} ${goods.moneyId} ${gameText(currency.name)} ${rewardSearchText(rewards)} ${recommendation?.name || ''} ${conditionSearchText(goods)}`.toLowerCase()
        };
    }

    function cashProduct(goodsId, recommendation) {
        const goods = state.tables.cashGoods[goodsId];
        if (!goods) return null;
        const meta = state.tables.cashGoodsMeta[goodsId] || {};
        const hideRow = state.tables.cashHidden[goodsId] || {};
        const rewards = resolveReward(goods.rewardId);
        const recharge = state.tables.cashRecharge[goodsId];
        const bonusRewards = resolveReward(recharge?.bonusRewardId);
        const monthly = state.tables.monthlyRewards[goodsId];
        const monthlyRewards = monthly ? [1, 2, 3].filter(index => monthly[`rewardId${index}`]).map(index => ({
            id: monthly[`rewardId${index}`],
            count: monthly[`rewardCount${index}`],
            item: itemInfo(monthly[`rewardId${index}`])
        })) : [];
        const hint = gameText(state.tables.cashHints[goodsId]?.hintText);
        const hidden = meta.hideInGame === true || hideRow.hideInGame === true;
        const salePeriod = state.tables.salePeriods.get(goodsId);
        return {
            id: goods.cashGoodsId,
            kind: 'cash',
            name: gameText(goods.goodsName, showIds() ? goods.cashGoodsId : t('unknown')),
            goods,
            meta,
            rewards,
            bonusRewards,
            monthlyRewards,
            hint,
            hidden,
            salePeriod,
            recommendation,
            previous: state.changes.cash[goodsId] === 'modified' ? {
                goods: state.baseline.cashGoods[goodsId], meta: state.baseline.cashGoodsMeta?.[goodsId] || {}
            } : undefined,
            changeType: state.changes.cash[goodsId] || '',
            changeBaseVersion: state.comparisonVersion,
            searchText: `${goods.cashGoodsId} ${gameText(goods.goodsName)} ${rewardSearchText(rewards)} ${recommendation?.name || ''} ${conditionSearchText(goods)}`.toLowerCase()
        };
    }

    function shouldShowProduct(product) {
        return product && (showIds() || (!product.hidden && !cashShopExpired(product.salePeriod)));
    }

    function shopDisplayName(shop, idField) {
        const sid = shop[idField];
        const override = t(`shopNames.${sid}`, null, '');
        if (override) return override;
        return gameText(shop.shopName, showIds() ? sid : t('unknown'));
    }

    function normalShops(group) {
        return (group.shopIds || []).map(shopId => state.tables.shops[shopId]).filter(Boolean).map(shop => ({
            id: shop.shopId,
            name: shopDisplayName(shop, 'shopId'),
            raw: shop,
            products: (shop.shopGoodsIds || []).map(id => normalProduct(id)).filter(shouldShowProduct)
                .sort(compareChanges)
        }));
    }

    function cashShops(group) {
        const cashGroup = state.tables.cashGroups[group.shopGroupId];
        return (cashGroup?.cashShopIds || []).map(shopId => state.tables.cashShops[shopId]).filter(Boolean).map(shop => ({
            id: shop.cashShopId,
            name: shopDisplayName(shop, 'cashShopId'),
            raw: shop,
            products: (shop.cashGoodsIds || []).map(id => cashProduct(id)).filter(shouldShowProduct)
                .sort(compareChanges)
        }));
    }

    function recommendationShop() {
        const products = [];
        Object.values(state.tables.recommendations).sort((a, b) => (a.priority || 0) - (b.priority || 0)).forEach(row => {
            const recommendation = { id: row.id, name: gameText(row.name, showIds() ? row.id : t('unknown')), type: row.type };
            let ids = row.cashGoodsIdList || [];
            if (!ids.length && row.type === 'BattlePass') ids = state.tables.cashShops.BP?.cashGoodsIds || [];
            ids.forEach(id => {
                const product = state.tables.cashGoods[id]
                    ? cashProduct(id, recommendation)
                    : normalProduct(id, recommendation);
                if (shouldShowProduct(product)) products.push(product);
            });
        });
        products.sort(compareChanges);
        return [{ id: 'recommendations', name: t('recommendations'), raw: {}, products }];
    }

    function rotationProduct(shopId, weaponId) {
        const candidates = (state.tables.shops[shopId]?.shopGoodsIds || []).map(normalProduct).filter(product =>
            product?.rewards?.some(reward => reward.id === weaponId));
        candidates.sort(compareChanges);
        return candidates[0] || null;
    }

    function prepareWeeklyRotations() {
        const goodsIds = state.tables.shops.shop_pay_weapon_weekly?.shopGoodsIds || [];
        const goodsByPeriod = new Map();
        for (const timeId of Object.keys(state.tables.times)) {
            if (/^time_weapon_shop_week_\d+_\d+_\d+$/.test(timeId)) goodsByPeriod.set(timeId, []);
        }
        for (const goodsId of goodsIds) {
            const timeId = weeklyShopTimeId(state.tables.goods[goodsId]);
            if (!timeId) continue;
            if (!goodsByPeriod.has(timeId)) goodsByPeriod.set(timeId, []);
            goodsByPeriod.get(timeId).push(goodsId);
        }
        state.weeklyCalendar = Array.from(goodsByPeriod, ([timeId, goodsIds]) => {
            const { open, close } = cnRange(state.tables.times, timeId);
            const weaponIds = goodsIds.flatMap(id => state.tables.rewards[state.tables.goods[id].rewardId]?.itemBundles || [])
                .map(bundle => bundle.id).filter(id => state.tables.weapons[id]);
            return { timeId, goodsIds, weaponIds, open, close,
                start: cnTimestamp(open), end: cnTimestamp(close) };
        }).sort((a, b) => a.timeId.localeCompare(b.timeId, 'en', { numeric: true }));
        state.weeklyRotations = state.weeklyCalendar.filter(period => Number.isFinite(period.start)).sort((a, b) => a.start - b.start);
    }

    function rotationState(now = Date.now()) {
        const dayIndex = Math.floor((now - DAILY_REFRESH_OFFSET - ROTATION_START) / DAY_MS);
        const dailyIndex = dayIndex >= 0 ? dayIndex % DAILY_ROTATION.length : -1;
        const current = state.weeklyRotations.findLast(period => period.start <= now
            && (!period.close || now < period.end));
        const next = state.weeklyRotations.find(period => period.start > now);
        const dailyIds = dailyIndex >= 0 ? DAILY_ROTATION[dailyIndex] : [];
        return { dayIndex, dailyIndex, current, next, dailyIds };
    }

    function weeklyProducts(period) {
        return (period?.goodsIds || []).map(id => {
            const product = normalProduct(id);
            if (product) product.rarity = state.tables.weapons[product.rewards[0]?.id]?.rarity;
            return product;
        }).filter(Boolean).sort((a, b) => (b.rarity || 0) - (a.rarity || 0));
    }

    function rotationShop() {
        const rotation = rotationState();
        const weekly = weeklyProducts(rotation.current);
        const daily = rotation.dailyIds.map(id => rotationProduct('shop_pay_weapon_daily', id)).filter(Boolean);
        return {
            id: 'shop_pay_weapon_rotation',
            name: t('rotation.title'),
            kind: 'rotation',
            raw: {},
            rotation,
            weekly,
            daily,
            products: [...weekly, ...daily]
        };
    }

    function shopsForGroup(group) {
        const shops = group.shopGroupId === 'shop_pay_recommend' ? recommendationShop()
            : state.tables.cashGroups[group.shopGroupId] ? cashShops(group) : normalShops(group);
        if (group.shopGroupId === 'shop_pay_weapon') shops.unshift(rotationShop());
        return shops.map(shop => ({
            ...shop,
            changeTypes: changeTypes(shop.products.some(product => product.changeType === 'added'),
                shop.products.some(product => product.changeType === 'modified'))
        })).sort(compareChanges);
    }

    function groupType(group) {
        if (group.shopGroupId === 'shop_pay_recommend') return t('groupTypes.recommend');
        if (state.tables.cashGroups[group.shopGroupId]) return t('groupTypes.cash');
        return t(`groupTypes.type${group.shopGroupType}`, null, t('groupTypes.other'));
    }

    function groupActivity(group, tables) {
        const additional = Object.values(tables.activityShop).find(row => row.shopGroupId === group.shopGroupId);
        return additional && { activityId: additional.activityId, activity: tables.activities[additional.activityId] || {} };
    }

    function groupContext(group) {
        const rows = [];
        const associated = groupActivity(group, state.tables);
        if (associated) {
            const { activity, activityId } = associated;
            const range = configuredRange(activity.timeId);
            rows.push({ label: t('context.activity'), value: gameText(activity.name, showIds() ? activityId : t('unknown')), route: { plugin: 'v3_activity', id: activityId } });
            if (range) rows.push({
                label: t('context.openTime'),
                value: range
            });
        }
        const domain = state.tables.groupDomains[group.shopGroupId];
        if (domain) {
            const domainRow = Object.values(state.tables.domains).find(row => row.domainShopGroupId === group.shopGroupId);
            rows.push({ label: t('context.domain'), value: gameText(domainRow?.domainName, showIds() ? domain.domainId : t('unknown')), route: { plugin: 'region', id: domain.domainId } });
        }
        const channels = Object.values(state.tables.channels).filter(row => row.shopGroupId === group.shopGroupId);
        if (channels.length) rows.push({
            label: t('context.channels'),
            value: channels.map(row => gameText(row.channelName, showIds() ? row.levelId : t('unknown'))).join(t('separator'))
        });
        return rows;
    }

    function prepareChannelUnlocks() {
        const unlocks = new Map();
        Object.entries(state.tables.channels).forEach(([channelId, channel]) => {
            const firstLevelByGoods = new Map();
            Object.entries(channel.channelLevelMap || {}).forEach(([level, levelRow]) => {
                (levelRow.newGoodsList || []).forEach(goodsId => {
                    const numericLevel = Number(level);
                    const previous = firstLevelByGoods.get(goodsId);
                    if (!previous || numericLevel < previous) firstLevelByGoods.set(goodsId, numericLevel);
                });
            });
            firstLevelByGoods.forEach((level, goodsId) => {
                if (!unlocks.has(goodsId)) unlocks.set(goodsId, []);
                unlocks.get(goodsId).push({ channelId, channel, level });
            });
        });
        unlocks.forEach(entries => entries.sort((left, right) =>
            gameText(left.channel.channelName, left.channel.levelId || left.channelId)
                .localeCompare(gameText(right.channel.channelName, right.channel.levelId || right.channelId), currentLocale())
            || left.level - right.level));
        state.channelUnlocks = unlocks;
    }

    function renderChannelUnlocks(product) {
        const entries = state.channelUnlocks.get(product.id) || [];
        if (!entries.length) return '';
        return `<span class="akeshop-channel-unlocks">${entries.map(entry => {
            const name = gameText(entry.channel.channelName, showIds() ? entry.channel.levelId || entry.channelId : t('unknown'));
            const when = configuredRange(entry.channel.channelLevelMap?.[entry.level]?.timeId);
            return `<span>${escapeHtml(t('channel.goodsUnlock', { name, level: entry.level }))}${when ? ' · ' + escapeHtml(when) : ''}</span>`;
        }).join('')}</span>`;
    }

    function renderChannelTimeline(group) {
        const channels = Object.entries(state.tables.channels)
            .filter(([, row]) => row.shopGroupId === group.shopGroupId);
        if (!channels.length) return '';
        const hasTime = channels.some(([, channel]) => Object.values(channel.channelLevelMap || {}).some(row => configuredRange(row.timeId)));
        const labels = {
            point: t('channel.point', null, 'Dispatch Point'),
            level: t('channel.level', null, 'Level'),
            ...(hasTime ? { time: t('context.openTime') } : {}),
            cost: t('channel.upgradeCost', null, 'Upgrade Cost')
        };
        const cell = (key, html) => `<td role="cell"${html ? '' : ' data-empty'}><span class="akeshop-channel-label" aria-hidden="true">${escapeHtml(labels[key])}</span>${html || '—'}</td>`;
        const rows = channels.flatMap(([channelId, channel]) =>
            Object.entries(channel.channelLevelMap || {})
                .sort(([left], [right]) => Number(left) - Number(right))
                .map(([level, levelRow]) => {
                    const costs = (levelRow.costItemIdList || []).map((itemId, index) => {
                        const item = itemInfo(itemId);
                        return linkedMaterial(itemId, item, levelRow.costItemNumList?.[index]);
                    });
                    const channelName = gameText(channel.channelName, showIds() ? channel.levelId || channelId : t('unknown'));
                    return `<tr role="row"><th scope="row" role="rowheader">${gameTextHtml(channelName)}${showIds() ? `<small class="akeshop-shop-id">${escapeHtml(channelId)}</small>` : ''}</th>
                        ${cell('level', escapeHtml(level))}
                        ${hasTime ? cell('time', escapeHtml(configuredRange(levelRow.timeId))) : ''}
                        ${cell('cost', `<div class="ake-ui-material__items">${costs.length ? costs.join('') : escapeHtml(t('channel.none', null, 'None'))}</div>`)}
                    </tr>`;
                }));
        return `<details class="ake-ui-details akeshop-channel-details">
            <summary><span class="akeshop-channel-heading">${escapeHtml(t('channel.title', null, 'Regional Dispatch Levels'))}
                <small>${escapeHtml(t('channel.count', { count: channels.length }, `${channels.length} dispatch points`))}</small>
            </span>${window.AKEUI.icon('disclosure').outerHTML}</summary>
            <div class="ake-ui-details__body"><div class="ake-ui-table-shell" data-variant="embedded">
                <table class="ake-ui-table" role="table"><thead role="rowgroup"><tr role="row">
                    ${Object.values(labels).map(label => `<th scope="col" role="columnheader">${escapeHtml(label)}</th>`).join('')}
                </tr></thead><tbody role="rowgroup">${rows.join('')}</tbody></table>
            </div></div>
        </details>`;
    }

    function matches(product) {
        return !state.query || window.AKEModuleSearch.matches(product.searchText, state.query);
    }

    function groupMatches(group) {
        if (!state.query) return true;
        const ownText = `${group.shopGroupId} ${gameText(group.shopGroupName)} ${groupType(group)} ${conditionSearchText(group)}`.toLowerCase();
        return window.AKEModuleSearch.matches(ownText, state.query) || shopsForGroup(group).some(shop =>
            window.AKEModuleSearch.matches(`${shop.id} ${shop.name} ${conditionSearchText(shop.raw)}`, state.query) || shop.products.some(matches));
    }

    function productCount(group) {
        return shopsForGroup(group).reduce((sum, shop) => sum + shop.products.length, 0);
    }

    function changeTag(changeType) {
        if (!changeType) return '';
        const label = window.akeData?.t(
            changeType === 'added' ? 'versionDiff.added' : 'versionDiff.modified',
            null,
            changeType === 'added' ? '新增' : '修改'
        ) || (changeType === 'added' ? '新增' : '修改');
        return window.AKEUI.badge({ label, tone: changeType, className: 'ake-ui-badge--change' })?.outerHTML || '';
    }

    function changeTabBadge(changeType) {
        if (!changeType) return '';
        const label = changeType === 'added' ? '新' : '改';
        return `<span class="ake-ui-badge" data-tone="${changeType}">${label}</span>`;
    }

    function compareGroups(a, b) {
        const aChange = state.changes.groups[a.shopGroupId];
        const bChange = state.changes.groups[b.shopGroupId];
        const aWeapon = a.shopGroupId === 'shop_pay_weapon';
        const bWeapon = b.shopGroupId === 'shop_pay_weapon';
        return compareChanges(aChange, bChange) || Number(bWeapon) - Number(aWeapon) || a.sourceOrder - b.sourceOrder;
    }

    function groupDirectoryItem(group) {
        const active = group.shopGroupId === state.activeGroupId;
        return window.AKEUI.directoryItem({
            layout: 'entity',
            title: gameText(group.shopGroupName, showIds() ? group.shopGroupId : t('unknown')),
            plugin: MODULE_ID,
            shortcutId: group.shopGroupId,
            subtitle: groupType(group),
            count: productCount(group),
            active,
            attributes: { 'data-group-id': group.shopGroupId, ...changeAttributes(state.changes.groups[group.shopGroupId]) }
        });
    }

    function renderGroupLists() {
        const visible = state.groups.filter(groupMatches).sort(compareGroups);
        if (!visible.length) {
            const empty = `<div class="ake-ui-state" data-state="empty" data-density="compact">${escapeHtml(t('noMatches'))}</div>`;
            list.innerHTML = empty;
            return;
        }
        list.replaceChildren(...visible.map(groupDirectoryItem));
    }

    function rewardRows(items) {
        if (!items.length) return '';
        const rows = items.map(entry => linkedMaterial(entry.id, entry.item, entry.count, 'akeshop-reward'));
        return `<div class="ake-ui-material__items akeshop-rewards">${rows.join('')}</div>`;
    }

    function materialAppearance(iconId, rarity) {
        return {
            icon: iconId ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${encodeURIComponent(iconId)}.png` : '',
            rarity
        };
    }

    function linkedMaterial(id, item, count, className) {
        const name = gameText(item.name, showIds() ? id : t('unknown'));
        const link = window.AKEUI.entryLink({ plugin: 'v3_item', id, label: name });
        const node = window.AKEUI.materialItem({
            variant: 'compact',
            element: link ? 'a' : 'span',
            className,
            attributes: Object.fromEntries(Array.from(link?.attributes || [], attr => [attr.name, attr.value])),
            ...materialAppearance(item.iconId, item.rarity),
            name,
            count: formatNumber(count),
            description: name
        });
        return node?.outerHTML || '';
    }

    function refreshLabel(type) {
        const known = { 0: 'none', 1: 'daily', 2: 'weekly', 3: 'monthly', 4: 'pool', 5: 'subVersion', 6: 'byTime' };
        const enumNames = { 0: 'Forever', 1: 'Daily', 2: 'Weekly', 3: 'Monthly', 4: 'WeaponGacha', 5: 'SubVersion', 6: 'ByTimeId' };
        const fallback = t('refresh.unknown', { type: enumNames[type] || type }, String(type));
        return t(`refresh.${known[type] || 'unknown'}`, { type }, fallback);
    }

    function normalPrice(product) {
        const goods = product.goods;
        const { current, original, discountPercent } = shopGoodsPrice(goods);
        const previous = product.previous?.moneyId === goods.moneyId && product.previous
            ? shopGoodsPrice(product.previous).current : undefined;
        const currencyName = gameText(product.currency.name, showIds() ? goods.moneyId : t('unknown'));
        const currencyIcon = window.AKEUI.materialItem({ variant: 'compact', ...materialAppearance(product.currency.iconId, product.currency.rarity) });
        return window.AKEUI.entryLinkHtml({ plugin: 'v3_item', id: goods.moneyId, label: currencyName, className: 'akeshop-price', contentHtml: `
            ${currencyIcon?.outerHTML || ''}
            ${original ? `<del>${formatNumber(original)}</del>` : ''}<strong>${fieldHtml(previous, current, formatNumber)}</strong><span>${gameTextHtml(currencyName)}</span>
            ${discountPercent ? `<em>-${discountPercent}%</em>` : ''}
        ` });
    }

    function cashAmount(product) {
        const goods = product.goods;
        const isFree = product.meta.isFree === true || (!Number(goods.priceCNY) && !Number(goods.priceUSD));
        if (isFree) return escapeHtml(t('free'));
        const parts = [];
        if (Number(goods.priceCNY) > 0) parts.push(`¥${formatNumber(goods.priceCNY)}`);
        if (Number(goods.priceUSD) > 0) parts.push(`$${formatNumber(goods.priceUSD)}`);
        return parts.join(' / ');
    }

    function cashPrice(product) {
        return `<div class="akeshop-price"><strong>${fieldHtml(product.previous, product, cashAmount)}</strong></div>`;
    }

    function productIcon(product) {
        if (product.poolContent?.list?.length) {
            let bestWeaponId = '';
            let bestWeight = -1;
            product.poolContent.list.forEach(entry => {
                const rarity = state.tables.weapons[entry.itemId]?.rarity || 0;
                if (rarity === 6 && entry.randomWeight > bestWeight) {
                    bestWeight = entry.randomWeight;
                    bestWeaponId = entry.itemId;
                }
            });
            if (bestWeaponId) {
                const item = state.tables.items[bestWeaponId];
                return materialAppearance(item?.iconId || bestWeaponId, item?.rarity ?? state.tables.weapons[bestWeaponId]?.rarity);
            }
        }
        const rewardItem = product.rewards[0]?.item;
        return rewardItem?.iconId
            ? materialAppearance(rewardItem.iconId, rewardItem.rarity)
            : materialAppearance(product.weapon?.iconId, product.weapon?.rarity);
    }

    function limitLabel(product) {
        if (product.kind === 'cash') {
            const count = Number(product.meta.availCount || 0);
            return count > 0
                ? t('limitWithRefresh', { count, refresh: refreshLabel(product.meta.availRefresh) })
                : t('unlimited');
        }
        const count = Number(product.goods.limitCount || 0);
        return count > 0
            ? t('limitWithRefresh', { count, refresh: refreshLabel(product.goods.limitCountRefreshType) })
            : t('unlimited');
    }

    function renderProduct(product) {
        const media = window.AKEUI.materialItem({ variant: 'square', ...productIcon(product) });
        const singleReward = product.kind === 'normal' && product.rewards.length === 1;
        const badges = [];
        if (product.tagName) badges.push(product.tagName);
        if (product.recommendation?.name) badges.push(product.recommendation.name);
        if (product.hidden) badges.push(t('hidden'));
        if (product.pool) badges.push(t('weaponClaim'));
        const exchangeRange = configuredRange(weeklyShopTimeId(product.goods));
        const topRange = configuredRange(product.pool?.clientTopTimeId);
        const saleRange = product.salePeriod && formatCnRange(product.salePeriod.open, product.salePeriod.close);
        const now = Date.now();
        const quotaPeriod = product.meta?.availRefresh === 5 && state.tables.versionPeriods.find(period => period.start <= now && now < period.end);
        const changeHtml = changeTag(product.changeType);
        const targetId = product.weapon ? (product.pool?.upWeaponIds?.[0] || '') : (product.rewards.length === 1 ? product.rewards[0].id : '');
        const targetPlugin = targetId && state.tables.weapons[targetId] ? 'v3_weapon' : 'v3_item';
        const bannerLink = product.pool ? window.AKEUI.entryLinkHtml({
            plugin: 'v3_gacha', id: gachaEntryId('weapon', product.goods.weaponGachaPoolId),
            label: product.name, content: t('viewGacha'), className: 'akeshop-banner-link'
        }) : '';
        const card = window.AKEUI.card({
            density: 'regular',
            media,
            header: { title: product.name, id: showIds() ? product.id : '', badges },
            attributes: { 'data-card-kind': 'shop-product' }
        });
        if (product.hidden) card.classList.add('is-hidden');
        if (product.pool && product.id === state.activeGoodsId) card.classList.add('akeshop-focused-product');
        if (changeHtml) card.insertAdjacentHTML('afterbegin', changeHtml);
        if (targetId) {
            const title = card.querySelector('.ake-ui-card__title');
            title.replaceChildren(window.AKEUI.entryLink({ plugin: targetPlugin, id: targetId, label: product.name }));
        }
        if (singleReward) card.querySelector('.ake-ui-card__title').insertAdjacentHTML('beforeend', ` <small class="akeshop-yield">×${formatNumber(product.rewards[0].count)}</small>`);
        card.querySelector('.ake-ui-card__content').insertAdjacentHTML('beforeend', `
            ${product.kind === 'cash' ? cashPrice(product) : normalPrice(product)}
            ${singleReward ? '' : rewardRows(product.rewards)}
            ${!product.rewards.length && !product.pool ? `<div class="akeshop-note">${escapeHtml(t('rewardUnlisted'))}</div>` : ''}
            ${product.bonusRewards.length ? `<div class="akeshop-subtitle">${escapeHtml(t('bonusReward'))}</div>${rewardRows(product.bonusRewards)}` : ''}
            ${product.monthlyRewards.length ? `<div class="akeshop-subtitle">${escapeHtml(t('monthlyReward'))}</div>${rewardRows(product.monthlyRewards)}` : ''}
            ${product.pool ? renderPoolContent(product.pool, product.poolContent) : ''}
            ${product.hint ? `<div class="akeshop-note">${parseGameText(product.hint)}</div>` : ''}
            ${saleRange ? `<div class="akeshop-note">${escapeHtml(t('schedule.sale', { range: saleRange }))}</div>` : ''}
            ${quotaPeriod ? `<div class="akeshop-note">${escapeHtml(t('schedule.versionQuota', { range: formatCnRange(quotaPeriod.open, quotaPeriod.close) }))}</div>` : ''}
            ${exchangeRange ? `<div class="akeshop-note">${escapeHtml(t('schedule.exchange', { range: exchangeRange }))}</div>` : ''}
            ${topRange ? `<div class="akeshop-note">${escapeHtml(t('schedule.featured', { range: topRange }))}</div>` : ''}
            ${renderUnlockRequirements(product.goods, 'goods')}
            <footer class="ake-ui-card__footer"><span>${escapeHtml(limitLabel(product))}</span>${bannerLink}${renderChannelUnlocks(product)}</footer>`);
        return card.outerHTML;
    }

    function renderRotationSection(products, sectionKey, nextProducts, deadline, label, periodSummary = '') {
        const sectionTitle = t(`rotation.${sectionKey}`);
        const hasNext = nextProducts && nextProducts.length;
        return `<div class="akeshop-rotation-section">
            <div class="akeshop-rotation-head">
                <h3 class="akeshop-rotation-title">${escapeHtml(sectionTitle)}</h3>
                ${Number.isFinite(deadline) ? `<span class="akeshop-countdown-inline"><span class="akeshop-cd-label">${escapeHtml(t(label))}</span> <strong data-deadline="${deadline}"></strong></span>` : ''}
            </div>
            ${periodSummary ? `<div class="akeshop-note">${escapeHtml(periodSummary)}</div>` : ''}
            <div class="ake-ui-card-grid" data-size="wide">${products.map(renderProduct).join('')}</div>
            ${hasNext ? `<details class="ake-ui-details akeshop-next-details">
                <summary><span>${escapeHtml(t('rotation.nextBatch'))}</span>${window.AKEUI.icon('disclosure').outerHTML}</summary>
                <div class="ake-ui-details__body">
                    <div class="ake-ui-card-grid" data-size="wide">${nextProducts.map(renderProduct).join('')}</div>
                </div>
            </details>` : ''}
        </div>`;
    }

    let countdownTimer = null;

    function nextDailyRefresh(dayIndex) {
        return ROTATION_START + DAILY_REFRESH_OFFSET + (dayIndex + 1) * DAY_MS;
    }

    function formatCountdown(seconds) {
        if (seconds <= 0) return '00:00:00:00';
        const d = Math.floor(seconds / 86400);
        const h = Math.floor((seconds % 86400) / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        return `${String(d).padStart(2, '0')}:${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }

    function startCountdown() {
        stopCountdown();
        function tick() {
            const el = document.getElementById('akeShopCountdown');
            if (!el) { stopCountdown(); return; }
            const now = Date.now();
            if (Number(el.dataset.updateAt) <= now) {
                renderDetail();
                return;
            }
            for (const clock of el.querySelectorAll('[data-deadline]')) {
                clock.textContent = formatCountdown(Math.ceil((Number(clock.dataset.deadline) - now) / 1000));
            }
        }
        countdownTimer = setInterval(tick, 1000);
        tick();
    }

    function stopCountdown() {
        if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
    }

    let saleRefreshTimer;
    let moduleActive = true;
    function scheduleSaleRefresh() {
        clearTimeout(saleRefreshTimer);
        if (!moduleActive || !state.tables || !root.isConnected) return;
        const now = Date.now();
        let next = Infinity;
        for (const period of state.tables.salePeriods.values()) {
            const end = cnTimestamp(period.close);
            if (end > now && end < next) next = end;
        }
        for (const { start, end } of state.tables.versionPeriods) {
            if (start > now) next = Math.min(next, start);
            if (end > now) next = Math.min(next, end);
        }
        if (Number.isFinite(next)) {
            saleRefreshTimer = setTimeout(() => {
                if (Date.now() >= next) {
                    renderGroupLists();
                    renderDetail();
                }
                scheduleSaleRefresh();
            }, Math.min(next - now, 2147483647));
        }
    }

    function onModuleActivate(event) {
        if (event.detail?.moduleId !== MODULE_ID || !root.isConnected) return;
        moduleActive = true;
        if (state.groups.length) {
            renderGroupLists();
            renderDetail();
            scheduleSaleRefresh();
        }
    }

    function onModuleDeactivate(event) {
        if (event.detail?.moduleId !== MODULE_ID) return;
        moduleActive = false;
        clearTimeout(saleRefreshTimer);
        stopCountdown();
    }

    function nextBatchDaily(rot) {
        const nextIdx = (rot.dailyIndex + 1) % DAILY_ROTATION.length;
        return DAILY_ROTATION[nextIdx].filter(Boolean).map(id => rotationProduct('shop_pay_weapon_daily', id)).filter(Boolean);
    }

    const DAY_LABELS = ['rotation.thu', 'rotation.fri', 'rotation.sat', 'rotation.sun', 'rotation.mon', 'rotation.tue', 'rotation.wed'];

    function weaponIconCell(weaponId, range = '') {
        const item = state.tables.items[weaponId];
        const name = gameText(item?.name, showIds() ? weaponId : t('unknown'));
        const iconId = item?.iconId || weaponId;
        const title = range ? [name, t('schedule.weaponSale', { range }), window.akeI18n.t('gameTime.zone')].join('\n') : name;
        const tile = window.AKEUI.materialItem({
            variant: 'compact',
            ...materialAppearance(iconId, item?.rarity ?? state.tables.weapons[weaponId]?.rarity)
        });
        return window.AKEUI.entryLinkHtml({
            plugin: 'v3_weapon', id: weaponId, label: name, className: 'akeshop-rot-weapon', title,
            attributes: { 'aria-label': title },
            content: tile
        });
    }

    function renderRotationTable(rot) {
        const periods = state.weeklyCalendar;
        const rarities = new Set([6, 5]);
        for (const period of periods) {
            for (const id of period.weaponIds) rarities.add(state.tables.weapons[id].rarity);
        }
        const columns = [...rarities].sort((a, b) => b - a);
        const rarityTitle = rarity => rarity === 6 || rarity === 5 ? t('rotation.weekly' + rarity)
            : window.akeI18n.t('common.rarityStars', { rarity });
        const dateLabel = day => formatCnTime(ROTATION_START + day * DAY_MS).slice(0, 10).replaceAll('-', '/');
        const weekCount = Math.max(periods.length, Math.ceil((Math.max(0, rot.dayIndex) + DAILY_ROTATION.length) / 7));
        const rows = [];
        for (let week = 0; week < weekCount; week++) {
            const firstDay = week * 7;
            const period = periods[week];
            const range = period ? formatCnRange(period.open, period.close) : '';
            const weeklyCells = columns.map(rarity => {
                const weapons = (period?.weaponIds || []).filter(id => state.tables.weapons[id].rarity === rarity);
                return `<td>${weapons.map(id => weaponIconCell(id, range)).join('') || '—'}</td>`;
            });
            const dailyCells = DAY_LABELS.map((_, weekday) => {
                const day = firstDay + weekday;
                const range = formatCnRange(nextDailyRefresh(day - 1), nextDailyRefresh(day));
                const weapons = DAILY_ROTATION[day % DAILY_ROTATION.length];
                return `<td class="akeshop-rot-day${day === rot.dayIndex ? ' is-active' : ''}">${weapons.map(id => weaponIconCell(id, range)).join('')}</td>`;
            });
            rows.push(`<tr><th scope="row">${week + 1}</th><td>${dateLabel(firstDay)}</td><td>${dateLabel(firstDay + 6)}</td>${weeklyCells.join('')}${dailyCells.join('')}</tr>`);
        }

        return `<details class="ake-ui-details akeshop-rotation-full">
            <summary><span id="akeShopRotationTableTitle">${escapeHtml(t('rotation.fullTable'))}</span>${window.AKEUI.icon('disclosure').outerHTML}</summary>
            <div class="ake-ui-details__body"><div class="ake-ui-table-shell" data-variant="embedded" tabindex="0" role="region" aria-labelledby="akeShopRotationTableTitle"><table class="ake-ui-table"><thead>
            <tr><th colspan="${3 + columns.length}">${escapeHtml(t('rotation.weekly'))}</th><th colspan="7">${escapeHtml(t('rotation.dailyTitle'))}</th></tr>
            <tr><th scope="col">${escapeHtml(t('rotation.weekNumber'))}</th><th scope="col">${escapeHtml(t('rotation.startDate'))}</th><th scope="col">${escapeHtml(t('rotation.endDate'))}</th>
                ${columns.map(rarity => `<th scope="col">${escapeHtml(rarityTitle(rarity))}</th>`).join('')}${DAY_LABELS.map(key => `<th scope="col">${escapeHtml(t(key))}</th>`).join('')}</tr>
            </thead><tbody>${rows.join('')}</tbody></table></div></div>
        </details>`;
    }

    function renderRotation(shop) {
        const rot = shop.rotation;
        const dayEnd = nextDailyRefresh(rot.dayIndex);
        const weekEnd = rot.current?.end;
        const nextStart = rot.next?.start;
        const weekDeadline = Math.min(...[weekEnd, nextStart].filter(Number.isFinite));
        const boundaries = [dayEnd, weekEnd, nextStart].filter(Number.isFinite);
        const weekSummary = !rot.current ? t('schedule.noCurrent')
            : !shop.weekly.length ? formatCnRange(rot.current.open, rot.current.close) : '';
        return `<div id="akeShopCountdown" data-update-at="${Math.min(...boundaries)}">
            ${renderRotationSection(shop.weekly, 'weekly', weeklyProducts(rot.next), weekDeadline,
                rot.current ? 'rotation.refreshIn' : 'schedule.nextStarts', weekSummary)}
            ${renderRotationSection(shop.daily, 'daily', nextBatchDaily(rot), dayEnd, 'rotation.refreshIn')}
            ${renderRotationTable(rot)}</div>`;
    }

    function renderDetail() {
        const group = state.groups.find(row => row.shopGroupId === state.activeGroupId);
        if (!group) {
            content.innerHTML = `<div class="ake-ui-state" data-state="empty">${escapeHtml(t('selectGroup'))}</div>`;
            return;
        }
        const ownMatch = window.AKEModuleSearch.matches(`${group.shopGroupId} ${gameText(group.shopGroupName)} ${groupType(group)} ${conditionSearchText(group)}`, state.query);
        const shops = shopsForGroup(group).map(shop => ({
            ...shop,
            products: !state.query || ownMatch || window.AKEModuleSearch.matches(`${shop.id} ${shop.name} ${conditionSearchText(shop.raw)}`, state.query)
                ? shop.products
                : shop.products.filter(matches)
        })).filter(shop => !state.query || shop.products.length);
        if (!shops.some(shop => shop.id === state.activeShopId)) state.activeShopId = shops[0]?.id || '';
        const activeShop = shops.find(shop => shop.id === state.activeShopId);
        const contextRows = groupContext(group);
        const total = shops.reduce((sum, shop) => sum + shop.products.length, 0);
        const groupName = gameText(group.shopGroupName, showIds() ? group.shopGroupId : t('unknown'));
        const packageValueLink = group.shopGroupId === 'shop_pay_gift_pack'
            ? `<a class="akeshop-package-value-link" href="${PACKAGE_VALUE_URL}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('packageValueLink', null, 'View package value on Endfield Yituliu'))}</a>`
            : '';
        const groupHeader = window.AKEUI.detailHeader({
            className: 'akeshop-group-header',
            titleElement: 'h1',
            eyebrow: groupType(group),
            title: groupName,
            id: showIds() ? group.shopGroupId : '',
            badges: [{ label: t('goodsCount', { count: total }) }]
        });
        if (packageValueLink) groupHeader.insertAdjacentHTML('beforeend', packageValueLink);
        const shopTabs = shops.length > 1 ? window.AKEUI.tabs({
            variant: 'underline',
            role: 'group',
            label: groupName,
            items: shops.map(shop => ({
                label: shop.name,
                count: shop.products.length,
                active: shop.id === state.activeShopId,
                attributes: { 'data-shop-id': shop.id }
            }))
        }) : null;
        shopTabs?.classList.add('akeshop-shop-tabs');
        shopTabs?.querySelectorAll('[data-shop-id]').forEach(button => {
            const shop = shops.find(row => row.id === button.dataset.shopId);
            for (const type of shop?.changeTypes || []) button.insertAdjacentHTML('beforeend', changeTabBadge(type));
        });
        const rotationProductsHtml = activeShop?.kind === 'rotation'
            ? renderRotation(activeShop)
            : '';
        const shopPanel = shopTabs ? ' data-ake-tab-panel' : '';
        content.innerHTML = `${groupHeader.outerHTML}
        ${contextRows.length ? `<dl class="akeshop-context">${contextRows.map(row => `<div><dt>${escapeHtml(row.label)}</dt><dd>${row.route ? window.AKEUI.entryLinkHtml({ ...row.route, label: row.value, contentHtml: gameTextHtml(row.value) }) : gameTextHtml(row.value)}</dd></div>`).join('')}</dl>` : ''}
        ${renderUnlockRequirements(group, 'group')}
        ${renderChannelTimeline(group)}
        ${shopTabs?.outerHTML || ''}
        ${activeShop && activeShop.kind === 'rotation'
            ? `<section class="akeshop-shop-section"${shopPanel}><header><div><h2>${parseGameText(activeShop.name)}</h2></div><span>${escapeHtml(t('goodsCount', { count: activeShop.products.length }))}</span></header>${rotationProductsHtml}</section>`
            : activeShop ? `<section class="akeshop-shop-section"${shopPanel}><header><div><h2>${parseGameText(activeShop.name)}</h2>${showIds() ? `<small class="akeshop-shop-id">${escapeHtml(activeShop.id)}</small>` : ''}</div><span>${escapeHtml(t('goodsCount', { count: activeShop.products.length }))}</span></header>${renderUnlockRequirements(activeShop.raw, 'shop')}<div class="ake-ui-card-grid" data-size="wide">${activeShop.products.map(renderProduct).join('')}</div></section>` : `<div class="ake-ui-state" data-state="empty">${escapeHtml(t('noGoods'))}</div>`}`;
        if (activeShop?.kind === 'rotation') startCountdown(); else stopCountdown();
    }


    function selectGroup(groupId, updateUrl, product = null) {
        if (!state.groups.some(group => group.shopGroupId === groupId)) return false;
        const changed = state.activeGroupId !== groupId;
        state.activeGroupId = groupId;
        state.activeShopId = product?.shopId || '';
        state.activeGoodsId = product?.goodsId || '';
        if (product) state.query = search.value = '';
        renderGroupLists();
        renderDetail();
        if (changed) content.scrollTop = 0;
        closeDirectoryDrawer(root);
        if (updateUrl !== false) window.__akeRouter?.updateUrl?.(MODULE_ID, groupId);
        return true;
    }

    function selectInitialGroup() {
        state.query = search.value = '';
        if (selectGroup('shop_pay_weapon', false)) return;
        const first = state.groups.filter(groupMatches).sort(compareGroups)[0];
        if (first) selectGroup(first.shopGroupId, false);
        else renderGroupLists();
    }

    function selectEntry(id) {
        const product = state.arsenalEntries.get(id);
        if (!product) return selectGroup(id, false);
        if (!selectGroup(product.groupId, false, product)) return false;
        window.__akeRouter.updateUrl(MODULE_ID, id, { restoreScroll: false });
        requestAnimationFrame(() => {
            if (root.isConnected && state.activeGoodsId === product.goodsId) {
                content.querySelector('.akeshop-focused-product')?.scrollIntoView({ block: 'center', inline: 'nearest' });
            }
        });
        return true;
    }

    function clearProductFocus() {
        if (!state.activeGoodsId) return;
        state.activeGoodsId = '';
        window.__akeRouter.updateUrl(MODULE_ID, state.activeGroupId, { restoreScroll: false });
    }

    function onGroupClick(event) {
        const button = event.target.closest('[data-group-id]');
        if (button) selectGroup(button.dataset.groupId, true);
    }

    function remapShopTables(raw) {
        const tables = {
            shopGroups: raw.ShopGroupTable,
            shops: raw.ShopTable,
            goods: raw.ShopGoodsTable,
            rewards: raw.RewardTable,
            items: raw.ItemTable,
            goodsTags: raw.ShopGoodsTagTable,
            commonGoodsTags: raw.ShopGoodsTagCommonTable,
            groupDomains: raw.ShopGroupDomainTable,
            channels: raw.ShopChannelDevelopmentTable,
            domains: raw.DomainDataTable,
            activityShop: raw.ActivityShopAdditionalTable,
            activities: raw.ActivityTable,
            times: raw.TimeRangeTable,
            cashGroups: raw.CashShopGroupTable,
            cashShops: raw.CashShopTable,
            cashGoods: raw.CashShopGoodsTable,
            cashGoodsMeta: raw.GiftpackCashShopGoodsDataTable,
            cashHidden: raw.CashShopHideInGameTable,
            cashRecharge: raw.CashShopRechargeTable,
            cashHints: raw.CashShopHintTextTable,
            recommendations: raw.CashShopRecommendTable,
            monthlyRewards: raw.ShopMonthlyPassRewardTable,
            weaponPools: raw.GachaWeaponPoolTable,
            weaponPoolContents: raw.GachaWeaponPoolContentTable,
            weapons: raw.WeaponBasicTable
        };
        tables.salePeriods = new Map();
        tables.versionPeriods = Object.keys(tables.times).filter(key => /^time_version_v\d+d\d+$/.test(key)).map(key => {
            const period = cnRange(tables.times, key);
            return { ...period, start: cnTimestamp(period.open), end: cnTimestamp(period.close) };
        });
        for (const goods of Object.values(tables.cashGoods)) {
            const period = cashShopSalePeriod(goods, tables);
            if (period) tables.salePeriods.set(goods.cashGoodsId, period);
        }
        return tables;
    }

    async function load() {
        try {
            const names = [
                'ShopGroupTable', 'ShopTable', 'ShopGoodsTable', 'RewardTable', 'ItemTable',
                'ShopGoodsTagTable', 'ShopGoodsTagCommonTable', 'ShopGroupDomainTable', 'ShopChannelDevelopmentTable',
                'DomainDataTable', 'ActivityShopAdditionalTable', 'ActivityTable', 'TimeRangeTable',
                'CashShopGroupTable', 'CashShopTable', 'CashShopGoodsTable', 'GiftpackCashShopGoodsDataTable',
                'CashShopHideInGameTable', 'CashShopRechargeTable', 'CashShopHintTextTable', 'CashShopRecommendTable',
                'ShopMonthlyPassRewardTable', 'GachaWeaponPoolTable', 'GachaWeaponPoolContentTable', 'WeaponBasicTable'
            ];
            const loadTables = async version => {
                const loaded = await Promise.all(names.map(name => window.AKEV3.table(name, version)));
                return remapShopTables(Object.fromEntries(names.map((name, index) => [name, loaded[index]])));
            };
            const comparison = window.akeDataSource?.getState?.()?.comparison;
            const compare = comparison?.baseline &&
                (comparison.showAdded !== false || window.akeData?.getConfig?.().showVersionChanges === true);
            const [tables, baseline] = await Promise.all([
                loadTables(),
                compare ? loadTables(comparison.baseline).catch(error => {
                    console.warn('Failed to load baseline shop data for version diff', error);
                    return null;
                }) : null,
                window.configLoaded
            ]);
            state.tables = tables;
            state.arsenalEntries = arsenalShopIndex(state.tables.shopGroups, state.tables.shops, state.tables.goods).byEntry;
            prepareWeeklyRotations();
            prepareChannelUnlocks();
            state.groups = Object.values(state.tables.shopGroups);
            if (baseline) {
                state.comparisonVersion = comparison.baseline.id;
                state.baseline = baseline;
                prepareVersionChanges();
            }
            const deepId = pendingRouteId;
            pendingRouteId = null;
            if (deepId && !selectEntry(deepId)) window.__akeRouter?.onDeepLinkNotFound?.(deepId, false);
            if (!state.activeGroupId) selectInitialGroup();
            scheduleSaleRefresh();
        } catch (error) {
            console.error('Failed to load shop data', error);
            content.innerHTML = `<div class="ake-ui-state" data-state="error"><div><b>${escapeHtml(t('loadFailed'))}</b><span>${escapeHtml(error.message)}</span></div></div>`;
        }
    }

    function onConfigChanged() {
        if (!document.body.contains(root) || !state.tables) return;
        renderGroupLists();
        renderDetail();
    }

    list.addEventListener('click', onGroupClick);
    content.addEventListener('click', event => {
        const button = event.target.closest('[data-shop-id]');
        if (!button || button.dataset.shopId === state.activeShopId) return;
        const restoreFocus = document.activeElement === button;
        const scrollLeft = button.parentElement.scrollLeft;
        clearProductFocus();
        state.activeShopId = button.dataset.shopId;
        renderDetail();
        const activeButton = content.querySelector('.akeshop-shop-tabs .is-active');
        if (activeButton) {
            activeButton.parentElement.scrollLeft = scrollLeft;
            if (restoreFocus) activeButton.focus({ preventScroll: true });
        }
    });
    search.addEventListener('input', () => {
        clearProductFocus();
        state.query = search.value.trim().toLowerCase();
        renderGroupLists();
        renderDetail();
    });
    window.addEventListener('globalConfigChanged', onConfigChanged);
    window.addEventListener('ake:module-activate', onModuleActivate);
    window.addEventListener('ake:module-deactivate', onModuleDeactivate);
    window.__akeShopController = {
        getRotationDiagnostics() {
            if (!state.tables) return { state: 'not-loaded' };
            const known = new Set(DAILY_ROTATION.flat());
            const goodsIds = state.tables.shops.shop_pay_weapon_daily?.shopGoodsIds || [];
            const offered = new Set(goodsIds.flatMap(id => {
                const rewardId = state.tables.goods[id]?.rewardId;
                return (state.tables.rewards[rewardId]?.itemBundles || []).filter(row => state.tables.weapons[row.id]).map(row => row.id);
            }));
            const weeklyGoodsIds = state.tables.shops.shop_pay_weapon_weekly?.shopGoodsIds || [];
            const scheduled = new Set(state.weeklyRotations.flatMap(period => period.goodsIds));
            return { weeklyUnscheduledGoods: weeklyGoodsIds.filter(id => !scheduled.has(id)),
                weeklyPeriodsWithoutGoods: state.weeklyRotations.filter(period => !period.goodsIds.length).map(period => period.timeId),
                source: 'legacy-observed-schedule', start: new Date(ROTATION_START).toISOString(),
                unscheduledWeapons: [...offered].filter(id => !known.has(id)),
                unavailableWeapons: [...known].filter(id => !offered.has(id)) };
        },
        destroy() {
            moduleActive = false;
            clearTimeout(saleRefreshTimer);
            window.removeEventListener('globalConfigChanged', onConfigChanged);
            window.removeEventListener('ake:module-activate', onModuleActivate);
            window.removeEventListener('ake:module-deactivate', onModuleDeactivate);
            stopCountdown();
        }
    };
    const ready = load();
    window.AKEModuleOverview.registerHome(selectInitialGroup, ready);
    window.__akeRouter?.registerEntrySelector(MODULE_ID, selectEntry, ready);
}
