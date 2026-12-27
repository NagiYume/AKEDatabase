import { gamePlainText } from './game-text.js';
import { bindDungeonCombat, createDungeonCombatRenderer, renderDungeonStageBody } from './dungeon-stage.js';
import { renderDropEntry } from './enemy-drop-data.js';
import { energyPointHandbookDrops, energyPointRewardItemId, energyPointStages, handbookItemIds, loadEnergyPointSpawners, TERM_FIELDS } from './energy-point-data.js';

import { renderVersionDiff } from './module-overview.js';
import { snapshot, paint, itemList, showChanges } from './section-changes.js';

const MODULE = 'energy_point';
const MONSTER_ICONS = '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/monstericonbig';
const t = (key, params) => window.akeI18n.t(`modules.energy_point.${key}`, params);
const dungeonText = (key, params) => window.akeI18n.t(`modules.dungeon.${key}`, params);

function build(c) {
    const { WorldEnergyPointGroupTable, WorldEnergyPointTable, GemTable, LevelDescTable } = c.tables;
    return c.entries(WorldEnergyPointGroupTable).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).map(([id, group]) => {
        const stages = energyPointStages(id, group, WorldEnergyPointTable);
        for (const stageId of c.values(group.worldLevel2GameMechanicsIdMap)) {
            if (!stages.some(stage => stage.gameMechanicsId === stageId)) c.issue('missing-stage', 'WorldEnergyPointTable', stageId, id);
        }
        const termIds = new Set(TERM_FIELDS.flatMap(field => group[field] || []));
        for (const termId of termIds) {
            if (!GemTable[termId]) c.issue('missing-reference', 'GemTable', termId, id);
        }
        const representative = stages.at(-1);
        const name = c.name(c.text(representative?.gameName) || group.gameGroupName, id);
        const area = LevelDescTable[representative?.levelId]?.showName;
        return {
            id, icon: group.icon ? `${MONSTER_ICONS}/${encodeURIComponent(group.icon)}.png` : undefined,
            config: group, stages, termIds, name, group: '',
            area: c.text(area) ? c.name(area) : name,
            search: [c.text(area), ...[...termIds].map(termId => c.text(GemTable[termId]?.tagName))].join(' '),
            sources: [{ table: 'WorldEnergyPointGroupTable', key: id },
                ...stages.map(stage => ({ table: 'WorldEnergyPointTable', key: stage.gameMechanicsId }))]
        };
    });
}

function orderedTerms(ids, c) {
    return [...ids].sort((a, b) => (c.tables.GemTable[a]?.sortOrder ?? Infinity)
        - (c.tables.GemTable[b]?.sortOrder ?? Infinity) || a.localeCompare(b));
}

function termName(id, c) {
    return c.name(c.tables.GemTable[id]?.tagName, id);
}

function locationLink(row, className) {
    return window.AKEUI.entryLinkHtml({
        plugin: MODULE, id: row.id, label: row.area, title: row.name, className
    });
}

function renderHandbook(rows, c) {
    const { EnemyTemplateDisplayInfoTable, ItemTable } = c.tables;
    if (!rows.length) return c.state();
    const headers = [t('title'), t('handbookEnemy'), t('handbookDrop')];
    const cell = (label, links) => `<td role="cell">
        <span class="energy-point-handbook__label" aria-hidden="true">${c.h(label)}</span>
        <div class="ake-ui-material__items">${links || '—'}</div>
    </td>`;
    const body = rows.map(({ row, enemyIds, itemIds }) => {
        const enemies = [...enemyIds].map(enemyId => {
            const display = EnemyTemplateDisplayInfoTable[enemyId];
            if (!display) c.issue('missing-reference', 'EnemyTemplateDisplayInfoTable', enemyId);
            return renderDropEntry('v3_enemy', enemyId, display, c.hidden());
        }).join('');
        const items = [...itemIds].map(id => {
            if (!ItemTable[id]) c.issue('missing-reference', 'ItemTable', id);
            return renderDropEntry('v3_item', id, ItemTable[id], c.hidden());
        }).join('');
        return `<tr role="row"><th scope="row" role="rowheader">${locationLink(row)}</th>
            ${cell(headers[1], enemies)}${cell(headers[2], items)}</tr>`;
    }).join('');
    return `<div class="ake-ui-table-shell energy-point-handbook-shell" tabindex="0" role="region" aria-label="${c.h(t('handbook'))}">
        <table class="ake-ui-table energy-point-handbook" role="table"><thead role="rowgroup"><tr role="row">${headers.map(label =>
            `<th scope="col" role="columnheader">${c.h(label)}</th>`).join('')}</tr></thead><tbody role="rowgroup">${body}</tbody></table></div>`;
}

function renderMatrix(rows, ids, c) {
    const removed = new Map();
    for (const row of rows) for (const [key, change] of row.diff?.fields || []) {
        const [field, id] = key.split('/');
        if (TERM_FIELDS.includes(field) && !change.after && !ids.includes(id)) removed.set(id, change.before);
    }
    const columns = [...ids, ...removed.keys()];
    const head = columns.map(id => `<th scope="col"><span>${c.h(removed.get(id) || termName(id, c))}</span></th>`).join('');
    const body = rows.map(row => {
        const cells = columns.map(id => {
            const available = row.termIds.has(id);
            const changed = TERM_FIELDS.some(field => {
                const change = row.diff?.fields.get(field + '/' + id);
                return change && (!change.before || !change.after);
            });
            const mark = available ? '✓' : '✕';
            const cell = changed ? '<span class="ake-version-value">' + (available ? '<ins>✓</ins>' : '<del>✓</del>') + '</span>' : mark;
            return `<td data-obtainable="${available}" aria-label="${c.h(t(available ? 'obtainable' : 'unobtainable'))}">${cell}</td>`;
        }).join('');
        return `<tr${row.diff?.wholeAdded ? ' data-version-block="added"' : ''}><th scope="row">${paint(row.diff, 'area', locationLink(row))}</th>${cells}</tr>`;
    }).join('');
    return `<div class="ake-ui-table-shell energy-point-matrix-shell" tabindex="0" role="region" aria-label="${c.h(t('overview'))}">
            <table class="ake-ui-table energy-point-matrix">
                <thead><tr><th scope="col">${c.h(t('title'))}</th>${head}</tr></thead>
                <tbody>${body}</tbody>
            </table>
        </div>`;
}

function overviewFilterPanel(key, fields, c) {
    const controls = fields.map(([field, label]) => {
        const id = `energy-point-${field}-filter`;
        return `<div class="energy-point-filter__field">
            <label for="${id}">${c.h(label)}</label>
            <select class="ake-ui-control ake-ui-control--select" id="${id}" name="${field}"></select>
        </div>`;
    }).join('');
    return `<div data-energy-point-filter="${key}">
        <div class="ake-ui-toolbar energy-point-filter" hidden>
            ${controls}
            <span class="energy-point-filter__count" role="status"></span>
        </div>
        <div data-energy-point-results></div>
    </div>`;
}

function renderOverview(rows, c) {
    if (!rows.length) return c.state();
    const termFields = TERM_FIELDS.map((field, index) => [field, t(`termGroups.${index}`)]);
    return `<article class="ake-ui-detail" data-energy-point-overview>
        ${section(t('overview'), overviewFilterPanel('term', termFields, c), c, 'h2')}
        ${section(t('handbook'), overviewFilterPanel('material', [['material', t('filters.material')]], c), c, 'h2')}
    </article>`;
}

function bindOverviewFilter(panel, { key, options, filters, signal, render }) {
    const toolbar = panel.querySelector('.energy-point-filter');
    const selects = [...toolbar.querySelectorAll('select')];
    const count = toolbar.querySelector('[role="status"]');
    const results = panel.querySelector('[data-energy-point-results]');
    toolbar.hidden = !selects.some(select => options[select.name].size);
    const update = () => {
        for (const select of selects) filters[select.name] = select.value;
        const { html, total } = render(filters);
        results.innerHTML = html;
        count.textContent = t('filters.count', { count: total });
    };
    for (const select of selects) {
        const choices = options[select.name];
        select.add(new Option(t(`filters.all.${key}`), ''));
        for (const [id, label] of choices) {
            const option = new Option(gamePlainText(label), id);
            option.dataset.akeGameText = label;
            select.add(option);
        }
        select.value = choices.has(filters[select.name]) ? filters[select.name] : '';
        select.disabled = choices.size === 0;
        if (!toolbar.hidden) window.AKEUI.refreshSelect(select);
        select.addEventListener('change', update, { signal });
    }
    update();
    return results;
}

function mountOverview(detail, rows, c, filters) {
    const matrix = detail.querySelector('[data-energy-point-filter="term"]');
    if (!matrix) return;
    const controller = new AbortController();
    const { signal } = controller;
    const ids = orderedTerms(new Set(rows.flatMap(row => [...row.termIds])), c);
    const termOptions = Object.fromEntries(TERM_FIELDS.map(field => {
        const groupIds = orderedTerms(new Set(rows.flatMap(row => row.config[field] || [])), c);
        return [field, new Map(groupIds.map(id => [id, termName(id, c)]))];
    }));
    let lastWidth;
    function fitHeaders(shell) {
        if (!shell) return;
        const width = shell.clientWidth;
        if (!width) return;
        shell.classList.remove('has-vertical-headers');
        shell.classList.toggle('has-vertical-headers', shell.scrollWidth > width);
    }
    const matrixResults = bindOverviewFilter(matrix, {
        key: 'term', options: termOptions, filters, signal,
        render(selected) {
            const selectedFields = TERM_FIELDS.filter(field => selected[field]);
            if (!selectedFields.length) return { html: renderMatrix(rows, ids, c), total: rows.length };
            const matched = rows.filter(row => selectedFields.every(field =>
                row.config[field]?.includes(selected[field])));
            const html = matched.length
                ? `<ul class="ake-ui-material__items energy-point-locations">${matched.map(row =>
                    `<li>${locationLink(row, 'ake-ui-badge')}</li>`).join('')}</ul>`
                : c.state(t('filters.noMatchingTerms'));
            return { html, total: matched.length };
        }
    });
    const resize = () => {
        const width = matrixResults.clientWidth;
        if (width === lastWidth) return;
        lastWidth = width;
        fitHeaders(matrixResults.querySelector('.energy-point-matrix-shell'));
    };
    const refreshMatrix = () => {
        const table = matrixResults.querySelector('.energy-point-matrix');
        const changes = table ? rows.flatMap(row => {
            if (!row.diff) return [];
            if (row.diff.wholeAdded) return [{ kind: 'added' }];
            return [...row.diff.fields].filter(([key, change]) => key === 'area' ||
                TERM_FIELDS.includes(key.split('/')[0]) && (!change.before || !change.after)).map(([, change]) => change);
        }) : [];
        renderVersionDiff(detail, { __versionDiff: { changes } });
        fitHeaders(matrixResults.querySelector('.energy-point-matrix-shell'));
    };
    matrix.addEventListener('change', refreshMatrix, { signal });
    refreshMatrix();
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(matrixResults);

    const { EnemyTable, ItemTable, WikiEnemyDropTable, FactoryManualCraftFormulaUnlockTable } = c.tables;
    const tracked = handbookItemIds(FactoryManualCraftFormulaUnlockTable);
    const handbookRows = selected => rows.map(row => ({
        row, ...energyPointHandbookDrops(row.stages, EnemyTable, WikiEnemyDropTable, tracked, selected)
    }));
    const allRows = tracked.size && Object.keys(WikiEnemyDropTable).length ? handbookRows('') : [];
    const materials = new Set(allRows.flatMap(row => [...row.itemIds]));
    const options = new Map([...materials].map(id => [id, c.name(ItemTable[id]?.name, id)])
        .sort((a, b) => a[1].localeCompare(b[1])));
    bindOverviewFilter(detail.querySelector('[data-energy-point-filter="material"]'), {
        key: 'material', options: { material: options }, filters, signal,
        render({ material }) {
            const matched = material ? handbookRows(material).filter(row => row.itemIds.has(material)) : allRows;
            return { html: renderHandbook(matched, c), total: matched.length };
        }
    });
    return () => {
        observer.disconnect();
        controller.abort();
    };
}

function section(title, html, c, heading = 'h3') {
    return `<section class="ake-ui-section">
        <header class="ake-ui-section__header"><${heading} class="ake-ui-section__title">${c.h(title)}</${heading}></header>
        <div class="ake-ui-section__body">${html || c.state()}</div>
    </section>`;
}

function renderDetail(row, c) {
    const selected = row.stages.at(-1);
    const terms = TERM_FIELDS.map((field, index) => {
        const ids = orderedTerms(new Set(row.config[field] || []), c);
        const labels = ids.map(id => paint(row.diff, field + '/' + id, window.AKEUI.badge({
            label: termName(id, c), element: 'button', className: 'v2i-header-filter',
            attributes: { type: 'button', 'data-energy-filter-field': field, 'data-energy-filter-id': id }
        }).outerHTML));
        for (const [key] of row.diff?.fields || []) {
            if (key.startsWith(field + '/') && !ids.includes(key.slice(field.length + 1))) labels.push(paint(row.diff, key, ''));
        }
        return [c.h(t(`termGroups.${index}`)), `<div class="ake-ui-material__items">${labels.join('') || '—'}</div>`];
    });
    let combat = c.state();
    if (selected) {
        const select = document.createElement('select');
        select.className = 'ake-ui-control ake-ui-control--select';
        select.dataset.energyPointLevel = '';
        select.setAttribute('aria-label', t('worldLevel'));
        for (const stage of row.stages) {
            select.add(new Option(stage.worldLevel, stage.worldLevel, stage === selected, stage === selected));
        }
        const level = window.AKEUI.element('span');
        const stamina = window.AKEUI.element('span');
        level.dataset.energyPointRecommended = '';
        stamina.dataset.energyPointStamina = '';
        const meta = window.AKEUI.metaGrid([
            { label: t('worldLevel'), value: select },
            { label: dungeonText('meta.recommendedLevel'), value: level },
            { label: dungeonText('meta.staminaCost'), value: stamina }
        ]);
        meta.classList.add('energy-point-combat-meta');
        combat = renderDungeonStageBody({
            mainHtml: `<div class="ake-ui-section__body v2d-stage-desc" data-energy-point-description></div>${meta.outerHTML}`,
            waveHtml: '<div data-energy-point-waves></div>',
            mapHtml: '<div data-energy-point-map></div>',
            rewardsHtml: '<div data-energy-point-rewards></div>',
            enemiesHtml: '<div data-energy-point-enemies></div>'
        });
    }
    const termTable = `<div class="energy-point-term-list">${c.table([t('termGroup'), t('terms')], terms)}</div>`;
    return `${section(t('terms'), termTable, c)}
        <section class="ake-ui-section v2d-stage" data-card-kind="dungeon" data-energy-point-combat>${combat}</section>`;
}

function rewardGroups(row, stage, c) {
    const { GameMechanicTable, RewardTable, RewardDropTable, ItemTable } = c.tables;
    const mechanics = GameMechanicTable[stage.gameMechanicsId];
    if (!mechanics) c.issue('missing-reference', 'GameMechanicTable', stage.gameMechanicsId);
    const firstId = row.config.firstPassRewardId;
    const clearId = mechanics?.rewardId;
    for (const id of [firstId, clearId]) {
        if (id && !RewardTable[id]) c.issue('missing-reference', 'RewardTable', id);
    }
    const first = RewardTable[firstId];
    const clear = RewardTable[clearId];
    const poolIds = new Set(RewardDropTable[clearId]?.itemIds || []);
    const regular = (stage.regularItemIds || []).map((id, i) => ({ id, count: stage.regularItemCount?.[i] }));
    const resolvePool = bundle =>
        poolIds.has(bundle.id) && !ItemTable[bundle.id]
            ? { ...bundle, id: energyPointRewardItemId(bundle.id) }
            : bundle;
    const clearItems = (clearId ? clear?.itemBundles || [] : regular).map(resolvePool);
    const possibleEssences = clearId ? [
        ...(clear?.probItemBundles || []).map(resolvePool),
        ...(stage.probGemItemIds || []).map(id => ({ id }))
    ] : [];
    return [
        [dungeonText('rewards.firstClear'), [...(first?.itemBundles || []), ...(first?.probItemBundles || [])]],
        [t('clearReward'), clearItems],
        [t('possibleEssences'), possibleEssences]
    ];
}

function rewardRows(row, stage, c, renderer) {
    const { ItemTable } = c.tables;
    const rows = rewardGroups(row, stage, c);
    return `<div class="v2d-rewards energy-point-reward-rows">${rows.map(([label, items], index) =>
        `<div class="v2d-rewards-block"><span class="v2d-rewards-title">${c.h(label)}</span>
        <div class="v2d-rewards-content">${paint(row.diff, stage.worldLevel + '/reward/' + index, renderer.renderRewardItems(items, ItemTable) || '—')}</div></div>`
    ).join('')}</div>`;
}

function combatData(stage, runtime, c) {
    const { EnemyTable, EnemyTemplateDisplayInfoTable, EnemyAttributeTemplateTable } = c.tables;
    const levels = new Map((stage.enemyIds || []).map((id, i) => [id, stage.enemyLevels?.[i]]));
    const distinctLevels = new Set([...levels.values()].filter(level => level != null));
    const uniformLevel = distinctLevels.size === 1 ? distinctLevels.values().next().value : undefined;
    const spawners = (runtime?.configs || []).map(config => {
        if (!config.settings?.enemyLevelUseLevelGrade) return config;
        return {
            ...config,
            enemyLibrary: (config.enemyLibrary || []).map(enemy => ({
                ...enemy,
                enemyLevel: levels.get(enemy.enemyId) ?? uniformLevel
            }))
        };
    });
    const enemyIds = new Set([...levels.keys(), ...spawners.flatMap(config =>
        (config.enemyLibrary || []).map(enemy => enemy.enemyId))]);
    return {
        ...stage,
        enemyTable: Object.fromEntries([...enemyIds].filter(id => EnemyTable[id]).map(id => [id, EnemyTable[id]])),
        enemyTemplateDisplayInfoTable: EnemyTemplateDisplayInfoTable,
        enemyAttributeTemplateTable: EnemyAttributeTemplateTable,
        SpawnerConfig: Object.fromEntries(spawners.map(config => [config.configId, config])),
        ScriptBuffsBySpawner: runtime?.scriptBuffs,
        LevelScriptEnemies: runtime?.scriptEnemies
    };
}

function mountDetail(row, c, detail, renderer, mapsReady) {
    const selector = detail.querySelector('[data-energy-point-level]');
    if (!selector) return;
    const controller = new AbortController();
    const { signal } = controller;
    const area = detail.querySelector('[data-energy-point-combat]');
    const grid = area.querySelector('.v2d-stage-grid');
    const description = area.querySelector('[data-energy-point-description]');
    const recommendedLevel = area.querySelector('[data-energy-point-recommended]');
    const stamina = area.querySelector('[data-energy-point-stamina]');
    const waves = area.querySelector('[data-energy-point-waves]');
    const map = area.querySelector('[data-energy-point-map]');
    const rewards = area.querySelector('[data-energy-point-rewards]');
    const enemies = area.querySelector('[data-energy-point-enemies]');
    let request = 0;
    let currentScene;
    let pending;

    async function update() {
        const token = ++request;
        const stage = row.stages.find(entry => String(entry.worldLevel) === selector.value);
        if (!stage) return;
        const prefix = stage.worldLevel + '/';
        description.innerHTML = paint(row.diff, prefix + 'desc', c.rich(stage.desc));
        recommendedLevel.innerHTML = paint(row.diff, prefix + 'level', c.h(stage.recommendLv ?? '—'));
        stamina.innerHTML = paint(row.diff, prefix + 'stamina', c.h(stage.costStamina ?? '—'));
        rewards.innerHTML = rewardRows(row, stage, c, renderer);
        if (row.diff && token > 1) showChanges(detail, row.diff);
        const render = ({ waveHtml, mapHtml, enemiesHtml }) => {
            waves.innerHTML = waveHtml;
            map.innerHTML = mapHtml;
            map.hidden = !mapHtml;
            grid.classList.toggle('is-mapless', !mapHtml);
            enemies.innerHTML = enemiesHtml;
        };
        render({
            waveHtml: `<div class="ake-ui-state" data-state="loading">${c.h(c.t('loading'))}</div>`,
            mapHtml: '', enemiesHtml: ''
        });

        if (currentScene !== stage.levelId || !pending) {
            currentScene = stage.levelId;
            pending = loadEnergyPointSpawners(stage.levelId, row.id, signal);
        }
        let runtime;
        let spawnState;
        try {
            runtime = await pending;
            if (signal.aborted || token !== request) return;
            if (!runtime) c.issue('unresolved-spawner', 'LevelData', row.id, stage.levelId);
        } catch (error) {
            if (signal.aborted || token !== request) return;
            pending = null;
            c.issue('spawner-load-failed', 'LevelData', row.id, error.message);
            spawnState = `<div class="ake-ui-state" data-state="error"><p>${c.h(t('spawnLoadFailed'))}</p>
                <button type="button" class="ake-ui-button" data-energy-point-retry>${c.h(c.t('retry'))}</button></div>`;
        }

        const dungeon = combatData(stage, runtime, c);
        await Promise.all([mapsReady, renderer.loadAllBuffs(renderer.collectBuffIds({ dungeontable: { [row.id]: dungeon } }))]);
        if (signal.aborted || token !== request) return;
        render(renderer.renderCombat(dungeon, {
            spawnerIds: new Set(Object.keys(dungeon.SpawnerConfig)),
            emptyWaveHtml: spawnState || c.state(t('spawnUnavailable')),
            waveFlags: (wave, waves) => {
                const target = waves.find(candidate => candidate.waveKey === wave.targetWaveKey);
                if (!target || !['AllKilled', 'PartKilled'].includes(wave.waveMode)) return [];
                return [wave.waveMode === 'PartKilled' && wave.killCount > 0
                    ? t('waveKillCount', { wave: target.waveIdx, count: wave.killCount })
                    : t('waveDefeated', { wave: target.waveIdx })];
            }
        }));
    }

    bindDungeonCombat(area, signal);
    selector.addEventListener('change', update, { signal });
    window.AKEUI.refreshSelect(selector);
    area.addEventListener('click', event => {
        if (event.target.closest('[data-energy-point-retry]')) update();
    }, { signal });
    update();
    return () => controller.abort();
}

export function catalogSpec(root, renderer, filters) {
    let mapsReady;
    return {
        id: MODULE, root, showRaw: false,
        tables: ['WorldEnergyPointGroupTable', 'WorldEnergyPointTable', 'GemTable', 'LevelDescTable',
            'GameMechanicTable', 'RewardDropTable', 'EnemyTable', 'EnemyTemplateDisplayInfoTable', 'EnemyAttributeTemplateTable',
            'WikiEnemyDropTable', 'FactoryManualCraftFormulaUnlockTable'],
        optional: ['WikiEnemyDropTable', 'FactoryManualCraftFormulaUnlockTable'],
        primary: ['WorldEnergyPointGroupTable', 'WorldEnergyPointTable'],
        build, renderOverview, render: renderDetail,
        snapshot(row, c) {
            const view = snapshot(row.id, row.name, { group: row.config, stages: row.stages });
            const { put } = view;
            put('name', row.name);
            put('area', row.area, 'text', t('title'));
            TERM_FIELDS.forEach((field, i) => {
                for (const id of row.config[field] || []) put(field + '/' + id, termName(id, c), 'relation', t('termGroups.' + i));
            });
            for (const stage of row.stages) {
                const key = stage.worldLevel + '/';
                const put = view.child(key);
                const level = t('worldLevel') + ' ' + stage.worldLevel + ' · ';
                put(key + 'desc', c.text(stage.desc), 'text', level + row.name);
                put(key + 'level', stage.recommendLv, 'number', level + dungeonText('meta.recommendedLevel'));
                put(key + 'stamina', stage.costStamina, 'number', level + dungeonText('meta.staminaCost'));
                rewardGroups(row, stage, c).forEach(([label, items], index) =>
                    put(key + 'reward/' + index, itemList(c.tables, items), 'reward', level + label));
            }
            return view;
        },
        mountOverview: (detail, rows, c) => mountOverview(detail, rows, c, filters),
        mountDetail(row, c, detail) {
            const disposeCombat = mountDetail(row, c, detail, renderer, mapsReady ||= renderer.loadMaps());
            const onFilter = event => {
                const button = event.target.closest('[data-energy-filter-field]');
                if (!button) return;
                const { energyFilterField: field, energyFilterId: id } = button.dataset;
                filters[field] = id;
                filters.select(null);
                detail.scrollTop = 0;
                const select = detail.querySelector(`[data-energy-point-filter="term"] select[name="${CSS.escape(field)}"]`);
                const trigger = select?.closest('.ake-ui-select')?.querySelector('.ake-ui-select__trigger');
                (trigger ?? select)?.focus({ preventScroll: true });
            };
            detail.addEventListener('click', onFilter);
            return () => {
                detail.removeEventListener('click', onFilter);
                disposeCombat?.();
            };
        }
    };
}

export default function mountEnergyPoints(root) {
    const filters = {};
    const catalog = window.AKECatalog.mount(catalogSpec(root, createDungeonCombatRenderer(), filters));
    if (catalog) filters.select = catalog.select;
    return catalog;
}
