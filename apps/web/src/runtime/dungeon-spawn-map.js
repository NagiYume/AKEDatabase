export function renderSpawnMap(waves, t, escH) {
    const attribute = value => escH(String(value ?? '')).replace(/"/g, '&quot;');
    const projection = window.AKECombatData.spawnMapProjection(waves);
    if (!projection) return '';
    const { halfExtent, unitPct, toPct } = projection;
    const offsetPct = (0.3 * unitPct).toFixed(2);

    let mapSpotsHtml = '';
    waves.forEach((w, wi) => {
        const vis = wi === 0 ? '' : 'display:none;';
        const allSpawns = [];
        (w.groups || []).forEach(g => {
            const modeKey = { 'Parallel': 'parallel', 'Sequence': 'sequence', 'PartKilled': 'partKilled', 'AllKilled': 'allKilled', 'Deadline': 'deadline' }[g.groupMode];
            const modeLabel = modeKey ? t(`spawnModes.${modeKey}`) : g.groupMode;
            let conditionText = '', targetGroupKey = '';
            if (g.groupModeTargetKey && (g.groupMode === 'PartKilled' || g.groupMode === 'AllKilled')) {
                targetGroupKey = g.groupModeTargetKey;
                if (g.groupMode === 'AllKilled') conditionText = t('spawnConditions.allKilledSpawn', { group: targetGroupKey });
                else if (g.groupModeKillCount > 0) conditionText = t('spawnConditions.partKilledSpawn', { group: targetGroupKey, count: g.groupModeKillCount });
                else conditionText = t('spawnConditions.defeatedSpawn', { group: targetGroupKey });
            }
            g.spawns.forEach(spawn => { allSpawns.push({ spawn, group: g, modeLabel, conditionText, targetGroupKey }); });
        });
        const posCount = {};
        allSpawns.forEach(item => {
            const key = `${item.spawn.position.x.toFixed(1)},${item.spawn.position.z.toFixed(1)}`;
            if (!posCount[key]) posCount[key] = 0;
            item.stackIdx = posCount[key];
            posCount[key]++;
        });
        allSpawns.forEach(item => {
            const { spawn, group: g, modeLabel, conditionText, targetGroupKey, stackIdx } = item;
            const pct = toPct(spawn.position);
            const posStr = `(${spawn.position.x.toFixed(1)}, ${spawn.position.z.toFixed(1)})`;
            const randomStr = spawn.randomizeRadius > 0 ? t('spawn.randomRadius', { radius: spawn.randomizeRadius.toFixed(1) }) : '';
            const delayStr = spawn.timestamp > 0 ? t('spawn.delay', { seconds: spawn.timestamp.toFixed(1) }) : '';
            const intervalStr = spawn.spawnInterval > 0 ? t('spawn.interval', { seconds: spawn.spawnInterval.toFixed(1) }) : '';
            const warnStr = spawn.preWarnTime > 0 ? t('spawn.preWarning', { seconds: spawn.preWarnTime.toFixed(1) }) : '';
            const faceStr = spawn.faceMainCharacter ? t('spawn.faceMainCharacter') : '';
            const groupLabel = conditionText
                ? t('spawn.groupCondition', { group: g.groupKey, condition: conditionText })
                : t('spawn.groupMode', { group: g.groupKey, mode: modeLabel, condition: '' });
            const summary = `${spawn.name} ×${spawn.count}${spawn.level == null ? '' : ` Lv.${spawn.level}`}`;
            const tipLines = [
                `<b>${escH(summary)}</b>`,
                escH(t('spawn.coordinates', { position: posStr, radius: randomStr })),
                escH(groupLabel),
                escH([delayStr, intervalStr, warnStr, faceStr].filter(Boolean).join(' · '))
            ].filter(Boolean);
            const stackStyle = stackIdx > 0 ? `margin-left:${stackIdx * offsetPct}%;margin-top:-${stackIdx * offsetPct}%;z-index:${10 - stackIdx};` : 'z-index:10;';
            const spotAccessibility = ` tabindex="0" role="img" aria-label="${attribute(summary)}"`;
            mapSpotsHtml += `<div class="v2d-map-spot" data-ake-popover-anchor${spotAccessibility} data-wave="${wi}" data-group="${attribute(g.groupKey)}" data-target-group="${attribute(targetGroupKey)}" style="left:${pct.left}%;top:${pct.top}%;${vis}${stackStyle}">
                <img class="v2d-map-spot-icon" src="/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/monstericonbig/${encodeURIComponent(spawn.templateId)}.png" alt="">
                <div class="v2d-map-tip ake-ui-popover" data-placement="top">${tipLines.map(l => `<div>${l}</div>`).join('')}</div>
            </div>`;
        });
    });

    const coordInfo = `<div class="v2d-map-coords">X: ${-halfExtent} ~ ${halfExtent}  Z: ${-halfExtent} ~ ${halfExtent}</div>`;
    return `<div class="v2d-spawn-map-container"><div class="v2d-spawn-map" style="--unit:${unitPct}%;--grid-cell-x:${unitPct}%;--grid-cell-z:${unitPct}%"><div class="v2d-map-center"></div>${mapSpotsHtml}</div>${coordInfo}</div>`;
}
