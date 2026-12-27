import { sharedLoad } from './shared-request.js'
import { describeBuff } from './combact-buffs.js'
import { createBuffReader } from './combat-links.js'
import { gamePlainText } from './game-text.js'
import { skillActionName, skillReference } from './combat-groups.js'
import { collectCombatEffects, compactConditions, conditionNames, labels } from './combat-effects.js'
import { potentialChanges, talentChanges } from './combat-values.js'

// A link identifies a call site, never a value supplied by the URL. Re-read
// the source at the requested level before using any of its assignments.
export function combatUrl(plugin, id, fields = {}) {
    const url = new URL(window.__akeRouter.entryUrl(plugin, id), window.location.href);
    for (const [key, value] of Object.entries(fields)) {
        if (value != null && value !== '') url.searchParams.set(key, String(value));
    }
    return url.href;
}

export function buffUrl(buffId, skillId, level, path, index) {
    return combatUrl('v3_buff', buffId, {
        fromSkill: skillId, fromLevel: level, fromPath: path, fromIndex: index
    });
}

// Include each callback, so the same child invoked twice with different inputs
// retains its own values. A direct action still uses its plain event path.
export function sourcePath(effect) {
    if (!effect.chain.length) return effect.path;
    const calls = effect.chain.map((step, i) => [
        step.path, step.relation, effect.chain[i + 1]?.skillId || effect.skillId
    ]);
    return JSON.stringify([...calls, effect.path]);
}

// Parent IDs and exact creation slots are addresses, never trusted
// operands. The resolver below replays the path against the current data.
function splitSource(path) {
    if (typeof path !== 'string' || path.length > 16384) return null;
    if (!path.startsWith('{')) return { root: path, via: [] };
    try {
        const { root, via } = JSON.parse(path);
        if (typeof root !== 'string' || !root || !Array.isArray(via) || via.length > 3
            || !via.every(edge => Array.isArray(edge) && edge.length === 2
                && edge.every(field => typeof field === 'string' && field))) return null;
        return { root, via };
    } catch { return null; }
}

export function childSource(path, parent, link) {
    const parts = splitSource(path);
    if (!parts || !parent || parts.via.length >= 3 || !link?.path || !['create', 'aura'].includes(link.relation)) return '';
    return JSON.stringify({ root: parts.root, via: [...parts.via, [parent, link.path]] });
}

export function visibleCombatSkill(item, hidden) {
    return !!item?.id && (hidden || !item.hidden) && !/^(?:chr_9000_endmin|eny_0057_dog)(?:_|$)/i.test(item.id);
}

export function visibleCombatBuff(item, hidden) {
    return !!item?.id && (hidden || !item.hidden) && !/^buff_(?:chr_9000_endmin|eny_0057_dog)(?:_|$)/i.test(item.id);
}

async function sourceTables() {
    const hidden = window.akeData?.getConfig?.().showHidden === true;
    const [files, statusFiles, growth, patches, characters, unlocks, talents] = await Promise.all([
        window.akeAssetIndex.listJsonFiles('SkillData', { hidden }),
        window.akeAssetIndex.listJsonFiles('BuffData', { hidden }).catch(() => []),
        ...['CharGrowthTable', 'SkillPatchTable', 'CharacterTable'].map(key => window.AKEV3.table(key)),
        ...['CharacterPotentialTable', 'PotentialTalentEffectTable'].map(key => window.AKEV3.table(key).catch(() => null))
    ]);
    const skills = new Map(files.filter(item => visibleCombatSkill(item, hidden)).map(item => [item.id, item]));
    const buffs = new Map(statusFiles.filter(item => visibleCombatBuff(item, hidden)).map(item => [item.id, item]));
    const groups = new Map();
    for (const [characterId, character] of Object.entries(growth)) {
        if (!visibleCombatSkill({ id: characterId }, hidden)) continue;
        const characterName = gamePlainText(window.AKEV3.text(characters[characterId]?.name || character.name, ''));
        for (const group of Object.values(character.skillGroupMap || {})) {
            for (const id of group.skillIdList || []) {
                if (!groups.has(id)) groups.set(id, []);
                groups.get(id).push({ characterId, characterName, group });
            }
        }
    }
    return { skills, buffs, patches, groups, characters, potentials: potentialChanges(unlocks, talents), talents: talentChanges(growth, talents),
        names: conditionNames(growth, unlocks, talents) };
}

async function sourcesForSkill(tables, skillId, buffId, requested, signal, path = '') {
    const address = splitSource(path);
    if (!address) return [];
    const { root, via } = address;
    let steps = [];
    if (root.startsWith('[')) {
        try { steps = JSON.parse(root); } catch { return []; }
        if (!Array.isArray(steps) || steps.length > 9) return [];
    }
    const loadBuff = tables.readBuff || createBuffReader(tables.buffs, signal);
    const files = tables.files || new Map();
    const loadSkill = id => sharedLoad(files, id, async () => {
        const file = tables.skills.get(id);
        if (!file) return null;
        const response = await (window.akeFetch || fetch)(file.contentFile, { signal });
        if (!response.ok) throw new Error('SkillData HTTP ' + response.status);
        const data = await response.json();
        if (!data || typeof data !== 'object' || Array.isArray(data) || data.skillId && data.skillId !== id) return null;
        return data;
    }, signal);
    const raw = await loadSkill(skillId);
    if (!raw) return [];
    const bundle = tables.patches[skillId]?.SkillPatchDataBundle || [];
    const levels = [...new Set(bundle.map(item => Number(item.level)).filter(Number.isFinite))].sort((a, b) => a - b);
    const level = requested ?? levels.at(-1) ?? Number(raw.level ?? 1);
    if (!Number.isFinite(level) || (levels.length ? !levels.includes(level) : level !== Number(raw.level || 1))) return [];
    const patch = bundle.find(row => Number(row.level) === level);
    const analysis = await window.AKEV3SkillData.analyzeSkill(raw, patch, { level, skipGraph: true });
    const character = tables.groups.has(skillId);
    const { effects, warnings } = await collectCombatEffects({
        skillId, analysis, level, raw, loadSkill, patches: tables.patches, potentials: tables.potentials, talents: tables.talents, character,
        loadBuff: !path || steps.some(step => typeof step?.[0] === 'string' && step[0].includes('.status['))
            ? loadBuff : undefined,
        rootSkills: !path ? tables.rootSkills : undefined,
        names: tables.names, analyzeSkill: window.AKEV3SkillData.analyzeSkill, isCurrent: () => !signal?.aborted,
        follow(depth, eventPath, relation, child) {
            if (!path) return true;
            const step = steps[depth];
            return Array.isArray(step) && step[0] === eventPath && step[1] === relation && step[2] === child;
        }
    });
    const actionName = skillActionName(skillId, [patch], raw);
    const names = (tables.groups.get(skillId) || []).map(({ characterName, group }) =>
        [characterName, skillReference(group, skillId, actionName)].filter(Boolean).join(' · '));
    const name = [...new Set(names)].join(' / ') || actionName;
    const rows = [];
    rows.incomplete = warnings.some(warning => ['ACTION_DEPTH_LIMIT', 'ACTION_NODE_LIMIT', 'EFFECT_LIMIT', 'LOAD_FAILED',
        'MISSING_ANALYSIS', 'TRAVERSAL_LIMIT', 'MISSING_SKILL', 'BUFF_LOAD_FAILED', 'DYNAMIC_BUFF', 'DYNAMIC_SKILL'].includes(warning.code));
    const words = labels(tables.names);
    const owners = tables.groups.get(skillId) || [];
    const characterData = owners.length === 1 ? tables.characters[owners[0].characterId] : undefined;
    const seen = new Set();
    const children = new Map();
    let budget = 4000;
    async function visit(index, record, origin, depth, conditions, parents) {
        signal?.throwIfAborted();
        if (--budget < 0) { rows.incomplete = true; return; }
        const id = record.buffId || record.id;
        const { assignments, target, actionBound, windowSeconds } = record;
        if (!id || parents.includes(id)) return;
        const key = JSON.stringify([id, target, assignments, actionBound, windowSeconds]);
        if (id === buffId && (!path || path === origin.path)) {
            // Several indistinguishable launch slots can prove the same
            // application. Retain the first verifiable address of each case.
            const identity = JSON.stringify([key, origin.frame, conditions]);
            if (!path && seen.has(identity)) return;
            seen.add(identity);
            rows.push({
                skillId, level, levels, name, index, ...origin, assignments, target, character, characterData,
                actionBound, windowSeconds, conditions, href: combatUrl('v3_skill', skillId, { level }),
                buffHref: buffUrl(buffId, skillId, level, origin.path, index)
            });
            return;
        }
        if (depth >= 3 || path && via[depth]?.[0] !== id) return;
        if (!children.has(key)) {
            if (children.size >= 160) { rows.incomplete = true; return; }
            try {
                const raw = await loadBuff(id);
                signal?.throwIfAborted();
                const result = describeBuff(raw, { assignments, target, character, characterData,
                    names: tables.names, actionBound, windowSeconds });
                children.set(key, result.links.filter(link => ['create', 'aura'].includes(link.relation)));
            } catch (error) {
                if (signal?.aborted || error.name === 'AbortError') throw error;
                rows.incomplete = true;
                children.set(key, []);
            }
        }
        for (const link of children.get(key)) {
            if (path && via[depth]?.[1] !== link.path) continue;
            const next = childSource(origin.path, id, link);
            if (!next) continue;
            await visit(index, link, { path: next, frame: origin.frame, indirect: true }, depth + 1,
                compactConditions([...conditions, link.trigger, ...link.conditions], words), [...parents, id]);
        }
    }
    for (const effect of effects) {
        if (effect.kind !== 'buff' || effect.dynamicId) continue;
        const fromPath = sourcePath(effect);
        if (path && root !== fromPath) continue;
        const origin = { frame: effect.frame, path: fromPath, indirect: !!effect.chain.length };
        const conditions = compactConditions([...effect.chain.map(step =>
            window.akeI18n.t('modules.combat.overview.via.' + step.relation)), ...effect.conditions], words);
        await visit(effect.buffIndex, effect, origin, 0, conditions, []);
    }
    return rows;
}

export async function getBuffSource(buffId, params) {
    const skill = params.get('fromSkill');
    const path = params.get('fromPath');
    const index = Number(params.get('fromIndex'));
    const level = Number(params.get('fromLevel'));
    if (!skill || !path || !/^\d+$/.test(params.get('fromIndex') || '') || !/^\d+$/.test(params.get('fromLevel') || '') ||
        !Number.isSafeInteger(index) || index < 0 || !Number.isSafeInteger(level)) return null;
    const tables = await sourceTables();
    const rows = await sourcesForSkill(tables, skill, buffId, level, undefined, path);
    return rows.find(row => row.path === path && row.index === index) || null;
}

// A user-initiated search starts from the selected group members and
// follows actual enabled callbacks and applications. Share reads only
// for this search, including its cancellation signal.
export async function findBuffSources(buffId, { characterId, signal, onProgress } = {}) {
    if (!characterId) return [];
    const tables = await sourceTables();
    const candidates = [...tables.groups].filter(([, owners]) => owners.some(owner => owner.characterId === characterId));
    const ids = candidates.map(([id]) => id).filter(id => tables.skills.has(id));
    tables.files = new Map();
    tables.readBuff = createBuffReader(tables.buffs, signal);
    tables.rootSkills = new Set(ids);
    let cursor = 0;
    let done = 0;
    let incomplete = candidates.length !== ids.length;
    const slots = [];
    async function worker() {
        while (cursor < ids.length) {
            signal?.throwIfAborted();
            const index = cursor++;
            try {
                slots[index] = await sourcesForSkill(tables, ids[index], buffId, null, signal);
                if (slots[index].incomplete) incomplete = true;
            } catch (error) {
                if (signal?.aborted || error.name === 'AbortError') throw error;
                incomplete = true;
            }
            signal?.throwIfAborted();
            onProgress?.(++done, ids.length);
        }
    }
    await Promise.all(Array.from({ length: Math.min(3, ids.length) }, worker));
    const results = slots.flat();
    results.incomplete = incomplete;
    return results;
}
