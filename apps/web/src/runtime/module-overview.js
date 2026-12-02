import { h, render as renderVue } from 'vue'
import ModuleOverview from '../ModuleOverview.vue'

const roots = new WeakMap();
export default function initialize() {
    const homeIconHtml = '<span class="ake-module-home__icon" aria-hidden="true">&#8962;</span>';
    const searchSelectors = {
        v3_cc: '[data-ake-module="cc"] .ake-ui-directory__search',
        research: '[data-ake-module="research"] .ake-ui-directory__search',
        v3_character: '[data-ake-module="character"] .ake-ui-directory__search',
        v3_weapon: '[data-ake-module="weapon"] .ake-ui-directory__search',
        v3_enemy: '[data-ake-module="enemy"] .ake-ui-directory__search',
        v3_equip: '[data-ake-module="equip"] .ake-ui-directory__search',
        v3_activity: '[data-ake-module="activity"] .ake-ui-directory__search',
        v3_item: '[data-ake-module="item"] .ake-ui-directory__search',
        v3_shop: '[data-ake-module="shop"] .ake-ui-directory__search',
        v3_dungeon: '[data-ake-module="dungeon"] .ake-ui-directory__search',
        monument: '[data-ake-module="monument"] .ake-ui-directory__search',
        v3_achievement: '[data-ake-module="achievement"] .ake-ui-directory__search',
        v3_archive: '[data-ake-module="archive"] > .ake-ui-directory__sidebar .ake-ui-directory__search:not(.ake-ui-directory__search--mobile)',
        v3_mission: '[data-ake-module="mission"] .ake-ui-directory__search',
        v3_skill: '[data-ake-module="skill"] > .ake-ui-directory__sidebar .ake-ui-directory__search',
        v3_buff: '[data-ake-module="buff"] > .ake-ui-directory__sidebar .ake-ui-directory__search',
        baker: '[data-ake-module="baker"] .ake-ui-directory__search',
    };
    function text(value, fallback) {
        return value === undefined || value === null || value === '' ? (fallback || '') : String(value);
    }

    function markVersionChange(element, item, foresightLabel) {
        if (!element || !item) return;
        if (item.isForesight) {
            element.dataset.akeChange = 'foresight';
            element.dataset.akeChangeLabel = foresightLabel || '前瞻';
            return;
        }
        if (!item.changeType) return;
        const label = item.changeType === 'added'
            ? (window.akeData?.t('versionDiff.added', null, '新增') || '新增')
            : (window.akeData?.t('versionDiff.modified', null, '修改') || '修改');
        element.dataset.akeChange = item.changeType;
        element.dataset.akeChangeLabel = label;
    }

    function visibleTextTokens(root, maxTokens = 1200) {
        const tokens = [];
        let truncated = false;
        const visit = node => {
            if (tokens.length >= maxTokens) { truncated = true; return; }
            if (node.nodeType === Node.TEXT_NODE) {
                const value = String(node.textContent || '').replace(/\s+/g, ' ').trim();
                if (value) tokens.push(value);
                return;
            }
            if (!(node instanceof Element) || node.matches('.ake-version-diff, script, style, template')) return;
            const style = getComputedStyle(node);
            if (node.hidden || style.display === 'none' || style.visibility === 'hidden') return;
            Array.from(node.childNodes).forEach(visit);
        };
        visit(root);
        return { tokens, truncated };
    }

    function diffVisibleTokens(current, baseline, limit = 500) {
        const currentValues = current.tokens;
        const baselineValues = baseline.tokens;
        const columns = currentValues.length + 1;
        const matrix = new Uint16Array((baselineValues.length + 1) * columns);
        for (let oldIndex = baselineValues.length - 1; oldIndex >= 0; oldIndex -= 1) {
            for (let newIndex = currentValues.length - 1; newIndex >= 0; newIndex -= 1) {
                const offset = oldIndex * columns + newIndex;
                matrix[offset] = baselineValues[oldIndex] === currentValues[newIndex]
                    ? matrix[(oldIndex + 1) * columns + newIndex + 1] + 1
                    : Math.max(matrix[(oldIndex + 1) * columns + newIndex], matrix[offset + 1]);
            }
        }
        const changes = [];
        let oldIndex = 0;
        let newIndex = 0;
        while (oldIndex < baselineValues.length || newIndex < currentValues.length) {
            if (changes.length >= limit) break;
            if (oldIndex < baselineValues.length && newIndex < currentValues.length && baselineValues[oldIndex] === currentValues[newIndex]) {
                oldIndex += 1;
                newIndex += 1;
            } else if (oldIndex < baselineValues.length &&
                (newIndex >= currentValues.length || matrix[(oldIndex + 1) * columns + newIndex] >= matrix[oldIndex * columns + newIndex + 1])) {
                changes.push({ kind: 'removed', value: baselineValues[oldIndex] });
                oldIndex += 1;
            } else {
                changes.push({ kind: 'added', value: currentValues[newIndex] });
                newIndex += 1;
            }
        }
        return {
            changes,
            truncated: current.truncated || baseline.truncated || oldIndex < baselineValues.length || newIndex < currentValues.length
        };
    }

    function renderVersionDiff(container, data, baselineHtml) {
        container?.querySelector?.('.ake-version-diff')?.remove();
        const diff = data?.__versionDiff;
        if (!container || !diff?.baseline || !baselineHtml) return;
        const baselineRoot = document.createElement('div');
        baselineRoot.className = container.className;
        baselineRoot.style.cssText = 'position:fixed;left:-100000px;top:0;width:1000px;visibility:visible;pointer-events:none;';
        baselineRoot.innerHTML = baselineHtml;
        document.body.appendChild(baselineRoot);
        const currentTokens = visibleTextTokens(container);
        const baselineTokens = visibleTextTokens(baselineRoot);
        baselineRoot.remove();
        const result = diffVisibleTokens(currentTokens, baselineTokens);
        if (!result.changes.length) return;
        const baseVersion = String(diff.baseVersion || '').split('@')[0];
        const details = document.createElement('details');
        details.className = 'ake-version-diff';
        details.open = true;

        const summary = document.createElement('summary');
        const title = document.createElement('strong');
        title.textContent = window.akeData?.t('versionDiff.detailTitle', { version: baseVersion }, `字段差异 · 相比 ${baseVersion}`) || `字段差异 · 相比 ${baseVersion}`;
        const count = document.createElement('span');
        count.textContent = window.akeData?.t('versionDiff.changeCount', { count: result.changes.length }, `${result.changes.length} 处变更`) || `${result.changes.length} 处变更`;
        summary.append(title, count);
        details.appendChild(summary);

        const body = document.createElement('div');
        body.className = 'ake-version-diff__body';
        result.changes.forEach(change => {
            const line = document.createElement('div');
            line.className = `ake-version-diff__line ake-version-diff__line--${change.kind}`;
            const marker = document.createElement('b');
            marker.textContent = change.kind === 'removed' ? '−' : '+';
            const value = document.createElement('span');
            value.textContent = change.value;
            line.append(marker, value);
            body.appendChild(line);
        });
        if (result.truncated) {
            const note = document.createElement('p');
            note.className = 'ake-version-diff__truncated';
            note.textContent = window.akeData?.t('versionDiff.truncated', null, '差异过多，仅显示前 500 项。') || '差异过多，仅显示前 500 项。';
            body.appendChild(note);
        }
        details.appendChild(body);
        container.prepend(details);
    }

    function render(container, options) {
        if (!container) return;
        roots.get(container)?.dispose();
        const items = options.items || [];
        const groups = new Map();
        items.forEach((item) => {
            const baseVersion = String(item.changeBaseVersion || '').split('@')[0];
            const group = item.changeType
                ? { id: '__version_diff__', name: baseVersion
                    ? (window.akeData?.t('versionDiff.group', { version: baseVersion }, `版本差异 · 相比 ${baseVersion}`) || `版本差异 · 相比 ${baseVersion}`)
                    : (window.akeData?.t('versionDiff.foresightGroup', null, '前瞻版本差异') || '前瞻版本差异'), order: -10000 }
                : (options.group(item) || { id: 'all', name: window.akeData?.t('common.all', null, '全部') || '全部' });
            if (!groups.has(group.id)) groups.set(group.id, { ...group, items: [] });
            groups.get(group.id).items.push(item);
        });

        const groupList = Array.from(groups.values()).sort((a, b) =>
            (a.order ?? 999) - (b.order ?? 999) || text(a.name).localeCompare(text(b.name), window.akeData?.getLanguage?.() === 'EN' ? 'en' : 'zh-CN'));
        const route = window.__akeRouter.normalizeModuleId(container.closest('[data-ake-module]')?.dataset.akeModule);
        const surface = document.createDocumentFragment();
        renderVue(h(ModuleOverview, { groups: groupList, options, route }), surface);
        const root = surface.firstElementChild;
        container.replaceChildren(surface);
        // Detail renderers replace the overview directly when opening a record.
        const observer = new MutationObserver(() => {
            if (root.parentNode !== container) dispose();
        });
        function dispose() {
            observer.disconnect();
            renderVue(null, surface);
        }
        observer.observe(container, { childList: true });
        roots.set(container, { container, options, dispose });
        options.afterRender?.(root);
    }

    function isActive(module) {
        return document.querySelector('#contentArea [data-ake-v3-module]')?.dataset.akeV3Module === module;
    }

    function showRoot(module) {
        const detailIds = {
            v3_cc: 'v2ccDetail', research: 'researchDetail', v3_character: 'v2characterDetail',
            v3_weapon: 'v2wpnDetail', v3_enemy: 'v2enemyDetail', v3_equip: 'v2equipDetail',
            v3_activity: 'activityDetail', v3_item: 'v2itemDetail', v3_dungeon: 'v2dungeonDetail',
            v3_achievement: 'achievementDetail', monument: 'v2dungeonDetail'
        };
        const detail = document.getElementById(detailIds[module]);
        const entry = roots.get(detail?.querySelector('[data-ake-overview-host]') || detail);
        if (entry?.container.isConnected) {
            entry.options.onReset?.();
            render(entry.container, entry.options);
            return true;
        }
        return false;
    }

    function normalizeSearchContainer(container) {
        if (!(container instanceof HTMLLabelElement)) return container;
        const replacement = document.createElement('div');
        Array.from(container.attributes).forEach(attribute => {
            if (attribute.name !== 'for') replacement.setAttribute(attribute.name, attribute.value);
        });
        while (container.firstChild) replacement.appendChild(container.firstChild);
        container.replaceWith(replacement);

        const input = replacement.querySelector('input');
        if (input && !input.hasAttribute('aria-label') && input.placeholder) {
            input.setAttribute('aria-label', input.placeholder);
        }
        replacement.addEventListener('click', event => {
            if (event.target === replacement) input?.focus();
        });
        return replacement;
    }

    function installHomeButton() {
        const match = Object.entries(searchSelectors).find(([, selector]) => document.querySelector(selector));
        const module = match?.[0];
        let container = match ? document.querySelector(match[1]) : null;
        if (container) container = normalizeSearchContainer(container);
        if (!container || container.querySelector('.ake-module-home')) return;
        container.classList.add('ake-module-search-row');
        container.querySelector(':scope > .ake-ui-directory__search-icon')?.remove();

        const existingButton = container.closest('.ake-ui-directory__sidebar')
            ?.querySelector('#akeArchiveHome, #missionHomeButton');
        if (existingButton) {
            existingButton.classList.add('ake-module-home');
            container.prepend(existingButton);
            return;
        }

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'ake-ui-icon-button ake-module-home';
        button.title = window.akeData?.t('nav.home', null, '返回起始页') || '返回起始页';
        button.setAttribute('aria-label', button.title);
        button.innerHTML = homeIconHtml;
        button.addEventListener('click', () => {
            window.__akeRouter?.updateUrl(module);
            if (showRoot(module)) return;
            const url = new URL(window.location.href);
            url.search = '';
            url.searchParams.set('plugin', module);
            window.location.assign(url.href);
        });
        container.prepend(button);
    }

    window.AKEModuleOverview = { render, isActive, showRoot, markVersionChange, renderVersionDiff };
    installHomeButton();
}
