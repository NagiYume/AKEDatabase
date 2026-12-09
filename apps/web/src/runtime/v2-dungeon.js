import { bindDungeonCombat, createDungeonCombatRenderer, renderDungeonStageBody } from './dungeon-stage.js'
import { cnTimestamp, formatCnRange, formatCnTime } from './game-time.js'

export default function initialize() {
        let pendingRouteId = window.__deepLinkId;
        window.__deepLinkId = null;
        const t = window.akeI18n.scope('modules.dungeon');
        const commonT = window.akeI18n.scope('common');
        const monumentT = window.akeI18n.scope('modules.monument');
        let allSeries = [];
        let rawAllSeries = [];
        let activeSeriesId = null;
        let isInitialized = false;
        let searchTerm = '';
        const moduleRoot = document.querySelector('.ake-ui-directory[data-ake-module="dungeon"], .ake-ui-directory[data-ake-module="monument"]');
        const moduleId = moduleRoot?.dataset.akeModule || 'dungeon';
        const routeModuleId = moduleId === 'monument' ? 'monument' : 'v2_dungeon';

        const { loadMaps, loadAllBuffs, collectBuffIds, renderRewards, renderCombat } = createDungeonCombatRenderer();
        function escH(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

        const IMAGE_BASE_PATH = '/public/images/';

        const CATEGORY_MAP = {
            'dungeon_highdifficulty': 'highDifficulty',
            'dungeon_bossrush': 'bossRush',
            'dungeon_ss': 'protocolSpace',
            'dungeon_actmonster': 'eventCombat',
            'dungeon_challenge': 'challenge',
            'dungeon_resource': 'resource',
            'dungeon_weeklyraid': 'weeklyRaid',
            'dungeon_char': 'characterMission',
            'dungeon_chartutorial': 'characterTutorial',
            'dungeon_contract': 'contingencyContract',
            'dungeon_train': 'training',
            'dungeon_worldlevel': 'worldLevel',
            'dungeon_wuling_A': 'wulingA',
            'dungeon_wuling_B': 'wulingB',
            'dungeon_puzzle': 'mystery',
            'dungeon_roguelike': 'protocolDivergence'
        };

        function getCategoryLabel(category) {
            if (!category) return '';
            const key = CATEGORY_MAP[category];
            return key ? t(`categories.${key}`) : (getCurrentShowHidden() ? category : t('categories.other'));
        }

        function getCurrentShowHidden() {
            return window.akeData?.getConfig().showHidden ?? false;
        }

        function displaySeriesName(series) {
            const name = series?.name || '';
            return name && (getCurrentShowHidden() || name !== series.templateId) ? name : commonT('unknown');
        }

        function displaySeriesCategory(series) {
            const category = series?.gameCategory || '';
            const known = getCategoryLabel(category);
            if (CATEGORY_MAP[category]) return known;
            if (series?.gameCategoryName && series.gameCategoryName !== category) return series.gameCategoryName;
            return known || t('categories.other');
        }

        function parseText(text) {
            return window.parseText(text, IMAGE_BASE_PATH);
        }

        function filterSeriesBySearch(series) {
            if (!searchTerm) return series;
            const term = searchTerm.toLowerCase();
            return series.filter(s =>
                (s.name && window.AKEModuleSearch.matches(s.name, term)) ||
                (s.templateId && window.AKEModuleSearch.matches(s.templateId, term))
            );
        }

        function getMonumentStatus(series) {
            const open = cnTimestamp(series.openTime);
            const close = cnTimestamp(series.closeTime);
            if (!Number.isFinite(open) || !Number.isFinite(close)) return { key: 'unknown', label: monumentT('status.unknown') };
            if (Date.now() < open) return { key: 'upcoming', label: monumentT('status.upcoming') };
            if (Date.now() >= close) return { key: 'closed', label: monumentT('status.closed') };
            return { key: 'active', label: monumentT('status.active') };
        }

        function monumentBosses(series) {
            const bosses = series.bossGroups || [];
            const starts = [...new Set(bosses.map(boss => cnTimestamp(boss.openTime)).filter(Number.isFinite))].sort((a, b) => a - b);
            return bosses.map(boss => {
                const start = cnTimestamp(boss.openTime);
                const index = starts.indexOf(start);
                let phase = '';
                if (starts.length > 1 && index >= 0) {
                    phase = starts.length === 2 ? monumentT(index === 0 ? 'firstHalf' : 'secondHalf')
                        : monumentT('phase', { number: index + 1 });
                }
                const range = formatCnRange(boss.openTime, boss.closeTime);
                const end = cnTimestamp(boss.closeTime);
                const state = Number.isFinite(end) && Date.now() >= end ? monumentT('ended')
                    : Number.isFinite(start) ? monumentT(Date.now() < start ? 'locked' : 'unlocked') : '';
                return { ...boss, label: [phase, boss.name].filter(Boolean).join(' · '), range, state };
            });
        }

        const mobileBtn = document.getElementById('v2dungeonMobileListBtn');
        const mobileOverlay = document.getElementById('v2dungeonMobileListOverlay');
        const mobileContent = document.getElementById('v2dungeonMobileListContent');

        function createDungeonDirectoryItem(series, options = {}) {
            const isMonument = moduleId === 'monument';
            const status = isMonument ? getMonumentStatus(series) : null;
            const subtitle = isMonument
                ? (formatCnRange(series.openTime, series.closeTime) || monumentT('status.unknown'))
                : undefined;
            const item = window.AKEUI.directoryItem({
                layout: 'entity',
                title: displaySeriesName(series),
                shortcutId: series.templateId,
                subtitle,
                id: getCurrentShowHidden() ? series.templateId : '',
                icon: { src: series.image || '', alt: '' },
                meta: isMonument ? [{ label: status.label, kind: `status-${status.key}` },
                    ...monumentBosses(series).map(boss => ({ label: [boss.label, formatCnTime(boss.openTime)].filter(Boolean).join(' · ') })),
                    ...(series.rewardPhases || []).map(batch => ({ label: monumentT('tasks', { count: batch.taskCount }) + ' · ' + formatCnTime(batch.open) }))]
                    : [{ label: displaySeriesCategory(series), kind: 'dungeon-category' }],
                accent: isMonument ? { type: 'status', value: status.key } : null,
                active: options.active,
                attributes: { 'data-series-id': series.templateId },
                onSelect: options.onSelect
            });
            window.AKEModuleOverview?.markVersionChange(item, series);
            return item;
        }

        function buildMobileList() {
            const filtered = filterSeriesBySearch(allSeries);
            mobileContent.innerHTML = '';
            filtered.forEach(series => {
                const item = createDungeonDirectoryItem(series, {
                    active: series.templateId === activeSeriesId,
                    onSelect: () => {
                        activeSeriesId = series.templateId;
                        if (window.__akeRouter) window.__akeRouter.updateUrl(routeModuleId, series.templateId);
                        loadSeriesDetail(series, document.getElementById('v2dungeonDetail'));
                        closeMobileList();
                        const desktopList = document.getElementById('v2dungeonList');
                        const activeItem = desktopList?.querySelector(`.ake-ui-directory__item[data-series-id="${CSS.escape(series.templateId)}"]`);
                        if (activeItem) window.AKEUI.setDirectoryItemActive(desktopList, activeItem);
                    }
                });
                mobileContent.appendChild(item);
            });
        }

        function openMobileList() {
            buildMobileList();
            mobileOverlay.classList.add('is-open'); mobileOverlay.setAttribute('aria-hidden', 'false');
        }

        function closeMobileList() {
            mobileOverlay.classList.remove('is-open'); mobileOverlay.setAttribute('aria-hidden', 'true');
        }

        async function loadSeriesManifest(showHidden) {
            try {
                const all = await window.AKEV3.manifest(moduleId);
                rawAllSeries = all;
                let series = showHidden ? all : all.filter(s => !s.hidden);
                series.sort((a, b) => {
                    if (moduleId === 'monument') {
                        const statusOrder = { closed: 0, active: 1, upcoming: 2, unknown: 3 };
                        const statusDifference = statusOrder[getMonumentStatus(a).key] - statusOrder[getMonumentStatus(b).key];
                        if (statusDifference) return statusDifference;
                    }
                    return (a.priority || 999) - (b.priority || 999);
                });
                return series;
            } catch (err) {
                console.error('加载副本系列清单失败:', err);
                return [];
            }
        }

        function renderDungeonOverview(items, container) {
            window.AKEModuleOverview.render(container, {
                title: t('overview.title'), description: t('overview.description'),
                variant: moduleId === 'monument' ? 'landscape' : 'text',
                group: item => {
                    const name = displaySeriesCategory(item);
                    return { id: name === t('categories.other') ? 'other' : (item.gameCategory || 'other'), name, order: item.categoryOrder };
                },
                onReset: () => { activeSeriesId = null; },
                onSelect: item => { activeSeriesId = item.templateId; renderSeriesList(); },
                sidebarSelector: item => `.ake-ui-directory__item[data-series-id="${CSS.escape(item.templateId)}"]`,
                afterRender: root => {
                    if (moduleId !== 'monument') return;
                    root.querySelectorAll('.ake-ui-card__media img').forEach(image => {
                        image.style.objectFit = 'contain';
                        const fitPoster = () => {
                            if (!image.naturalWidth || !image.naturalHeight) return;
                            image.closest('.ake-ui-card__media').style.aspectRatio = `${image.naturalWidth} / ${image.naturalHeight}`;
                        };
                        if (image.complete) fitPoster();
                        else image.addEventListener('load', fitPoster, { once: true });
                    });
                },
                items: items.map(item => ({ ...item, name: displaySeriesName(item), id: item.templateId, image: item.image, fallback: t('overview.fallback'),
                    rarity: 0,
                    tags: [t('overview.stageCount', { count: item.dungeonCount || 0 }),
                        ...monumentBosses(item).map(boss => [boss.label, formatCnTime(boss.openTime)].filter(Boolean).join(' · ')),
                        ...(item.rewardPhases || []).map(batch => [monumentT('tasks', { count: batch.taskCount }), formatCnTime(batch.open)].join(' · '))] }))
            });
        }

        function renderSeriesList() {
            const container = document.getElementById('v2dungeonList');
            const detailContainer = document.getElementById('v2dungeonDetail');
            if (!container) return;

            const filtered = filterSeriesBySearch(allSeries);
            container.innerHTML = '';

            if (filtered.length === 0) {
                container.innerHTML = `<div class="ake-ui-state">${t('noMatches')}</div>`;
                if (detailContainer) detailContainer.innerHTML = `<div class="ake-ui-state">${t('select')}</div>`;
                activeSeriesId = null;
                return;
            }

            filtered.forEach((item, index) => {
                const node = createDungeonDirectoryItem(item, {
                    active: item.templateId === activeSeriesId
                        || (index === 0 && !activeSeriesId && !window.AKEModuleOverview?.isActive(moduleId)),
                    onSelect: () => {
                        window.AKEUI.setDirectoryItemActive(container, node);
                        activeSeriesId = item.templateId;
                        if (window.__akeRouter) window.__akeRouter.updateUrl(routeModuleId, item.templateId);
                        loadSeriesDetail(item, detailContainer);
                    }
                });

                container.appendChild(node);
            });

            if (pendingRouteId) {
                const matchesDeepLink = c => c.templateId === pendingRouteId || c.seriesIds?.includes(pendingRouteId);
                const deepItem = filtered.find(matchesDeepLink);
                if (deepItem) {
                    activeSeriesId = deepItem.templateId;
                } else {
                    const existsInRaw = rawAllSeries.some(matchesDeepLink);
                    if (window.__akeRouter && window.__akeRouter.onDeepLinkNotFound) {
                        window.__akeRouter.onDeepLinkNotFound(pendingRouteId, existsInRaw);
                    }
                }
                pendingRouteId = null;
            }

            const activeExists = filtered.some(s => s.templateId === activeSeriesId);
            if (!activeExists && filtered.length > 0) {
                if (window.AKEModuleOverview?.isActive(moduleId)) {
                    activeSeriesId = null;
                    renderDungeonOverview(filtered, detailContainer);
                    return;
                }
                activeSeriesId = filtered[0].templateId;
                const firstItem = container.querySelector('.ake-ui-directory__item');
                if (firstItem) window.AKEUI.setDirectoryItemActive(container, firstItem);
                if (window.__akeRouter) window.__akeRouter.updateUrl(routeModuleId, activeSeriesId);
                loadSeriesDetail(filtered[0], detailContainer);
            } else if (activeExists) {
                const activeItem = filtered.find(s => s.templateId === activeSeriesId);
                if (activeItem) {
                    const activeDiv = container.querySelector(`.ake-ui-directory__item[data-series-id="${activeSeriesId}"]`);
                    if (activeDiv) window.AKEUI.setDirectoryItemActive(container, activeDiv);
                    if (window.__akeRouter) window.__akeRouter.updateUrl(routeModuleId, activeSeriesId);
                    loadSeriesDetail(activeItem, detailContainer);
                }
            }
        }

        async function loadSeriesDetail(seriesItem, container) {
            container.innerHTML = `<div class="ake-ui-state" data-state="loading">${t('loading')}</div>`;
            try {
                const data = await window.AKEV3.detail(moduleId, seriesItem.templateId);
                await window.AKECombatData?.enrichDungeonScripts(data);
                const buffIds = collectBuffIds(data);
                if (buffIds.length > 0) await loadAllBuffs(buffIds);
                container.innerHTML = renderDetail(data, seriesItem);
                window.AKEModuleOverview?.renderVersionDiff(container, data, data.__versionDiff?.baseline ? renderDetail(data.__versionDiff.baseline, data.__versionDiff.baselineSeries || seriesItem) : '');
            } catch (err) {
                container.innerHTML = `<div class="ake-ui-state" data-state="error">${t('loadFailed', { message: err.message })}</div>`;
            }
        }

        function renderDungeonCard(dungeonId, dungeon, schedules = []) {
            const name = dungeon.dungeonName?.text || (getCurrentShowHidden() ? dungeonId : commonT('unknown'));
            const level = dungeon.dungeonLevelDesc?.text || '';
            const desc = dungeon.dungeonDesc?.text ? parseText(dungeon.dungeonDesc.text) : '';
            const featureDesc = dungeon.featureDesc?.text ? parseText(dungeon.featureDesc.text) : '';
            const costStamina = dungeon.costStamina !== undefined ? dungeon.costStamina : 0;
            const recommendLv = dungeon.recommendLv || '?';
            const picPath = dungeon.dungeonPicPath || '';
            const dungeonImg = dungeon.dungeonImg || '';

            const mainGoal = dungeon.mainGoalDesc?.text || '';
            const extraGoal = dungeon.extraGoalDesc?.text || '';
            let goalsHtml = '';
            if (mainGoal) goalsHtml += `<div><strong>${t('goals.main')}</strong>${parseText(mainGoal)}</div>`;
            if (extraGoal) goalsHtml += `<div><strong>${t('goals.extra')}</strong>${parseText(extraGoal)}</div>`;
            if (goalsHtml) goalsHtml = `<div class="v2d-stage-goals">${goalsHtml}</div>`;

            const rewardTable = dungeon.rewardTable || {};
            const itemTable = dungeon.itemTable || {};
            const fixedRewards = renderRewards(dungeon.rewardId, rewardTable, itemTable);
            const firstRewards = renderRewards(dungeon.firstPassRewardId, rewardTable, itemTable);
            const hunterFixedRewards = renderRewards(dungeon.hunterModeRewardId, rewardTable, itemTable);
            const hunterRandomRewards = renderRewards(dungeon.hunterModeRewardId, rewardTable, itemTable, 'probItemBundles');
            const hunterModeCostStamina = dungeon.hunterModeCostStamina || 0;

            let rewardsHtml = '';
            if (fixedRewards || firstRewards) {
                rewardsHtml = `<div class="v2d-rewards">
                    ${fixedRewards ? `<div class="v2d-rewards-block"><span class="v2d-rewards-title">${t('rewards.fixed')}</span><div class="v2d-rewards-content">${fixedRewards}</div></div>` : ''}
                    ${firstRewards ? `<div class="v2d-rewards-block"><span class="v2d-rewards-title">${t('rewards.firstClear')}</span><div class="v2d-rewards-content">${firstRewards}</div></div>` : ''}
                </div>`;
            }
            if (hunterFixedRewards || hunterRandomRewards) {
                rewardsHtml += `<div class="v2d-rewards v2d-hunter-rewards">
                    <div class="v2d-rewards-heading">
                        <span class="v2d-rewards-mode">${t('rewards.hunterMode')}</span>
                        ${hunterModeCostStamina > 0 ? `<span class="v2d-rewards-cost">${t('meta.staminaCost')} ${hunterModeCostStamina}</span>` : ''}
                    </div>
                    ${hunterFixedRewards ? `<div class="v2d-rewards-block"><span class="v2d-rewards-title">${t('rewards.fixed')}</span><div class="v2d-rewards-content">${hunterFixedRewards}</div></div>` : ''}
                    ${hunterRandomRewards ? `<div class="v2d-rewards-block"><span class="v2d-rewards-title">${t('rewards.random')}</span><div class="v2d-rewards-content">${hunterRandomRewards}</div></div>` : ''}
                </div>`;
            }

            const combat = renderCombat(dungeon);

            const cardBgSrc = picPath ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/dungeon/${picPath}.png` : '';
            const dungeonIconSrc = dungeonImg ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${dungeonImg}.png` : '';
            const dungeonIconHtml = dungeonIconSrc ? `<img class="v2d-card-icon" src="${dungeonIconSrc}" alt="">` : '';

            const meta = window.AKEUI.metaGrid([
                { label: t('meta.recommendedLevel'), value: String(recommendLv) },
                ...(costStamina > 0 ? [{ label: t('meta.staminaCost'), value: String(costStamina) }] : []),
                ...schedules.map(schedule => ({
                    label: schedule.name || t('unlockSchedule'),
                    value: schedule.hours === undefined ? formatCnRange(schedule.open, schedule.close)
                        : schedule.hours === 0 ? t('seriesStart') : t('seriesOffset', { hours: schedule.hours })
                }))
            ], { layout: 'auto' });
            const stageArt = cardBgSrc ? `<img class="v2d-stage-art" src="${cardBgSrc}" alt="">` : '';
            return `<section class="ake-ui-section v2d-stage" data-card-kind="dungeon">
                <div class="ake-ui-section__header">
                    ${dungeonIconHtml}
                    <h3 class="ake-ui-section__title">${escH(name)}</h3>
                    ${level && level !== name ? `<span class="ake-ui-badge">${escH(level)}</span>` : ''}
                    ${getCurrentShowHidden() ? `<small class="ake-ui-section__meta">${escH(dungeonId)}</small>` : ''}
                    ${stageArt}
                </div>
                ${renderDungeonStageBody({
                    ...combat, rewardsHtml,
                    mainHtml: `${desc ? `<div class="ake-ui-section__body v2d-stage-desc">${desc}</div>` : ''}
                        ${featureDesc ? `<div class="ake-ui-section__body v2d-stage-feature">${featureDesc}</div>` : ''}
                        ${goalsHtml}
                        ${meta?.outerHTML || ''}`
                })}
            </section>`;
        }

        function renderDetail(data, seriesItem) {
            const seriesName = data.dungeonseriestable?.name?.text || displaySeriesName(seriesItem);
            const seriesDesc = data.dungeonseriestable?.desc?.text || '';
            const staminaText = data.dungeonseriestable?.staminaText?.text || '';
            const roleImg = data.dungeonseriestable?.dungeonRoleImg || '';

            const dungeons = data.dungeontable || {};
            const dungeonIds = Object.keys(dungeons);
            if (dungeonIds.length === 0) {
                return `<div class="ake-ui-state" data-state="error">${t('noData')}</div>`;
            }

            const includeIds = data.dungeonseriestable?.includeDungeonIds || dungeonIds;
            const orderedIds = includeIds.filter(id => dungeons[id]);

            const roleSrc = roleImg ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/monstericonbig/${roleImg}.png` : '';

            let dungeonsHtml = '';
            const remaining = new Set(orderedIds);
            const bosses = monumentBosses(seriesItem);
            for (const boss of bosses) {
                const ids = boss.dungeonIds.filter(id => remaining.has(id));
                if (!ids.length) continue;
                dungeonsHtml += `<div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${escH(boss.label)}</h3><span class="ake-ui-section__meta">${escH(boss.range)}</span></div>`;
                for (const id of ids) {
                    remaining.delete(id);
                    dungeonsHtml += renderDungeonCard(id, dungeons[id]);
                }
            }
            for (const id of remaining) dungeonsHtml += renderDungeonCard(id, dungeons[id], data.schedules?.[id]);

            if (moduleId === 'monument') {
                const status = getMonumentStatus(seriesItem);
                const activityRange = formatCnRange(seriesItem.openTime, seriesItem.closeTime);
                const availability = activityRange ? `${monumentT('rewardPeriod', { time: activityRange })} · ${window.akeI18n.t('gameTime.zone')}` : '';
                const phaseSummary = bosses.length ? window.AKEUI.metaGrid(bosses.map(boss => ({
                    label: boss.label,
                    value: [boss.range, boss.state, t('overview.stageCount', { count: boss.dungeonIds.length }),
                        boss.taskCount && monumentT('tasks', { count: boss.taskCount })].filter(Boolean).join(' · ')
                })), { layout: 'auto' }) : null;
                const header = window.AKEUI.detailHeader({
                    title: seriesName,
                    id: getCurrentShowHidden() ? (data.dungeonSeriesId || seriesItem.templateId) : '',
                    icon: roleSrc ? { src: roleSrc, alt: '' } : null,
                    subtitle: availability,
                    badges: [
                        { label: status.label, attributes: { 'data-accent': 'status', 'data-accent-value': status.key } },
                        { label: t('overview.stageCount', { count: orderedIds.length }) },
                        ...(staminaText ? [{ label: t('stamina', { value: staminaText }) }] : [])
                    ]
                });
                return `<article class="ake-ui-detail" data-detail-kind="monument">
                    ${header?.outerHTML || ''}
                    ${phaseSummary?.outerHTML || ''}
                    ${seriesItem.rewardPhases?.length ? window.AKEUI.metaGrid(seriesItem.rewardPhases.map((batch, i) => ({
                        label: monumentT('phase', { number: i + 1 }) + ' · ' + monumentT('tasks', { count: batch.taskCount }),
                        value: formatCnTime(batch.open)
                    })), { layout: 'auto' }).outerHTML : ''}
                    ${seriesDesc ? `<div class="ake-ui-section__body v2d-monument-intro">${parseText(seriesDesc)}</div>` : ''}
                    <div class="v2d-dungeons">${dungeonsHtml}</div>
                </article>`;
            }

            const gameCategory = data.dungeonseriestable?.gameCategory || '';
            const categoryLabel = getCategoryLabel(gameCategory);
            const rewardPeriod = formatCnRange(seriesItem.rewardPeriod?.openTime, seriesItem.rewardPeriod?.closeTime);
            const header = window.AKEUI.detailHeader({
                title: seriesName,
                subtitle: rewardPeriod ? monumentT('rewardPeriod', { time: rewardPeriod }) : '',
                id: getCurrentShowHidden() ? (data.dungeonSeriesId || seriesItem.templateId) : '',
                icon: roleSrc ? { src: roleSrc, alt: '' } : null,
                badges: [
                    ...(categoryLabel ? [{ label: categoryLabel }] : []),
                    { label: t('overview.stageCount', { count: orderedIds.length }) },
                    ...(staminaText ? [{ label: t('stamina', { value: staminaText }) }] : [])
                ]
            });

            return `<article class="ake-ui-detail" data-detail-kind="dungeon">
                ${header?.outerHTML || ''}
                ${seriesDesc ? `<div class="ake-ui-section__body v2d-series-desc">${parseText(seriesDesc)}</div>` : ''}
                <div class="v2d-dungeons">
                    ${dungeonsHtml}
                </div>
                </article>
            `;
        }

        async function refreshModule() {
            const list = document.getElementById('v2dungeonList');
            const detail = document.getElementById('v2dungeonDetail');
            if (!list || !detail) return;

            const showHidden = getCurrentShowHidden();
            const series = await loadSeriesManifest(showHidden);
            allSeries = series;
            renderSeriesList();
        }

        async function initModule() {
            if (isInitialized) return;
            isInitialized = true;
            if (window.configLoaded) await window.configLoaded;
            await loadMaps();

            if (mobileBtn) mobileBtn.addEventListener('click', openMobileList);
            if (mobileOverlay) mobileOverlay.addEventListener('click', (e) => {
                if (e.target === mobileOverlay) closeMobileList();
            });

            window.addEventListener('globalConfigChanged', () => {
                searchTerm = '';
                const si = document.getElementById('v2dungeonSearchInput');
                if (si) si.value = '';
                refreshModule();
            });

            document.getElementById('v2dungeonSearchInput')?.addEventListener('input', (e) => {
                searchTerm = e.target.value;
                renderSeriesList();
            });

            if (moduleRoot) bindDungeonCombat(moduleRoot);

            await refreshModule();
        }

        window.__akeRouter?.registerDirectoryEntrySelector(routeModuleId, id => allSeries.find(entry => entry.templateId === id || entry.seriesIds?.includes(id)), entry => {
            activeSeriesId = entry.templateId;
            closeMobileList();
            loadSeriesDetail(entry, document.getElementById('v2dungeonDetail'));
        }, initModule());
    }
