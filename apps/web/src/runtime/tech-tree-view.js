import { selectLabel } from './section-changes.js';
import { catalogImagePath } from './ake-catalog.js';

export default function initialize() {
    'use strict';
    const NS = 'http://www.w3.org/2000/svg';
    const W = 112, H = 108, DX = 172, DY = 170, LEFT = 170, TOP = 76;
    const START_ZOOM = .9;
    const NODE_ICON_SIZE = 56, NODE_IMAGE_SIZE = 48, NODE_LABEL_GAP = 6, LABEL_LINE_HEIGHT = 16;
    const t = (key, params) => window.akeI18n.t(`modules.tech_tree.${key}`, params);
    const finite = value => typeof value === 'number' && Number.isFinite(value);
    const pos = (row, axis) => finite(row.uiPos?.[axis]) ? row.uiPos[axis] : null;
    const ids = value => Array.isArray(value) ? [...new Set(value.map(String))] : [];
    const svgElement = (tag, attrs = {}, text) => {
        const element = document.createElementNS(NS, tag);
        for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, String(value));
        if (text !== undefined) element.textContent = text;
        return element;
    };

    // Coordinates suggest ordering only. Category/layer bands grow from actual records;
    // duplicate cells receive extra columns instead of overlapping or excluding records.
    function layout(rows, c, planId) {
        let hasIssues = false;
        const report = c.issue;
        c = { ...c, issue(...args) { hasIssues = true; report(...args); } };
        const T = c.tables;
        const all = new Map(rows.filter(row => row.kind === 'node').map(row => [row.key, row]));
        const nodes = new Map(rows.filter(row => row.kind === 'node' && String(row.raw.groupId || '') === planId)
            .map(row => [row.key, { ...row }]));
        const queue = [...nodes.values()];
        const edges = [];
        for (let i = 0; i < queue.length; i++) {
            const target = queue[i];
            if (target.raw.preNode != null && !Array.isArray(target.raw.preNode)) c.issue('invalid-prerequisites', 'FacSTTNodeTable', target.key);
            for (const key of ids(target.raw.preNode)) {
                if (!nodes.has(key)) {
                    const row = all.get(key);
                    const source = row ? { ...row, external: true } : {
                        key, id: null, name: c.hidden() ? key : t('missingNode'), raw: {}, missing: true, external: true
                    };
                    nodes.set(key, source);
                    if (row) queue.push(source);
                    else c.issue('missing-reference', 'FacSTTNodeTable', key, target.key);
                }
                edges.push({ from: key, to: target.key });
            }
        }
        const categories = new Map(), layers = new Map();
        const band = (map, key, raw, label, missing = false) => {
            if (!map.has(key)) map.set(key, { key, raw: raw || {}, name: label, missing, nodes: [] });
            return map.get(key);
        };
        const group = T.FacSTTGroupTable[planId] || {};
        // Explicit lists are not inclusion filters. Report stale references separately.
        for (const [field, source] of [['techIds', 'FacSTTNodeTable'], ['categoryIds', 'FacSTTCategoryTable'], ['layerIds', 'FacSTTLayerTable']]) {
            for (const key of ids(group[field])) {
                if (!T[source][key]) c.issue('missing-reference', source, key, planId);
                else if (String(T[source][key].groupId || '') !== planId) c.issue('conflicting-group', source, key, planId);
            }
        }
        for (const [key, row] of c.entries(T.FacSTTCategoryTable)) {
            if (String(row.groupId || '') === planId) band(categories, key, row, c.name(row.name, key));
        }
        for (const [key, row] of c.entries(T.FacSTTLayerTable)) {
            if (String(row.groupId || '') === planId) {
                band(layers, key, row, c.name(row.name, key));
                if (row.preLayer && !T.FacSTTLayerTable[row.preLayer]) c.issue('missing-reference', 'FacSTTLayerTable', row.preLayer, key);
            }
        }
        for (const node of nodes.values()) {
            const r = node.raw;
            // Related-plan ancestors occupy a separate band and retain their true links.
            const categoryKey = node.external ? '\0external' : String(r.category || '');
            const layerKey = node.external ? '\0external' : String(r.layer || '');
            const category = T.FacSTTCategoryTable[categoryKey];
            const layer = T.FacSTTLayerTable[layerKey];
            if (!node.external) {
                if (!category) c.issue('missing-reference', 'FacSTTCategoryTable', categoryKey, node.key);
                if (!layer) c.issue('missing-reference', 'FacSTTLayerTable', layerKey, node.key);
                if (category && String(category.groupId || '') !== planId) c.issue('conflicting-group', 'FacSTTCategoryTable', categoryKey, node.key);
                if (layer && String(layer.groupId || '') !== planId) c.issue('conflicting-group', 'FacSTTLayerTable', layerKey, node.key);
                if (pos(r, 0) === null || pos(r, 1) === null) c.issue('missing-position', 'FacSTTNodeTable', node.key);
            }
            node.categoryKey = categoryKey; node.layerKey = layerKey;
            band(categories, categoryKey, category, node.external ? t('relatedPlans') : c.name(category?.name, categoryKey), !category).nodes.push(node);
            band(layers, layerKey, layer, node.external ? t('relatedPlans') : c.name(layer?.name, layerKey), !layer).nodes.push(node);
        }
        const ordered = (map, start) => [...map.values()].sort((a, b) =>
            Number(a.missing) - Number(b.missing) || (a.raw.order ?? Infinity) - (b.raw.order ?? Infinity) ||
            (a.raw[start] ?? Infinity) - (b.raw[start] ?? Infinity) || a.key.localeCompare(b.key));
        const categoryBands = ordered(categories, 'startPosX'), layerBands = ordered(layers, 'startPosY');
        let y = TOP;
        for (const layer of layerBands) {
            const ys = [...new Set(layer.nodes.map(node => pos(node.raw, 1)).filter(value => value !== null))].sort((a, b) => a - b);
            let fallback = ys.length;
            layer.y = y;
            for (const node of layer.nodes) {
                const value = pos(node.raw, 1);
                node.rowIndex = value === null ? fallback++ : ys.indexOf(value);
                node.y = y + node.rowIndex * DY + 30;
            }
            layer.height = Math.max(1, fallback) * DY + 32;
            y += layer.height;
        }
        let x = LEFT;
        for (const category of categoryBands) {
            const xs = [...new Set(category.nodes.map(node => pos(node.raw, 0)).filter(value => value !== null))].sort((a, b) => a - b);
            const occupied = new Set();
            let columns = Math.max(1, xs.length);
            category.x = x;
            for (const node of category.nodes.sort((a, b) => (a.raw.sortId ?? Infinity) - (b.raw.sortId ?? Infinity) || a.key.localeCompare(b.key))) {
                const value = pos(node.raw, 0);
                let column = value === null ? 0 : xs.indexOf(value);
                const cell = col => JSON.stringify([node.layerKey, node.rowIndex, col]);
                if (occupied.has(cell(column))) c.issue('overlapping-position', 'FacSTTNodeTable', node.key);
                while (occupied.has(cell(column))) column++;
                occupied.add(cell(column)); columns = Math.max(columns, column + 1);
                node.x = x + column * DX + 22;
            }
            category.width = columns * DX + 22;
            x += category.width;
        }
        // Kahn traversal diagnoses cycles without recursive traversal or hiding cyclic nodes.
        const incoming = new Map([...nodes.keys()].map(key => [key, 0])), next = new Map();
        for (const edge of edges) {
            incoming.set(edge.to, incoming.get(edge.to) + 1);
            if (!next.has(edge.from)) next.set(edge.from, []);
            next.get(edge.from).push(edge.to);
        }
        const ready = [...incoming.keys()].filter(key => incoming.get(key) === 0);
        for (let i = 0; i < ready.length; i++) for (const key of next.get(ready[i]) || []) {
            incoming.set(key, incoming.get(key) - 1);
            if (incoming.get(key) === 0) ready.push(key);
        }
        if (ready.length !== nodes.size) c.issue('cycle-or-cycle-dependent', 'FacSTTNodeTable', planId,
            [...incoming].filter(([, count]) => count > 0).map(([key]) => key));
        return { nodes, edges, categories: categoryBands, layers: layerBands, hasIssues, width: Math.max(x + 20, 500), height: Math.max(y + 20, 360) };
    }

    // Every candidate contains at most three points: a straight line or one elbow.
    // Vary attachment ports rather than adding detours around intervening cards.
    function routeEdge(a, b, nodes, otherRoutes = []) {
        const candidates = [];
        const add = points => {
            const compact = points.filter((point, index) => !index || point[0] !== points[index - 1][0] || point[1] !== points[index - 1][1]);
            if (compact.length === 3 && ((compact[0][0] === compact[1][0] && compact[1][0] === compact[2][0]) ||
                (compact[0][1] === compact[1][1] && compact[1][1] === compact[2][1]))) compact.splice(1, 1);
            if (compact.length > 1) candidates.push(compact);
        };
        if (a === b) {
            // A malformed self-reference is retained, with a single exterior elbow.
            add([[a.x + W, a.y + H / 2], [a.x + W + 24, a.y - 24], [a.x + W / 2, a.y]]);
        } else {
            const sx = Math.sign(b.x - a.x), sy = Math.sign(b.y - a.y);
            for (const port of [.5, .25, .75]) {
                if (a.x === b.x) add([[a.x + W * port, a.y + (sy > 0 ? H : 0)], [b.x + W * port, b.y + (sy > 0 ? 0 : H)]]);
                if (a.y === b.y) add([[a.x + (sx > 0 ? W : 0), a.y + H * port], [b.x + (sx > 0 ? 0 : W), b.y + H * port]]);
            }
            if (sx && sy) {
                for (const fromPort of [.5, .25, .75]) for (const toPort of [.5, .25, .75]) {
                    // Vertical then horizontal, entering the target's facing side.
                    add([[a.x + W * fromPort, a.y + (sy > 0 ? H : 0)],
                        [a.x + W * fromPort, b.y + H * toPort],
                        [b.x + (sx > 0 ? 0 : W), b.y + H * toPort]]);
                    // Horizontal then vertical, entering its top/bottom instead.
                    add([[a.x + (sx > 0 ? W : 0), a.y + H * fromPort],
                        [b.x + W * toPort, a.y + H * fromPort],
                        [b.x + W * toPort, b.y + (sy > 0 ? 0 : H)]]);
                }
            }
        }
        // Segment/rectangle clipping also covers the self-reference's diagonal legs.
        const intersects = (start, end, node) => {
            let low = 0, high = 1;
            for (const [axis, min, max] of [[0, node.x - 6, node.x + W + 6], [1, node.y - 6, node.y + H + 6]]) {
                const delta = end[axis] - start[axis];
                if (!delta) { if (start[axis] < min || start[axis] > max) return false; }
                else {
                    const first = (min - start[axis]) / delta, last = (max - start[axis]) / delta;
                    low = Math.max(low, Math.min(first, last)); high = Math.min(high, Math.max(first, last));
                    if (low > high) return false;
                }
            }
            return true;
        };
        const obstacles = [...nodes.values()].filter(node => node !== a && node !== b);
        const crosses = (a, b, c, d) => {
            const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
            const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b);
            if (!abC && !abD) {
                const axis = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? 0 : 1;
                return Math.min(Math.max(a[axis], b[axis]), Math.max(c[axis], d[axis]))
                    > Math.max(Math.min(a[axis], b[axis]), Math.min(c[axis], d[axis]));
            }
            return abC * abD <= 0 && cdA * cdB <= 0;
        };
        const scored = candidates.map(points => ({
            points,
            blocked: obstacles.filter(node => points.slice(1).some((end, index) => intersects(points[index], end, node))).map(node => node.key),
            crossings: otherRoutes.reduce((count, route) => count + points.slice(1).reduce((sum, end, index) => sum +
                route.points.slice(1).filter((otherEnd, otherIndex) => crosses(points[index], end, route.points[otherIndex], otherEnd)).length, 0), 0),
            length: points.slice(1).reduce((total, end, index) => total + Math.hypot(end[0] - points[index][0], end[1] - points[index][1]), 0)
        }));
        scored.sort((a, b) => a.blocked.length - b.blocked.length || a.crossings - b.crossings || a.points.length - b.points.length || a.length - b.length);
        const route = scored[0];
        return { ...route, d: route.points.map(([x, y], index) => `${index ? 'L' : 'M'} ${x} ${y}`).join(' ') };
    }

    function create({ root, select, reload }) {
        const abort = new AbortController();
        const on = (element, event, fn, options = {}) => element.addEventListener(event, fn, { ...options, signal: abort.signal });
        const viewport = root.querySelector('[data-tech-viewport]'), svg = root.querySelector('[data-tech-svg]');
        const drawer = root.querySelector('[data-tech-drawer]'), planSelect = root.querySelector('[data-tech-plan]');
        const detail = drawer.querySelector('[data-catalog-detail]');
        const search = root.querySelector('[data-tech-search]'), statusLine = root.querySelector('[data-tech-status]');
        const searchForm = root.querySelector('[data-tech-search-form]');
        const locateButton = root.querySelector('[data-tech-locate]');
        const planButton = root.querySelector('[data-tech-action="plan"]');
        const zoomOutput = root.querySelector('[data-tech-zoom]');
        const viewButtons = root.querySelectorAll('.ake-ui-tech-tree__controls button');
        root.querySelector('[data-tech-action="out"]')?.replaceChildren(window.AKEUI.icon('minus'));
        root.querySelector('[data-tech-action="in"]')?.replaceChildren(window.AKEUI.icon('plus'));
        let rows = [], ctx, activeId = null, planId = null, graph, state = 'loading', disposed = false;
        let camera = { x: 0, y: 0, zoom: 1 }, pendingCamera = 'start', frame = 0, iconGeneration = 0;
        let drawnSize = null;
        let pendingNode = null, pendingLayer = null, restoringFocus = false;
        let iconFailed = false, iconMissing = false, lastFocus = null;
        const iconUrls = new Set();
        const cameras = new Map(), nodeElements = new Map(), edgeElements = [];
        let matches = [], matchIndex = -1, searchQuery = '', composing = false;
        const pointers = new Map();
        let gesture = null, dragged = false, suppressClickUntil = 0;

        function drawCamera() {
            const width = viewport.clientWidth, height = viewport.clientHeight;
            if (!width || !height || !graph) return;
            svg.setAttribute('viewBox', `${camera.x} ${camera.y} ${width / camera.zoom} ${height / camera.zoom}`);
            const zoomLabel = `${Math.round(camera.zoom * 100)}%`;
            if (zoomOutput.textContent !== zoomLabel) zoomOutput.textContent = zoomLabel;
            drawnSize = { width, height };
            if (planId !== null) cameras.set(planId, { ...camera });
        }
        function showCamera(mode) {
            if (!graph || !viewport.clientWidth || !viewport.clientHeight) { pendingCamera = mode; return; }
            pendingNode = null; pendingLayer = null;
            const fitZoom = Math.min(1, viewport.clientWidth / graph.width, viewport.clientHeight / graph.height) * .95;
            const firstNode = mode === 'start' && fitZoom < START_ZOOM
                ? [...graph.nodes.values()].filter(node => !node.external).sort((a, b) => a.y - b.y || a.x - b.x)[0]
                : null;
            camera.zoom = firstNode ? START_ZOOM : fitZoom;
            const width = viewport.clientWidth / camera.zoom, height = viewport.clientHeight / camera.zoom;
            const startOffset = (graphSize, visibleSize, center) => {
                const padding = 16;
                if (center == null || graphSize + 2 * padding <= visibleSize) return (graphSize - visibleSize) / 2;
                return Math.max(-padding, Math.min(graphSize + padding - visibleSize, center - visibleSize * .36));
            };
            camera.x = startOffset(graph.width, width, firstNode ? firstNode.x + W / 2 : null);
            camera.y = startOffset(graph.height, height, firstNode ? firstNode.y + H / 2 : null);
            pendingCamera = null;
            drawCamera();
        }
        function scheduleCamera() {
            if (frame) return;
            frame = requestAnimationFrame(() => {
                frame = 0;
                const width = viewport.clientWidth, height = viewport.clientHeight;
                if (disposed || state !== 'ready' || !width || !height) return;
                if (pendingNode) { const key = pendingNode; pendingNode = null; locate(key); }
                else if (pendingLayer) {
                    const layer = graph?.layers.find(value => value.key === pendingLayer);
                    pendingLayer = null;
                    if (layer) {
                        camera.zoom = Math.max(START_ZOOM, camera.zoom);
                        camera.x = -16;
                        camera.y = layer.y - 20;
                        pendingCamera = null;
                        drawCamera();
                    } else if (pendingCamera) showCamera(pendingCamera);
                } else if (pendingCamera) showCamera(pendingCamera);
                else {
                    if (drawnSize) {
                        camera.x += (drawnSize.width - width) / (2 * camera.zoom);
                        camera.y += (drawnSize.height - height) / (2 * camera.zoom);
                    }
                    drawCamera();
                }
            });
        }
        function zoom(factor, clientX, clientY) {
            if (!graph) return;
            const rect = viewport.getBoundingClientRect();
            const px = (clientX ?? rect.left + rect.width / 2) - rect.left;
            const py = (clientY ?? rect.top + rect.height / 2) - rect.top;
            const minimum = Math.min(.15, viewport.clientWidth / graph.width, viewport.clientHeight / graph.height) * .8;
            const value = Math.min(3, Math.max(minimum, camera.zoom * factor));
            camera.x += px / camera.zoom - px / value;
            camera.y += py / camera.zoom - py / value;
            camera.zoom = value; pendingCamera = null; drawCamera();
        }
        function locate(key) {
            const node = graph?.nodes.get(key);
            if (!node) return;
            camera.zoom = Math.max(START_ZOOM, camera.zoom);
            camera.x = node.x + W / 2 - viewport.clientWidth / camera.zoom / 2;
            camera.y = node.y + H / 2 - viewport.clientHeight / camera.zoom / 2;
            pendingCamera = null; drawCamera();
        }
        function announce() {
            if (!ctx || state !== 'ready') return;
            const match = matches[matchIndex];
            let message;
            if (match) message = t('matchPosition', { current: matchIndex + 1, count: matches.length, name: match.name });
            else if (searchQuery) message = matches.length ? t('matches', { count: matches.length }) : ctx.t('noMatches');
            else message = t('nodeCount', { count: [...(graph?.nodes.values() || [])].filter(node => !node.external).length });
            statusLine.replaceChildren(document.createTextNode(message));
            if (graph?.hasIssues) statusLine.append(' ', t('dataIssues'));
            if (graph?.routingIssues) statusLine.append(' ', t('routingIssues', { count: graph.routingIssues }));
            if (iconMissing) statusLine.append(' ', t('missingIcons'));
            if (iconFailed) {
                const button = document.createElement('button'); button.type = 'button'; button.className = 'ake-ui-button';
                button.dataset.techAction = 'icons'; button.textContent = t('retryIcons'); statusLine.append(' ', button);
            }
        }
        function highlight() {
            const selected = rows.find(row => row.id === activeId);
            const key = selected?.kind === 'node' ? selected.key : null;
            svg.classList.toggle('has-selected-node', key !== null);
            const adjacent = new Set();
            for (const edge of graph?.edges || []) {
                if (edge.from === key) adjacent.add(edge.to);
                if (edge.to === key) adjacent.add(edge.from);
            }
            const found = new Set(matches.map(row => row.key));
            for (const [id, element] of nodeElements) {
                element.classList.toggle('is-selected', id === key);
                element.classList.toggle('is-related', adjacent.has(id));
                element.classList.toggle('is-match', Boolean(searchQuery) && found.has(id));
                if (element.hasAttribute('data-tech-entry')) element.setAttribute('aria-pressed', String(id === key));
            }
            for (const { edge, element } of edgeElements) element.classList.toggle('is-selected', edge.from === key || edge.to === key);
        }
        function updateSearch() {
            const query = search.value.trim().toLocaleLowerCase();
            if (searchQuery !== query) matchIndex = -1;
            searchQuery = query;
            matches = query ? rows.filter(row => row.kind === 'node' &&
                window.AKEModuleSearch.matches(`${row.name} ${row.group} ${row.search || ''} ${ctx?.hidden() ? row.key : ''}`, query)) : [];
            if (matchIndex >= matches.length) matchIndex = -1;
            locateButton.disabled = state !== 'ready' || !matches.length;
            highlight(); announce();
        }
        function labelLines(text, max) {
            const chars = Array.from(text);
            const truncated = chars.length > max * 2;
            return chars.length > max
                ? [chars.slice(0, max).join(''), chars.slice(max, max * 2 - Number(truncated)).join('') + (truncated ? '…' : '')]
                : [text];
        }
        function label(parent, lines, x, y, className) {
            const element = svgElement('text', { x, y, class: className, 'text-anchor': 'middle' });
            lines.forEach((line, index) => element.append(svgElement('tspan', { x, dy: index ? LABEL_LINE_HEIGHT : 0 }, line)));
            parent.append(element);
        }
        function activateBand(element, id) {
            element.setAttribute('href', window.__akeRouter.entryUrl('tech_tree', id));
            element.dataset.akeLocalSelect = 'true';
            element.setAttribute('role', 'button'); element.setAttribute('tabindex', '0');
            element.dataset.techEntry = id;
            const diff = rows.find(entry => entry.id === id)?.diff;
            if (diff) {
                element.dataset.techChange = diff.changeType;
                element.setAttribute('aria-description', window.akeI18n.t('versionDiff.' + diff.changeType));
            }
        }
        function renderGraph() {
            if (!ctx) return;
            graph = layout(rows, ctx, planId);
            iconUrls.forEach(url => URL.revokeObjectURL(url));
            iconUrls.clear();
            svg.replaceChildren(); nodeElements.clear(); edgeElements.length = 0;
            const defs = svgElement('defs'), marker = svgElement('marker', { id: 'ake-tech-arrow', viewBox: '0 0 10 10', refX: 10, refY: 5, markerWidth: 8, markerHeight: 8, markerUnits: 'userSpaceOnUse', orient: 'auto' });
            marker.append(svgElement('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: 'context-stroke' })); defs.append(marker); svg.append(defs);
            svg.append(svgElement('rect', { width: graph.width, height: TOP, class: 'ake-ui-tech-tree__band-header' }));
            for (const [index, layer] of graph.layers.entries()) {
                svg.append(svgElement('rect', { x: 0, y: layer.y, width: graph.width, height: layer.height, class: `ake-ui-tech-tree__band${index % 2 ? ' is-alternate' : ''}` }));
                const layerId = `layer:${layer.key}`;
                const linked = rows.some(row => row.id === layerId);
                const heading = svgElement(linked ? 'a' : 'g', { class: 'ake-ui-tech-tree__heading' });
                heading.append(svgElement('title', {}, layer.name), svgElement('rect', { x: 12, y: layer.y + 28, width: LEFT - 24, height: 52, rx: 5 }));
                label(heading, labelLines(layer.name, 10), LEFT / 2, layer.y + 54, 'ake-ui-tech-tree__label');
                if (linked) activateBand(heading, layerId);
                svg.append(heading);
            }
            for (const category of graph.categories) {
                svg.append(svgElement('line', { x1: category.x, y1: 0, x2: category.x, y2: graph.height, class: 'ake-ui-tech-tree__divider' }));
                const heading = svgElement('g'); heading.append(svgElement('title', {}, category.name));
                label(heading, labelLines(category.name, 18), category.x + category.width / 2, 39, 'ake-ui-tech-tree__label');
                svg.append(heading);
            }
            const routes = new Map();
            // Reconsider earlier routes after later edges exist, so crossing avoidance
            // does not depend solely on the source table's traversal order.
            for (let pass = 0; pass < 2; pass++) for (const edge of graph.edges) {
                routes.set(edge, routeEdge(graph.nodes.get(edge.from), graph.nodes.get(edge.to), graph.nodes,
                    [...routes].filter(([other]) => other !== edge).map(([, route]) => route)));
            }
            for (const edge of graph.edges) {
                const a = graph.nodes.get(edge.from), b = graph.nodes.get(edge.to);
                const route = routes.get(edge);
                if (route.blocked.length) {
                    graph.routingIssues = (graph.routingIssues || 0) + 1;
                    ctx.issue('single-bend-route-obstructed', 'FacSTTNodeTable', edge.to, { from: edge.from, obstacles: route.blocked });
                }
                const element = svgElement('path', { d: route.d, class: 'ake-ui-tech-tree__edge', 'marker-end': 'url(#ake-tech-arrow)' });
                element.append(svgElement('title', {}, `${a.name} → ${b.name}`)); svg.append(element); edgeElements.push({ edge, element });
            }
            for (const node of graph.nodes.values()) {
                const element = svgElement(node.id ? 'a' : 'g', { transform: `translate(${node.x} ${node.y})`, class: `ake-ui-tech-tree__node${node.external ? ' is-external' : ''}`, 'aria-label': node.name });
                const lines = labelLines(node.name, 8);
                const contentHeight = NODE_ICON_SIZE + NODE_LABEL_GAP + lines.length * LABEL_LINE_HEIGHT;
                const iconTop = (H - contentHeight) / 2;
                const iconFrame = svgElement('g', {
                    class: 'ake-ui-tech-tree__node-icon',
                    transform: `translate(${(W - NODE_ICON_SIZE) / 2} ${iconTop})`,
                    'aria-hidden': 'true'
                });
                iconFrame.append(
                    svgElement('rect', { width: NODE_ICON_SIZE, height: NODE_ICON_SIZE, rx: 6, class: 'ake-ui-tech-tree__icon-backdrop' }),
                    svgElement('text', {
                        x: NODE_ICON_SIZE / 2, y: NODE_ICON_SIZE / 2, class: 'ake-ui-tech-tree__placeholder',
                        'text-anchor': 'middle', 'dominant-baseline': 'central'
                    }, '◇')
                );
                element.append(svgElement('title', {}, node.name), svgElement('rect', { width: W, height: H, rx: 5 }), iconFrame);
                const labelCenter = iconTop + NODE_ICON_SIZE + NODE_LABEL_GAP + LABEL_LINE_HEIGHT / 2;
                label(element, lines, W / 2, labelCenter, 'ake-ui-tech-tree__node-label');
                if (node.id) { activateBand(element, node.id); element.setAttribute('aria-pressed', 'false'); }
                nodeElements.set(node.key, element); svg.append(element);
            }
            updateSearch(); scheduleCamera(); void loadIcons();
        }
        async function loadIcons() {
            if (!ctx || !graph) return;
            const token = ++iconGeneration;
            const active = () => !disposed && token === iconGeneration;
            iconFailed = false;
            iconMissing = false;
            announce();
            await Promise.all([...graph.nodes.values()].map(async node => {
                const target = nodeElements.get(node.key);
                const iconFrame = target.querySelector('.ake-ui-tech-tree__node-icon');
                if (iconFrame.querySelector('image')) return;
                const path = catalogImagePath('factory/techicon', node.raw.icon);
                try {
                    const blob = path && await window.akeDataLoader.loadImage(path, { signal: abort.signal });
                    if (!active()) return;
                    if (!blob) {
                        if (!node.missing) {
                            iconMissing = true;
                            ctx.issue('unresolved-icon', 'FacSTTNodeTable', node.key, node.raw.icon);
                        }
                        return;
                    }
                    const url = URL.createObjectURL(blob);
                    iconUrls.add(url);
                    const release = () => {
                        iconUrls.delete(url);
                        URL.revokeObjectURL(url);
                    };
                    const inset = (NODE_ICON_SIZE - NODE_IMAGE_SIZE) / 2;
                    const image = svgElement('image', { x: inset, y: inset, width: NODE_IMAGE_SIZE, height: NODE_IMAGE_SIZE });
                    on(image, 'load', release, { once: true });
                    on(image, 'error', () => {
                        release();
                        if (disposed || nodeElements.get(node.key) !== target) return;
                        image.remove();
                        iconFailed = true;
                        ctx.issue('icon-load-failed', 'FacSTTNodeTable', node.key, path);
                        announce();
                    }, { once: true });
                    image.setAttribute('href', url);
                    iconFrame.append(image);
                } catch (error) {
                    if (!active()) return;
                    iconFailed = true;
                    ctx.issue('icon-load-failed', 'FacSTTNodeTable', node.key, error.message);
                }
            }));
            if (active()) announce();
        }
        function switchPlan(id) {
            pendingNode = null; pendingLayer = null;
            planId = id; planSelect.value = id; window.AKEUI.refreshSelect?.(planSelect);
            const hasPlan = rows.some(row => row.id === `plan:${id}`);
            planButton.setAttribute('aria-disabled', String(!hasPlan));
            if (hasPlan) planButton.href = window.__akeRouter.entryUrl('tech_tree', `plan:${id}`);
            else planButton.removeAttribute('href');
            camera = { ...(cameras.get(id) || { x: 0, y: 0, zoom: 1 }) };
            pendingCamera = cameras.has(id) ? null : 'start';
            renderGraph();
        }
        function closeDrawer() {
            select(null);
            restoringFocus = true;
            if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
            else viewport.focus({ preventScroll: true });
            restoringFocus = false;
        }
        on(planSelect, 'change', () => { if (state === 'ready') { switchPlan(planSelect.value); select(null); } });
        on(search, 'compositionstart', () => { composing = true; });
        on(search, 'compositionend', () => { composing = false; updateSearch(); });
        on(search, 'input', () => { if (!composing) updateSearch(); });
        on(searchForm, 'submit', event => {
            event.preventDefault(); if (composing || state !== 'ready') return;
            updateSearch(); if (!matches.length) return;
            matchIndex = (matchIndex + 1) % matches.length;
            const match = matches[matchIndex];
            lastFocus = searchForm.contains(document.activeElement) ? document.activeElement : search;
            select(match.id);
            pendingNode = match.key; pendingLayer = null; scheduleCamera();
        });
        on(root, 'click', event => {
            const action = event.target.closest('[data-tech-action]')?.dataset.techAction;
            if (action === 'retry') { reload(); return; }
            if (state !== 'ready') return;
            if (action === 'close') closeDrawer();
            if (action === 'fit') showCamera('fit');
            if (action === 'in') zoom(1.25);
            if (action === 'out') zoom(.8);
            if (action === 'icons') void loadIcons();
            if (action === 'plan' && planButton.hasAttribute('href')) { lastFocus = planButton; select(`plan:${planId}`); }
            const target = event.target.closest('[data-tech-entry]');
            if (target && performance.now() > suppressClickUntil) { lastFocus = target; select(target.dataset.techEntry); }
        });
        on(root, 'keydown', event => {
            if (event.key === 'Escape' && !drawer.hidden) { event.preventDefault(); closeDrawer(); return; }
            const node = event.target.closest('[data-tech-entry]');
            if (node && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); lastFocus = node; select(node.dataset.techEntry); return; }
            if (!viewport.contains(event.target) || state !== 'ready') return;
            const moves = { ArrowLeft: [-70, 0], ArrowRight: [70, 0], ArrowUp: [0, -70], ArrowDown: [0, 70] };
            if (moves[event.key]) { event.preventDefault(); camera.x += moves[event.key][0] / camera.zoom; camera.y += moves[event.key][1] / camera.zoom; drawCamera(); }
            if (event.key === '+' || event.key === '=') { event.preventDefault(); zoom(1.25); }
            if (event.key === '-') { event.preventDefault(); zoom(.8); }
            if (event.key === 'Home') { event.preventDefault(); showCamera('fit'); }
        });
        on(svg, 'focusin', event => {
            const target = event.target.closest('[data-tech-entry]');
            // Mouse focus must not move the hit target before its click is delivered.
            if (restoringFocus || !target?.matches(':focus-visible')) return;
            const entry = rows.find(row => row.id === target.dataset.techEntry);
            if (entry?.kind === 'node') locate(entry.key);
            if (entry?.kind === 'layer') { pendingLayer = entry.key; pendingNode = null; scheduleCamera(); }
        });
        on(viewport, 'wheel', event => { if (state !== 'ready') return; event.preventDefault(); zoom(Math.exp(-event.deltaY * .0015), event.clientX, event.clientY); }, { passive: false });
        function pointerGeometry() {
            const points = [...pointers.values()].slice(0, 2);
            const a = points[0], b = points[1] || a;
            return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
        }
        on(svg, 'dragstart', event => event.preventDefault());
        on(viewport, 'pointerdown', event => {
            if (event.button !== 0 || state !== 'ready') return;
            pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
            if (pointers.size === 1) dragged = false;
            gesture = pointerGeometry();
        });
        on(window, 'pointermove', event => {
            if (!pointers.has(event.pointerId)) return;
            pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
            const next = pointerGeometry();
            if (!dragged && Math.hypot(next.x - gesture.x, next.y - gesture.y) < 5 && pointers.size < 2) return;
            dragged = true; viewport.classList.add('is-dragging');
            camera.x -= (next.x - gesture.x) / camera.zoom; camera.y -= (next.y - gesture.y) / camera.zoom;
            if (pointers.size > 1 && gesture.distance > 0) zoom(next.distance / gesture.distance, next.x, next.y);
            gesture = next; pendingCamera = null; drawCamera();
        });
        const release = event => {
            if (!pointers.has(event.pointerId)) return;
            pointers.delete(event.pointerId);
            if (dragged) suppressClickUntil = performance.now() + 300;
            gesture = pointers.size ? pointerGeometry() : null;
            if (!pointers.size) viewport.classList.remove('is-dragging');
        };
        on(window, 'pointerup', release); on(window, 'pointercancel', release);
        const resetPointers = () => { pointers.clear(); gesture = null; viewport.classList.remove('is-dragging'); };
        on(window, 'blur', resetPointers);
        on(window, 'ake:module-deactivate', event => { if (event.detail?.moduleId === 'tech_tree') resetPointers(); });
        on(window, 'ake:module-activate', event => { if (event.detail?.moduleId === 'tech_tree') scheduleCamera(); });
        const resize = new ResizeObserver(scheduleCamera); resize.observe(viewport);
        return {
            update(data) {
                const rebuilt = rows !== data.rows;
                const previous = activeId;
                rows = data.rows; ctx = data.ctx; activeId = data.activeId; state = 'ready';
                viewport.removeAttribute('aria-busy'); svg.removeAttribute('hidden');
                planSelect.disabled = search.disabled = false;
                for (const button of viewButtons) button.disabled = false;
                const selected = rows.find(row => row.id === activeId);
                let defaultPlan = planId;
                if (rebuilt) {
                    const plans = new Map(rows.filter(row => row.kind === 'plan').map(row => [row.key, selectLabel(row.diff, row.name)]));
                    for (const row of rows) if (row.kind !== 'plan' && !plans.has(String(row.raw.groupId || ''))) plans.set(String(row.raw.groupId || ''), row.group || t('unassigned'));
                    planSelect.replaceChildren(...[...plans].map(([key, name]) => new Option(name, key)));
                    if (!plans.has(defaultPlan)) defaultPlan = plans.keys().next().value ?? '';
                }
                const owner = selected ? String(selected.kind === 'plan' ? selected.key : selected.raw.groupId || '') : defaultPlan;
                drawer.hidden = !selected;
                if (selected && previous !== activeId) detail.scrollTop = 0;
                planButton.setAttribute('aria-expanded', String(selected?.kind === 'plan'));
                root.classList.toggle('has-detail', Boolean(selected));
                if (rebuilt || !graph || owner !== planId) switchPlan(owner);
                else {
                    highlight();
                    announce();
                }
                if (selected?.kind === 'node' && previous !== activeId) {
                    pendingNode = selected.key; pendingLayer = null; scheduleCamera();
                }
                if (selected?.kind === 'layer' && previous !== activeId) {
                    pendingLayer = selected.key; pendingNode = null; scheduleCamera();
                }
                if (selected && document.activeElement?.closest('[data-tech-entry]')) root.querySelector('[data-tech-action="close"]').focus({ preventScroll: true });
            },
            status(value) {
                state = value; drawer.hidden = true; root.classList.remove('has-detail');
                planButton.setAttribute('aria-expanded', 'false');
                planButton.removeAttribute('href');
                planButton.setAttribute('aria-disabled', 'true');
                planSelect.disabled = search.disabled = locateButton.disabled = true;
                window.AKEUI.refreshSelect?.(planSelect);
                for (const button of viewButtons) button.disabled = true;
                zoomOutput.textContent = '–';
                viewport.setAttribute('aria-busy', String(value === 'loading')); svg.setAttribute('hidden', '');
                statusLine.replaceChildren(document.createTextNode(ctx?.t(value === 'error' ? 'loadFailed' : 'loading') || window.akeI18n.t(`modules.catalog.${value === 'error' ? 'loadFailed' : 'loading'}`)));
                if (value === 'error') {
                    const button = document.createElement('button'); button.type = 'button'; button.className = 'ake-ui-button';
                    button.dataset.techAction = 'retry'; button.textContent = window.akeI18n.t('modules.catalog.retry'); statusLine.append(' ', button);
                }
            },
            destroy() {
                disposed = true;
                abort.abort();
                iconUrls.forEach(url => URL.revokeObjectURL(url));
                iconUrls.clear();
                resize.disconnect();
                cancelAnimationFrame(frame);
            }
        };
    }
    window.AKETechTreeView = { create };
}
