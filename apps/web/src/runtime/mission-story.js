import recording from './mission-transcript.json' with { type: 'json' };
import { indexRecording, dialogueSequence, recordingTime, recordingKind, sceneMarker } from './mission-recording.js';
import video from './mission-video.json' with { type: 'json' };
import { gamePlainText, gameTextHtml } from './game-text.js';

// This is an editorial order for one recording. Membership still comes from
// the current asset manifest. No title comparisons, including translated names.
export function storyIndex(byId, player) {
    const positions = new Map();
    const ordered = [];
    const missing = [];
    const parts = video.parts.map(source => {
        const part = { ...source, rows: [], label: source.title.replace(/^【[^】]+】/, '') };
        for (const id of source.ids) {
            const row = byId.get(id);
            if (!row) {
                missing.push({ page: part.page, id });
                continue;
            }
            if (positions.has(id)) throw new Error(`Duplicate story mission: ${id}`);
            positions.set(id, { part, index: ordered.length, number: part.rows.length + 1, runs: [] });
            ordered.push(row);
            part.rows.push(row);
        }
        return part;
    });
    const byGroup = indexRecording(parts, positions, recording, player);
    return { parts, ordered, positions, missing, byGroup, player };
}

export function videoUrl(page, seconds = 0) {
    return `https://www.bilibili.com/video/${video.bvid}/?p=${page}${seconds ? '&t=' + seconds : ''}`;
}

function duration(value) {
    const pad = n => String(n).padStart(2, '0');
    const hours = Math.floor(value / 3600);
    return (hours ? hours + ':' : '') + pad(Math.floor(value / 60) % 60) + ':' + pad(Math.floor(value % 60)) + (value % 1 ? '.5' : '');
}

export function comparePlayback(a, b) {
    return recordingTime(a.cue) - recordingTime(b.cue) || (a.cue.index ?? 0) - (b.cue.index ?? 0);
}

export function timelineCaption(label) {
    return label.length > 90 ? label.slice(0, 90) + '…' : label;
}

// Keep script bindings intact. A half index is a reading position between
// two steps, never a claim that the game triggers a line in either step.
export function cuePositions(groups, stepCount, steps) {
    const placed = new Map();
    const ordered = groups.filter(group => group.cue && !group.acquisition)
        .sort(comparePlayback);
    // A reading hint must not push the next script-bound dialogue out of its step.
    let next = Infinity;
    for (let i = ordered.length - 1; i >= 0; i--) {
        const group = ordered[i];
        if (Number.isFinite(group.stepOrder)) {
            next = group.stepOrder;
            continue;
        }
        if (i === 0 && group.focusOpening) {
            placed.set(group.key ?? group.id, -0.5);
            continue;
        }
        const hint = steps?.get(group.cue.readingQuest || group.scriptQuest);
        if (hint && !hint.unresolved && hint.index <= next) placed.set(group.key ?? group.id, hint.index);
    }
    let previous = -1;
    const pending = [];
    for (const group of ordered) {
        const order = placed.get(group.key ?? group.id) ?? group.stepOrder;
        if (!Number.isFinite(order) || order < previous) {
            pending.push(group);
            continue;
        }
        const before = order === previous ? previous : order - 0.5;
        for (const earlier of pending.splice(0)) placed.set(earlier.key ?? earlier.id, before);
        previous = order;
    }
    for (const group of pending) placed.set(group.key ?? group.id, previous < 0 ? -0.5 : Math.min(previous + 0.5, stepCount - 0.5));
    return placed;
}

export function storyView({ state, t, escapeHtml: esc }) {
    const icon = name => window.AKEUI.icon(name).outerHTML;
    const videoLink = (part, seconds) => {
        const time = duration(seconds ?? part.duration);
        return `<a class="mission-video" target="_blank" rel="noopener noreferrer" href="${esc(videoUrl(part.page, seconds))}"
            title="${esc(part.title)}" aria-label="${esc(t('watch'))} P${part.page} · ${time}">${time} ${icon('external')}</a>`;
    };
    const segment = (row, i, selected) => window.AKEUI.entryLinkHtml({
        plugin: 'v3_mission', id: row.id, label: gamePlainText(row.name), className: 'mission-segment',
        attributes: { 'data-ake-entry-target': 'self', 'data-ake-local-select': 'true', ...(selected ? { 'aria-current': 'step' } : {}) },
        contentHtml: `<span>${String(i + 1).padStart(2, '0')}</span><span>${gameTextHtml(row.name)}${row.storyHint
            ? `<small>${esc(gamePlainText(row.storyHint))}</small>` : ''}</span>`
    });
    function sequence(part, selectedId) {
        return `<div class="mission-sequence">${part.rows.map((r, i) => segment(r, i, r.id === selectedId)).join('')}</div>`;
    }
    function cueButton(part) {
        return part.runs.length
            ? `<button type="button" class="mission-text-action" aria-expanded="false" data-video-cues="${part.page}">${icon('list')}${t('cues')}</button>` : '';
    }
    function orderNote(part) {
        return part.note ? `<p class="mission-order-note">${esc(t('orderNotes.' + part.note))}</p>` : '';
    }
    function overview(rows) {
        const included = new Set(rows);
        const groups = new Map();
        for (const part of state.story.parts) {
            const matches = part.rows.filter(row => included.has(row));
            if (!matches.length && (part.rows.length || rows.length !== state.story.ordered.length)) continue;
            if (!groups.has(part.section)) groups.set(part.section, []);
            groups.get(part.section).push({ part, matches });
        }
        const sections = [...groups].map(([key, parts]) => {
            const art = { one: '01', two: '02' }[key];
            const background = art ? `<img alt="" src="/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/mission/chapterbgiconnew/chapter_main_bg_icon_${art}_long.png">` : '';
            return `<section class="mission-chapter" data-story-section="${key}">
                <header>${background}<h3 tabindex="-1">${t('section.' + key)}</h3>
                    <span>${t('partCount', { count: parts.length })}</span></header>
                ${parts.map(({ part, matches }) => `<div class="mission-part" data-video-page="${part.page}">
                    <span class="mission-number">P${String(part.page).padStart(2, '0')}</span>
                    <div class="mission-part__content"><div class="mission-part__heading">
                        <strong>${esc(part.label)}</strong><div>${cueButton(part)}${videoLink(part)}</div>
                    </div><div class="mission-sequence">${matches.map(row => segment(row, part.rows.indexOf(row))).join('') || t('missing')}</div>${orderNote(part)}</div>
                </div>`).join('')}
            </section>`;
        }).join('');
        return `<div class="mission-overview ake-ui-detail">
            <header class="mission-overview__head"><div><h2>${t('story')}</h2>
            <div>${t('counts', { parts: [...groups.values()].flat().length, count: rows.length })}</div></div>
            <a class="ake-ui-button ake-ui-button--secondary" target="_blank" rel="noopener noreferrer" href="${videoUrl(1)}">${t('source')} ${icon('external')}</a></header>
            ${groups.size > 1 ? `<nav class="mission-jumps" aria-label="${t('jump')}">${[...groups.keys()].map(key =>
                `<button class="ake-ui-button ake-ui-button--secondary" type="button" data-story-jump="${key}">${t('section.' + key)}</button>`).join('')}</nav>` : ''}
            ${state.story.missing.length ? `<p role="status">${t('missingCount', { count: state.story.missing.length })}</p>` : ''}
            ${sections || `<div class="ake-ui-state" data-state="empty">${t('empty')}</div>`}
        </div>`;
    }
    function navigation(row) {
        const pos = state.story.positions.get(row.id);
        if (!pos || state.mode === 'all') return `<button type="button" class="mission-text-action" data-story-home>${icon('chevron-left')}${t('all')}</button>`;
        const { part, index } = pos;
        // A dungeon may use a dialogue ID from its parent mission.
        // Link the matching scene without changing the owner of its text.
        const marker = sceneMarker(part, row.id);
        const earlierReading = marker.label === 'inferredScene' && pos.runs.find(run =>
            run.page === part.page && run.seconds < marker.seconds && run.insert && recordingKind(run.id) === 'reading');
        const location = [['reading', earlierReading?.seconds], [marker.label, marker.seconds], ['beforeGap', marker.before], ['afterGap', marker.after]]
            .filter(([key, seconds]) => key === marker.label || Number.isFinite(seconds))
            .map(([key, seconds]) => `<span>${esc(t(key))} ${Number.isFinite(seconds) ? videoLink(part, seconds) : ''}</span>`).join('');
        const linked = new Map();
        for (const run of pos.runs) if (run.page !== part.page && !linked.has(run.page)) linked.set(run.page, run.seconds);
        const extra = [...linked].map(([page, seconds]) =>
            `<span>P${page} ${videoLink(state.story.parts[page - 1], seconds)}</span>`).join('');
        function adjacent(delta) {
            const target = state.story.ordered[index + delta];
            const label = delta < 0 ? t('previous') : t('next');
            const arrow = icon(delta < 0 ? 'chevron-left' : 'chevron-right');
            return `<button type="button" class="ake-ui-button ake-ui-button--secondary"${target
                ? ` data-story-select="${esc(target.id)}" title="${esc(gamePlainText(target.name))}"` : ' disabled'}>
                ${delta < 0 ? arrow : ''}${label}${delta > 0 ? arrow : ''}</button>`;
        }
        return `<nav class="mission-reading" aria-label="${t('story')}">
            <div class="mission-reading__bar">
                <button class="mission-text-action" data-story-home type="button">${icon('list')}${t('catalog')}</button>
                <div>${adjacent(-1)}${adjacent(1)}</div>
            </div>
            <div class="mission-part__heading"><strong><span class="mission-number">P${part.page}</span> ${esc(part.label)}</strong>
            <div>${cueButton(part)}${videoLink(part)}</div></div>
            ${part.rows.length > 1 ? sequence(part, row.id) : ''}
            <div class="mission-order-note mission-markers" data-marker="${marker.label}">${location}${extra}</div>
            ${orderNote(part)}
        </nav>`;
    }
    function timeline(part, groups, renderBody, optionTable) {
        const byId = new Map(groups.map(group => [group.id, group]));
        const visits = [];
        const seen = new Set();
        for (const run of part.runs) {
            if (!visits.length || visits.at(-1).owner !== run.owner) {
                visits.push({ owner: run.owner, returning: seen.has(run.owner), runs: [] });
                seen.add(run.owner);
            }
            visits.at(-1).runs.push(run);
        }
        function renderRun(run) {
            const group = byId.get(run.id) || { id: run.id };
            const { ordered } = dialogueSequence(group, [run], optionTable);
            const first = ordered[0];
            const label = first?.options
                ? first.options.map(option => gamePlainText(option.text || t('missing'))).join(' / ')
                : gamePlainText(first?.line?.text || t('missing'));
            const speaker = first?.options ? t('choice') : first?.line?.speaker;
            const kind = recordingKind(run.id);
            const title = kind === 'dialog' ? t('dialogTitle') : t(kind);
            const caption = timelineCaption(label);
            const context = run.insert ? ' · ' + t('insert') : '';
            return `<div class="mission-cue" data-cue-id="${esc(run.id)}">${videoLink(part, run.seconds)}
                <details><summary><span class="mission-cue__preview">${kind === 'dialog' ? '' : `<small>${esc(title)}</small>`}${speaker && speaker !== title ? `<b>${esc(speaker)}</b>` : ''}<span data-cue-caption>${esc(caption)}</span></span>
                <span class="mission-cue__title">${esc(title + context)} · ${t('sceneLines', { count: ordered.length })}${state.showHidden ? ` <code>${esc(run.id)}</code>` : ''}</span></summary>
                <div class="mission-cue__body">${renderBody(group, [run], true, optionTable, ordered)}</div></details></div>`;
        }
        const rows = visits.map(({ owner, returning, runs }) => {
            const mission = state.rowsById.get(owner);
            const home = state.story.positions.get(owner)?.part.page;
            const link = mission
                ? `<button class="mission-text-action" type="button" data-story-select="${esc(owner)}">
                    ${gameTextHtml(mission.name)}${icon('chevron-right')}</button>` : esc(t('missing'));
            return `<section class="mission-visit" data-visit-owner="${esc(owner)}">
                <header>${returning ? esc(t('timelineReturn')) : ''} ${link}
                    ${mission?.storyHint ? `<span>${esc(gamePlainText(mission.storyHint))}</span>` : ''}
                    ${home && home !== part.page ? `<span>${esc(t('timelinePart', { page: home }))}</span>` : ''}
                </header>${runs.map(renderRun).join('')}</section>`;
        });
        const position = part.runs.findIndex(run => run.owner === state.selectedId);
        function nearby(delta) {
            const next = state.story.parts[part.page - 1 + delta];
            if (!next?.runs.length) return '';
            const title = t(delta > 0 ? 'nextPart' : 'previousPart');
            return `<button type="button" class="mission-text-action" data-cue-part="${next.page}" title="${esc(next.label)}">
                ${delta < 0 ? icon('chevron-left') : ''} ${title} · P${next.page} ${delta > 0 ? icon('chevron-right') : ''}</button>`;
        }
        return `<div class="mission-cues" data-cue-page="${part.page}"><p>${t('sampled')}</p>
            <div class="mission-voice-tools"></div>
            <div class="mission-cue-tools">
                <input class="ake-ui-input" type="search" data-cue-filter aria-label="${esc(t('filterLines'))}"
                    placeholder="${esc(t('filterLines'))}">
                <span role="status" data-cue-results>${t('fragments', { count: part.runs.length })}</span>
                <button type="button" class="mission-text-action" data-cue-match hidden>${t('toHit')}</button>
                ${position >= 0 ? `<button type="button" class="mission-text-action" data-cue-mission="${position}">${t('timelineJump')}</button>` : ''}
                <button type="button" class="mission-text-action" data-cue-expand>${t('showAll')}</button>
            </div>
            ${rows.join('')}
            <nav class="mission-cue-footer" aria-label="${t('cues')}">
                ${nearby(-1)}<button class="mission-text-action" type="button" data-cue-top>${t('backToFilter')}</button>${nearby(1)}
            </nav></div>`;
    }

    function bindTimeline(target) {
        const input = target.querySelector('[data-cue-filter]');
        const count = target.querySelector('[data-cue-results]');
        const searchableText = node => (node.textContent + ' ' + node.dataset.recordingId).toLowerCase();
        const entries = [...target.querySelectorAll('[data-cue-id]')].map(block => ({
            block,
            details: block.querySelector('details'),
            rows: [...block.querySelectorAll('[data-recording-time]')].map(node => ({
                node, time: Number(node.dataset.recordingTime),
                text: node.querySelector('[data-voice-text]') ? null : searchableText(node)
            }))
        }));
        const expand = target.querySelector('[data-cue-expand]');
        const visits = target.querySelectorAll('[data-visit-owner]');
        const result = target.querySelector('[data-cue-match]');
        const mission = target.querySelector('[data-cue-mission]');
        let matches = [];
        let matchIndex = 0;
        function updateToggle() {
            const visible = entries.filter(entry => !entry.block.hidden);
            expand.hidden = !visible.length;
            expand.textContent = t(visible.every(entry => entry.details.open) ? 'hideAll' : 'showAll');
        }
        function reveal(entry, node) {
            entry.details.open = true;
            const target = node || entry.block;
            const document = target.querySelector('.mission-document');
            if (document && input.value && document.textContent.toLowerCase().includes(input.value.trim().toLowerCase())) {
                document.open = true;
            }
            target.querySelector('a')?.focus({ preventScroll: true });
            target.scrollIntoView({ block: 'center' });
        }
        function nextMatch() {
            if (!matches.length) return;
            reveal(...matches[matchIndex]);
            count.textContent = t('hits', { number: matchIndex + 1, count: matches.length });
            matchIndex = (matchIndex + 1) % matches.length;
        }
        function filter() {
            const query = input.value.trim().toLowerCase();
            const isTime = /^\d+(?:[:：]\d{1,2}){0,2}(?:\.\d+)?$/.test(query);
            const seconds = isTime ? query.split(/[:：]/).reduce((a, b) => a * 60 + Number(b), 0) : null;
            let visible = 0;
            matches = [];
            matchIndex = 0;
            for (const entry of entries) {
                let hit = false;
                for (const row of entry.rows) {
                    const match = Boolean(query) && (isTime
                        ? (Number.isInteger(seconds) ? Math.floor(row.time) === seconds : row.time === seconds)
                        : (row.text ?? searchableText(row.node)).includes(query));
                    row.node.classList.toggle('is-match', match);
                    if (match) matches.push([entry, row.node]);
                    hit ||= match;
                }
                hit ||= !isTime && entry.block.dataset.cueId.toLowerCase().includes(query);
                entry.block.hidden = !hit;
                if (hit) visible++;
                entry.details.open = Boolean(query) && hit;
            }
            for (const visit of visits) visit.hidden = !visit.querySelector('[data-cue-id]:not([hidden])');
            count.textContent = matches.length ? t('matched', { count: matches.length })
                : visible ? t('fragments', { count: visible }) : t('noFragments');
            result.hidden = !matches.length;
            if (mission) mission.hidden = Boolean(query);
            updateToggle();
        }
        target.addEventListener('toggle', updateToggle, true);
        input.addEventListener('input', filter);
        input.addEventListener('keydown', event => {
            if (event.key === 'Enter') nextMatch();
        });
        result.addEventListener('click', nextMatch);
        target.querySelector('[data-cue-top]').addEventListener('click', () => {
            input.focus({ preventScroll: true });
            input.scrollIntoView({ block: 'center' });
        });
        mission?.addEventListener('click', () => reveal(entries[Number(mission.dataset.cueMission)]));
        expand.addEventListener('click', () => {
            const open = entries.some(entry => !entry.block.hidden && !entry.details.open);
            for (const entry of entries) if (!entry.block.hidden) entry.details.open = open;
            updateToggle();
        });
    }
    return { overview, navigation, timeline, videoLink, bindTimeline };
}
