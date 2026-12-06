import { bindDungeonCombat, createDungeonCombatRenderer, renderDungeonStageBody } from './dungeon-stage.js';
import { renderDropEntry } from './enemy-drop-data.js';
import { energyPointHandbookDrops, energyPointRewardItemId, energyPointStages, handbookItemIds, loadEnergyPointSpawners, TERM_FIELDS } from './energy-point-data.js';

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

function renderHandbook(rows, c) {
    const { EnemyTable, EnemyTemplateDisplayInfoTable, ItemTable, WikiEnemyDropTable, FactoryManualCraftFormulaUnlockTable } = c.tables;
    const tracked = handbookItemIds(FactoryManualCraftFormulaUnlockTable);
    if (!tracked.size || !Object.keys(WikiEnemyDropTable).length) return section(t('handbook'), c.state(), c);
    const body = rows.map(row => {
        const { enemyIds, itemIds } = energyPointHandbookDrops(row.stages, EnemyTable, WikiEnemyDropTable, tracked);
        const region = window.AKEUI.entryLinkHtml({ plugin: MODULE, id: row.id, label: row.area });
        const enemies = [...enemyIds].map(enemyId => {
            const display = EnemyTemplateDisplayInfoTable[enemyId];
            if (!display) c.issue('missing-reference', 'EnemyTemplateDisplayInfoTable', enemyId);
            return renderDropEntry('v3_enemy', enemyId, display, c.hidden());
        }).join('');
        const items = [...itemIds].map(id => {
            if (!ItemTable[id]) c.issue('missing-reference', 'ItemTable', id);
            return renderDropEntry('v3_item', id, ItemTable[id], c.hidden());
        }).join('');
        return `<tr><th scope="row">${region}</th>
            <td><div class="ake-ui-material__items">${enemies || '—'}</div></td>
            <td><div class="ake-ui-material__items">${items || '—'}</div></td></tr>`;
    }).join('');
    if (!body) return section(t('handbook'), c.state(), c);
    const headers = [t('title'), t('handbookEnemy'), t('handbookDrop')];
    return section(t('handbook'), `<div class="ake-ui-table-shell energy-point-handbook-shell" tabindex="0" role="region" aria-label="${c.h(t('handbook'))}">
        <table class="ake-ui-table energy-point-handbook"><thead><tr>${headers.map(label =>
            `<th scope="col">${c.h(label)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`, c);
}

function renderOverview(rows, c) {
    if (!rows.length) return c.state();
    const ids = orderedTerms(new Set(rows.flatMap(row => [...row.termIds])), c);
    const head = ids.map(id => `<th scope="col"><span>${c.h(termName(id, c))}</span></th>`).join('');
    const body = rows.map(row => {
        const link = window.AKEUI.entryLinkHtml({
            plugin: MODULE, id: row.id, label: row.area, title: row.name
        });
        return `<tr><th scope="row">${link}</th>${ids.map(id => {
            const available = row.termIds.has(id);
            return `<td data-obtainable="${available}" aria-label="${c.h(t(available ? 'obtainable' : 'unobtainable'))}">${available ? '✓' : '✕'}</td>`;
        }).join('')}</tr>`;
    }).join('');
    return `<article class="ake-ui-detail"><h2>${c.h(t('overview'))}</h2>
        <div class="ake-ui-table-shell energy-point-matrix-shell" tabindex="0" role="region" aria-label="${c.h(t('overview'))}">
            <table class="ake-ui-table energy-point-matrix">
                <thead><tr><th scope="col">${c.h(t('title'))}</th>${head}</tr></thead>
                <tbody>${body}</tbody>
            </table>
        </div>
        ${renderHandbook(rows, c)}
    </article>`;
}

function mountOverview(detail) {
    const shell = detail.querySelector('.energy-point-matrix-shell');
    if (!shell) return;
    let lastWidth;
    function fitHeaders() {
        const width = shell.clientWidth;
        if (!width || width === lastWidth) return;
        lastWidth = width;
        shell.classList.remove('has-vertical-headers');
        shell.classList.toggle('has-vertical-headers', shell.scrollWidth > width);
    }
    fitHeaders();
    const observer = new ResizeObserver(fitHeaders);
    observer.observe(shell);
    return () => observer.disconnect();
}

function section(title, html, c) {
    return `<section class="ake-ui-section">
        <header class="ake-ui-section__header"><h3 class="ake-ui-section__title">${c.h(title)}</h3></header>
        <div class="ake-ui-section__body">${html || c.state()}</div>
    </section>`;
}

function renderDetail(row, c) {
    const selected = row.stages.at(-1);
    const terms = TERM_FIELDS.map((field, index) => {
        const ids = orderedTerms(new Set(row.config[field] || []), c);
        const labels = ids.map(id => window.AKEUI.badge({ label: termName(id, c) }).outerHTML);
        return [c.h(t(`termGroups.${index}`)), labels.join(' ') || '—'];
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
    return `${section(t('terms'), c.table([t('termGroup'), t('terms')], terms), c)}
        <section class="ake-ui-section v2d-stage" data-card-kind="dungeon" data-energy-point-combat>${combat}</section>`;
}

function rewardRows(row, stage, c, renderer) {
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
    const rows = [
        [dungeonText('rewards.firstClear'), [...(first?.itemBundles || []), ...(first?.probItemBundles || [])]],
        [t('clearReward'), clearItems],
        [t('possibleEssences'), possibleEssences]
    ];
    return `<div class="v2d-rewards energy-point-reward-rows">${rows.map(([label, items]) =>
        `<div class="v2d-rewards-block"><span class="v2d-rewards-title">${c.h(label)}</span>
        <div class="v2d-rewards-content">${renderer.renderRewardItems(items, ItemTable) || '—'}</div></div>`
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
        description.innerHTML = c.rich(stage.desc);
        recommendedLevel.textContent = stage.recommendLv ?? '—';
        stamina.textContent = stage.costStamina ?? '—';
        rewards.innerHTML = rewardRows(row, stage, c, renderer);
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

export default function mountEnergyPoints(root) {
    const renderer = createDungeonCombatRenderer();
    let mapsReady;
    return window.AKECatalog.mount({
        id: MODULE, root, showRaw: false,
        tables: ['WorldEnergyPointGroupTable', 'WorldEnergyPointTable', 'GemTable', 'LevelDescTable',
            'GameMechanicTable', 'RewardDropTable', 'EnemyTable', 'EnemyTemplateDisplayInfoTable', 'EnemyAttributeTemplateTable',
            'WikiEnemyDropTable', 'FactoryManualCraftFormulaUnlockTable'],
        optional: ['WikiEnemyDropTable', 'FactoryManualCraftFormulaUnlockTable'],
        primary: ['WorldEnergyPointGroupTable', 'WorldEnergyPointTable'],
        build, renderOverview, mountOverview, render: renderDetail,
        mountDetail: (row, c, detail) => mountDetail(row, c, detail, renderer, mapsReady ||= renderer.loadMaps())
    });
}
