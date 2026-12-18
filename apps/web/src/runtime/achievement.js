import { changedTitle, changeLabel, changeRank, compareChanges, entityChanges, fieldHtml } from './version-changes.js';
import { gameTextHtml } from './game-text.js';
import { closeDirectoryDrawer } from './directory-drawer.js'
import { formatCnRangeParts } from './game-time.js';

export default function initialize(root) {
        const pendingRouteId = window.__deepLinkId;
        window.__deepLinkId = null;
        const t = window.akeI18n.scope('modules.achievement');
        const list = root.querySelector('#categoryList');
        const detail = root.querySelector('#achievementDetail');
        const searchInput = root.querySelector('#achievementSearchInput');
        const listeners = new AbortController();
        const { signal } = listeners;
        let allCategories = [];
        let activeCategoryId = null;
        let searchTerm = '';
        let manifestRequest = 0;
        let detailRequest = 0;

        const IMAGE_BASE_PATH = '/public/images/';
        

        function createAchievementDirectoryItem(category, options = {}) {
            const item = window.AKEUI.directoryItem({
                layout: 'entity',
                title: category.name,
                plugin: 'v3_achievement',
                shortcutId: category.categoryId,
                id: getCurrentShowHidden() ? category.categoryId : '',
                icon: { src: category.icon || '', alt: '' },
                meta: [{
                    label: t('overview.achievementCount', { count: category.achievementCount || 0 }),
                    kind: 'achievement-count'
                }],
                active: options.active,
                attributes: {
                    'data-cat-id': category.categoryId
                },
                onSelect: options.onSelect
            });
            window.AKEModuleOverview?.markVersionChange(item, category);
            return item;
        }


        function getCurrentShowHidden() {
            return window.akeData?.getConfig().showHidden ?? false;
        }

        function parseText(text) {
            return window.parseText(text, IMAGE_BASE_PATH);
        }

        function filterCategoriesBySearch(cats) {
            if (!searchTerm) return cats;
            const term = searchTerm.toLowerCase();
            return cats.filter(c => 
                (c.name && window.AKEModuleSearch.matches(c.name, term)) || 
                (c.categoryId && window.AKEModuleSearch.matches(c.categoryId, term))
            );
        }

        function renderAchievementOverview() {
            window.AKEModuleOverview.render(detail, {
                title: t('overview.title'), description: t('overview.description'),
                group: () => ({ id: 'categories', name: t('overview.group'), order: 0 }),
                onReset: () => {
                    ++detailRequest;
                    activeCategoryId = null;
                    searchTerm = searchInput.value = '';
                    renderCategoryList();
                    detail.scrollTop = 0;
                },
                onSelect: selectCategory,
                sidebarSelector: item => `.ake-ui-directory__item[data-cat-id="${CSS.escape(item.categoryId)}"]`,
                items: allCategories.map(item => ({ ...item, id: item.categoryId, image: item.icon, fallback: t('overview.fallback'),
                    tags: [t('overview.achievementCount', { count: item.achievementCount || 0 }), t('overview.groupCount', { count: item.groupCount || 0 }), item.platedCount ? t('overview.platedCount', { count: item.platedCount }) : ''] }))
            });
        }

        function renderCategoryList() {
            const filtered = filterCategoriesBySearch(allCategories);
            if (filtered.length === 0) {
                window.AKEUI.setState(list, { message: t('noMatches'), density: 'compact' });
                return;
            }

            list.replaceChildren(...filtered.map(category => createAchievementDirectoryItem(category, {
                active: category.categoryId === activeCategoryId,
                onSelect: () => selectCategory(category)
            })));
        }

        function selectCategory(category, { updateUrl = true } = {}) {
            activeCategoryId = category.categoryId;
            closeDirectoryDrawer(list);
            const item = list.querySelector(`[data-cat-id="${CSS.escape(activeCategoryId)}"]`);
            window.AKEUI.setDirectoryItemActive(list, item);
            if (updateUrl) window.__akeRouter?.updateUrl('v3_achievement', activeCategoryId);
            loadCategoryDetail(category);
        }

        async function loadCategoryDetail(category) {
            const request = ++detailRequest;
            window.AKEUI.setState(detail, { state: 'loading', message: t('loading') });
            try {
                const data = await window.AKEV3.detail('achievement', category.categoryId);
                if (signal.aborted || request !== detailRequest) return;
                detail.innerHTML = renderDetail(data);
                detail.scrollTop = 0;
                window.AKEModuleOverview?.renderVersionDiff(detail, data);
            } catch (err) {
                if (signal.aborted || request !== detailRequest) return;
                window.AKEUI.setState(detail, { state: 'error', message: t('loadFailed', { message: err.message }) });
            }
        }

        function achievementBadges(achv, type) {
            const badges = [];
            if (type) {
                badges.push({ label: changeLabel(type), tone: type, className: 'ake-ui-badge--change' });
            }
            if (achv.canBeUpgraded) badges.push({ label: t('badges.upgradable'), tone: 'accent' });
            if (achv.canBePlated) badges.push({ label: t('badges.platable'), tone: 'special' });
            if (achv.applyRareEffect) badges.push({ label: t('badges.rareEffect'), tone: 'special' });
            if (achv.noObtainCanView === false) badges.push({ label: t('badges.hidden'), tone: 'danger' });
            return badges;
        }

        function renderAchievementLevels(achv, old) {
            const levels = achv.level || [];
            let levelsHtml = '';
            levels.forEach(lvl => {
                const before = old?.level?.find(entry => entry.level === lvl.level);
                const conditions = lvl.conditions || [];
                const progress = lvl.progressToCompare || [];
                let conditionsHtml = '';
                conditions.forEach((cond, idx) => {
                    const progVal = progress[idx] !== undefined ? progress[idx] : '';
                    const progText = progVal !== '' ? ` <span class="progress-value">(${fieldHtml(before?.progressToCompare?.[idx], progVal, String)})</span>` : '';
                    conditionsHtml += `<div class="condition-item">${fieldHtml(before?.conditions?.[idx], cond, parseText)}${progText}</div>`;
                });

                const iconSrc = lvl.icon || '';
                levelsHtml += `
                    <div class="level-item">
                        <div class="level-icon">
                            <img src="${iconSrc}" alt="" loading="lazy">
                        </div>
                        <div class="level-info">
                            <div class="level-desc">${fieldHtml(before?.desc, lvl.desc || '', parseText)}</div>
                            <div class="level-conditions">${conditionsHtml}</div>
                        </div>
                    </div>
                `;
            });
            const plating = achv.plating;
            if (plating) {
                const conditions = plating.conditions || [];
                const progress = plating.progressToCompare || [];
                const conditionsHtml = conditions.map((condition, index) => {
                    const value = progress[index];
                    const progressHtml = value === undefined || value === null || value === ''
                        ? ''
                        : ` <span class="progress-value">(${fieldHtml(old?.plating?.progressToCompare?.[index], value, String)})</span>`;
                    return `<div class="condition-item">${fieldHtml(old?.plating?.conditions?.[index], condition, parseText)}${progressHtml}</div>`;
                }).join('');
                levelsHtml += `
                    <div class="level-item">
                        <div class="level-icon"><img src="${plating.icon || ''}" alt="" loading="lazy"></div>
                        <div class="level-info">
                            <div class="level-desc"><strong>${t('detail.plating')}</strong></div>
                            <div class="level-conditions">${conditionsHtml || `<div class="condition-item">${t('detail.platingConditionUnavailable')}</div>`}</div>
                        </div>
                    </div>
                `;
            }
            return levelsHtml;
        }

        function renderPeriod(open, close) {
            const range = document.createDocumentFragment();
            for (const part of formatCnRangeParts(open, close)) {
                if (range.childElementCount) range.append(' ');
                range.append(window.AKEUI.element('span', 'achievement-time', part));
            }
            return range;
        }

        function renderGroupAchievements(achvMap, changeFor, previous) {
            const achvList = Object.entries(achvMap).map(([id, achv]) => ({ id, ...achv }));
            achvList.sort((a, b) => {
                return compareChanges(changeFor(a.id), changeFor(b.id)) || (a.order || 999) - (b.order || 999);
            });

            // Keep lower-priority cards out of the second column of a higher-priority group.
            const grids = ['', '', ''];
            achvList.forEach(achv => {
                const card = window.AKEUI.card({
                    density: 'regular',
                    header: {
                        title: changedTitle(previous[achv.id]?.name, achv.name || t('overview.fallback')),
                        badges: achievementBadges(achv, changeFor(achv.id)?.changeType)
                    },
                    attributes: { 'data-card-kind': 'achievement' }
                });
                const body = document.createElement('div');
                body.className = 'ake-ui-card__body achievement-levels';
                body.innerHTML = renderAchievementLevels(achv, previous[achv.id]);
                const periods = window.AKEUI.element('div', 'achievement-periods');
                const visibility = renderPeriod(achv.unownedVisible?.open, achv.unownedVisible?.close);
                if (visibility.childElementCount) {
                    const line = document.createElement('div');
                    const [before, after = ''] = t('detail.unownedVisible', { time: '{time}' }).split('{time}');
                    line.append(before, visibility, after);
                    periods.append(line);
                }
                for (const event of achv.events || []) {
                    const line = document.createElement('div');
                    line.innerHTML = window.AKEUI.entryLinkHtml({
                        plugin: 'v3_activity', id: event.id, label: event.name?.text || t('detail.relatedEvent')
                    });
                    const range = renderPeriod(event.open, event.close);
                    if (range.childElementCount) line.append(' · ', range);
                    periods.append(line);
                }
                for (const monument of achv.monuments || []) {
                    const line = document.createElement('div');
                    line.append(window.AKEUI.entryLink({ plugin: 'monument', id: monument.seriesId,
                        label: monument.name || window.akeI18n.t('modules.monument.title') }));
                    for (const boss of monument.groups) {
                        const range = renderPeriod(boss.open, boss.close);
                        if (!range.childElementCount) continue;
                        const stage = document.createElement('div');
                        if (boss.name) {
                            stage.innerHTML = gameTextHtml(boss.name);
                            stage.append(' · ');
                        }
                        stage.append(range);
                        line.append(stage);
                    }
                    periods.append(line);
                }
                if (periods.childElementCount) body.prepend(periods);
                card.querySelector('.ake-ui-card__content').appendChild(body);
                grids[changeRank(changeFor(achv.id))] += card.outerHTML;
            });
            return grids.filter(Boolean).map(cards =>
                `<div class="ake-ui-card-grid" data-size="regular" data-achievement-layout="columns">${cards}</div>`).join('');
        }

        function renderDetail(data) {
            const group = data.group || {};
            const title = t('detail.title', { name: fieldHtml(data.__versionDiff?.baseline.categoryName, data.categoryName || '', gameTextHtml) });
            const previous = Object.assign({}, ...Object.values(data.__versionDiff?.baseline.group || {}));
            const changeFor = entityChanges(data.__versionAddedAchievementIds, data.__versionModifiedEntityIds);
            const groupRank = key => Object.keys(group[key]).reduce((rank, id) => Math.min(rank, changeRank(changeFor(id))), 2);
            const groupKeys = Object.keys(group).sort((a, b) => groupRank(a) - groupRank(b));

            if (groupKeys.length === 1 && groupKeys[0] === 'default') {
                return `
                    <div class="ake-ui-detail" data-detail-kind="achievement"><h2 class="ake-ui-detail-title">${title}</h2>
                    ${renderGroupAchievements(group.default, changeFor, previous)}</div>
                `;
            } else {
                let groupsHtml = '';
                groupKeys.forEach(key => {
                    const groupName = key === 'default' ? data.categoryName : key;
                    const achvMap = group[key];
                    groupsHtml += `
                        <div class="ake-ui-section">
                            <div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${gameTextHtml(groupName)}</h3></div>
                            ${renderGroupAchievements(achvMap, changeFor, previous)}
                        </div>
                    `;
                });
                return `
                    <div class="ake-ui-detail" data-detail-kind="achievement"><h2 class="ake-ui-detail-title">${title}</h2>${groupsHtml}</div>
                `;
            }
        }

        async function refreshModule(deepLinkId) {
            const request = ++manifestRequest;
            ++detailRequest;
            let categories;
            try {
                categories = await window.AKEV3.manifest('achievement');
            } catch (err) {
                if (signal.aborted || request !== manifestRequest) return;
                window.AKEUI.setState(detail, { state: 'error', message: t('loadFailed', { message: err.message }) });
                return;
            }
            if (signal.aborted || request !== manifestRequest) return;
            const showHidden = getCurrentShowHidden();
            allCategories = categories.filter(category => showHidden || !category.hidden)
                .sort((a, b) => (a.priority || 999) - (b.priority || 999));
            const requestedId = deepLinkId || activeCategoryId;
            const selected = allCategories.find(category => category.categoryId === requestedId);
            activeCategoryId = selected?.categoryId || null;
            renderCategoryList();
            if (selected) {
                loadCategoryDetail(selected);
            } else {
                if (requestedId) {
                    window.__akeRouter?.onDeepLinkNotFound?.(requestedId, categories.some(category => category.categoryId === requestedId));
                }
                renderAchievementOverview();
            }
        }

        async function initModule() {
            if (window.configLoaded) await window.configLoaded;
            if (signal.aborted) return;
            window.addEventListener('globalConfigChanged', () => {
                searchTerm = searchInput.value = '';
                refreshModule();
            }, { signal });

            searchInput.addEventListener('input', () => {
                searchTerm = searchInput.value.trim();
                renderCategoryList();
            }, { signal });

            await refreshModule(pendingRouteId);
        }

        window.__akeRouter?.registerDirectoryEntrySelector('v3_achievement', id => allCategories.find(entry => entry.categoryId === id), entry => {
            if (!signal.aborted) selectCategory(entry, { updateUrl: false });
        }, initModule());
        return () => listeners.abort();
    }
