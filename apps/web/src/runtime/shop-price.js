export function shopGoodsPrice(goods) {
    const price = Number(goods.price ?? 0);
    const standardPrice = Number(goods.randomGoodsStandardPrice ?? 0);
    const discount = Number(goods.cnDiscount);
    const discounted = discount > 0 && discount < 1;
    const payPercent = discounted ? Math.round(discount * 100) : 100;
    const discountPercent = 100 - payPercent;

    // Random goods already store the sale price in price.
    if (standardPrice > 0) return { current: price, original: standardPrice, discountPercent };
    if (!discounted) return { current: price, original: 0, discountPercent };

    // Recover whole percentages from float32 without rounding fractional rates to whole percents.
    const amount = Math.fround(discount) === Math.fround(payPercent / 100)
        ? price * payPercent / 100
        : price * discount;
    return { current: Math.floor(amount), original: price, discountPercent };
}
