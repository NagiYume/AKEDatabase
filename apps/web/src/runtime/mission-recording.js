// The source records events by CID. Multiple appearances of the same choice
// and returns to a previous conversation are separate playback events.
function recordingEvent(id, [seconds, ref, focus]) {
    if (Array.isArray(ref)) {
        const optionId = key => key.startsWith('option_') ? key : 'option_' + id + '_' + key;
        const options = ref.map(optionId);
        const event = { seconds, options };
        // A visible cursor describes this visit only. A choice needs separate evidence.
        if (typeof focus === 'string' && options.includes(optionId(focus))) event.focusedId = optionId(focus);
        return event;
    }
    // A missing table key keeps its time link without supplying external text.
    if (ref === null) return { seconds, gap: true };
    if (id.startsWith('sns_')) return { seconds, id: id + '#' + ref };
    if (id.startsWith('reading_')) return { seconds, id: id.slice(8), contentId: ref };
    return { seconds, id: id + '_' + ref };
}

export function recordingRuns(part, source, player) {
    return (source[part.cid] || []).map(([id, ...rows], index) => ({
        id, page: part.page, seconds: rows[0][0], index, player,
        events: rows.map(row => recordingEvent(id, row))
    }));
}

export function recordingKind(id) {
    if (id.startsWith('radio_')) return 'radio';
    if (id.startsWith('remotecomm_')) return 'remotecomm';
    if (id.startsWith('reading_')) return 'reading';
    if (id.startsWith('sns_')) return 'sns';
    if (id.startsWith('black_')) return 'card';
    return 'dialog';
}

export function recordingOwner(id, positions) {
    const key = id.slice(id.indexOf('_') + 1);
    for (let end = key.lastIndexOf('_'); end > 0; end = key.lastIndexOf('_', end - 1)) {
        const candidate = key.slice(0, end);
        if (positions.has(candidate)) return candidate;
    }
    return '';
}

// An instance can play its parent's dialogue. A verified interval sets a
// reading location only. The game data retains every actual script binding.
export function indexRecording(parts, positions, source, player) {
    const byGroup = new Map();
    // Use the recording's catalogue even when an older game version is
    // missing a mission. Its scenes must not be reassigned to the parent.
    const catalogue = new Set(parts.flatMap(part => part.ids));
    for (const part of parts) {
        part.runs = recordingRuns(part, source, player);
        part.cues = Object.create(null);
        part.markers = new Map();
        for (const run of part.runs) {
            part.cues[run.id] ??= run.seconds;
            run.owner = recordingOwner(run.id, catalogue);
        }
        for (const [missionId, [first, last]] of Object.entries(part.intervals || {})) {
            if (!catalogue.has(missionId)) continue;
            const start = part.runs.findIndex(run => run.id === first);
            const end = part.runs.findLastIndex(run => run.id === last);
            if (start < 0 || end < start) continue;
            for (let i = start; i <= end; i++) part.runs[i].owner = missionId;
        }
        // Documents and ambient conversations can occur between scripted
        // actions. These associations are local to this part of the recording.
        const inserts = new Map();
        for (const [missionId, groups] of Object.entries(part.inserts || {})) {
            if (catalogue.has(missionId)) for (const id of groups) inserts.set(id, missionId);
        }
        for (const run of part.runs) {
            if (inserts.has(run.id)) {
                run.owner = inserts.get(run.id);
                run.insert = true;
            }
            // Scope a verified HUD position to this occurrence, even on a return visit.
            const quest = part.questCues?.[run.id]?.[run.seconds];
            if (quest) run.readingQuest = quest;
            if (!byGroup.has(run.id)) byGroup.set(run.id, []);
            byGroup.get(run.id).push(run);
            positions.get(run.owner)?.runs.push(run);
        }
        for (const row of part.rows) {
            const key = part.anchors?.[row.id];
            const seconds = typeof key === 'number' ? key
                : key ? part.cues[key] : part.runs.find(run => run.owner === row.id)?.seconds;
            if (Number.isFinite(seconds)) part.markers.set(row.id, seconds);
        }
    }
    return byGroup;
}

export function sceneMarker(part, id) {
    const seconds = part.markers.get(id);
    if (Number.isFinite(seconds)) {
        const label = part.shared?.includes(id) ? 'sharedScene'
            : part.inferred?.includes(id) ? 'inferredScene' : 'sceneSample';
        return { label, seconds };
    }
    const [earlier, later] = part.gaps?.[id] || [];
    return {
        label: 'unverified',
        before: part.runs.findLast(run => run.id === earlier)?.events.at(-1)?.seconds,
        after: part.runs.find(run => run.id === later)?.seconds
    };
}

export function recordingTime(run) {
    return (run.page || 0) * 86400 + run.seconds;
}

// Speaker suffixes in braces distinguish actors with the same display name.
export function speakerName(value) {
    return value?.replace(/\{[^{}]*\}\s*$/, '').trim() || value;
}

// The UI chooses a localized form of the table text independently of the video.
export function recordingText(value, player) {
    if (!player || !value?.includes('{')) return value;
    const variants = value.match(/^\{([FM])\}([\s\S]*?)\{([FM])\}([\s\S]*)$/);
    if (variants) {
        if (variants[1] === player.variant) value = variants[2].trim();
        if (variants[3] === player.variant) value = variants[4].trim();
    }
    return player.name ? value.replaceAll('{player}', () => player.name) : value;
}

function recordedLine(line, player) {
    if (!line) return line;
    const text = recordingText(line.text, player);
    const speaker = recordingText(line.speaker, player);
    if (text === line.text && speaker === line.speaker) return line;
    const recorded = { ...line, text, speaker };
    if (line.audio && text !== line.text) recorded.sourceText = line.text;
    return recorded;
}

// Resolve full keys at render time. When the selected data version lacks an
// entry, retain its position and show an explicit missing-data notice.
export function dialogueSequence(group, runs, optionTable) {
    const lines = new Map((group.lines || []).map(line => [line.id, line]));
    const choices = group.optionGroups || [];
    const options = new Map(choices.flatMap(choice => choice.options.map(option => [option.id, option])));
    const seen = new Set();
    const ordered = [];
    for (const run of runs || []) {
        for (const event of run.events) {
            const row = { seconds: event.seconds, page: run.page };
            if (event.gap) {
                row.gap = true;
            } else if (event.options) {
                row.options = event.options.map(id => {
                    seen.add(id);
                    const source = optionTable?.[id];
                    const option = options.get(id) || { id, text: source?.optionText?.text, missing: !source };
                    return recordedLine(option, run.player);
                });
                if (group.kind !== 'sns' && event.focusedId &&
                    row.options.some(option => option.id === event.focusedId && !option.missing)) {
                    row.focusedId = event.focusedId;
                }
            } else {
                row.id = event.id;
                const line = lines.get(event.id);
                // A version can reuse a popup key for another document.
                if (!event.contentId || event.contentId === line?.contentId) row.line = recordedLine(line, run.player);
                seen.add(event.id);
            }
            ordered.push(row);
        }
    }
    if (group.kind === 'sns') {
        for (const [i, row] of ordered.entries()) {
            const next = ordered[i + 1]?.line?.contentId;
            if (!row.options || next == null) continue;
            const match = row.options.filter(option => String(option.next) === next);
            if (match.length === 1) row.selectedId = match[0].id;
        }
    }
    const remaining = [];
    for (const [id, line] of lines) if (!seen.has(id)) remaining.push({ id, line });
    for (const choice of choices) {
        const available = choice.options.filter(option => !seen.has(option.id));
        if (available.length) remaining.push({ options: available });
    }
    return ordered.length ? { ordered, other: remaining } : { ordered: remaining, other: [] };
}

// A conversation can resume after another one or across video parts. Keep
// one target for incoming links, and show all unused lines on the last visit.
export function dialogueFragments(group) {
    if (!(group.runs?.length > 1)) return [group];
    const { ordered, other } = dialogueSequence(group, group.runs, group.recordingOptionTable);
    let offset = 0;
    return group.runs.map((run, index) => {
        const last = index === group.runs.length - 1;
        const rows = ordered.slice(offset, offset + run.events.length);
        offset += rows.length;
        return {
            ...group,
            key: index ? group.id + '--' + index : group.id,
            cue: run,
            acquisition: !index && group.acquisition,
            summaries: index ? [] : group.summaries,
            transitions: last ? group.transitions : [],
            prepared: { ordered: rows, other: last ? other : [] }
        };
    });
}

