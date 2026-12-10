export function itemRarityColor(rarity) {
    const level = typeof rarity === 'string' ? Number(rarity) : rarity;
    return Number.isInteger(level) && level >= 1 && level <= 6 ? `var(--ake-rarity-${level})` : undefined;
}
