import { closeDirectoryDrawer, isDirectoryDrawerOpen } from './directory-drawer.js'
export default function initialize(root) {
    const detail = root.querySelector('#researchDetail');
    const directory = root.querySelector('#researchList');
    const search = root.querySelector('#researchSearchInput');
    const toc = root.querySelector('#researchToc');
    const tocNav = toc.querySelector('nav');
    const tocSummary = toc.querySelector('summary');
    const wideReadingLayout = window.matchMedia('(min-width: 1301px)');
    const listeners = new AbortController();
    const { signal } = listeners;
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
                    plugin: 'research',
                    shortcutId: doc.id,
                    active: doc.id === activeDocId,
                    onSelect: () => selectDocument(doc, { focusDetail: isDirectoryDrawerOpen(root) })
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
    }

    function syncTocLayout() {
        toc.open = !toc.hidden && wideReadingLayout.matches;
    }

    function resetToc() {
        headingLinks = [];
        currentHeading = null;
        tocNav.replaceChildren();
        toc.open = false;
        toc.hidden = true;
    }

    function showOverview(resetSearch = false) {
        clearArticle();
        if (resetSearch) search.value = '';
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
        ui.setDirectoryItemActive(directory, directory.querySelector(documentSelector(doc.id)));
        closeDirectoryDrawer(root, { restoreFocus: !focusDetail });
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
                if (!wideReadingLayout.matches) {
                    toc.open = false;
                    heading.tabIndex = -1;
                    heading.focus({ preventScroll: true });
                }
                scrollToHeading(heading);
            });
            return { heading, link };
        });
        tocNav.replaceChildren(...headingLinks.map(entry => entry.link));
        toc.hidden = false;
        syncTocLayout();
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
            ui.wrapArticleTables(fragment);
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
            event.preventDefault();
            const preview = ui.element('img', 'ake-ui-artwork-dialog__image');
            preview.src = image.currentSrc || image.src;
            preview.alt = image.alt;
            const dialog = ui.openPreviewDialog({
                anchor: detail,
                content: preview,
                label: image.alt || t('document.imagePreview'),
                closeLabel: t('document.closeImage'),
                className: 'ake-ui-artwork-dialog research-image-preview',
                returnFocus: () => image
            });
            dialog.addEventListener('click', click => {
                if (click.target === dialog) dialog.close();
            });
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

    search.addEventListener('input', () => {
        if (activeDocId) syncDirectories();
        else showOverview();
    });
    root.querySelector('#researchHome').addEventListener('click', () => {
        showOverview(true);
        router.updateUrl('research');
    });
    wideReadingLayout.addEventListener('change', syncTocLayout, { signal });
    toc.addEventListener('toggle', () => {
        if (!toc.open || wideReadingLayout.matches || !currentHeading) return;
        tocNav.scrollTop += currentHeading.getBoundingClientRect().top - tocNav.getBoundingClientRect().top;
    });
    toc.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || event.defaultPrevented || wideReadingLayout.matches || !toc.open) return;
        event.preventDefault();
        event.stopPropagation();
        toc.open = false;
        tocSummary.focus({ preventScroll: true });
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
        if (signal.aborted) return;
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
        search.value = '';
        if (activeDocId && visibleDocs().some(doc => doc.id === activeDocId)) {
            syncDirectories();
        } else {
            showOverview();
            router.updateUrl('research');
        }
    }, { signal });

    router.registerDirectoryEntrySelector('research', id => visibleDocs().find(entry => entry.id === id), doc => {
        if (!filteredDocs().includes(doc)) {
            search.value = '';
            syncDirectories();
        }
        selectDocument(doc);
    }, init());

    return () => {
        listeners.abort();
        articleRequest++;
        cancelAnimationFrame(tocFrame);
    };
}
