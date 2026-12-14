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

export function visibleCombatSkill(item, hidden) {
    return !!item?.id && (hidden || !item.hidden) && !/^(?:chr_9000_endmin|eny_0057_dog)(?:_|$)/i.test(item.id);
}

export function visibleCombatBuff(item, hidden) {
    return !!item?.id && (hidden || !item.hidden) && !/^buff_(?:chr_9000_endmin|eny_0057_dog)(?:_|$)/i.test(item.id);
}

async function sourceTables() {
    const hidden = window.akeData?.getConfig?.().showHidden === true;
    const [files, growth, patches, characters, unlocks, talents] = await Promise.all([
        window.akeAssetIndex.listJsonFiles('SkillData', { hidden }),
        ...['CharGrowthTable', 'SkillPatchTable', 'CharacterTable'].map(key => window.AKEV3.table(key)),
        ...['CharacterPotentialTable', 'PotentialTalentEffectTable'].map(key => window.AKEV3.table(key).catch(() => null))
    ]);
    const skills = new Map(files.filter(item => visibleCombatSkill(item, hidden)).map(item => [item.id, item]));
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
    return { skills, patches, groups, potentials: potentialChanges(unlocks, talents), talents: talentChanges(growth, talents),
        names: conditionNames(growth, unlocks, talents) };
}

async function sourcesForSkill(tables, skillId, buffId, requested, signal, path = '') {
    const steps = path.startsWith('[') ? JSON.parse(path) : [];
    if (!Array.isArray(steps) || steps.length > 9) return [];
    async function loadSkill(id) {
        const file = tables.skills.get(id);
        if (!file) return null;
        const response = await (window.akeFetch || fetch)(file.contentFile, { signal });
        if (!response.ok) throw new Error('SkillData HTTP ' + response.status);
        return response.json();
    }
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
        names: tables.names, analyzeSkill: window.AKEV3SkillData.analyzeSkill, isCurrent: () => !signal?.aborted,
        follow(depth, eventPath, relation, child) {
            const step = steps[depth];
            return Array.isArray(step) && step[0] === eventPath && step[1] === relation && step[2] === child;
        }
    });
    const actionName = skillActionName(skillId, [patch], raw);
    const names = (tables.groups.get(skillId) || []).map(({ characterName, group }) =>
        [characterName, skillReference(group, skillId, actionName)].filter(Boolean).join(' · '));
    const name = [...new Set(names)].join(' / ') || actionName;
    const rows = [];
    rows.incomplete = warnings.some(warning => ['ACTION_DEPTH_LIMIT', 'ACTION_NODE_LIMIT', 'EFFECT_LIMIT',
        'MISSING_ANALYSIS', 'TRAVERSAL_LIMIT'].includes(warning.code));
    const words = labels();
    for (const effect of effects) {
        if (effect.kind !== 'buff' || effect.buffId !== buffId || effect.dynamicId) continue;
        const fromPath = sourcePath(effect);
        rows.push({
            skillId, level, levels, name, index: effect.buffIndex, path: fromPath,
            assignments: effect.assignments, frame: effect.frame, target: effect.target, character,
            conditions: compactConditions([...effect.chain.map(step =>
                window.akeI18n.t('modules.combat.overview.via.' + step.relation)), ...effect.conditions], words),
            href: combatUrl('v3_skill', skillId, { level }),
            buffHref: buffUrl(buffId, skillId, level, fromPath, effect.buffIndex)
        });
    }
    return rows;
}

export async function getBuffSource(buffId, params) {
    const skill = params.get('fromSkill');
    const path = params.get('fromPath');
    const index = Number(params.get('fromIndex'));
    const level = Number(params.get('fromLevel'));
    if (!skill || !path || !params.has('fromIndex') || !params.has('fromLevel') ||
        !Number.isSafeInteger(index) || index < 0 || !Number.isSafeInteger(level)) return null;
    const tables = await sourceTables();
    const rows = await sourcesForSkill(tables, skill, buffId, level, undefined, path);
    return rows.find(row => row.path === path && row.index === index) || null;
}

// Only load the chosen character's direct skill files on request. Neither
// prefixes nor incidental string references establish a source relationship.
export async function findBuffSources(buffId, { characterId, signal, onProgress } = {}) {
    if (!characterId) return [];
    const tables = await sourceTables();
    const candidates = [...tables.groups].filter(([, owners]) => owners.some(owner => owner.characterId === characterId));
    const ids = candidates.map(([id]) => id).filter(id => tables.skills.has(id));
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
