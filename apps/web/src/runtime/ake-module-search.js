import { shallowRef } from 'vue';
import { gamePlainText } from './game-text.js';
export default function initialize() {
(function () {
    'use strict';
    if (window.AKEModuleSearch) return;

    // pinyin-pro 3.29.0 (MIT), vendored locally; no search text leaves the browser.
    // Keep ordinary substring matching first, including IDs and non-Chinese text.
    const cache = new Map();
    let cachedQuery = '';
    let cachedCharacters = 0;
    const dictionary = shallowRef(window.pinyinPro);
    let pendingField = null;

    function pinyinReady() {
        // Vue filters track the ref. Legacy directories listen to their own input event.
        dictionary.value = window.pinyinPro;
        const pending = pendingField;
        pendingField = null;
        if (pending?.field.isConnected && pending.field.value === pending.value) {
            pending.field.dispatchEvent(new Event('input', { bubbles: true }));
        }
    }

    function matches(value, query) {
        const text = gamePlainText(value).toLocaleLowerCase();
        const needle = String(query ?? '').toLocaleLowerCase();
        if (text.includes(needle)) return true;
        if (!/[\u3400-\u9fff\uf900-\ufaff]/u.test(text)
            || !/^[a-zü\s']+$/u.test(needle) || !/[a-zü]/u.test(needle)) return false;
        if (!dictionary.value?.match) {
            const field = document.activeElement;
            if (field instanceof HTMLInputElement && (pendingField?.field !== field || pendingField.value !== field.value) &&
                field.value.trim().toLocaleLowerCase() === needle &&
                !field.closest('.module-search') &&
                field.matches('#contentArea :is(input[type="search"], input[id*="search" i])')) {
                pendingField = { field, value: field.value };
            }
            return false;
        }

        const pinyinQuery = needle.replace(/[\s']/gu, '');
        if (cachedQuery !== pinyinQuery) {
            cache.clear();
            cachedCharacters = 0;
            cachedQuery = pinyinQuery;
        }
        if (cache.has(text)) return cache.get(text);
        const result = dictionary.value.match(text, pinyinQuery, {
            continuous: true, precision: 'first', lastPrecision: 'start', v: true
        }) !== null;
        // Bound memory when searching large archives or changing data sources.
        if (cache.size >= 4096 || cachedCharacters + text.length > 1000000) {
            cache.clear();
            cachedCharacters = 0;
        }
        if (text.length <= 1000000) {
            cache.set(text, result);
            cachedCharacters += text.length;
        }
        return result;
    }

    window.AKEModuleSearch = Object.freeze({ matches, pinyinReady });
})();

}
