import { gameTextHtml, gamePlainText } from './game-text.js';
import { acceptanceAreas, conditionType, constant, missionArea, relatedScriptChecks } from './mission-flow.js';

function vector(point, separator = ', ') {
    const coords = [point?.x, point?.y, point?.z];
    return coords.every(Number.isFinite) ? coords.map(v => Number(v.toFixed(2))).join(separator) : '';
}

export function missionDetails({ row, flow, state, auxiliary, t, storyText, escapeHtml: esc, missionPeriod }) {
    const mode = row.meta?.acceptMode;
    const info = mode?.modeInfo;
    const code = id => state.showHidden && id ? ` <code>${esc(id)}</code>` : '';
    const scene = id => gameTextHtml(auxiliary.LevelDescTable?.[id]?.showName?.text || t('unknownMap')) + code(id);
    const field = (label, value) => value ? `<div class="mission-flow-field"><b>${esc(label)}</b><span>${value}</span></div>` : '';
    const tag = label => `<span class="ake-ui-badge">${esc(label)}</span>`;
    const fallback = t('unavailable');
    const areas = [];

    function formatShape(shape) {
        if (!shape || !vector(shape.position)) return fallback;
        const kind = shape.type || shape.shapeType;
        const parts = [`XYZ (${vector(shape.position)})`];
        if (kind === 'Sphere' && Number.isFinite(shape.radius)) parts.push(t('radius', { value: shape.radius }));
        else if (kind === 'Box' && vector(shape.size)) {
            parts.push(t('box', { value: vector(shape.size, ' × ') }));
            const angles = shape.eulerAngles;
            if (vector(angles) && (angles.x || angles.y || angles.z)) parts.push(t('rotation', { value: vector(angles, '°, ') + '°' }));
        } else parts.push(esc(kind || fallback));
        return parts.join(' · ');
    }

    function areaLabel(levelId, areaId) {
        if (!levelId || !areaId) return fallback;
        const index = areas.push({ levelId, areaId }) - 1;
        return `${scene(levelId)}${code(areaId)} <span data-mission-area="${index}">${t('locating')}</span>`;
    }

    function acceptance() {
        const method = mode?.mode ? t('mode.' + mode.mode, {}, mode.mode) : fallback;
        const entries = [field(t('method'), esc(method))];
        if (mode?.mode === 'EnterArea') {
            const locations = acceptanceAreas(mode).map(a => areaLabel(a.levelId, a.missionAreaId));
            entries.push(field(t('area'), locations.join('<br>') || fallback));
        } else if (info?.npcProxyId) {
            entries.push(field(t('npc'), `<span data-mission-npc>${t('locating')}</span>`));
            if (mode.mode === 'NPC' && info.finishId >= 0) entries.push(field(t('dialogEnd'), esc(info.finishId)));
        } else if (mode?.mode === 'ScriptAction' && mode.levelId) {
            entries.push(field(t('map'), scene(mode.levelId)));
        }
        if (row.metaFailed) entries.push(field(t('warning'), t('missingMeta')));
        return `<section class="ake-ui-section mission-accept">
            <header class="ake-ui-section__header"><h2 class="ake-ui-section__title">${t('trigger')}</h2></header>
            ${entries.join('')}<div data-mission-accept-dialog></div><div data-mission-checks></div>
        </section>`;
    }

    function fillLocations(panel, data) {
        panel.querySelectorAll('[data-mission-area]').forEach(el => {
            const { levelId, areaId } = areas[Number(el.dataset.missionArea)];
            el.innerHTML = formatShape(missionArea(data, levelId, areaId));
        });
        const target = panel.querySelector('[data-mission-npc]');
        if (!target) return;
        const id = info.npcProxyId;
        const proxy = data.NpcProxyTable?.dataTable?.[id];
        const extra = data.NpcProxyExDataTable?.proxyInfoData?.[id];
        const name = state.textTable['npcName_' + extra?.npcNameId]?.text;
        const point = proxy?.proxyId === id && vector(proxy.position);
        target.innerHTML = [
            gameTextHtml(name || t('unknownNpc')) + code(id),
            scene(proxy?.levelId || info.levelId || mode.levelId),
            point ? `XYZ (${point})` : fallback
        ].join(' · ');
    }

    function stepLink(id) {
        const step = flow.byId.get(id);
        if (!step) return t('otherStep') + code(id);
        const label = t('step', { value: step.marker });
        return `<button type="button" class="mission-flow-link" data-mission-jump="${step.index}">${label}</button>`;
    }

    function missionName(id) {
        const entry = state.missionEntries.get(id);
        const name = state.textTable[entry?.missionName?.key]?.text;
        if (!name) return t('otherMission') + code(id);
        if (id === row.id) return gameTextHtml(name);
        return window.AKEUI.entryLinkHtml({ plugin: 'v3_mission', id, label: gamePlainText(name), contentHtml: gameTextHtml(name) });
    }

    // Keep boolean operators, grouping and repeated operands in their original order.
    function combine(condition) {
        const children = (condition.subConditions || []).map(formatCondition);
        const expr = condition.conditionEvalString || '';
        const tokens = expr.match(/\{\d+\}|and|or|not|[()]/gi) || [];
        if (children.length && tokens.join('') === expr.replace(/\s/g, '') && tokens.length) {
            const used = new Set();
            const parts = tokens.map(token => {
                if (token[0] === '{') {
                    const index = Number(token.slice(1, -1));
                    used.add(index);
                    return children[index];
                }
                return token === '(' || token === ')' ? token : t(token.toLowerCase());
            });
            if (used.size === children.length && parts.every(Boolean)) return '(' + parts.join(' ') + ')';
        }
        return [t('combination') + code(expr), ...children].join(' · ');
    }

    function formatCondition(c) {
        if (!c) return fallback;
        const type = conditionType(c);
        const comparison = constant(c._comparer);
        const operator = { Equal: '=', NotEqual: '≠', GreaterEqual: '≥', Greater: '>', LessEqual: '≤', Less: '<' }[comparison];
        const op = esc(operator || comparison || '?');
        const progress = constant(c._progressToCompare);
        if (type === 'CombineCondition') return combine(c);
        if (type === 'GameConditionServerPlaceHolder') return t('server');
        if (type === 'ReachDestination') return t('reach') + ' ' + areaLabel(constant(c._mapId), constant(c._areaId));
        if (type === 'CheckPlayerInMap') return t('inMap') + (constant(c._mapId) ? ' ' + scene(constant(c._mapId)) : '');
        if (type === 'CheckMissionState' || type === 'CheckQuestState') {
            const isQuest = type === 'CheckQuestState';
            const id = constant(isQuest ? c._questId : c._missionId);
            const target = constant(isQuest ? c._targetQuestState : c._targetMissionState);
            if (!id || !target) return t('dynamic');
            return [isQuest ? stepLink(id) : missionName(id), op, esc(t('state.' + target, {}, target))].join(' ');
        }
        if (type === 'CheckTalkOptionFinish') {
            const finish = constant(c._finishId);
            return t('talk') + (finish >= 0 ? ' · ' + t('dialogEnd') + ' ' + esc(finish) : '') + code(constant(c._dialogId));
        }
        if (type === 'CheckAdventureLevel' && progress != null) return `${t('level')} ${op} ${esc(progress)}`;
        if (type === 'CheckInTimeTableTimeRange') return esc(missionPeriod(constant(c._timeId), auxiliary) || t('dynamic'));
        if (type.startsWith('CheckLevelScriptProperty')) {
            const value = constant(c._value);
            return t('scriptValue') + code(constant(c._key)) + (value != null ? ` ${op} ${esc(value)}` : '');
        }
        const item = auxiliary.ItemTable?.[constant(c._itemId)];
        if (item?.name?.text) return gameTextHtml(item.name.text) + (progress != null ? ` ${op} ${esc(progress)}` : '');
        return t('otherCondition') + code(type);
    }

    function scriptChecks(scripts, owned) {
        const checks = relatedScriptChecks(row.mission, scripts, owned);
        if (!checks.length) return '';
        const content = checks.map(({ sceneId, scriptId, tasks, volumes }) => {
            const groups = tasks.map(checks => {
                const labels = checks.map(formatCondition);
                return `<div class="mission-flow-check">${labels.join('<br>')}</div>`;
            });
            for (const { enter, exit } of volumes) {
                groups.push(field(t('enter'), enter.map(formatShape).join('<br>')));
                groups.push(field(t('exit'), exit.map(formatShape).join('<br>')));
            }
            return `<div class="mission-flow-script"><strong>${scene(sceneId)}${code(scriptId)}</strong>${groups.join('')}</div>`;
        });
        return `<details class="ake-ui-details"><summary>${t('scriptChecks')}</summary><div class="ake-ui-details__body">
            <div class="mission-objective__meta">${t('uncertain')}</div>${content.join('')}</div></details>`;
    }

    const resolve = ref => state.textTable[ref?.key]?.text || ref?.text || '';
    function stepTitle({ quest, objectives }) {
        return objectives.map(o => resolve(o.description)).find(Boolean) ||
            (quest.overrideMissionDesc && resolve(quest.descriptionOverride)) ||
            (objectives.length ? t('conditionStep') : t('transition'));
    }

    function stepHtml(step, open, extras) {
        const { quest, objectives, marker, index } = step;
        const badges = [];
        if (step.unresolved) badges.push(t('unresolved'));
        if (quest.questType && quest.questType !== 'Normal') badges.push(t('kind.' + quest.questType, {}, quest.questType));
        if (quest.showMode === 'AlwaysHide') badges.push(t('hidden'));
        if (step.previous.length > 1) badges.push(t('join'));
        if (step.parallel) badges.push(storyText('parallel'));
        const description = quest.overrideMissionDesc ? resolve(quest.descriptionOverride) : '';
        const titles = objectives.map(o => resolve(o.description));
        const summary = stepTitle(step);
        const lines = [
            description && description !== summary ? `<div class="mission-description">${gameTextHtml(description)}</div>` : '',
            ...titles.map((title, i) => {
                const label = objectives.length > 1 ? t('objective', { value: i + 1 }) : t('objectiveText');
                return title && (title !== summary || objectives.length > 1) ? field(label, gameTextHtml(title)) : '';
            }),
            '<div data-mission-lines></div>'
        ];
        const conditions = [
            field(t('previous'), step.previous.map(stepLink).join(' ')),
            field(t('next'), step.next.map(stepLink).join(' ')),
            ...objectives.map((o, i) => {
                const label = objectives.length > 1 ? t('objectiveCondition', { value: i + 1 }) : t('condition');
                return o.condition ? field(label, formatCondition(o.condition)) : '';
            }),
            quest.failedCondition ? field(t('failure'), formatCondition(quest.failedCondition)) : ''
        ];
        return `<details class="mission-quest" data-mission-step="${index}"${open ? ' open' : ''}>
            <summary><span class="mission-objective__index">${marker}</span><span class="mission-quest__desc">
                ${badges.map(tag).join(' ')} ${gameTextHtml(summary)}</span></summary>
            <div class="mission-quest__body">${lines.join('')}
                ${conditions.some(Boolean) ? `<details class="mission-conditions"><summary>${storyText('details')}</summary>
                    ${conditions.join('')}</details>` : ''}${extras}</div></details>`;
    }

    return { acceptance, fillLocations, scriptChecks, stepTitle, stepHtml };
}
