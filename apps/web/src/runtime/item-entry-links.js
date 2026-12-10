export function equipmentSuitIds(itemId, suits) {
    const ids = Object.keys(suits).filter(id => suits[id].equipList?.includes(itemId));
    return ids.length ? ids : ['suit_none'];
}

export function factoryItemEntries(itemId, buildingItems, buildings, batteries, fuels) {
    const buildingIds = new Set(Object.values(buildingItems)
        .filter(row => row.itemId === itemId && Object.hasOwn(buildings, row.buildingId))
        .map(row => row.buildingId));
    return [
        ...Array.from(buildingIds, id => ({ id: `building:${id}`, kind: 'building', name: buildings[id].name })),
        ...Object.entries(batteries).filter(([id, row]) => (row.id || id) === itemId)
            .map(([id]) => ({ id: `battery:${id}`, kind: 'battery' })),
        ...Object.entries(fuels).filter(([id, row]) => (row.id || id) === itemId)
            .map(([id]) => ({ id: `fuel:${id}`, kind: 'fuel' }))
    ];
}
