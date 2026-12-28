import { recordingKind } from './mission-recording.js';

// Map a recorded chat node to its data, independently of the user's choices
// in the interactive configuration view.
export function snsAttachment(node, tables, t) {
    if (node.contentType === 2) {
        // Some captions describe a different photo. The game uses contentParam.
        return { pictures: node.contentParam || [], text: t('picture') };
    }
    if (node.contentType === 5) {
        return { audio: node.contentParam?.[0], text: node.content?.text || t('voiceMessage') };
    }
    if (node.contentType === 10 && node.contentParams) {
        try {
            const { id } = JSON.parse(node.contentParams);
            const name = tables.PrtsRecord?.[id]?.name?.text;
            if (name) return { text: name, hint: t('attachment'), recordId: id };
        } catch {
            // Keep nodes from older data versions readable even without a card.
        }
        return { text: node.content?.text || t('attachment') };
    }
    return {};
}

export function snsGroup(id, tables, missionId, { t, speaker, avatar }) {
    const row = tables.SNSDialogTable?.[id];
    const content = row?.dialogContentData || {};
    const nodes = {};
    const optionTable = {};
    const lines = [];
    const optionGroups = [];
    for (const [key, node] of Object.entries(content)) {
        if (Number(key) < 0) continue;
        const line = {
            id: id + '#' + key, contentId: key,
            speaker: speaker(node.speaker, tables),
            avatar: avatar(node.speaker, tables),
            text: node.content?.text || (missionId && node.linkMissionId === missionId ? t('missionCard') : ''),
            contentType: node.contentType,
            optionIds: node.dialogOptionIds || [],
            nextContentId: node.nextContentId,
            ...snsAttachment(node, tables, t)
        };
        nodes[key] = line;
        if (line.text) lines.push(line);
        if (!line.optionIds.length) continue;
        const options = line.optionIds.map(optionId => {
            const entry = tables.SNSDialogOptionTable?.[optionId];
            const option = {
                id: optionId,
                text: entry?.optionDesc?.text || (entry?.optionResPath ? t('emoji') : ''),
                emoji: entry?.optionResPath,
                next: entry?.optionNextContentId,
                missing: !entry
            };
            optionTable[optionId] = option;
            return option;
        });
        optionGroups.push({ group: key, options });
    }
    const start = Object.values(content).find(node => Number(node.preContentId) === 0 && Number(node.contentId) >= 0)?.contentId
        ?? Object.keys(nodes)[0];
    return { kind: 'sns', id, nodes, lines, optionTable, optionGroups, start, chatId: row?.chatId, missing: !row };
}

export function documentGroups(refs, tables, textTable, t) {
    const groups = [];
    for (const id of refs.reading) {
        const key = id.slice(8);
        const popup = tables.ReadingPopUpTable?.[key];
        const content = tables.RichContentTable?.[popup?.contentId];
        const lines = content ? [{
            id: key, speaker: t('reading'), contentId: popup.contentId,
            text: popup.title?.text || content.title?.text || t('reading'),
            paragraphs: (content.contentList || []).map(row => row.content?.text).filter(Boolean)
        }] : [];
        groups.push({ kind: 'reading', id, lines, missing: !content });
    }
    for (const id of refs.card) {
        const keys = [...refs.cards.get(id) || []];
        const lines = keys.filter(key => textTable[key]?.text).map(key => ({
            id: key, speaker: t('card'), text: textTable[key].text
        }));
        groups.push({ kind: 'card', id, lines, missing: !lines.length });
    }
    return groups;
}

export function dialogueRefs(runs = []) {
    const refs = {
        dialog: new Set(), radio: new Set(), remotecomm: new Set(), sns: new Set(),
        reading: new Set(), card: new Set(), cards: new Map(), order: new Map()
    };
    for (const run of runs) {
        const kind = recordingKind(run.id);
        refs[kind].add(run.id);
        if (kind !== 'card') continue;
        if (!refs.cards.has(run.id)) refs.cards.set(run.id, new Set());
        for (const event of run.events) refs.cards.get(run.id).add(event.id);
    }
    return refs;
}

export function snsMedia(item, escapeHtml) {
    const root = '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/sns/';
    const names = item.emoji ? [item.emoji] : item.pictures || [];
    return names.map(name => {
        const resource = String(name).toLowerCase();
        if (!/^[a-z0-9_-]+$/.test(resource)) return '';
        const folder = item.emoji ? 'emoji' : 'picture';
        const path = root + folder + '/' + resource + '.png';
        const source = window.resolveImagePath?.(path) || path;
        return '<img class="mission-sns-' + folder + '" alt="" loading="lazy" src="' + escapeHtml(source) + '">';
    }).join('');
}
