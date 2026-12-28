// Search can only promise an exact jump for text actually displayed in that
// mission. In particular, the dialogue ID alone cannot identify an instance.
export async function missionSearchTargets(source, row, parts, { table, signal, once }, { add, append, entries, wait }) {
    const key = parts[0];
    const field = parts[1];
    const missions = await once('missionEntries', async () => {
        const names = new Map(), byText = new Map();
        const assets = await wait(window.akeAssetIndex.listJsonFiles('MissionRuntimeAsset'), signal);
        for (const entry of assets) {
            if (!entry.missionName?.key || entry.id.endsWith('_meta')) continue;
            names.set(entry.id, entry.missionName.key);
            append(byText, entry.missionName.key, entry.id);
        }
        return { names, byText };
    });
    const ids = new Set();
    if (source === 'TextTable') {
        const objectives = await once('missionObjectives', async () => {
            const { default: video } = await import('./mission-video.json');
            const index = new Map();
            for (const part of video.parts) for (const [id, textKey] of entries(part.objectives)) {
                if (missions.names.has(id)) append(index, textKey, id);
            }
            return index;
        });
        for (const id of [...(missions.byText.get(key) || []), ...(objectives.get(key) || [])]) ids.add(id);
    }
    if (source === 'MissionExtraInfoTable') ids.add(key);
    if (source === 'SNSDialogTable') {
        if (row.relatedMissionId) ids.add(row.relatedMissionId);
        for (const node of Object.values(row.dialogContentData || {})) if (node.linkMissionId) ids.add(node.linkMissionId);
    }
    if (source !== 'MissionExtraInfoTable' && (source !== 'TextTable' || key.startsWith('black_'))) {
        // Resolve individual lines, not a guessed mission ID prefix.
        // An instance can play a line from a different mission's group.
        const index = await once('missionRecording', async () => {
            const { storyIndex } = await import('./mission-story.js');
            const rows = new Map([...missions.names.keys()].map(id => [id, { id }]));
            const targets = new Map();
            for (const part of storyIndex(rows).parts) for (const run of part.runs) {
                if (!rows.has(run.owner)) continue;
                for (const event of run.events) {
                    if (event.gap) continue;
                    for (const textKey of event.options || [event.id]) append(targets, textKey, run.owner);
                    if (event.contentId) append(targets, 'content:' + event.contentId, run.owner);
                }
            }
            return targets;
        });
        let line = key;
        if (source === 'RadioTable') line = row.radioSingleDataList?.[parts[2]]?.id;
        if (source === 'RemoteCommonTable') line = row.remoteCommSingleDataList?.[parts[2]]?.singleId;
        if (source === 'SNSDialogTable') line = key + '#' + parts[2];
        if (source === 'RichContentTable') line = 'content:' + key;
        if (source === 'PrtsRecord') {
            const records = await once('missionAttachments', async () => {
                const refs = new Map();
                for (const [id, dialog] of entries(await table('SNSDialogTable'))) {
                    for (const [num, node] of entries(dialog.dialogContentData)) {
                        if (node.contentType !== 10 || !node.contentParams) continue;
                        const owners = index.get(id + '#' + num);
                        if (!owners) continue;
                        try {
                            const record = JSON.parse(node.contentParams).id;
                            for (const owner of owners) append(refs, record, owner);
                        } catch { /* No exact link for an unrecognised attachment. */ }
                    }
                }
                return refs;
            });
            for (const id of records.get(key) || []) ids.add(id);
        } else {
            for (const id of index.get(line) || []) ids.add(id);
        }
    }
    if (ids.size) {
        const texts = await table('TextTable');
        for (const id of ids) {
            const name = texts[missions.names.get(id)];
            if (name?.text) add('v3_mission', id, name);
        }
    }
}
