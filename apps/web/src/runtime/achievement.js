import { formatCnRange } from './game-time.js';

export default function initialize() {
        let pendingRouteId = window.__deepLinkId;
        window.__deepLinkId = null;
        const t = window.akeI18n.scope('modules.achievement');
        let allCategories = [];
        let rawAllCategories = [];
        let activeCategoryId = null;
        let isInitialized = false;
        let searchTerm = '';

        const IMAGE_BASE_PATH = '/public/images/';
        
        const mobileBtn = document.getElementById('achievementMobileListBtn');
        const mobileOverlay = document.getElementById('achievementMobileListOverlay');
        const mobileContent = document.getElementById('achievementMobileListContent');

        function createAchievementDirectoryItem(category, options = {}) {
            const item = window.AKEUI.directoryItem({
                layout: 'entity',
                title: category.name,
                shortcutId: category.categoryId,
                id: category.categoryId,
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

        function buildMobileList() {
            const filtered = filterCategoriesBySearch(allCategories);
            mobileContent.innerHTML = '';
            filtered.forEach(cat => {
                const item = createAchievementDirectoryItem(cat, {
                    active: cat.categoryId === activeCategoryId,
                    onSelect: () => {
                        activeCategoryId = cat.categoryId;
                        if (window.__akeRouter) window.__akeRouter.updateUrl('achievement', cat.categoryId);
                        loadCategoryDetail(cat, document.getElementById('achievementDetail'));
                        closeMobileList();
                        const desktopList = document.getElementById('categoryList');
                        const activeItem = desktopList?.querySelector(`.ake-ui-directory__item[data-cat-id="${CSS.escape(cat.categoryId)}"]`);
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

        async function loadCategoryManifest(showHidden) {
            try {
                const all = await window.AKEV3.manifest('achievement');
                rawAllCategories = all;
                let cats = showHidden ? all : all.filter(c => !c.hidden);
                cats.sort((a, b) => (a.priority || 999) - (b.priority || 999));
                return cats;
            } catch (err) {
                console.error('加载分类清单失败:', err);
                return [];
            }
        }

        function renderAchievementOverview(items, container) {
            window.AKEModuleOverview.render(container, {
                title: t('overview.title'), description: t('overview.description'),
                group: () => ({ id: 'categories', name: t('overview.group'), order: 0 }),
                onReset: () => { activeCategoryId = null; },
                onSelect: item => { activeCategoryId = item.categoryId; renderCategoryList(); },
                sidebarSelector: item => `.ake-ui-directory__item[data-cat-id="${CSS.escape(item.categoryId)}"]`,
                items: items.map(item => ({ ...item, id: item.categoryId, image: item.icon, fallback: t('overview.fallback'),
                    tags: [t('overview.achievementCount', { count: item.achievementCount || 0 }), t('overview.groupCount', { count: item.groupCount || 0 }), item.platedCount ? t('overview.platedCount', { count: item.platedCount }) : ''] }))
            });
        }

        function renderCategoryList() {
            const container = document.getElementById('categoryList');
            const detailContainer = document.getElementById('achievementDetail');
            if (!container) return;

            const filtered = filterCategoriesBySearch(allCategories);

            container.innerHTML = '';
            if (filtered.length === 0) {
                container.innerHTML = `<div class="ake-ui-state">${t('noMatches')}</div>`;
                if (detailContainer) detailContainer.innerHTML = `<div class="ake-ui-state">${t('select')}</div>`;
                activeCategoryId = null;
                return;
            }

            filtered.forEach((cat, index) => {
                const item = createAchievementDirectoryItem(cat, {
                    active: cat.categoryId === activeCategoryId
                        || (index === 0 && !activeCategoryId && !window.AKEModuleOverview?.isActive('achievement')),
                    onSelect: () => {
                        window.AKEUI.setDirectoryItemActive(container, item);
                        activeCategoryId = cat.categoryId;
                        if (window.__akeRouter) window.__akeRouter.updateUrl('achievement', cat.categoryId);
                        loadCategoryDetail(cat, detailContainer);
                    }
                });

                container.appendChild(item);
            });

            if (pendingRouteId) {
                const deepItem = filtered.find(c => c.categoryId === pendingRouteId);
                if (deepItem) {
                    activeCategoryId = deepItem.categoryId;
                } else {
                    const existsInRaw = rawAllCategories.some(c => c.categoryId === pendingRouteId);
                    if (window.__akeRouter && window.__akeRouter.onDeepLinkNotFound) {
                        window.__akeRouter.onDeepLinkNotFound(pendingRouteId, existsInRaw);
                    }
                }
                pendingRouteId = null;
            }
            const activeExists = filtered.some(c => c.categoryId === activeCategoryId);
            if (!activeExists && filtered.length > 0) {
                if (window.AKEModuleOverview?.isActive('achievement')) {
                    activeCategoryId = null;
                    renderAchievementOverview(filtered, detailContainer);
                    return;
                }
                activeCategoryId = filtered[0].categoryId;
                const firstItem = container.querySelector('.ake-ui-directory__item');
                if (firstItem) window.AKEUI.setDirectoryItemActive(container, firstItem);
                if (window.__akeRouter) window.__akeRouter.updateUrl('achievement', activeCategoryId);
                loadCategoryDetail(filtered[0], detailContainer);
            } else if (activeExists) {
                const activeCat = filtered.find(c => c.categoryId === activeCategoryId);
                if (activeCat) {
                    const activeItem = container.querySelector(`.ake-ui-directory__item[data-cat-id="${activeCategoryId}"]`);
                    if (activeItem) window.AKEUI.setDirectoryItemActive(container, activeItem);
                    if (window.__akeRouter) window.__akeRouter.updateUrl('achievement', activeCategoryId);
                    loadCategoryDetail(activeCat, detailContainer);
                }
            }
        }

        async function loadCategoryDetail(category, container) {
            container.innerHTML = `<div class="ake-ui-state" data-state="loading">${t('loading')}</div>`;
            try {
                const data = await window.AKEV3.detail('achievement', category.categoryId);
                container.innerHTML = renderDetail(data);
                window.AKEModuleOverview?.renderVersionDiff(container, data, data.__versionDiff?.baseline ? renderDetail(data.__versionDiff.baseline) : '');
            } catch (err) {
                container.innerHTML = `<div class="ake-ui-state" data-state="error">${t('loadFailed', { message: err.message })}</div>`;
            }
        }

        function achievementBadges(achv, isVersionAdded) {
            const badges = [];
            if (isVersionAdded) {
                const addedLabel = window.akeData?.t('versionDiff.added', null, '新增') || '新增';
                badges.push({ label: addedLabel, tone: 'added', className: 'ake-ui-badge--change' });
            }
            if (achv.canBeUpgraded) badges.push({ label: t('badges.upgradable'), tone: 'accent' });
            if (achv.canBePlated) badges.push({ label: t('badges.platable'), tone: 'special' });
            if (achv.applyRareEffect) badges.push({ label: t('badges.rareEffect'), tone: 'special' });
            if (achv.noObtainCanView === false) badges.push({ label: t('badges.hidden'), tone: 'danger' });
            return badges;
        }

        function renderAchievementLevels(achv) {
            const levels = achv.level || [];
            let levelsHtml = '';
            levels.forEach(lvl => {
                const conditions = lvl.conditions || [];
                const progress = lvl.progressToCompare || [];
                let conditionsHtml = '';
                conditions.forEach((cond, idx) => {
                    const progVal = progress[idx] !== undefined ? progress[idx] : '';
                    const progText = progVal !== '' ? ` <span class="progress-value">(${progVal})</span>` : '';
                    conditionsHtml += `<div class="condition-item">${parseText(cond)}${progText}</div>`;
                });

                const iconSrc = lvl.icon || '';
                levelsHtml += `
                    <div class="level-item">
                        <div class="level-icon">
                            <img src="${iconSrc}" alt="" loading="lazy">
                        </div>
                        <div class="level-info">
                            <div class="level-desc">${parseText(lvl.desc || '')}</div>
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
                        : ` <span class="progress-value">(${value})</span>`;
                    return `<div class="condition-item">${parseText(condition)}${progressHtml}</div>`;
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

        function renderGroupAchievements(achvMap, addedAchievementIds) {
            const achvList = Object.entries(achvMap).map(([id, achv]) => ({ id, ...achv }));
            achvList.sort((a, b) => {
                const addedOrder = Number(addedAchievementIds.has(b.id)) - Number(addedAchievementIds.has(a.id));
                return addedOrder || (a.order || 999) - (b.order || 999);
            });

            let html = '';
            achvList.forEach(achv => {
                const card = window.AKEUI.card({
                    density: 'regular',
                    header: {
                        title: achv.name || t('overview.fallback'),
                        badges: achievementBadges(achv, addedAchievementIds.has(achv.id))
                    },
                    attributes: { 'data-card-kind': 'achievement' }
                });
                const body = document.createElement('div');
                body.className = 'ake-ui-card__body achievement-levels';
                body.innerHTML = renderAchievementLevels(achv);
                const periods = document.createDocumentFragment();
                if (achv.unownedVisible?.open || achv.unownedVisible?.close) {
                    const line = document.createElement('div');
                    line.textContent = t('detail.unownedVisible', { time: formatCnRange(achv.unownedVisible.open, achv.unownedVisible.close) });
                    periods.append(line);
                }
                for (const event of achv.events || []) {
                    const line = document.createElement('div');
                    line.innerHTML = window.AKEUI.entryLinkHtml({
                        plugin: 'v3_activity', id: event.id, label: event.name?.text || t('detail.relatedEvent')
                    });
                    if (event.open || event.close) line.append(' · ' + formatCnRange(event.open, event.close));
                    periods.append(line);
                }
                for (const monument of achv.monuments || []) {
                    const line = document.createElement('div');
                    line.append(window.AKEUI.entryLink({ plugin: 'monument', id: monument.seriesId,
                        label: monument.name || window.akeI18n.t('modules.monument.title') }));
                    for (const boss of monument.groups) {
                        const range = formatCnRange(boss.open, boss.close);
                        if (!range) continue;
                        const stage = document.createElement('div');
                        stage.textContent = [boss.name, range].filter(Boolean).join(' · ');
                        line.append(stage);
                    }
                    periods.append(line);
                }
                body.prepend(periods);
                card.querySelector('.ake-ui-card__content').appendChild(body);
                html += card.outerHTML;
            });
            return html;
        }

        function renderDetail(data) {
            const group = data.group || {};
            const groupKeys = Object.keys(group);
            const addedAchievementIds = new Set(data.__versionAddedAchievementIds || []);

            if (groupKeys.length === 1 && groupKeys[0] === 'default') {
                return `
                    <div class="ake-ui-detail" data-detail-kind="achievement"><h2 class="ake-ui-detail-title">${t('detail.title', { name: data.categoryName || '' })}</h2>
                    <div class="ake-ui-card-grid" data-size="regular" data-achievement-layout="columns">
                        ${renderGroupAchievements(group.default, addedAchievementIds)}
                    </div></div>
                `;
            } else {
                let groupsHtml = '';
                groupKeys.forEach(key => {
                    if (key === 'default') return;
                    const groupName = key;
                    const achvMap = group[key];
                    groupsHtml += `
                        <div class="ake-ui-section">
                            <div class="ake-ui-section__header"><h3 class="ake-ui-section__title">${groupName}</h3></div>
                            <div class="ake-ui-card-grid" data-size="regular" data-achievement-layout="columns">
                                ${renderGroupAchievements(achvMap, addedAchievementIds)}
                            </div>
                        </div>
                    `;
                });
                return `
                    <div class="ake-ui-detail" data-detail-kind="achievement"><h2 class="ake-ui-detail-title">${t('detail.title', { name: data.categoryName || '' })}</h2>${groupsHtml}</div>
                `;
            }
        }

        async function refreshModule() {
            const list = document.getElementById('categoryList');
            const detail = document.getElementById('achievementDetail');
            if (!list || !detail) return;

            const showHidden = getCurrentShowHidden();
            const cats = await loadCategoryManifest(showHidden);
            allCategories = cats;
            renderCategoryList();
        }

        async function initModule() {
            if (isInitialized) return;
            isInitialized = true;
            if (window.configLoaded) await window.configLoaded;

            if (mobileBtn) mobileBtn.addEventListener('click', openMobileList);
            if (mobileOverlay) mobileOverlay.addEventListener('click', (e) => {
                if (e.target === mobileOverlay) closeMobileList();
            });

            window.addEventListener('globalConfigChanged', (e) => {
                searchTerm = '';
                const searchInput = document.getElementById('achievementSearchInput');
                if (searchInput) searchInput.value = '';
                refreshModule();
            });

            document.getElementById('achievementSearchInput')?.addEventListener('input', (e) => {
                searchTerm = e.target.value;
                renderCategoryList();
            });

            await refreshModule();
        }

        window.__akeRouter?.registerDirectoryEntrySelector('v3_achievement', id => allCategories.find(entry => entry.categoryId === id), entry => {
            activeCategoryId = entry.categoryId;
            closeMobileList();
            loadCategoryDetail(entry, document.getElementById('achievementDetail'));
        }, initModule());
    }
