export function renderTaskRewards(rewardId, { rewards, items, text, showHidden }) {
    const ui = window.AKEUI;
    const label = (key, fallback) => window.akeI18n.t(`modules.misc.taskRewards.${key}`, null, fallback);
    if (!rewardId) return ui.badge({ label: label('none', '无直接奖励'), tone: 'muted' });
    const reward = rewards?.[rewardId];
    if (!reward) {
        const message = label('unavailable', '奖励配置不可用');
        return ui.badge({ label: showHidden ? `${message} · ${rewardId}` : message, tone: 'muted' });
    }

    const groups = [
        { bundles: reward.itemBundles, probabilistic: false },
        { bundles: reward.probItemBundles, probabilistic: true }
    ];
    const list = ui.element('div', 'ake-ui-material__items');
    for (const { bundles, probabilistic } of groups) {
        for (const bundle of bundles || []) {
            const item = items?.[bundle.id] || {};
            const fallback = showHidden && bundle.id ? bundle.id : label('unnamedItem', '未命名物品');
            const name = text(item.name, fallback) || fallback;
            const icon = item.iconId
                ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${encodeURIComponent(item.iconId)}.png`
                : '';
            const count = typeof bundle.count === 'number' ? bundle.count.toLocaleString() : bundle.count ?? '?';
            const material = ui.materialItem({ variant: 'compact', name, icon, count, rarity: item.rarity });
            const link = ui.entryLink({ plugin: 'v3_item', id: bundle.id, label: name, content: material }) || material;
            if (probabilistic) {
                const entry = ui.element('span', 'ake-ui-card__badges');
                entry.append(link, ui.badge({ label: label('probabilistic', '概率奖励'), tone: 'muted' }));
                list.append(entry);
            } else {
                list.append(link);
            }
        }
    }
    return list.childElementCount ? list : ui.badge({ label: label('empty', '奖励包为空'), tone: 'muted' });
}
