import { compareChanges, fieldHtml } from './version-changes.js';
import { bindDungeonCombat, createDungeonCombatRenderer, renderDungeonStageBody } from './dungeon-stage.js'
import { cnTimestamp, formatCnRangeParts, formatCnTime } from './game-time.js'

export default function initialize(moduleRoot, closeDirectory) {
        let pendingRouteId = window.__deepLinkId;
        window.__deepLinkId = null;
        const t = window.akeI18n.scope('modules.dungeon');
        const commonT = window.akeI18n.scope('common');
        const monumentT = window.akeI18n.scope('modules.monument');
        let allSeries = [];
        let rawAllSeries = [];
        let activeSeriesId = null;
        let searchTerm = '';
        let detailRequest = 0;
        let manifestRequest = 0;
        const listeners = new AbortController();
        const { signal } = listeners;
        const directoryList = moduleRoot.querySelector('#v2dungeonList');
        const detailContainer = moduleRoot.querySelector('#v2dungeonDetail');
        const searchInput = moduleRoot.querySelector('#v2dungeonSearchInput');
        const moduleId = moduleRoot.dataset.akeModule;
        const isMonument = moduleId === 'monument';
        const routeModuleId = isMonument ? 'monument' : 'v2_dungeon';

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

        function renderTimeRange(open, close) {
            const parts = formatCnRangeParts(open, close);
            if (!parts.length) return null;
            const range = window.AKEUI.element('span', 'dungeon-time-range');
            for (const part of parts) {
                if (range.childElementCount) range.append(' ');
                range.append(window.AKEUI.element('span', null, part));
            }
            return range;
        }

        function renderRewardPeriod(open, close, includeZone = false) {
            const range = renderTimeRange(open, close);
            if (!range) return null;
            const subtitle = document.createDocumentFragment();
            const [before, after = ''] = monumentT('rewardPeriod', { time: '{time}' }).split('{time}');
            subtitle.append(before, range, after);
            if (includeZone) {
                subtitle.append(' ', window.AKEUI.element('span', 'v2d-monument-timezone', window.akeI18n.t('gameTime.zone')));
            }
            return subtitle;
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
                const end = cnTimestamp(boss.closeTime);
                const state = Number.isFinite(end) && Date.now() >= end ? monumentT('ended')
                    : Number.isFinite(start) ? monumentT(Date.now() < start ? 'locked' : 'unlocked') : '';
                return { ...boss, label: [phase, boss.name].filter(Boolean).join(' · '), state };
            });
        }

        function createDungeonDirectoryItem(series, options = {}) {
            const status = isMonument ? getMonumentStatus(series) : null;
            const subtitle = isMonument
                ? (renderTimeRange(series.openTime, series.closeTime) || monumentT('status.unknown'))
                : undefined;
            const item = window.AKEUI.directoryItem({
                layout: 'entity',
                title: displaySeriesName(series),
                plugin: routeModuleId,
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

        async function loadSeriesManifest() {
            try {
                return await window.AKEV3.manifest(moduleId);
            } catch (err) {
                console.error('加载副本系列清单失败:', err);
                return [];
            }
        }

        function renderDungeonOverview(items, container) {
            window.AKEModuleOverview.render(container, {
                title: isMonument ? monumentT('title') : t('overview.title'),
                description: t('overview.description'),
                variant: isMonument ? 'landscape' : 'text',
                group: item => {
                    const name = displaySeriesCategory(item);
                    return { id: name === t('categories.other') ? 'other' : (item.gameCategory || 'other'), name, order: item.categoryOrder };
                },
                onReset: () => {
                    activeSeriesId = null;
                    searchTerm = '';
                    searchInput.value = '';
                    renderSeriesList({ updateDetail: false });
                    container.scrollTop = 0;
                    closeDirectory();
                },
                onSelect: item => selectSeries(item),
                sidebarSelector: item => `.ake-ui-directory__item[data-series-id="${CSS.escape(item.templateId)}"]`,
                afterRender: root => {
                    if (!isMonument) return;
                    root.querySelectorAll('.ake-ui-card__media img').forEach(image => {
                        const fitPoster = () => {
                            if (!image.naturalWidth || !image.naturalHeight) return;
                            image.closest('.ake-ui-card__media').style.setProperty('--monument-poster-ratio', `${image.naturalWidth} / ${image.naturalHeight}`);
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

        function renderSeriesList({ updateDetail = true } = {}) {
            const container = directoryList;

            const filtered = filterSeriesBySearch(allSeries);
            container.innerHTML = '';

            if (filtered.length === 0) {
                container.innerHTML = `<div class="ake-ui-state">${t('noMatches')}</div>`;
                if (updateDetail) {
                    ++detailRequest;
                    if (detailContainer) detailContainer.innerHTML = `<div class="ake-ui-state">${t('select')}</div>`;
                    activeSeriesId = null;
                }
                return;
            }

            filtered.forEach((item, index) => {
                const node = createDungeonDirectoryItem(item, {
                    active: item.templateId === activeSeriesId
                        || (index === 0 && !activeSeriesId && !window.AKEModuleOverview?.isActive(moduleId)),
                    onSelect: () => selectSeries(item)
                });

                container.appendChild(node);
            });

            if (!updateDetail) return;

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
                    ++detailRequest;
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

        function selectSeries(item, { updateUrl = true } = {}) {
            activeSeriesId = item.templateId;
            const active = directoryList.querySelector(`[data-series-id="${CSS.escape(activeSeriesId)}"]`);
            window.AKEUI.setDirectoryItemActive(directoryList, active);
            closeDirectory();
            if (updateUrl) window.__akeRouter?.updateUrl(routeModuleId, activeSeriesId);
            loadSeriesDetail(item, detailContainer);
        }

        async function loadSeriesDetail(seriesItem, container) {
            if (signal.aborted) return;
            const revision = ++detailRequest;
            container.innerHTML = `<div class="ake-ui-state" data-state="loading">${t('loading')}</div>`;
            try {
                const data = await window.AKEV3.detail(moduleId, seriesItem.templateId);
                if (signal.aborted || revision !== detailRequest) return;
                const buffIds = new Set(collectBuffIds(data));
                const baseline = data.__versionDiff?.baseline;
                if (baseline) collectBuffIds(baseline).forEach(id => buffIds.add(id));
                if (buffIds.size) await loadAllBuffs([...buffIds]);
                if (signal.aborted || revision !== detailRequest) return;
                container.innerHTML = renderDetail(data, seriesItem);
                window.AKEModuleOverview?.renderVersionDiff(container, data);
                addStageChapters(container);
                container.scrollTop = 0;
                window.AKEUI.updateDetailChapters(container);
            } catch (err) {
                if (signal.aborted || revision !== detailRequest) return;
                container.innerHTML = `<div class="ake-ui-state" data-state="error">${t('loadFailed', { message: err.message })}</div>`;
            }
        }

        function addStageChapters(container) {
            const detail = container.querySelector(':scope > [data-detail-kind]');
            const stages = detail?.querySelector('.v2d-dungeons');
            if (!stages) return;
            const bossHeaders = stages.querySelectorAll(':scope > .v2d-monument-boss-header');
            const targets = bossHeaders.length > 1 ? bossHeaders : stages.querySelectorAll(':scope > .v2d-stage');
            if (targets.length < 2) return;

            const chapters = Array.from(targets, (target, index) => {
                target.id = `dungeon-stage-${index + 1}`;
                return [target, target.id, target.querySelector('.ake-ui-section__title').textContent];
            });
            const title = detail.querySelector('.ake-ui-detail-title').textContent;
            stages.before(window.AKEUI.detailChapters(title, chapters));
        }

        function renderDungeonCard(dungeonId, dungeon, previous, schedules = []) {
            const name = dungeon.dungeonName?.text || (getCurrentShowHidden() ? dungeonId : commonT('unknown'));
            const level = dungeon.dungeonLevelDesc?.text || '';
            const compareText = key => fieldHtml(previous ? previous[key]?.text || '' : undefined, dungeon[key]?.text || '', parseText);
            const desc = compareText('dungeonDesc');
            const featureDesc = compareText('featureDesc');
            const costStamina = dungeon.costStamina !== undefined ? dungeon.costStamina : 0;
            const recommendLv = dungeon.recommendLv || '?';
            const picPath = dungeon.dungeonPicPath || '';
            const dungeonImg = dungeon.dungeonImg || '';

            const mainGoal = compareText('mainGoalDesc');
            const extraGoal = compareText('extraGoalDesc');
            let goalsHtml = '';
            if (mainGoal) goalsHtml += `<div><strong>${t('goals.main')}</strong>${mainGoal}</div>`;
            if (extraGoal) goalsHtml += `<div><strong>${t('goals.extra')}</strong>${extraGoal}</div>`;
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
                rewardsHtml += `<div class="v2d-rewards">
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
                { label: t('meta.recommendedLevel'), value: window.AKEUI.fragment(fieldHtml(previous?.recommendLv, recommendLv, value => escH(String(value)))) },
                ...(costStamina > 0 ? [{ label: t('meta.staminaCost'), value: window.AKEUI.fragment(fieldHtml(previous?.costStamina, costStamina, value => escH(String(value)))) }] : []),
                ...schedules.map(schedule => ({
                    label: schedule.name || t('unlockSchedule'),
                    value: schedule.hours === undefined ? renderTimeRange(schedule.open, schedule.close)
                        : schedule.hours === 0 ? t('seriesStart') : t('seriesOffset', { hours: schedule.hours })
                }))
            ], { layout: 'auto' });
            const numericCount = costStamina > 0 ? 2 : 1;
            Array.from(meta.children).slice(numericCount).forEach(row => { row.dataset.dungeonSchedule = ''; });
            const stageArt = cardBgSrc ? `<img class="v2d-stage-art" src="${cardBgSrc}" alt="">` : '';
            return `<section class="ake-ui-section v2d-stage" data-card-kind="dungeon">
                <div class="ake-ui-section__header">
                    ${dungeonIconHtml}
                    <h3 class="ake-ui-section__title">${fieldHtml(previous?.dungeonName?.text, name, escH)}</h3>
                    ${level && level !== name ? `<span class="ake-ui-badge">${fieldHtml(previous?.dungeonLevelDesc?.text, level, escH)}</span>` : ''}
                    ${dungeon.combatIncomplete ? `<span class="ake-ui-badge" data-tone="danger">${t('combatIncomplete')}</span>` : ''}
                    ${getCurrentShowHidden() ? `<small class="ake-ui-section__meta">${escH(dungeonId)}</small>` : ''}
                    ${stageArt}
                </div>
                ${renderDungeonStageBody({
                    ...combat, rewardsHtml,
                    mainHtml: `${desc ? `<div class="ake-ui-section__body v2d-stage-desc">${desc}</div>` : ''}
                        ${featureDesc ? `<div class="ake-ui-section__body v2d-stage-feature">${featureDesc}</div>` : ''}
                        ${goalsHtml}
                        ${meta?.outerHTML || ''}
                        ${dungeon.sceneScoped ? `<div class="ake-ui-section__body">${t('sceneScoped')}</div>` : ''}
                        ${dungeon.trainingCandidate ? `<div class="ake-ui-section__body">${t('trainingCandidate')}</div>` : ''}`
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
                const range = renderTimeRange(boss.openTime, boss.closeTime);
                dungeonsHtml += `<div class="ake-ui-section__header v2d-monument-boss-header"><h3 class="ake-ui-section__title">${escH(boss.label)}</h3>${range ? `<span class="ake-ui-section__meta">${range.outerHTML}</span>` : ''}</div>`;
                for (const id of ids) {
                    remaining.delete(id);
                    dungeonsHtml += renderDungeonCard(id, dungeons[id], data.__versionDiff?.baseline.dungeontable?.[id]);
                }
            }
            for (const id of remaining) dungeonsHtml += renderDungeonCard(id, dungeons[id], data.__versionDiff?.baseline.dungeontable?.[id], data.schedules?.[id]);

            if (isMonument) {
                const status = getMonumentStatus(seriesItem);
                const periods = window.AKEUI.metaGrid([
                    ...bosses.map(boss => {
                        const range = renderTimeRange(boss.openTime, boss.closeTime);
                        const facts = [boss.state, t('overview.stageCount', { count: boss.dungeonIds.length }),
                            boss.taskCount && monumentT('tasks', { count: boss.taskCount })].filter(Boolean).join(' · ');
                        return { label: boss.label, value: range || facts, note: range ? facts : '' };
                    }),
                    ...(seriesItem.rewardPhases || []).map((batch, i) => ({
                        label: monumentT('phase', { number: i + 1 }),
                        value: renderTimeRange(batch.open),
                        note: monumentT('tasks', { count: batch.taskCount })
                    }))
                ], { layout: 'auto' });
                periods?.classList.add('v2d-monument-periods');
                const header = window.AKEUI.detailHeader({
                    title: seriesName,
                    id: getCurrentShowHidden() ? (data.dungeonSeriesId || seriesItem.templateId) : '',
                    icon: roleSrc ? { src: roleSrc, alt: '' } : null,
                    subtitle: renderRewardPeriod(seriesItem.openTime, seriesItem.closeTime, true),
                    badges: [
                        { label: status.label, attributes: { 'data-accent': 'status', 'data-accent-value': status.key } },
                        { label: t('overview.stageCount', { count: orderedIds.length }) },
                        ...(staminaText ? [{ label: t('stamina', { value: staminaText }) }] : [])
                    ]
                });
                return `<article class="ake-ui-detail" data-detail-kind="monument">
                    ${header?.outerHTML || ''}
                    ${periods?.outerHTML || ''}
                    ${seriesDesc ? `<div class="ake-ui-section__body v2d-monument-intro">${fieldHtml(data.__versionDiff?.baseline.dungeonseriestable?.desc?.text, seriesDesc, parseText)}</div>` : ''}
                    <div class="v2d-dungeons">${dungeonsHtml}</div>
                </article>`;
            }

            const gameCategory = data.dungeonseriestable?.gameCategory || '';
            const categoryLabel = getCategoryLabel(gameCategory);
            const header = window.AKEUI.detailHeader({
                title: seriesName,
                subtitle: renderRewardPeriod(seriesItem.rewardPeriod?.openTime, seriesItem.rewardPeriod?.closeTime),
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
                ${seriesDesc ? `<div class="ake-ui-section__body v2d-series-desc">${fieldHtml(data.__versionDiff?.baseline.dungeonseriestable?.desc?.text, seriesDesc, parseText)}</div>` : ''}
                <div class="v2d-dungeons">
                    ${dungeonsHtml}
                </div>
                </article>
            `;
        }

        async function refreshModule() {
            const revision = ++manifestRequest;
            const showHidden = getCurrentShowHidden();
            const series = await loadSeriesManifest();
            if (signal.aborted || revision !== manifestRequest) return;
            rawAllSeries = series;
            const statusOrder = { closed: 0, active: 1, upcoming: 2, unknown: 3 };
            allSeries = series.filter(row => showHidden || !row.hidden).sort((a, b) => {
                const changeOrder = compareChanges(a, b);
                if (changeOrder) return changeOrder;
                if (isMonument) {
                    const statusDifference = statusOrder[getMonumentStatus(a).key] - statusOrder[getMonumentStatus(b).key];
                    if (statusDifference) return statusDifference;
                }
                return (a.priority || 999) - (b.priority || 999);
            });
            renderSeriesList();
        }

        async function initModule() {
            await Promise.all([window.configLoaded, loadMaps()]);
            if (signal.aborted) return;

            window.addEventListener('globalConfigChanged', () => {
                searchTerm = '';
                searchInput.value = '';
                refreshModule();
            }, { signal });

            searchInput.addEventListener('input', (e) => {
                searchTerm = e.target.value;
                renderSeriesList({ updateDetail: false });
            }, { signal });

            window.AKEUI.trackDetailChapters(detailContainer);
            detailContainer.addEventListener('click', event => {
                const link = event.target.closest('.ake-ui-detail-chapters a');
                if (!link) return;
                const stage = detailContainer.querySelector(link.hash);
                if (!stage) return;
                event.preventDefault();
                stage.scrollIntoView({ block: 'start' });
                window.AKEUI.updateDetailChapters(detailContainer);
            }, { signal });

            bindDungeonCombat(moduleRoot, signal);

            await refreshModule();
        }

        window.__akeRouter?.registerDirectoryEntrySelector(routeModuleId, id => allSeries.find(entry => entry.templateId === id || entry.seriesIds?.includes(id)), entry => {
            if (!signal.aborted) selectSeries(entry, { updateUrl: false });
        }, initModule());
        return () => listeners.abort();
    }
