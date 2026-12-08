export default function initialize() {
    const root = document.getElementById('akeResearchModule');
    const detail = root.querySelector('#researchDetail');
    const directory = root.querySelector('#researchList');
    const search = root.querySelector('#researchSearchInput');
    const mobileButton = root.querySelector('#researchMobileListBtn');
    const mobileOverlay = root.querySelector('#researchMobileListOverlay');
    const mobileList = root.querySelector('#researchMobileListContent');
    const mobileSearch = root.querySelector('#researchMobileSearch');
    const toc = root.querySelector('#researchToc');
    const tocNav = toc.querySelector('nav');
    const tocToggle = root.querySelector('#researchTocToggle');
    const lightbox = root.querySelector('#researchImagePreview');
    const lightboxImage = lightbox.querySelector('img');
    const lightboxClose = lightbox.querySelector('button');
    const t = window.akeI18n.scope('modules.research');
    const ui = window.AKEUI;
    const overview = window.AKEModuleOverview;
    const router = window.__akeRouter;
    const pendingRouteId = window.__deepLinkId;
    window.__deepLinkId = null;

    let docs = [];
    let activeDocId = null;
    let articleRequest = 0;
    let manifestError = null;
    let headingLinks = [];
    let currentHeading = null;
    let tocFrame = 0;
    let imageTrigger = null;

    function categoryFor(doc) {
        return {
            id: doc.category || 'research-topic',
            name: doc.category || t('topics.general'),
            order: doc.categoryOrder ?? 999
        };
    }

    function visibleDocs() {
        const showHidden = window.akeData?.getConfig().showHidden;
        return docs.filter(doc => (!doc.hidden || showHidden) && (!doc.token || window.akeData?.isTokenUnlocked(doc.token)));
    }

    function filteredDocs() {
        const term = search.value.trim();
        return visibleDocs().filter(doc => !term || [doc.name, doc.id].some(value => window.AKEModuleSearch.matches(value, term)));
    }

    function documentSelector(id) {
        return '[data-ake-shortcut-id="' + CSS.escape(id) + '"]';
    }

    function renderDirectory(list, records) {
        if (!records.length) {
            ui.setState(list, {
                state: manifestError ? 'error' : 'empty',
                density: 'compact',
                message: manifestError
                    ? t('document.loadFailed', { message: manifestError.message })
                    : t(search.value.trim() ? 'empty.noMatches' : 'empty.noDocuments')
            });
            return;
        }

        const groups = new Map();
        for (const doc of records) {
            const category = categoryFor(doc);
            if (!groups.has(category.id)) groups.set(category.id, { ...category, docs: [] });
            groups.get(category.id).docs.push(doc);
        }

        const contents = document.createDocumentFragment();
        for (const group of groups.values()) {
            const section = document.createElement('section');
            section.className = 'research-directory-group';
            const header = document.createElement('h2');
            header.className = 'ake-ui-tree__section-header';
            const name = document.createElement('span');
            name.textContent = group.name;
            const count = document.createElement('span');
            count.textContent = group.docs.length;
            header.append(name, count);
            section.append(header);

            for (const doc of group.docs) {
                const item = ui.directoryItem({
                    layout: 'entity',
                    title: doc.name,
                    shortcutId: doc.id,
                    active: doc.id === activeDocId,
                    onSelect: () => selectDocument(doc, { focusDetail: list === mobileList })
                });
                overview.markVersionChange(item, doc);
                section.append(item);
            }
            contents.append(section);
        }
        list.replaceChildren(contents);
    }

    function syncDirectories(records = filteredDocs()) {
        renderDirectory(directory, records);
        if (mobileOverlay.classList.contains('is-open')) renderDirectory(mobileList, records);
    }

    function setTocExpanded(expanded) {
        toc.classList.toggle('is-open', expanded);
        tocToggle.setAttribute('aria-expanded', String(expanded));
    }

    function resetToc() {
        headingLinks = [];
        currentHeading = null;
        tocNav.replaceChildren();
        setTocExpanded(false);
        toc.hidden = tocToggle.hidden = true;
    }

    function setSearch(value) {
        search.value = mobileSearch.value = value;
    }

    function setMobileDirectory(open, restoreFocus = false) {
        mobileOverlay.classList.toggle('is-open', open);
        mobileOverlay.setAttribute('aria-hidden', String(!open));
        mobileButton.setAttribute('aria-expanded', String(open));
        if (open) {
            renderDirectory(mobileList, filteredDocs());
            root.querySelector('#researchMobileListClose').focus();
        } else if (restoreFocus) {
            mobileButton.focus();
        }
    }

    function showOverview(resetSearch = false) {
        clearArticle();
        if (resetSearch) setSearch('');
        const items = filteredDocs();
        syncDirectories(items);
        if (!items.length) {
            ui.setState(detail, {
                state: manifestError ? 'error' : 'empty',
                layout: 'page',
                message: manifestError
                    ? t('document.loadFailed', { message: manifestError.message })
                    : t(search.value.trim() ? 'empty.noMatches' : 'empty.noDocuments')
            });
            return;
        }
        const options = {
            title: t('overview.title'),
            description: t('overview.description'),
            variant: 'text',
            showSummary: true,
            items,
            group: categoryFor,
            onReset() {
                clearArticle();
                options.items = filteredDocs();
                syncDirectories(options.items);
            },
            onSelect: selectDocument,
            sidebarSelector: doc => '#researchList ' + documentSelector(doc.id)
        };
        overview.render(detail, options);
    }

    function clearArticle() {
        articleRequest++;
        activeDocId = null;
        resetToc();
        detail.scrollTop = 0;
    }

    function selectDocument(doc, { focusDetail = false } = {}) {
        activeDocId = doc.id;
        for (const list of [directory, mobileList]) {
            ui.setDirectoryItemActive(list, list.querySelector(documentSelector(doc.id)));
        }
        setMobileDirectory(false);
        if (focusDetail) detail.focus({ preventScroll: true });
        router.updateUrl('research', doc.id);
        void loadDocDetail(doc);
    }

    function scrollToHeading(heading) {
        const detailTop = detail.getBoundingClientRect().top;
        detail.scrollTo({
            top: detail.scrollTop + heading.getBoundingClientRect().top - detailTop - 16,
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
        });
    }

    function updateActiveHeading() {
        if (!headingLinks.length) return;
        const threshold = detail.getBoundingClientRect().top + 64;
        let active = headingLinks[0];
        for (const entry of headingLinks) {
            if (entry.heading.getBoundingClientRect().top > threshold) break;
            active = entry;
        }
        if (detail.scrollTop > 0 && detail.scrollTop + detail.clientHeight >= detail.scrollHeight - 1) {
            active = headingLinks.at(-1);
        }
        if (currentHeading === active.link) return;
        currentHeading?.removeAttribute('aria-current');
        currentHeading = active.link;
        currentHeading.setAttribute('aria-current', 'location');
    }

    function buildToc(content) {
        const headings = Array.from(content.querySelectorAll('h1[id], h2[id], h3[id]'));
        if (headings.length < 2) return;
        headingLinks = headings.map(heading => {
            const link = document.createElement('a');
            link.className = 'ake-ui-toc__link';
            link.dataset.level = heading.tagName.slice(1);
            link.href = '#' + encodeURIComponent(heading.id);
            link.textContent = heading.textContent.trim();
            link.addEventListener('click', event => {
                event.preventDefault();
                if (toc.classList.contains('is-open')) {
                    heading.tabIndex = -1;
                    heading.focus({ preventScroll: true });
                }
                setTocExpanded(false);
                scrollToHeading(heading);
            });
            return { heading, link };
        });
        tocNav.replaceChildren(...headingLinks.map(entry => entry.link));
        toc.hidden = tocToggle.hidden = false;
        updateActiveHeading();
    }

    async function loadDocDetail(doc) {
        const request = ++articleRequest;
        resetToc();
        ui.setState(detail, { state: 'loading', message: t('document.loading') });
        try {
            const response = await (window.akeFetch || fetch)(doc.contentFile);
            if (!response.ok) throw new Error('HTTP ' + response.status);
            const markdown = await response.text();
            if (request !== articleRequest) return;
            const fragment = await window.akeRenderMarkdown(markdown, doc.contentFile);
            if (request !== articleRequest) return;
            const article = document.createElement('article');
            article.className = 'research-document';
            const content = document.createElement('div');
            content.className = 'article-content';
            content.append(fragment);
            article.append(content);
            detail.replaceChildren(article);
            detail.scrollTop = 0;
            buildToc(content);

            content.querySelectorAll('.md-img').forEach(image => {
                image.tabIndex = 0;
                image.setAttribute('role', 'button');
                image.addEventListener('keydown', event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        image.click();
                    }
                });
            });
        } catch (error) {
            if (request !== articleRequest) return;
            ui.setState(detail, { state: 'error', layout: 'page', message: t('document.loadFailed', { message: error.message }) });
        }
    }

    function closeLightbox() {
        lightbox.classList.remove('is-open');
        lightbox.setAttribute('aria-hidden', 'true');
        lightboxImage.removeAttribute('src');
        imageTrigger?.focus();
        imageTrigger = null;
    }

    detail.addEventListener('click', event => {
        const anchor = event.target.closest('a.anchor-link');
        if (anchor) {
            const heading = detail.querySelector('#' + CSS.escape(anchor.getAttribute('href').slice(1)));
            if (heading) {
                event.preventDefault();
                scrollToHeading(heading);
            }
            return;
        }
        const image = event.target.closest('.md-img');
        if (image) {
            imageTrigger = image;
            lightboxImage.src = image.currentSrc || image.src;
            lightboxImage.alt = image.alt;
            lightbox.classList.add('is-open');
            lightbox.setAttribute('aria-hidden', 'false');
            lightboxClose.focus();
        }
    });
    detail.addEventListener('scroll', () => {
        if (!tocFrame && headingLinks.length) {
            tocFrame = requestAnimationFrame(() => {
                tocFrame = 0;
                updateActiveHeading();
            });
        }
    }, { passive: true });

    for (const input of [search, mobileSearch]) {
        input.addEventListener('input', () => {
            setSearch(input.value);
            if (activeDocId) syncDirectories();
            else showOverview();
        });
    }
    root.querySelector('#researchHome').addEventListener('click', () => {
        showOverview(true);
        router.updateUrl('research');
    });
    mobileButton.addEventListener('click', () => setMobileDirectory(true));
    root.querySelector('#researchMobileListClose').addEventListener('click', () => setMobileDirectory(false, true));
    tocToggle.addEventListener('click', () => {
        const expanded = !toc.classList.contains('is-open');
        setTocExpanded(expanded);
        if (expanded) (currentHeading || headingLinks[0]?.link)?.focus();
    });
    lightboxClose.addEventListener('click', closeLightbox);
    root.addEventListener('click', event => {
        if (event.target === lightbox) closeLightbox();
        if (event.target === mobileOverlay) setMobileDirectory(false, true);
        if (!toc.contains(event.target) && !tocToggle.contains(event.target)) setTocExpanded(false);
    });
    root.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        if (lightbox.classList.contains('is-open')) closeLightbox();
        else if (mobileOverlay.classList.contains('is-open')) setMobileDirectory(false, true);
        else if (toc.classList.contains('is-open')) {
            setTocExpanded(false);
            tocToggle.focus();
        } else return;
        event.stopPropagation();
    });

    async function init() {
        ui.setState(directory, { state: 'loading', density: 'compact', message: t('loading') });
        await window.configLoaded;
        try {
            const response = await (window.akeFetch || fetch)('/public/CH/research/manifest.json');
            if (!response.ok) throw new Error('HTTP ' + response.status);
            docs = (await response.json()).sort((first, second) =>
                (first.categoryOrder ?? 999) - (second.categoryOrder ?? 999)
                || (first.priority ?? 999) - (second.priority ?? 999));
        } catch (error) {
            manifestError = error;
        }
        if (pendingRouteId && !manifestError) {
            const doc = visibleDocs().find(entry => entry.id === pendingRouteId);
            if (doc) {
                syncDirectories();
                selectDocument(doc);
                return;
            }
            router.onDeepLinkNotFound?.(pendingRouteId, docs.some(entry => entry.id === pendingRouteId));
        }
        showOverview();
    }

    window.addEventListener('globalConfigChanged', () => {
        if (!root.isConnected || manifestError) return;
        setSearch('');
        if (activeDocId && visibleDocs().some(doc => doc.id === activeDocId)) {
            syncDirectories();
        } else {
            showOverview();
            router.updateUrl('research');
        }
    });

    router.registerDirectoryEntrySelector('research', id => visibleDocs().find(entry => entry.id === id), doc => {
        if (!filteredDocs().includes(doc)) {
            setSearch('');
            syncDirectories();
        }
        selectDocument(doc);
    }, init());
}
