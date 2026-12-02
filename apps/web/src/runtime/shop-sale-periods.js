import { cnRange, cnTimestamp } from './game-time.js';

function dedicatedSaleTimeId(id) {
    if (id.startsWith('giftpack_lt_')) return 'time_' + id.slice('giftpack_lt_'.length);
    if (id.startsWith('channel_')) return 'time_' + id.slice('channel_'.length);
    const reset = /^resetid_giftpack_(?:free|pay)_(\d+)$/.exec(id);
    return reset ? 'time_resetid_card_' + Number(reset[1]) : '';
}

export function cashShopSalePeriod(goods, tables) {
    const id = goods?.cashGoodsId;
    if (!id) return null;
    const timeId = goods.timeId || tables.cashGoodsMeta?.[id]?.timeId || dedicatedSaleTimeId(id);
    const period = cnRange(tables.times, timeId);
    return period.open || period.close ? period : null;
}

export function cashShopExpired(period, now = Date.now()) {
    return now >= cnTimestamp(period?.close);
}
