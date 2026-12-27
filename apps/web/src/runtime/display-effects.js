export function replaceEffectPlaceholders(desc, useItem, equipItem, valueTip = display => display) {
    const values = {};
    const scopedValues = {};
    (useItem?.useActions || []).forEach(action => {
        [action.buffBBData, action.skillBBData].forEach(data => {
            (data?.blackboard || []).forEach(row => {
                const key = String(row.key).toLowerCase();
                const value = row.valueStr || row.value;
                values[key] = value;
                const scopeId = data.buffId || data.skillId;
                if (scopeId) scopedValues[`${String(scopeId).toLowerCase()}\\${key}`] = value;
            });
        });
    });
    (equipItem?.condParams || []).forEach((value, index) => {
        const numeric = Number(value);
        if (Number.isFinite(numeric)) values[`param${index + 1}`] = numeric;
    });
    if (equipItem?.chargeCount !== undefined) values.count = equipItem.chargeCount;
    return String(desc || '').replace(/\{([^}]+)\}/g, (match, expression) => {
        const parts = expression.split(':');
        let source = parts[0].replace(/\s+/g, '');
        const format = parts[1] || '';
        let missingScopedValue = false;
        source = source.replace(/([a-zA-Z_][a-zA-Z0-9_]*)\\([a-zA-Z_][a-zA-Z0-9_]*)/g, (scopedMatch, scopeId, key) => {
            const scopedKey = `${scopeId.toLowerCase()}\\${key.toLowerCase()}`;
            if (!(scopedKey in scopedValues)) {
                missingScopedValue = true;
                return scopedMatch;
            }
            return `(${Number(scopedValues[scopedKey])})`;
        });
        if (missingScopedValue) return match;
        const names = source.match(/[a-zA-Z_][a-zA-Z0-9_]*/g) || [];
        if (names.some(name => !(name.toLowerCase() in values))) return match;
        let resolved = source;
        names.forEach(name => { resolved = resolved.replace(new RegExp(`\\b${name}\\b`, 'g'), `(${Number(values[name.toLowerCase()])})`); });
        let result;
        try {
            if (!/^[\d.eE+*/%()\s-]+$/.test(resolved)) return match;
            result = Function(`"use strict"; return (${resolved});`)();
        } catch {
            return match;
        }
        if (!Number.isFinite(result)) return match;
        let formatted;
        if (format.includes('%')) {
            const precision = format.includes('.') ? format.split('.')[1].replace('%', '').length : 0;
            formatted = `${(result * 100).toFixed(precision)}%`;
        } else {
            const precision = format.includes('.') ? format.split('.')[1].length : 0;
            formatted = precision ? result.toFixed(precision) : String(result);
        }
        const originalExpr = parts[0].replace(/\s+/g, '');
        const changed = resolved !== originalExpr && /[+\-*/()]/.test(originalExpr);
        return valueTip(formatted, {
            rawValue: changed ? originalExpr : result,
            value: result,
            changed,
            expression: originalExpr,
            formula: changed ? `${resolved} = ${result}` : undefined
        });
    });
}


function formatPlaceholderValue(value, format) {
    const formatMatch = String(format || '').match(/^0(?:\.(0+))?(%)?$/);
    if (!formatMatch) return String(value);

    const precision = formatMatch[1]?.length || 0;
    const formattedValue = formatMatch[2] ? value * 100 : value;
    return formattedValue.toFixed(precision) + (formatMatch[2] || '');
}

function removeDynamicFloorSegments(text) {
    return String(text || '').replace(/[（(][^（）()]*\{floor:[^{}]+\}[^（）()]*[）)]/gi, '');
}

export function formatCharacter(desc, valueMap, modifierTypes, modifierTypeMap, tip) {
    const normalizePlaceholderValue = value => {
        if (!value || typeof value !== 'object') return value;
        for (const key of ['value', 'valueFloat', 'valueDouble', 'valueInt', 'floatValue', 'paramValue', 'attrValue']) {
            if (value[key] !== undefined && value[key] !== value) return normalizePlaceholderValue(value[key]);
        }
        return value;
    };
    const lowerValueMap = {};
    for (const [key, val] of Object.entries(valueMap || {})) {
        lowerValueMap[String(key).toLowerCase()] = normalizePlaceholderValue(val);
    }
    const lowerModTypes = {};
    if (modifierTypes) {
        for (const [key, val] of Object.entries(modifierTypes)) {
            lowerModTypes[String(key).toLowerCase()] = val;
        }
    }
    return removeDynamicFloorSegments(desc).replace(/\{([^}]+)\}/g, (match, p1) => {
        const parts = p1.split(':');
        const expr = parts[0].replace(/\s+/g, '');
        const format = parts[1] ? parts[1].trim() : '';
        const varNames = expr.match(/[a-zA-Z_][a-zA-Z0-9_]*/g) || [];
        const missingVar = varNames.find(name => !(name.toLowerCase() in lowerValueMap));
        if (missingVar) return match;
        let evalExpr = expr;
        for (const name of varNames) {
            const value = lowerValueMap[name.toLowerCase()];
            const regex = new RegExp(`\\b${name}\\b`, 'g');
            evalExpr = evalExpr.replace(regex, `(${value})`);
        }
        if (!/^[\d.eE+*/%()\s-]+$/.test(evalExpr)) return match;
        let result;
        try {
            result = new Function('return ' + evalExpr)();
        } catch (e) {
            return match;
        }
        if (!Number.isFinite(result)) return match;
        let formatted = formatPlaceholderValue(result, format);
        if (modifierTypeMap) {
            const matchedModType = varNames.map(name => lowerModTypes[name.toLowerCase()]).find(v => v != null);
            if (matchedModType != null) {
                const modName = modifierTypeMap[String(matchedModType)] || '';
                if (modName) formatted += ` <span class="attr-node-modifier-tag">${modName}</span>`;
            }
        }
        const bindings = Object.fromEntries(varNames.map(name => [name, lowerValueMap[name.toLowerCase()]]));
        const changed = !(varNames.length === 1 && expr.toLowerCase() === varNames[0].toLowerCase());
        const rawValue = varNames.length === 1 ? bindings[varNames[0]] : Object.entries(bindings).map(([key, value]) => `${key}=${value}`).join(', ');
        return tip ? tip(formatted, {
            rawValue, value: result, changed, expression: expr,
            formula: changed ? `${evalExpr} = ${result}` : undefined,
            bindings
        }) : formatted;
    });
}

export function formatPatch(desc, valueMap, tip) {
    const lowerValueMap = {};
    for (const [key, val] of Object.entries(valueMap)) {
        lowerValueMap[key.toLowerCase()] = val;
    }
    return desc.replace(/\{([^}]+)\}/g, (match, p1) => {
        const parts = p1.split(':');
        const expr = parts[0].replace(/\s+/g, '');
        const format = parts[1] ? parts[1].trim() : '';
        const varNames = expr.match(/[a-zA-Z_][a-zA-Z0-9_]*/g) || [];
        const missingVar = varNames.find(name => !(name.toLowerCase() in lowerValueMap));
        if (missingVar) return match;
        let evalExpr = expr;
        for (const name of varNames) {
            const value = lowerValueMap[name.toLowerCase()];
            evalExpr = evalExpr.replace(new RegExp(`\\b${name}\\b`, 'g'), `(${value})`);
        }
        if (!/^[\d.eE+*/%()\s-]+$/.test(evalExpr)) return match;
        let result;
        try { result = new Function('return ' + evalExpr)(); } catch (e) { return match; }
        if (!Number.isFinite(result)) return match;
        let formatted;
        if (format.includes('%')) formatted = (result * 100).toFixed(1) + '%';
        else if (format.includes('.')) {
            const precision = format.split('.')[1]?.length || 1;
            formatted = result.toFixed(precision);
        }
        else if (format.includes('0')) formatted = Math.round(result).toString();
        else formatted = result.toString();
        const bindings = Object.fromEntries(varNames.map(name => [name, lowerValueMap[name.toLowerCase()]]));
        const changed = !(varNames.length === 1 && expr.toLowerCase() === varNames[0].toLowerCase());
        const rawValue = varNames.length === 1 ? bindings[varNames[0]] : Object.entries(bindings).map(([key, value]) => `${key}=${value}`).join(', ');
        return tip ? tip(formatted, {
            rawValue, value: result, changed, expression: expr,
            formula: changed ? `${evalExpr} = ${result}` : undefined,
            bindings
        }) : formatted;
    });
}
