export function weeklyShopTimeId(goods) {
    if (goods?.shopId !== 'shop_pay_weapon_weekly') return '';
    if (goods.timeId) return goods.timeId;
    const match = /^weekly_payshop_wpn_\d+_(\d+_\d+_\d+)$/.exec(goods.goodsId);
    if (match) return `time_weapon_shop_week_${match[1]}`;
    // Launch stock uses weapon names in its IDs and two consecutive sort positions per week.
    if (/^weekly_payshop_wpn_[a-z]+_\d+$/.test(goods.goodsId) && Number.isInteger(goods.sortId) && goods.sortId > 0) {
        return `time_weapon_shop_week_1_0_${Math.ceil(goods.sortId / 2)}`;
    }
    return '';
}
