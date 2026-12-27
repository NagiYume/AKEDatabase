import { cnRange, cnTimestamp } from './game-time.js';

export function gachaEntryId(type, poolId) {
    return type + ':' + poolId;
}

// Follow the same group → shop → goods lists that the shop renders, including permanent arsenals.
export function arsenalShopIndex(groups, shops, goods) {
    const byEntry = new Map(), byPool = new Map();
    for (const group of Object.values(groups)) {
        for (const shopId of group.shopIds || []) {
            for (const goodsId of shops[shopId]?.shopGoodsIds || []) {
                const poolId = goods[goodsId]?.weaponGachaPoolId;
                if (!poolId) continue;
                const entryId = 'goods:' + goodsId;
                if (byEntry.has(entryId)) continue;
                byEntry.set(entryId, { groupId: group.shopGroupId, shopId, goodsId, poolId });
                if (!byPool.has(poolId)) byPool.set(poolId, []);
                byPool.get(poolId).push(entryId);
            }
        }
    }
    return { byEntry, byPool };
}

function jumpArgs(jump, phase) {
    if (jump?.phaseId !== phase || !jump.phaseArgs) return null;
    try {
        return typeof jump.phaseArgs === 'string' ? JSON.parse(jump.phaseArgs) : jump.phaseArgs;
    } catch {
        return null;
    }
}

export function gachaTrialActivity(pool, jumps, activities) {
    const id = jumpArgs(jumps[pool.trialActivityJumpId], 'ActivityCenter')?.activityId;
    return id && activities[id];
}

function addToIndex(index, key, value) {
    if (!index.has(key)) index.set(key, new Set());
    index.get(key).add(value);
}

// TextTable.ui_gacha_weapon_pool_tenweapons: one arsenal issue gives ten weapons.
// The weapon pool table counts individual weapons (40/80 for the 4/8 issue guarantees).
const weaponsPerIssue = 10;

export function gachaGifts(pool, config, rewards) {
    const result = [];
    const reward = rewardId => ({ rewardId, items: rewards[rewardId]?.itemBundles || [] });
    if (pool.bonusRewardIdEveryPull) result.push({ kind: 'each', pulls: 0, ...reward(pool.bonusRewardIdEveryPull) });
    if (pool.testimonialRewardItemId && config.testimonialPullCount > 0) {
        result.push({ kind: 'testimonial', pulls: config.testimonialPullCount,
            items: [{ id: pool.testimonialRewardItemId, count: 1 }] });
    }
    for (const [field, threshold] of [['onceRewardId', 'onceRewardIdPullCount'], ['onceRewardId2', 'onceRewardId2PullCount']]) {
        if (pool[field] && config[threshold] > 0) result.push({ kind: 'once', pulls: config[threshold], ...reward(pool[field]) });
    }
    const cumulativeIds = pool.cumulativeRewardIds || [];
    const cumulativePulls = config.cumulativeRewardsPullCount || [];
    cumulativeIds.forEach((rewardId, index) => {
        if (cumulativePulls[index] > 0) result.push({ kind: 'cumulative', pulls: cumulativePulls[index], ...reward(rewardId) });
    });
    const ids = pool.intervalAutoRewardIds || [];
    const every = config.intervalAutoRewardPerPullCount;
    const offset = config.intervalAutoRewardStartPullCount;
    if (ids.length && every > 0 && offset >= 0) {
        const cycle = ids.map(reward);
        // With a nonzero start parameter the tables do not establish the first payout.
        if (offset === 0 && cycle.length === 1) {
            result.push({ ...cycle[0], kind: 'interval', pulls: every });
        }
        result.push({ kind: 'repeat', every, cycleLength: cycle.length,
            items: cycle.flatMap((entry, group) => entry.items.map(item => ({ ...item, group }))) });
    } else {
        for (const id of ids) result.push({ ...reward(id), kind: 'unknown' });
    }
    return result;
}

function poolRewards(type, pool, config, rewards, items, poolItems, ticketId) {
    const steps = gachaGifts(pool, config, rewards).map(step => ({
        ...step, items: step.items.map(({ id, count, group }) => ({
            id, count, group, type: poolItems.find(target => target.id === id)?.type || 'item',
            name: items[id]?.name?.text, icon: items[id]?.iconId, starLevel: items[id]?.rarity
        }))
    }));
    for (const pulls of config.freeTenPullRewardPullCount || []) {
        if (!(pulls > 0)) continue;
        steps.push({ kind: 'freeTenPull', pulls, items: [{ type: 'item', id: ticketId,
            icon: items[ticketId]?.iconId, starLevel: items[ticketId]?.rarity }] });
    }
    if (config.hardGuarantee > 0) {
        steps.push({ kind: 'hardGuarantee', pulls: config.hardGuarantee,
            items: poolItems.filter(item => item.hardGuarantee) });
    }
    // Character and weapon pools have separate type enums. Only annotate known rule sets.
    const weapon = type === 'weapon';
    const rule = weapon ? ({ 1: 'rerunWeapon' })[pool.type]
        : ({ 0: 'chartered', 3: 'joint', 4: 'rerun' })[pool.type];
    return {
        poolRewards: steps.sort((a, b) => (a.pulls ?? Infinity) - (b.pulls ?? Infinity)),
        rewardRule: rule,
        weaponsPerIssue: weapon ? weaponsPerIssue : undefined,
        softGuarantee: config.softGuarantee
    };
}

// Validate the actual jump target. Artwork can be shared by several banners.
function bannerSerials(banners, jumps, goods, chars, weapons) {
    const serials = new Map();
    for (const { bannerId, corrSysId: id, jumpId } of Object.values(banners)) {
        const match = /^(char|weapon)_gacha_(\d+_\d+_\d+|lt_\d+)$/.exec(bannerId);
        if (!match || !id) continue;
        const [, kind, serial] = match;
        const jump = jumps[jumpId];
        if (kind === 'char') {
            if (!chars[id] || jumpArgs(jump, 'GachaPool')?.poolId !== id) continue;
        } else {
            const goodsId = jumpArgs(jump, 'CashShop')?.goodsId;
            if (!weapons[id] || !goodsId || goods[goodsId]?.weaponGachaPoolId !== id) continue;
        }
        addToIndex(serials, id, serial);
    }
    return serials;
}

function characterRun(times, id, pool, serial, trial) {
    if (!serial) return null;
    // Launch banners lack a versioned prefab. Their trial explicitly references the pool's time key.
    if (serial.startsWith('lt_')) {
        return trial?.timeId === 'time_' + id ? period(times, trial.timeId, 'estimated') : null;
    }
    const prefab = /^GachaPoolNode(\w+?)_(\d+_\d+_\d+)$/.exec(pool.uiPrefab);
    if (!prefab || prefab[2] !== serial) return null;
    const family = prefab[1] === 'Limited' ? 'special' : prefab[1].toLowerCase();
    if (id !== family + '_' + serial && !id.startsWith(family + '_chr_')) return null;
    return period(times, 'time_' + family + '_' + serial, 'estimated');
}

function period(times, timeId, kind) {
    if (!timeId) return null;
    const { open, close } = cnRange(times, timeId);
    if (!open && !close) return null;
    const start = cnTimestamp(open), end = cnTimestamp(close);
    if ((open && !Number.isFinite(start)) || (close && !Number.isFinite(end)) || end <= start) return null;
    const longTerm = kind === 'estimated' && Boolean(open) && !close;
    return { timeId, kind, open, close, longTerm };
}

function sameRun(character, weapon) {
    if (!character.run || !weapon.serial) return false;
    if (weapon.index > 0) {
        return character.run.timeId.startsWith('time_special_') && character.serial === weapon.serial;
    }
    if (weapon.index !== 0) return false;
    // Joint banners can have several weapon banners with different serials in the same version.
    if (character.run.timeId.startsWith('time_joint_')) {
        const version = character.serial.slice(0, character.serial.lastIndexOf('_') + 1);
        return weapon.serial.startsWith(version) && character.poolVersion === weapon.poolVersion;
    }
    return character.serial === weapon.serial && character.run.timeId.startsWith('time_rerun_');
}

function linkWeaponPools(records, presets) {
    const byWeapon = new Map();
    for (const record of records) {
        if (record.type !== 'character') continue;
        for (const character of record.targets) {
            const id = presets[character.id]?.perfectWeaponId;
            if (id) addToIndex(byWeapon, id, { record, character });
        }
    }
    const runs = new Map();
    for (const pool of records) {
        if (pool.type !== 'weapon') continue;
        const matches = pool.targets.flatMap(weapon => [...(byWeapon.get(weapon.id) || [])]
            .filter(({ record }) => sameRun(record, pool))
            .map(({ record, character }) => ({ record, character, weapon })));
        if (!matches.length) continue;
        const parent = matches[0].record;
        if (matches.some(match => match.record !== parent)) {
            pool.ambiguous = true;
            continue;
        }
        runs.set(pool.poolId, parent.run);
        pool.links = matches.map(({ character, weapon }) => ({ poolId: parent.poolId, character, weapon }));
    }
    return runs;
}

// Launch weapon serials differ from release order. Check both ends against the linked character runs.
function associateWeaponPeriods(records, times, runs) {
    const weapons = records.filter(record => record.type === 'weapon');
    const ends = new Map(), byStart = new Map();
    for (const pool of weapons) {
        const close = cnTimestamp(runs.get(pool.poolId)?.close);
        if (pool.index > 0 && Number.isFinite(close)) addToIndex(ends, pool.index, close);
    }
    for (const id of Object.keys(times)) {
        if (!id.startsWith('time_weaponbox_')) continue;
        const range = period(times, id, 'estimated');
        if (range?.open) addToIndex(byStart, cnTimestamp(range.open), range);
    }
    for (const pool of weapons) {
        const run = runs.get(pool.poolId);
        if (!run?.open) continue;
        if (pool.index === 0) {
            pool.run = run;
            continue;
        }
        if (!Number.isInteger(pool.finalIndex) || pool.finalIndex < pool.index) continue;
        const final = ends.get(pool.finalIndex);
        const candidates = [...(byStart.get(cnTimestamp(run.open)) || [])].filter(range => {
            if (!range.close || !final) return range.timeId === 'time_weaponbox_' + pool.serial;
            return final.size === 1 && final.has(cnTimestamp(range.close));
        });
        if (candidates.length === 1) pool.run = candidates[0];
        else if (candidates.length > 1 || final?.size > 1) pool.ambiguous = true;
    }
}

export async function loadGachaRecords(tables, { bannersOnly = false, signal } = {}) {
    // The dashboard needs the same character periods and UP names, without the shop and arsenal data.
    const sources = [
        { name: 'GachaCharPoolTable' }, { name: 'CharacterTable' },
        { name: 'TimeRangeTable', hydrate: false }, { name: 'ActivityTable' },
        { name: 'SystemJumpTable', optional: true }, { name: 'ActivityBannerTable', optional: true }
    ];
    if (!bannersOnly) sources.push(
        { name: 'GachaCharPoolTypeTable' }, { name: 'GachaWeaponPoolTable' }, { name: 'GachaWeaponPoolTypeTable' },
        { name: 'GachaWeaponPoolContentTable', optional: true }, { name: 'ItemTable' }, { name: 'RewardTable' },
        { name: 'ShopGoodsTable', optional: true, hydrate: false },
        { name: 'GachaPoolCharPresetTable', optional: true },
        { name: 'GachaCharPoolContentTable', hydrate: false, optional: true },
        { name: 'CharacterPotentialTable', hydrate: false, optional: true },
        { name: 'ShopGroupTable', hydrate: false, optional: true }, { name: 'ShopTable', hydrate: false, optional: true },
        { name: 'CharGachaConst', hydrate: false, optional: true }
    );
    const [chars, operators, times, activities, jumps, banners, charTypes = {}, weapons = {}, weaponTypes = {},
        weaponContents = {}, items = {}, rewards = {}, goods = {},
        presets, contents = {}, potentials = {}, groups = {}, shops = {}, charConst = {}] = await tables(sources,
        bannersOnly ? { strict: true, signal, akeProgress: false, priority: 'prefetch' } : { strict: true });
    if (bannersOnly && (chars.__akeIncompleteText || operators.__akeIncompleteText)) {
        throw new Error('Incomplete gacha names');
    }
    const serials = bannerSerials(banners, jumps, goods, chars, weapons);
    const { byPool } = arsenalShopIndex(groups, shops, goods);
    const records = [];
    for (const [type, pools] of [['character', chars], ['weapon', weapons]]) {
        for (const [poolId, pool] of Object.entries(pools)) {
            const ids = serials.get(poolId);
            const serial = ids?.size === 1 ? [...ids][0] : null;
            const reference = type === 'character'
                ? period(times, gachaTrialActivity(pool, jumps, activities)?.timeId, 'trial')
                : period(times, pool.clientTopTimeId, 'featured');
            const run = type === 'character' ? characterRun(times, poolId, pool, serial, reference) : null;
            const up = type === 'character' ? pool.upCharIds : pool.upWeaponIds;
            const names = type === 'character' ? operators : items;
            const targets = [...new Set(up || [])].map(id => {
                const picture = potentials[id]?.potentialUnlockBundle
                    ?.flatMap(bundle => bundle.unlockCharPictureItemList || []).find(Boolean);
                return { id, type, name: names[id]?.name?.text, icon: items[id]?.iconId || id,
                    poster: picture?.replace(/^item_/, '') };
            });
            const poolContents = (type === 'character' ? contents : weaponContents)[poolId]?.list || [];
            const upIds = new Set(up || []);
            const poolItems = poolContents.map(entry => {
                const id = type === 'character' ? entry.charId : entry.itemId;
                if (!id) return null;
                const source = names[id] || {};
                return { id, type, name: source.name?.text, icon: items[id]?.iconId || id,
                    starLevel: entry.starLevel, rateUp: upIds.has(id), hardGuarantee: entry.isHardGuaranteeItem };
            }).filter(Boolean);
            const members = type === 'character' ? poolItems.map(entry => entry.id) : undefined;
            const typeConfig = (type === 'character' ? charTypes : weaponTypes)[String(pool.type)] || {};
            records.push({ type, poolId, entryId: gachaEntryId(type, poolId), name: pool.name?.text, targets, links: [], serial,
                members, poolItems, ...(!bannersOnly && poolRewards(type, pool, typeConfig, rewards, items,
                    poolItems, charConst.gachaTicketSpecialSingleItemId)),
                offRate: [], shopEntries: type === 'weapon' ? byPool.get(poolId) || [] : [],
                index: pool.index, finalIndex: pool.finalIndex, poolVersion: pool.gachaPoolVersion,
                run, periods: reference ? [reference] : [], ambiguous: ids?.size > 1 });
        }
    }
    if (bannersOnly) return records;
    const runs = linkWeaponPools(records, presets);
    associateWeaponPeriods(records, times, runs);
    for (const record of records) {
        const { run, periods } = record;
        if (!run) continue;
        const [reference] = periods;
        if (reference && run.open === reference.open && run.close === reference.close) periods.pop();
        periods.unshift(run);
    }
    // Count only the next two chartered banners. A rerun never restarts the counter.
    const firstUp = new Set();
    const ordered = records.filter(row => row.type === 'character' && row.run?.open)
        .sort((a, b) => cnTimestamp(a.run.open) - cnTimestamp(b.run.open));
    const chartered = ordered.filter(row => row.run.timeId.startsWith('time_special_'));
    chartered.forEach((row, index) => { row.number = index + 1; });
    chartered.forEach((row, index) => {
        for (const target of row.targets) {
            if (firstUp.has(target.id)) continue;
            firstUp.add(target.id);
            for (const next of chartered.slice(index + 1, index + 3)) {
                if (!next.members?.includes(target.id) || next.targets.some(up => up.id === target.id)) continue;
                next.offRate.push({ sourceId: row.poolId, character: target, step: next.number - row.number });
            }
        }
    });
    return records;
}
