import { gamePlainText } from './game-text.js'

// Input tables have already been localized by AKEV3.table. Keep the game markup
// intact for gameTextHtml and leave the shared table objects untouched.
const list = value => Array.isArray(value) ? value : [];
const text = ref => typeof ref === 'object' ? String(ref?.text ?? '') : String(ref ?? '');

// Display only. Keep the full ID for lookups, comparisons and links.
export function skillIdLabel(id) {
    return String(id ?? '').replace(/^chr_\d+_[^_]+_(?=.)/i, '');
}

// A group can contain several actions. Its title and the captions of its
// level values do not name individual SkillData records.
export function skillActionName(id, patches = [], raw) {
    const names = new Set();
    for (const record of [...patches, raw]) {
        if (!record || (record.skillId && record.skillId !== id)) continue;
        const ref = record.skillName;
        const value = typeof ref === 'string' ? ref : ref?.text;
        if (typeof value !== 'string') continue;
        const name = gamePlainText(value).trim();
        if (name && name !== id) names.add(name);
    }
    return names.size === 1 ? names.values().next().value : skillIdLabel(id);
}

// Number unnamed members by their actual group order. The group's name
// stays an ownership label and never becomes a fabricated action name.
export function actionCaption(group, id, actionName = skillIdLabel(id)) {
    const ids = list(group?.skillIdList);
    const index = ids.indexOf(id);
    if (index < 0 || actionName !== skillIdLabel(id) || window.akeData?.getConfig?.()?.showHidden) return actionName;
    return window.akeI18n.t('modules.combat.overview.' + (ids.length > 1 ? 'member' : 'primary'), { n: index + 1 });
}

export function skillReference(group, id, actionName = skillIdLabel(id)) {
    const title = gamePlainText(text(group?.name)).trim();
    if (!title || !list(group?.skillIdList).includes(id)) return actionName;
    if (group.skillIdList.length === 1 && actionName === skillIdLabel(id) && !window.akeData?.getConfig?.()?.showHidden) return title;
    const caption = actionCaption(group, id, actionName);
    return title === caption ? title : `${title} · ${caption}`;
}

function levelPatches(group, patches, level) {
    const ids = new Set(list(group.skillIdList).filter(Boolean));
    const bundle = id => list(patches?.[id]?.SkillPatchDataBundle);
    if (group.skillGroupId && !Array.from(ids).some(id => bundle(id).length)) {
        ids.add(group.skillGroupId);
    }
    return Array.from(ids).flatMap(skillId => bundle(skillId)
        .filter(patch => patch?.level != null && Number(patch.level) === Number(level))
        .map(patch => ({ skillId, patch })));
}

function descriptionValues(entries) {
    const values = new Map();
    for (const { patch } of entries) {
        for (const item of list(patch.blackboard)) {
            if (!item?.key) continue;
            const key = String(item.key).toLowerCase();
            const value = item.valueStr || (item.valueDouble ?? item.value);
            // A shared placeholder may refer to several different attacks.
            // Never substitute the last attack's value into the whole group.
            values.set(key, values.has(key) && values.get(key) !== value ? null : value);
        }
    }
    return values;
}

// The tables use one signed scalar or a two-term expression, sometimes
// with a dataList,blackboard position. Never execute untrusted expressions.
function operand(expression, values) {
    const match = /^([+-]?)(\d+,\d+|[\w.]+)(?:([+\-*/])(\d+,\d+|[\w.]+))?$/.exec(expression.trim());
    if (!match) return null;
    const read = field => /^\d+(?:\.\d+)?$/.test(field) ? Number(field) : values.get(field.toLowerCase());
    const left = read(match[2]);
    if (!Number.isFinite(left)) return null;
    const a = match[1] === '-' ? -left : left;
    if (!match[3]) return a;
    const b = read(match[4]);
    if (!Number.isFinite(b)) return null;
    switch (match[3]) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': return b === 0 ? null : a / b;
    }
}

export function interpolate(ref, values, unresolved = new Set()) {
    return text(ref)
        // Character stats in parenthesized floor hints are unavailable here.
        .replace(/[（(][^（）()]*\{floor:[^{}]+\}[^（）()]*[）)]/gi, '')
        .replace(/\{([^{}]+)\}/g, (_, expression) => {
            const match = /^([^:]+)(?::0(?:\.(0{0,10})(#{0,10}))?(%)?)?$/.exec(expression.trim());
            const value = match && operand(match[1], values);
            if (!Number.isFinite(value)) {
                unresolved.add(expression);
                return '—';
            }
            if (!expression.includes(':')) return String(Number(value.toFixed(6)));
            const scaled = match[4] ? value * 100 : value;
            if (!Number.isFinite(scaled)) {
                unresolved.add(expression);
                return '—';
            }
            const places = (match[2]?.length || 0) + (match[3]?.length || 0);
            let display = scaled.toFixed(places);
            for (let i = 0; i < (match[3]?.length || 0) && display.endsWith('0'); i++) display = display.slice(0, -1);
            return display.replace(/\.$/, '') + (match[4] || '');
        });
}

function groupRows(entries, unresolved) {
    const result = [];
    const batches = new Map();
    for (const { skillId, patch } of entries) {
        const local = descriptionValues([{ patch }]);
        const rows = [];
        for (const item of list(patch.subDescDataList)) {
            if (!item) continue;
            const name = text(item.name);
            const value = interpolate(item.desc, local, unresolved);
            const conditionId = String(item.conditionId ?? '');
            if (name || value) rows.push({ name, value, conditionId });
        }
        if (!rows.length) continue;
        // Only coalesce a complete, identical display batch across variants.
        // Repeated entries and all source skill ids remain available.
        const signature = rows.every(row => row.name && row.value && !row.value.includes('—'))
            ? JSON.stringify(rows) : null;
        const sources = batches.get(signature);
        if (sources) {
            sources.push(skillId);
            continue;
        }
        const skillIds = [skillId];
        if (signature) batches.set(signature, skillIds);
        result.push(...rows.map(row => ({ ...row, skillId, skillIds })));
    }
    return result;
}

// Keep adjacent display fields in their original order. A conditional
// entry must never be paired with an unconditional one in a worked example.
export function patchPanel(skillId, patch) {
    return patch && (!patch.skillId || patch.skillId === skillId)
        ? groupRows([{ skillId, patch }], new Set()) : [];
}

function linkedTerms(sources, hyperlinks) {
    const terms = new Map();
    for (const source of sources) {
        for (const [, id] of source.matchAll(/<#([\w.-]+)>/g)) {
            if (terms.has(id)) continue;
            const entry = hyperlinks?.[id];
            const name = text(entry?.name);
            const description = text(entry?.desc);
            if (name || description) terms.set(id, { id, name, description });
        }
    }
    return Array.from(terms.values());
}

// A confirmed Final Strike can only qualify the marked Stagger field
// in its own sentence. Do not change the value of any other placeholder.
function finalStrikeDescription(ref, values, strike) {
    const source = text(ref);
    if (!strike?.key || !Number.isFinite(strike.value) || values.get(strike.key.toLowerCase()) !== null) return source;
    return source.replace(/(<#ba\.lastcombo>[^<>]+<\/>[^。！？.?!\n{}]*?<@ba\.poise>)(\{(\w+)(?::[^{}]+)?\})(?=<\/>)/gi,
        (whole, prefix, field, key) => key === strike.key ? prefix + interpolate(field, new Map([[key.toLowerCase(), strike.value]])) : whole);
}

export function getCombatGroup(group, patches, level, hyperlinks, strike) {
    const source = group || {};
    const entries = levelPatches(source, patches, level);
    const values = descriptionValues(entries);
    const unresolved = new Set();
    const describe = ref => interpolate(ref, values, unresolved);
    const description = describe(finalStrikeDescription(source.desc, values, strike));
    const variants = [];
    // Condition slots are numbered in CharGrowthTable. Their descriptions can
    // supplement the base text or supply the entire description for a form.
    const slots = Object.keys(source).map(key => /^conditionId(\d+)$/.exec(key)?.[1])
        .filter(Boolean).sort((a, b) => Number(a) - Number(b));
    for (const slot of slots) {
        const id = source[`conditionId${slot}`];
        if (!id) continue;
        variants.push({
            id: String(id),
            name: text(source[`conditionName${slot}`]),
            condition: describe(source[`conditionDesc${slot}`]).replace(/^\/\*|\*\/$/g, '').trim(),
            description: describe(source[`conditionPostDesc${slot}`])
        });
    }
    const rows = groupRows(entries, unresolved);
    const terms = linkedTerms([
        description,
        ...variants.flatMap(item => [item.condition, item.description]),
        ...rows.flatMap(item => [item.name, item.value])
    ], hyperlinks);
    return { name: text(source.name), description, variants, rows, terms, unresolvedCount: unresolved.size };
}
