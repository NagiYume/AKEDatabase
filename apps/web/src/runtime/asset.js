import { assetFileGroups, safeSegmentPath } from './ake-asset-index.js';

export default function initialize() {
    'use strict';

    const MODULE_ID = 'asset';
    const ASSET_DATA_ORIGIN = 'https://data.akedata.wiki';
    const SPRITES_ROOT = ['public', 'images', 'assets', 'beyond', 'dynamicassets', 'gameplay', 'ui', 'sprites'];
    const SPRITE_FOLDER_MAPPINGS = [
        ['activity', 'folderAliases.activity', '活动'],
        ['bufficon', 'folderAliases.bufficon', 'Buff图标'],
        ['blueprint', 'folderAliases.blueprint', '蓝图'],
        ['characterportrait', 'folderAliases.characterportrait', '角色立绘'],
        ['charbattleicon', 'folderAliases.charbattleicon', '角色战时图标'],
        ['chargacha', 'folderAliases.chargacha', '角色寻访图标'],
        ['charhorheadicon', 'folderAliases.charhorheadicon', '角色横屏头图'],
        ['charicon', 'folderAliases.charicon', '角色头像（竖）'],
        ['charinfo', 'folderAliases.charinfo', '角色界面背景图'],
        ['charremoteicon700', 'folderAliases.charremoteicon700', '角色Baker图'],
        ['cinematic', 'folderAliases.cinematic', '剧情（神秘大字）'],
        ['factory', 'folderAliases.factory', '集成工业'],
        ['friendlistbg', 'folderAliases.friendlistbg', '名片背景（好友页）'],
        ['gachashadow', 'folderAliases.gachashadow', '角色卡池剪影'],
        ['guide', 'folderAliases.guide', '教程'],
        ['headframeicon', 'folderAliases.headframeicon', '头像框'],
        ['headlabelicon', 'folderAliases.headlabelicon', '地图特殊标记'],
        ['itemicon', 'folderAliases.itemicon', '物品图标'],
        ['itemiconbig', 'folderAliases.itemiconbig', '物品图标（大）'],
        ['levelmap', 'folderAliases.levelmap', '地图图片'],
        ['loading', 'folderAliases.loading', '加载图片'],
        ['mail', 'folderAliases.mail', '邮件'],
        ['map', 'folderAliases.map', '地图标记'],
        ['medalicon', 'folderAliases.medalicon', '蚀刻章'],
        ['monstericon', 'folderAliases.monstericon', '怪物'],
        ['playeravatar', 'folderAliases.playeravatar', '头像'],
        ['seasontower', 'folderAliases.seasontower', '战争回响'],
        ['shop', 'folderAliases.shop', '商店'],
        ['snapshot', 'folderAliases.snapshot', '相机'],
        ['spaceship', 'folderAliases.spaceship', '帝江号'],
        ['walleticon', 'folderAliases.walleticon', '货币'],
        ['attributeicon', 'folderAliases.attributeicon', '属性图标'],
        ['charroundicon', 'folderAliases.charroundicon', '角色图标（圆）'],
        ['charremoteicon', 'folderAliases.charremoteicon', '角色图标（方）'],
        ['charprofessionicon', 'folderAliases.charprofessionicon', '角色职业图标'],
        ['contingencycontract', 'folderAliases.contingencycontract', '危机合约'],
        ['medaliconbig', 'folderAliases.medaliconbig', '蚀刻章（大）'],
        ['termicon', 'folderAliases.termicon', '特殊名词图标'],
        ['prts', 'folderAliases.prts', '档案库']
    ].map(([key, label, fallback]) => ({
        key, label, fallback, location: [...SPRITES_ROOT, key]
    }));
    const QUICK_JUMPS = [
        {
            key: 'gameIcons',
            label: 'quickJumps.gameIcons',
            fallback: '游戏图标',
            location: SPRITES_ROOT
        },
        {
            key: 'gameMap',
            label: 'quickJumps.gameMap',
            fallback: '游戏地图',
            location: [...SPRITES_ROOT, 'levelmap', 'levelmapchunks']
        }
    ];
    const FOLDER_ALIASES = new Map(SPRITE_FOLDER_MAPPINGS.map(mapping => [mapping.location.join('/'), mapping]));
    const SEARCH_DELAY = 160;
    const SEARCH_RESULT_LIMIT = 160;
    const PAGE_SIZE = 48;
    const THUMBNAIL_LIMIT = 512 * 1024;
    const TEXT_PREVIEW_LIMIT = 128 * 1024;
    const INDEX_BATCH_SIZE = 2500;
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    const root = document.getElementById('akeAssetModule');
    if (!root || !window.akeAssetIndex) return;

    window.__akeAssetController?.destroy?.();

    const t = window.akeI18n?.scope?.('modules.asset') || ((key, params, fallback) => fallback ?? key);
    const events = new AbortController();
    const elements = {
        sidebarMeta: document.getElementById('akeAssetSidebarMeta'),
        home: document.getElementById('akeAssetHome'),
        up: document.getElementById('akeAssetUp'),
        search: document.getElementById('akeAssetSearch'),
        newOnly: document.getElementById('akeAssetNewOnly'),
        directory: document.getElementById('akeAssetDirectory'),
        content: document.getElementById('akeAssetContent'),
        mobileButton: document.getElementById('akeAssetMobileButton'),
        mobileOverlay: document.getElementById('akeAssetMobileOverlay'),
        mobileClose: document.getElementById('akeAssetMobileClose'),
        mobileHome: document.getElementById('akeAssetMobileHome'),
        mobileUp: document.getElementById('akeAssetMobileUp'),
        mobileSearch: document.getElementById('akeAssetMobileSearch'),
        mobileNewOnly: document.getElementById('akeAssetMobileNewOnly'),
        mobileDirectory: document.getElementById('akeAssetMobileDirectory'),
        preview: document.getElementById('akeAssetPreview'),
        previewTitle: document.getElementById('akeAssetPreviewTitle'),
        previewMeta: document.getElementById('akeAssetPreviewMeta'),
        previewPath: document.getElementById('akeAssetPreviewPath'),
        previewContent: document.getElementById('akeAssetPreviewContent'),
        previewActions: document.getElementById('akeAssetPreviewActions')
    };
    const state = {
        index: null,
        tree: null,
        searchEntries: [],
        searchResults: [],
        searchLimited: false,
        expanded: new Set(),
        quickJumps: [],
        location: [],
        query: '',
        newOnly: false,
        selectedFileKey: '',
        collapsedSidebarSections: new Set(),
        searchTimer: 0,
        searchGeneration: 0,
        thumbnailObserver: null,
        previewRequest: null,
        disposed: false
    };

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>'"]/g, character => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
        })[character]);
    }

    function formatBytes(value) {
        const size = Number(value) || 0;
        if (size < 1024) return `${size} B`;
        const units = ['KB', 'MB', 'GB', 'TB'];
        let amount = size;
        let unit = -1;
        while (amount >= 1024 && unit < units.length - 1) {
            amount /= 1024;
            unit += 1;
        }
        return `${amount.toFixed(amount >= 10 ? 1 : 2)} ${units[unit]}`;
    }

    function naturalCompare(a, b) {
        return collator.compare(a, b);
    }

    function normalizeSearch(value) {
        return String(value || '').normalize('NFKC').toLocaleLowerCase();
    }

    function parseAssetVersion(value) {
        const match = String(value ?? '').trim().match(/^(\d+)\.(\d+)\.(\d+)@(\d+(?:-\d+)*)$/);
        if (!match) return null;
        return {
            gameParts: match.slice(1, 4).map(Number),
            hotfixParts: match[4].split('-').map(Number),
            value: `${match.slice(1, 4).join('.')}@${match[4]}`
        };
    }

    function compareVersionParts(left, right) {
        const length = Math.max(left.parts.length, right.parts.length);
        for (let index = 0; index < length; index += 1) {
            const leftPart = left.parts[index] || 0;
            const rightPart = right.parts[index] || 0;
            if (leftPart !== rightPart) return leftPart - rightPart;
        }
        return 0;
    }

    function compareAssetVersions(left, right) {
        const gameComparison = compareVersionParts({ parts: left.gameParts }, { parts: right.gameParts });
        return gameComparison || compareVersionParts({ parts: left.hotfixParts }, { parts: right.hotfixParts });
    }

    async function currentAssetVersion(groups) {
        let highest = null;
        let processed = 0;
        const seen = new Set();
        for (const { files: records } of groups) {
            for (const relative in records) {
                if (!Object.hasOwn(records, relative)) continue;
                const value = records[relative]?.version;
                if (!seen.has(value)) {
                    seen.add(value);
                    const version = parseAssetVersion(value);
                    if (version && (!highest || compareAssetVersions(version, highest) > 0)) highest = version;
                }
                if (++processed % INDEX_BATCH_SIZE === 0) {
                    await yieldToMain();
                    if (state.disposed) return null;
                }
            }
        }
        return highest;
    }

    function fileUrl(file) {
        return ASSET_DATA_ORIGIN + '/' + file.path.split('/').map(encodeURIComponent).join('/');
    }

    function isImage(relative) {
        return /\.(?:png|jpe?g|webp|gif|avif|bmp|ico)$/i.test(relative);
    }

    function locationKey(location) {
        return location.join('/');
    }

    function yieldToMain() {
        return new Promise(resolve => window.setTimeout(resolve, 0));
    }

    function makeDirectory(location, parent) {
        const name = location.at(-1) ?? t('root', null, '根目录');
        const path = locationKey(location);
        return {
            type: 'directory', name, location, parent, path, key: path,
            searchKey: normalizeSearch(`${name} ${path}`),
            children: new Map(), files: [],
            totalFiles: 0, totalImages: 0, totalBytes: 0,
            directImages: 0, directBytes: 0,
            totalNewFiles: 0, totalNewImages: 0, totalNewBytes: 0,
            directNewFiles: 0, directNewImages: 0, directNewBytes: 0,
            sortedChildren: null, sortedItems: null
        };
    }

    async function makeTree(index) {
        const tree = makeDirectory([], null);
        const directories = [tree];
        const searchEntries = [];
        const indexedPaths = new Map();
        function ensureDirectory(parent, parts) {
            for (const part of parts) {
                let child = parent.children.get(part);
                if (!child) {
                    child = makeDirectory([...parent.location, part], parent);
                    parent.children.set(part, child);
                    directories.push(child);
                    searchEntries.push(child);
                }
                parent = child;
            }
            return parent;
        }

        const dataSource = window.akeDataSource?.getState?.();
        const newTagScope = window.akeDataSource?.getNewTagScope?.() || 'major';
        const groups = Array.from(assetFileGroups(index));
        const latestAssetVersion = dataSource?.comparison?.baseline && newTagScope !== 'none'
            ? await currentAssetVersion(groups) : null;
        if (state.disposed) return { tree, searchEntries };
        const newByVersion = new Map();
        function isNewVersion(value) {
            if (!latestAssetVersion) return false;
            if (!newByVersion.has(value)) {
                const version = parseAssetVersion(value);
                newByVersion.set(value, Boolean(version && (newTagScope === 'major'
                    ? window.akeDataSource.compareMajorVersions(version.value, latestAssetVersion.value) === 0
                    : compareAssetVersions(version, latestAssetVersion) === 0)));
            }
            return newByVersion.get(value);
        }
        let processed = 0;
        for (const { root, files } of groups) {
            const groupDirectory = ensureDirectory(tree, root ? safeSegmentPath(root) : []);
            for (const relative in files) {
                if (!Object.hasOwn(files, relative)) continue;
                if (++processed % INDEX_BATCH_SIZE === 0) {
                    await yieldToMain();
                    if (state.disposed) return { tree, searchEntries };
                }
                const record = files[relative];
                const parts = safeSegmentPath(relative);
                const name = parts.pop();
                const current = ensureDirectory(groupDirectory, parts);
                const path = current.path ? current.path + '/' + name : name;
                const existing = indexedPaths.get(path);
                if (existing) {
                    if (existing.md5 !== record.md5 || existing.size !== record.size || existing.version !== record.version) {
                        throw new Error('资产索引中同一路径的记录不一致：' + path);
                    }
                    continue;
                }
                indexedPaths.set(path, record);
                const size = record.size;
                const file = {
                    type: 'file', name, path, record, parent: current, image: isImage(name), isNew: isNewVersion(record.version),
                    searchKey: normalizeSearch(name + ' ' + path)
                };
                current.files.push(file);
                current.directBytes += size;
                if (file.image) current.directImages += 1;
                if (file.isNew) {
                    current.directNewFiles += 1;
                    current.directNewBytes += size;
                    if (file.image) current.directNewImages += 1;
                }
                searchEntries.push(file);
            }
        }
        // Each child contributes its totals once, after its own children are counted.
        for (const directory of directories.reverse()) {
            directory.totalFiles += directory.files.length;
            directory.totalImages += directory.directImages;
            directory.totalBytes += directory.directBytes;
            directory.totalNewFiles += directory.directNewFiles;
            directory.totalNewImages += directory.directNewImages;
            directory.totalNewBytes += directory.directNewBytes;
            const parent = directory.parent;
            if (!parent) continue;
            parent.totalFiles += directory.totalFiles;
            parent.totalImages += directory.totalImages;
            parent.totalBytes += directory.totalBytes;
            parent.totalNewFiles += directory.totalNewFiles;
            parent.totalNewImages += directory.totalNewImages;
            parent.totalNewBytes += directory.totalNewBytes;
        }
        return { tree, searchEntries };
    }

    function directoryAt(location) {
        let node = state.tree;
        for (const part of location) node = node?.children.get(part);
        return node;
    }

    function assetItemPriority(item) {
        if (item.type === 'directory') return item.totalNewFiles > 0 ? 0 : 1;
        return item.isNew ? 2 : 3;
    }

    function compareAssetItems(left, right) {
        const priorityDifference = assetItemPriority(left) - assetItemPriority(right);
        if (priorityDifference) return priorityDifference;
        if (left.type === 'file' && right.type === 'file' && left.image !== right.image) return left.image ? -1 : 1;
        return naturalCompare(left.name, right.name);
    }

    function directItems(node) {
        if (!node) return [];
        if (!node.sortedItems) {
            node.sortedItems = [...node.children.values(), ...node.files].sort(compareAssetItems);
        }
        let items = state.newOnly ? node.sortedItems.filter(item => item.type === 'file' ? item.isNew : item.totalNewFiles > 0) : node.sortedItems;
        if (state.selectedFileKey) {
            const selectedIndex = items.findIndex(item => item.type === 'file' && item.path === state.selectedFileKey);
            if (selectedIndex > 0) {
                items = items.slice();
                const selected = items.splice(selectedIndex, 1)[0];
                const selectedPriority = assetItemPriority(selected);
                const insertIndex = items.findIndex(item => assetItemPriority(item) >= selectedPriority);
                items.splice(insertIndex < 0 ? items.length : insertIndex, 0, selected);
            }
        }
        return items;
    }

    function directoryLabel(node) {
        const folders = node ? visibleDirectories(node).length : 0;
        const isVirtualRoot = node === state.tree && node != null;
        const files = isVirtualRoot
            ? (state.newOnly ? node.totalNewFiles : node.totalFiles)
            : (state.newOnly ? (node?.directNewFiles || 0) : (node?.files.length || 0));
        const images = isVirtualRoot
            ? (state.newOnly ? node.totalNewImages : node.totalImages)
            : (state.newOnly ? (node?.directNewImages || 0) : (node?.directImages || 0));
        const bytes = isVirtualRoot
            ? (state.newOnly ? node.totalNewBytes : node.totalBytes)
            : (state.newOnly ? (node?.directNewBytes || 0) : (node?.directBytes || 0));
        return `${t('counts.folders', { count: folders }, `${folders} 个文件夹`)} · ${t('counts.files', { count: files }, `${files} 个文件`)} · ${t('counts.images', { count: images }, `${images} 张图片`)} · ${formatBytes(bytes)}`;
    }

    function quickJumpLabel(jump) {
        return t(jump.label, null, jump.fallback);
    }

    function folderAlias(location) {
        const mapping = FOLDER_ALIASES.get(location.join('/'));
        return mapping ? quickJumpLabel(mapping) : '';
    }

    function appendFolderName(target, name, location) {
        target.appendChild(document.createTextNode(name));
        const alias = folderAlias(location);
        if (!alias) return;
        target.appendChild(document.createTextNode(' '));
        const label = document.createElement('small');
        label.textContent = alias;
        target.appendChild(label);
    }

    function renderQuickJumps(target) {
        state.quickJumps.forEach(jump => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'ake-ui-tree__item';
            if (locationKey(state.location) === locationKey(jump.location)) {
                button.classList.add('is-active');
                button.setAttribute('aria-current', 'page');
            }
            const title = document.createElement('span');
            title.className = 'ake-ui-tree__item-title';
            title.textContent = quickJumpLabel(jump);
            const path = document.createElement('span');
            path.className = 'ake-ui-tree__item-subtitle';
            path.textContent = locationKey(jump.location);
            button.append(title, path);
            button.addEventListener('click', () => navigate(jump.location));
            target.appendChild(button);
        });
    }

    function bindDirectoryToggle(button, key, toggle, findPanel) {
        button.dataset.assetToggleKey = key;
        button.addEventListener('click', () => {
            const list = button.closest('.ake-ui-tree');
            window.AKEUI.animateTreeToggle({
                button,
                toggle,
                render: renderDirectoryLists,
                findButton: () => list.querySelector(`[data-asset-toggle-key="${CSS.escape(key)}"]`),
                findPanel
            });
        });
    }

    function renderSidebarSection(target, key, labelText, count, renderContent) {
        const section = document.createElement('div');
        section.className = 'ake-ui-tree__group';
        if (!state.collapsedSidebarSections.has(key)) section.classList.add('is-open');

        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'ake-ui-tree__group-toggle';
        toggle.setAttribute('aria-expanded', String(section.classList.contains('is-open')));

        const label = document.createElement('span');
        label.className = 'ake-ui-tree__group-label';
        const labelTextNode = document.createElement('span');
        labelTextNode.textContent = labelText;
        label.appendChild(labelTextNode);
        const countNode = document.createElement('span');
        countNode.className = 'ake-ui-tree__group-count';
        countNode.textContent = t('directory.groupCount', { count }, `${count} 项`);
        toggle.append(label, countNode);

        const content = document.createElement('div');
        content.className = 'ake-ui-tree__children';
        bindDirectoryToggle(toggle, `section:${key}`, () => {
            if (state.collapsedSidebarSections.has(key)) state.collapsedSidebarSections.delete(key);
            else state.collapsedSidebarSections.add(key);
        });
        section.append(toggle, content);
        target.appendChild(section);
        renderContent(content);
    }

    function sortedDirectories(node) {
        if (!node.sortedChildren) node.sortedChildren = Array.from(node.children.values()).sort(compareAssetItems);
        return node.sortedChildren;
    }

    function visibleDirectories(node) {
        const directories = sortedDirectories(node);
        return state.newOnly ? directories.filter(directory => directory.totalNewFiles > 0) : directories;
    }

    function visibleFileCount(folder) {
        return state.newOnly ? folder.totalNewFiles : folder.totalFiles;
    }

    function folderSummary(folder) {
        const fileCount = visibleFileCount(folder);
        const folderLabel = t('folder', { count: fileCount }, `文件夹 · ${fileCount} 项`);
        if (!folder.totalNewFiles) return folderLabel;
        const newLabel = t('counts.newFiles', { count: folder.totalNewFiles }, `新增${folder.totalNewFiles}`);
        return `${folderLabel} · ${newLabel}`;
    }

    function updateSidebarMeta() {
        if (state.index) {
            const value = `${t('schema', null, 'schema')} ${state.index.schemaVersion} · ${t('revision', null, 'revision')} ${state.index.revision}`;
            elements.sidebarMeta.textContent = value;
        }
    }

    function updateNavigationControls() {
        const atRoot = state.location.length === 0;
        [elements.up, elements.mobileUp].forEach(button => { if (button) button.disabled = atRoot; });
        [elements.home, elements.mobileHome].forEach(button => {
            if (atRoot) button.setAttribute('aria-current', 'page');
            else button.removeAttribute('aria-current');
        });
    }

    function appendTreeDirectory(target, node, depth) {
        const branch = document.createElement('div');
        branch.className = 'asset-tree-branch';
        const row = document.createElement('div');
        row.className = 'asset-tree-row';
        row.style.setProperty('--asset-tree-depth', depth);

        const children = visibleDirectories(node);
        const hasChildren = children.length > 0;
        const expanded = hasChildren && state.expanded.has(node.key);
        if (hasChildren) {
            const toggle = document.createElement('button');
            toggle.type = 'button';
            toggle.className = 'asset-tree-toggle';
            toggle.setAttribute('aria-expanded', String(expanded));
            toggle.setAttribute('aria-label', node.name);
            bindDirectoryToggle(toggle, `directory:${node.key}`, () => {
                if (state.expanded.has(node.key)) state.expanded.delete(node.key);
                else state.expanded.add(node.key);
            }, control => control.closest('.asset-tree-branch')?.querySelector(':scope > .asset-tree-children'));
            row.appendChild(toggle);
        } else {
            const spacer = document.createElement('span');
            spacer.className = 'asset-tree-toggle-spacer';
            spacer.setAttribute('aria-hidden', 'true');
            row.appendChild(spacer);
        }

        const link = document.createElement('button');
        link.type = 'button';
        link.className = 'ake-ui-tree__item asset-tree-link';
        if (locationKey(state.location) === node.key) {
            link.classList.add('is-active');
            link.setAttribute('aria-current', 'page');
        }
        const title = document.createElement('span');
        title.className = 'ake-ui-tree__item-title';
        appendFolderName(title, node.name, node.location);
        const count = document.createElement('span');
        count.className = 'ake-ui-tree__item-subtitle';
        count.textContent = String(visibleFileCount(node));
        link.append(title, count);
        link.addEventListener('click', () => navigate(node.location));
        row.appendChild(link);
        branch.appendChild(row);

        if (expanded) {
            const childList = document.createElement('div');
            childList.className = 'asset-tree-children';
            children.forEach(child => appendTreeDirectory(childList, child, depth + 1));
            branch.appendChild(childList);
        }
        target.appendChild(branch);
    }

    function makeNewBadge(compact = false) {
        const badge = document.createElement('span');
        badge.className = 'ake-ui-badge';
        badge.dataset.tone = 'added';
        if (compact) badge.dataset.density = 'compact';
        badge.textContent = window.akeData?.t('versionDiff.added', null, '新增') || '新增';
        return badge;
    }

    function renderSearchResults(target) {
        const header = document.createElement('div');
        header.className = 'ake-ui-tree__section-header';
        const heading = document.createElement('span');
        heading.textContent = t('directory.searchResults', null, '搜索结果');
        const count = document.createElement('span');
        count.textContent = state.searchLimited ? `${SEARCH_RESULT_LIMIT}+` : String(state.searchResults.length);
        if (state.searchLimited) {
            const limitLabel = t('directory.resultLimit', { count: SEARCH_RESULT_LIMIT }, `仅显示前 ${SEARCH_RESULT_LIMIT} 项`);
            count.title = limitLabel;
            count.setAttribute('aria-label', limitLabel);
        }
        header.append(heading, count);
        target.appendChild(header);

        if (!state.searchResults.length) {
            const empty = document.createElement('div');
            empty.className = 'ake-ui-state';
            empty.dataset.density = 'compact';
            empty.textContent = t('empty.search', null, '搜索无结果');
            target.appendChild(empty);
            return;
        }

        state.searchResults.forEach(entry => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'ake-ui-tree__item asset-search-result';
            const kind = document.createElement('span');
            kind.className = 'asset-search-result__kind';
            kind.textContent = entry.type === 'directory' ? 'DIR' : (entry.name.split('.').pop() || 'FILE').slice(0, 5).toUpperCase();
            const copy = document.createElement('span');
            copy.className = 'asset-search-result__copy';
            const title = document.createElement('span');
            title.className = 'ake-ui-tree__item-title';
            title.textContent = entry.name;
            const path = document.createElement('span');
            path.className = 'ake-ui-tree__item-subtitle';
            path.textContent = entry.path;
            copy.append(title, path);
            if (entry.type === 'file' && entry.isNew) copy.appendChild(makeNewBadge(true));
            button.append(kind, copy);
            button.addEventListener('click', () => {
                if (entry.type === 'directory') navigate(entry.location);
                else navigate(entry.parent.location, { selectedFileKey: entry.path });
            });
            target.appendChild(button);
        });
    }

    function renderDirectoryList(target) {
        target.replaceChildren();
        if (state.query) {
            renderSearchResults(target);
            return;
        }
        const roots = state.tree ? visibleDirectories(state.tree) : [];
        if (state.quickJumps.length) renderSidebarSection(
            target,
            'quickJumps',
            t('quickJumps.title', null, '快速跳转'),
            state.quickJumps.length,
            renderQuickJumps
        );
        renderSidebarSection(
            target,
            'directory',
            t('directory.title', null, '资产目录'),
            roots.length,
            content => roots.forEach(node => appendTreeDirectory(content, node, 0))
        );
    }

    function renderDirectoryLists() {
        renderDirectoryList(elements.directory);
        if (root.classList.contains('is-mobile-open')) {
            renderDirectoryList(elements.mobileDirectory);
        } else {
            elements.mobileDirectory.replaceChildren();
        }
        updateSidebarMeta();
        updateNavigationControls();
    }

    function breadcrumb(node) {
        const wrapper = document.createElement('nav');
        wrapper.setAttribute('aria-label', t('path', null, '当前路径'));
        wrapper.className = 'asset-browser__breadcrumb';
        const paths = [{ label: t('root', null, '根目录'), value: [] }];
        node?.location.forEach((part, index) => paths.push({ label: part, value: node.location.slice(0, index + 1) }));
        paths.forEach((item, index) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'asset-browser__crumb';
            button.textContent = item.label;
            if (index === paths.length - 1) button.setAttribute('aria-current', 'page');
            button.addEventListener('click', () => navigate(item.value));
            wrapper.appendChild(button);
            if (index < paths.length - 1) wrapper.appendChild(document.createTextNode(' / '));
        });
        return wrapper;
    }

    function makeDownload(file) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'ake-ui-button ake-ui-button--secondary asset-file-action';
        button.textContent = t('download', null, '下载');
        button.addEventListener('click', async () => {
            button.disabled = true;
            button.textContent = t('downloading', null, '下载中');
            try {
                const response = await (file.name.toLowerCase().endsWith('.json') ? (window.akeFetch || fetch) : fetch)(fileUrl(file));
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const blob = await response.blob();
                const href = URL.createObjectURL(blob);
                const anchor = document.createElement('a');
                anchor.href = href;
                anchor.download = file.name;
                document.body.appendChild(anchor);
                anchor.click();
                anchor.remove();
                URL.revokeObjectURL(href);
            } catch (error) {
                window.showToast?.(`${t('downloadFailed', null, '下载失败')}：${error.message}`, 'error');
            } finally {
                button.disabled = false;
                button.textContent = t('download', null, '下载');
            }
        });
        return button;
    }

    function originalLink(file) {
        const link = document.createElement('a');
        link.className = 'ake-ui-button ake-ui-button--secondary asset-file-action';
        link.href = fileUrl(file);
        link.target = '_blank';
        link.rel = 'noopener';
        link.textContent = t('openOriginal', null, '打开原文件');
        return link;
    }

    function fileType(file) {
        const dot = file.name.lastIndexOf('.');
        return (dot > 0 && file.name.slice(dot + 1).toUpperCase()) || 'FILE';
    }

    function fileMetadata(file) {
        const values = [formatBytes(file.record.size)];
        if (file.record.version) values.push(t('fileVersion', { version: file.record.version }, '版本 ' + file.record.version));
        return values.join(' · ');
    }

    async function readTextPreview(file, signal) {
        const headers = file.record.size > TEXT_PREVIEW_LIMIT
            ? { Range: `bytes=0-${TEXT_PREVIEW_LIMIT - 1}` } : undefined;
        const response = await fetch(fileUrl(file), { signal, headers });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        if (!response.body) return { text: '', truncated: false };
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let text = '';
        let remaining = TEXT_PREVIEW_LIMIT;
        try {
            while (true) {
                const { value, done } = await reader.read();
                if (done) {
                    const truncated = response.status === 206 && remaining === 0;
                    return { text: truncated ? text : text + decoder.decode(), truncated };
                }
                if (value.byteLength > remaining) {
                    text += decoder.decode(value.subarray(0, remaining), { stream: true });
                    await reader.cancel();
                    return { text, truncated: true };
                }
                text += decoder.decode(value, { stream: true });
                remaining -= value.byteLength;
            }
        } finally {
            reader.releaseLock();
        }
    }

    function clearPreview() {
        state.previewRequest?.abort();
        state.previewRequest = null;
        elements.previewContent.replaceChildren();
        elements.previewActions.replaceChildren();
    }

    async function openPreview(file) {
        clearPreview();
        const request = new AbortController();
        state.previewRequest = request;
        const { preview, previewTitle, previewPath, previewMeta, previewContent, previewActions } = elements;
        const type = fileType(file);
        previewTitle.textContent = file.name;
        previewPath.textContent = file.path;
        previewMeta.textContent = [type, fileMetadata(file), 'MD5 ' + file.record.md5].join(' · ');
        previewActions.append(makeDownload(file), originalLink(file));
        if (!preview.open) preview.showModal();

        const ui = window.AKEUI;
        if (file.image) {
            const loading = ui.setState(previewContent, { state: 'loading', message: t('preview.loading', null, '正在读取预览') });
            const image = document.createElement('img');
            image.className = 'asset-preview__image';
            image.alt = file.name;
            image.decoding = 'async';
            image.hidden = true;
            image.dataset.akeImageFallback = 'defer';
            image.addEventListener('load', () => {
                loading.remove();
                image.hidden = false;
            }, { once: true, signal: request.signal });
            image.addEventListener('error', () => {
                ui.setState(previewContent, { state: 'error', message: t('imageFailed', null, '图片加载失败') });
            }, { once: true, signal: request.signal });
            previewContent.append(image);
            image.src = fileUrl(file);
            return;
        }
        if (type !== 'JSON') {
            ui.setState(previewContent, { message: t('preview.unavailable', null, '此文件类型暂无预览') });
            return;
        }

        ui.setState(previewContent, { state: 'loading', message: t('preview.loading', null, '正在读取预览') });
        try {
            const { text, truncated } = await readTextPreview(file, request.signal);
            if (request.signal.aborted) return;
            if (!text) {
                ui.setState(previewContent, { message: t('preview.empty', null, '文件内容为空') });
                return;
            }
            const code = document.createElement('pre');
            code.className = 'asset-preview__text';
            code.tabIndex = 0;
            code.textContent = text;
            previewContent.replaceChildren(code);
            if (truncated) {
                const note = document.createElement('p');
                note.className = 'asset-preview__note';
                note.textContent = t('preview.truncated', { size: formatBytes(TEXT_PREVIEW_LIMIT) }, `仅预览前 ${formatBytes(TEXT_PREVIEW_LIMIT)}，完整内容请打开原文件`);
                previewContent.prepend(note);
            }
        } catch (error) {
            if (!request.signal.aborted) {
                ui.setState(previewContent, { state: 'error', message: t('preview.failed', { message: error.message }, `预览失败：${error.message}`) });
            }
        }
    }

    function makeFileCard(file) {
        const card = document.createElement('article');
        card.className = 'ake-ui-card asset-file-card';
        card.dataset.cardKind = 'asset';
        card.dataset.assetKey = file.path;
        const selected = file.path === state.selectedFileKey;
        card.classList.toggle('is-selected', selected);
        const extension = fileType(file);
        let preview = null;
        if (file.image) {
            card.classList.add('has-preview');
            preview = document.createElement('div');
            preview.className = 'asset-file-card__preview';
            preview.setAttribute('aria-hidden', 'true');
            const placeholder = document.createElement('span');
            placeholder.textContent = extension;
            preview.appendChild(placeholder);
            if (file.record.size <= THUMBNAIL_LIMIT) {
                const image = document.createElement('img');
                image.dataset.thumbnailSrc = fileUrl(file);
                image.alt = '';
                image.hidden = true;
                image.decoding = 'async';
                image.dataset.akeImageFallback = 'defer';
                image.addEventListener('load', () => {
                    image.hidden = false;
                    placeholder.hidden = true;
                }, { once: true });
                image.addEventListener('error', () => image.remove(), { once: true });
                preview.appendChild(image);
            }
        }
        const body = document.createElement('div');
        body.className = 'asset-file-card__body';
        const headingRow = document.createElement('div');
        headingRow.className = 'asset-file-card__heading';
        const heading = document.createElement('h3');
        heading.className = 'ake-ui-card__title';
        heading.textContent = file.name;
        heading.title = file.path;
        const kind = document.createElement('span');
        kind.className = 'ake-ui-badge asset-file-card__kind';
        kind.textContent = extension;
        headingRow.append(heading, kind);
        if (file.isNew) headingRow.appendChild(makeNewBadge(true));
        const meta = document.createElement('p');
        meta.className = 'ake-ui-card__meta';
        meta.textContent = fileMetadata(file);
        const actions = document.createElement('div');
        actions.className = 'ake-ui-card__actions';
        const inspect = document.createElement('button');
        inspect.type = 'button';
        inspect.className = 'ake-ui-button ake-ui-button--secondary asset-file-action';
        inspect.textContent = t('preview.action', null, '查看文件');
        inspect.setAttribute('aria-haspopup', 'dialog');
        inspect.addEventListener('click', () => void openPreview(file));
        actions.append(inspect, makeDownload(file), originalLink(file));
        body.append(headingRow, meta);
        if (selected) {
            body.append(window.AKEUI.element('span', 'ake-ui-badge asset-file-card__selection', t('selected', null, '已从搜索结果定位')));
        }
        body.append(actions);
        if (preview) card.append(preview, body);
        else card.appendChild(body);
        return card;
    }

    function makeFolderCard(folder) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'ake-ui-card is-interactive asset-folder-card';
        button.dataset.cardKind = 'asset-folder';
        const icon = document.createElement('span');
        icon.className = 'asset-folder-card__icon';
        icon.setAttribute('aria-hidden', 'true');
        const copy = document.createElement('span');
        copy.className = 'asset-folder-card__copy';
        const name = document.createElement('strong');
        appendFolderName(name, folder.name, folder.location);
        const summary = document.createElement('small');
        summary.textContent = folderSummary(folder);
        copy.append(name, summary);
        button.append(icon, copy);
        if (folder.totalNewFiles > 0) {
            const badge = makeNewBadge(true);
            badge.classList.add('ake-ui-badge--corner');
            button.appendChild(badge);
        }
        button.addEventListener('click', () => navigate(folder.location));
        return button;
    }

    function stopThumbnails() {
        state.thumbnailObserver?.disconnect();
        state.thumbnailObserver = null;
    }

    function observeThumbnails(grid) {
        stopThumbnails();
        const images = grid.querySelectorAll('img[data-thumbnail-src]');
        if (!images.length) return;
        const load = image => {
            image.src = image.dataset.thumbnailSrc;
            delete image.dataset.thumbnailSrc;
        };
        if (!('IntersectionObserver' in window)) {
            images.forEach(load);
            return;
        }
        const observer = new IntersectionObserver(entries => {
            if (observer !== state.thumbnailObserver) return;
            for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                observer.unobserve(entry.target);
                const image = entry.target.querySelector('img[data-thumbnail-src]');
                if (image) load(image);
            }
        }, { root: elements.content, rootMargin: '160px 0px' });
        state.thumbnailObserver = observer;
        images.forEach(image => observer.observe(image.parentElement));
    }

    function renderPages(target, items) {
        const grid = document.createElement('div');
        grid.className = 'ake-ui-card-grid asset-browser__grid';
        grid.dataset.cardKind = 'asset-browser';
        if (items.length === 1 && items[0].type === 'directory') grid.dataset.layout = 'single-folder';

        const selectedIndex = state.selectedFileKey
            ? items.findIndex(item => item.type === 'file' && item.path === state.selectedFileKey) : -1;
        const pageCount = Math.ceil(items.length / PAGE_SIZE);
        let page = selectedIndex >= 0 ? Math.floor(selectedIndex / PAGE_SIZE) : 0;
        const ui = window.AKEUI;
        const toolbar = ui.element('nav', 'ake-ui-toolbar asset-browser__pages');
        toolbar.setAttribute('aria-label', t('pagination.title', null, '文件列表分页'));
        const count = ui.element('span', 'asset-browser__range');
        count.setAttribute('role', 'status');
        const previous = ui.element('button', 'ake-ui-button ake-ui-button--secondary', t('pagination.previous', null, '上一页'));
        const next = ui.element('button', 'ake-ui-button ake-ui-button--secondary', t('pagination.next', null, '下一页'));
        previous.type = next.type = 'button';
        const jump = ui.element('input', 'ake-ui-control');
        jump.type = 'number';
        jump.min = '1';
        jump.max = String(pageCount);
        jump.step = '1';
        jump.setAttribute('aria-label', t('pagination.page', null, '页码'));
        const controls = ui.element('div', 'asset-browser__page-controls');
        controls.append(previous, jump, ui.element('span', null, `/ ${pageCount}`), next);
        toolbar.append(count, controls);

        function showPage(index) {
            page = Math.min(Math.max(index, 0), pageCount - 1);
            const start = page * PAGE_SIZE;
            const end = Math.min(start + PAGE_SIZE, items.length);
            const fragment = document.createDocumentFragment();
            for (const item of items.slice(start, end)) {
                fragment.appendChild(item.type === 'directory' ? makeFolderCard(item) : makeFileCard(item));
            }
            grid.replaceChildren(fragment);
            previous.disabled = page === 0;
            next.disabled = page === pageCount - 1;
            jump.value = String(page + 1);
            count.textContent = t('pagination.range', { start: start + 1, end, total: items.length }, `${start + 1}–${end} / ${items.length} 项`);
            elements.content.scrollTop = 0;
            observeThumbnails(grid);
        }

        previous.addEventListener('click', () => showPage(page - 1));
        next.addEventListener('click', () => showPage(page + 1));
        function jumpToPage() {
            const value = jump.valueAsNumber;
            if (Number.isFinite(value) && Math.trunc(value) !== page + 1) showPage(Math.trunc(value) - 1);
            else jump.value = String(page + 1);
        }
        jump.addEventListener('change', jumpToPage);
        jump.addEventListener('keydown', event => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            jumpToPage();
        });
        if (pageCount > 1) target.append(toolbar);
        target.append(grid);
        showPage(page);
    }

    function renderContent() {
        stopThumbnails();
        const node = directoryAt(state.location);
        elements.content.replaceChildren();
        elements.content.scrollTop = 0;
        if (!node) {
            const section = document.createElement('section');
            section.className = 'ake-ui-state';
            section.innerHTML = `<div><h2>${escapeHtml(t('title', null, '资产'))}</h2><p>${escapeHtml(t('overview', null, '选择目录以浏览资产'))}</p></div>`;
            elements.content.appendChild(section);
            return;
        }

        const header = document.createElement('header');
        header.className = 'asset-browser__header';
        header.appendChild(breadcrumb(node));
        const heading = document.createElement('div');
        heading.className = 'asset-browser__heading';
        const title = document.createElement('h2');
        title.textContent = node.name;
        title.title = node.path || node.name;
        const meta = document.createElement('p');
        meta.textContent = directoryLabel(node);
        heading.append(title, meta);
        header.appendChild(heading);
        elements.content.appendChild(header);

        if (!state.location.length && state.quickJumps.length) {
            const quickSection = document.createElement('section');
            quickSection.className = 'ake-ui-section';
            const quickHeader = document.createElement('header');
            quickHeader.className = 'ake-ui-section__header';
            const quickTitle = document.createElement('h3');
            quickTitle.className = 'ake-ui-section__title';
            quickTitle.textContent = t('quickJumps.title', null, '快速跳转');
            quickHeader.appendChild(quickTitle);
            const quickGrid = document.createElement('div');
            quickGrid.className = 'ake-ui-card-grid';
            quickGrid.dataset.cardKind = 'asset-quick-jumps';
            state.quickJumps.forEach(jump => {
                const card = document.createElement('button');
                card.type = 'button';
                card.className = 'ake-ui-card is-interactive asset-folder-card';
                card.dataset.cardKind = 'asset-quick-jump';
                card.innerHTML = `<span class="asset-folder-card__icon" aria-hidden="true"></span><span class="asset-folder-card__copy"><strong>${escapeHtml(quickJumpLabel(jump))}</strong><small>${escapeHtml(locationKey(jump.location))}</small></span>`;
                card.addEventListener('click', () => navigate(jump.location));
                quickGrid.appendChild(card);
            });
            quickSection.append(quickHeader, quickGrid);
            elements.content.appendChild(quickSection);
        }

        let contentTarget = elements.content;
        if (!state.location.length) {
            const directorySection = document.createElement('section');
            directorySection.className = 'ake-ui-section';
            const directoryHeader = document.createElement('header');
            directoryHeader.className = 'ake-ui-section__header';
            const directoryTitle = document.createElement('h3');
            directoryTitle.className = 'ake-ui-section__title';
            directoryTitle.textContent = t('directory.title', null, '资产目录');
            directoryHeader.appendChild(directoryTitle);
            directorySection.appendChild(directoryHeader);
            elements.content.appendChild(directorySection);
            contentTarget = directorySection;
        }

        const items = directItems(node);
        if (!items.length) {
            const empty = document.createElement('div');
            empty.className = 'ake-ui-state';
            empty.textContent = state.newOnly
                ? t('empty.newOnly', null, '当前目录没有本版本新增内容')
                : t('empty.directory', null, '空目录');
            contentTarget.appendChild(empty);
            return;
        }

        renderPages(contentTarget, items);
    }

    function stopSearch() {
        window.clearTimeout(state.searchTimer);
        state.searchTimer = 0;
        state.searchGeneration += 1;
    }

    function clearSearchState() {
        stopSearch();
        state.query = '';
        state.searchResults = [];
        state.searchLimited = false;
        elements.search.value = '';
        elements.mobileSearch.value = '';
    }

    function updateNewOnlyControls() {
        [elements.newOnly, elements.mobileNewOnly].forEach(button => {
            if (!button) return;
            button.hidden = window.akeDataSource?.getNewTagScope?.() === 'none';
            button.classList.toggle('is-active', state.newOnly);
            button.setAttribute('aria-pressed', String(state.newOnly));
        });
    }

    function setNewOnly(value) {
        state.newOnly = Boolean(value);
        stopSearch();
        updateNewOnlyControls();
        if (state.query) performSearch();
        else {
            renderDirectoryLists();
            renderContent();
        }
    }

    function expandAncestors(location) {
        for (let index = 1; index < location.length; index += 1) {
            state.expanded.add(locationKey(location.slice(0, index)));
        }
    }

    function navigate(path, options = {}) {
        if (elements.preview.open) elements.preview.close();
        clearSearchState();
        state.location = path.slice();
        state.selectedFileKey = options.selectedFileKey || '';
        expandAncestors(state.location);
        renderDirectoryLists();
        renderContent();
        closeMobile();
    }

    async function performSearch() {
        state.searchTimer = 0;
        const generation = ++state.searchGeneration;
        const tokens = normalizeSearch(state.query).split(/\s+/).filter(Boolean);
        const matches = [];
        let limited = false;
        let processed = 0;
        if (tokens.length) {
            for (const entry of state.searchEntries) {
                if (++processed % INDEX_BATCH_SIZE === 0) {
                    await yieldToMain();
                    if (generation !== state.searchGeneration || state.disposed) return;
                }
                if (state.newOnly && (entry.type === 'file' ? !entry.isNew : entry.totalNewFiles === 0)) continue;
                if (!tokens.every(token => window.AKEModuleSearch.matches(entry.searchKey, token))) continue;
                if (matches.length >= SEARCH_RESULT_LIMIT) {
                    limited = true;
                    break;
                }
                matches.push(entry);
            }
        }
        state.searchResults = matches;
        state.searchLimited = limited;
        renderDirectoryLists();
    }

    function onSearch(event) {
        state.query = event.target.value.trim();
        if (event.target !== elements.search) elements.search.value = event.target.value;
        if (event.target !== elements.mobileSearch) elements.mobileSearch.value = event.target.value;
        stopSearch();
        state.searchTimer = window.setTimeout(performSearch, SEARCH_DELAY);
    }

    function navigateUp() {
        if (!state.location.length) return;
        navigate(state.location.slice(0, -1));
    }

    function openMobile() {
        root.classList.add('is-mobile-open');
        elements.mobileOverlay.classList.add('is-open');
        elements.mobileOverlay.setAttribute('aria-hidden', 'false');
        elements.mobileButton.setAttribute('aria-expanded', 'true');
        renderDirectoryList(elements.mobileDirectory);
        window.setTimeout(() => elements.mobileSearch.focus(), 0);
    }

    function closeMobile() {
        root.classList.remove('is-mobile-open');
        elements.mobileOverlay.classList.remove('is-open');
        elements.mobileOverlay.setAttribute('aria-hidden', 'true');
        elements.mobileButton.setAttribute('aria-expanded', 'false');
        elements.mobileDirectory.replaceChildren();
    }

    async function initialize() {
        try {
            const index = await window.akeAssetIndex.load({ baseUrl: ASSET_DATA_ORIGIN });
            if (state.disposed) return;
            const built = await makeTree(index);
            if (state.disposed) return;
            state.index = index;
            state.tree = built.tree;
            state.expanded = new Set(state.tree.children.keys());
            state.quickJumps = QUICK_JUMPS.filter(jump => directoryAt(jump.location));
            state.searchEntries = built.searchEntries;
            updateNewOnlyControls();
            if (state.query) {
                stopSearch();
                void performSearch();
            } else renderDirectoryLists();
            renderContent();
        } catch (error) {
            if (state.disposed) return;
            elements.content.innerHTML = `<div class="ake-ui-state" data-state="error"><div><h2>${escapeHtml(t('errors.load', null, '索引加载失败'))}</h2><p>${escapeHtml(error.message || t('errors.unavailable', null, '统一索引服务不可用'))}</p></div></div>`;
        }
    }

    const listenerOptions = { signal: events.signal };
    elements.home.addEventListener('click', () => navigate([]), listenerOptions);
    elements.mobileHome.addEventListener('click', () => navigate([]), listenerOptions);
    elements.up.addEventListener('click', navigateUp, listenerOptions);
    elements.mobileUp.addEventListener('click', navigateUp, listenerOptions);
    elements.search.addEventListener('input', onSearch, listenerOptions);
    elements.mobileSearch.addEventListener('input', onSearch, listenerOptions);
    elements.newOnly.addEventListener('click', () => setNewOnly(!state.newOnly), listenerOptions);
    elements.mobileNewOnly.addEventListener('click', () => setNewOnly(!state.newOnly), listenerOptions);
    elements.mobileButton.addEventListener('click', openMobile, listenerOptions);
    elements.mobileClose.addEventListener('click', closeMobile, listenerOptions);
    elements.mobileOverlay.addEventListener('click', event => {
        if (event.target === elements.mobileOverlay) closeMobile();
    }, listenerOptions);
    elements.preview.addEventListener('close', () => {
        if (!elements.preview.open) clearPreview();
    }, listenerOptions);
    window.addEventListener('ake:module-deactivate', event => {
        if (event.detail?.moduleId === MODULE_ID && elements.preview.open) elements.preview.close();
    }, listenerOptions);
    root.dataset.moduleId = MODULE_ID;

    const controller = {
        destroy() {
            state.disposed = true;
            stopSearch();
            stopThumbnails();
            clearPreview();
            if (elements.preview.open) elements.preview.close();
            events.abort();
        }
    };
    window.__akeAssetController = controller;
    initialize();
}
