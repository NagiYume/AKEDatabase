export default function initialize(standalone) {
    'use strict';

    window.akeInitModelViewer = function (root, options = {}) {
    if (!root) return () => {};
    const t = window.akeI18n?.scope?.('modules.modelViewer') || ((key, params, fallback) => fallback ?? key);
    const fixedCharacterId = options.characterId || null;
    let disposed = false;
    let frame = 0;

    const MODEL_BUCKET_PATH = '/endfield-bundles/';
    const FALLBACK_DATA_BASE_URL = 'https://data.akedata.wiki';

    const CHARACTER_DISPLAY_NAMES = {
        chr_0034_typhoea: '提弗洛斯',
        chr_0013_aglina: '洁尔佩塔',
        chr_0005_chen: '陈千语',
        chr_0016_laevat: '莱万汀',
        chr_0031_mifu: '弭弗',
    };

    function characterLabel(id) {
        return CHARACTER_DISPLAY_NAMES[id] || id;
    }
    const viewer = root.querySelector('#modelViewerViewport');

    const character = root.querySelector('#modelViewerCharacter');
    const loadButton = root.querySelector('#modelViewerLoad');
    const category = root.querySelector('#modelViewerCategory');
    const animation = root.querySelector('#modelViewerAnimation');
    const state = root.querySelector('#modelViewerState');
    const stateField = state?.closest('.model-viewer__field');
    const potential = root.querySelector('#modelViewerPotential');
    const potentialLabel = root.querySelector('#modelViewerPotentialLabel');
    const play = root.querySelector('#modelViewerPlay');
    const pause = root.querySelector('#modelViewerPause');
    const timeline = root.querySelector('#modelViewerTimeline');
    const timeOutput = root.querySelector('#modelViewerTime');
    const status = root.querySelector('#modelViewerStatus');
    const progress = root.querySelector('#modelViewerProgress');
    const progressBar = root.querySelector('#modelViewerProgressBar');
    const progressTitle = root.querySelector('#modelViewerProgressTitle');
    const progressValue = root.querySelector('#modelViewerProgressValue');
    const progressDetail = root.querySelector('#modelViewerProgressDetail');
    let clips = [];
    let scrubbing = false;
    let renderer = null;
    let pending = null;
    let pausedBeforeScrub = false;
    let catalogReady = false;

    function resolveBucketUrl() {
        const state = window.akeDataSource?.getState?.();
        const rawBaseUrl = state?.defaultBaseUrl ||
            window.__akeBootstrapVersion?.dataBaseUrl ||
            FALLBACK_DATA_BASE_URL;
        try {
            const url = new URL(MODEL_BUCKET_PATH, new URL(rawBaseUrl, window.location.href));
            url.searchParams.set('v', window.__akeBootstrapVersion?.appversion || '1');
            return url.href;
        } catch (error) {
            console.error('Invalid model bucket base URL:', rawBaseUrl, error);
            viewer.setAttribute('bucket', '');
            return '';
        }
    }

    if (viewer) {
        const bucketUrl = resolveBucketUrl();
        if (viewer.getAttribute('bucket') !== bucketUrl) {
            viewer.setAttribute('bucket', bucketUrl);
        }
    }

    function showStatus(state, title, message) {
        if (!status) return;
        status.dataset.state = state;
        status.style.display = state === 'ready' && (fixedCharacterId || renderer) ? 'none' : '';
        status.querySelector('.ake-ui-state__title').textContent = title;
        status.querySelector('.ake-ui-state__message').textContent = message || '';
    }

    function visibilityGroups() {
        if (typeof viewer?.listVisibilityGroups !== 'function') return [];
        return viewer.listVisibilityGroups();
    }

    function applyPotential(visible) {
        if (!renderer) return;
        for (const attachment of viewer?.listAttachments?.() || []) {
            renderer.setAttachmentVisible(attachment.id, visible);
        }
        for (const group of visibilityGroups()) {
            renderer.setVisibilityGroupVisible(group, visible);
        }
    }

    function resetAnimationControls() {
        clips = [];
        renderer = null;
        pending = null;
        if (potential) potential.checked = false;
        if (potentialLabel) potentialLabel.hidden = true;
        loadButton.disabled = false;
        category.replaceChildren(new Option(t('allAnimations', null, '全部动画'), ''));
        animation.replaceChildren(new Option(t('defaultPose', null, '默认姿态'), ''));
        category.disabled = animation.disabled = true;
        play.disabled = pause.disabled = timeline.disabled = true;
        scrubbing = false;
        timeline.value = '0';
        timeOutput.textContent = '0.00 / 0.00';
        updateStates();
        if (!fixedCharacterId) showStatus('loading', t('selectCharacter', null, '请选择角色'),
            t('selectCharacterHint', null, '从列表中选择一个角色，然后点击加载。'));
    }

    function formatBytes(value) {
        const bytes = Math.max(0, Number(value) || 0);
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KiB';
        if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MiB';
        return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GiB';
    }

    function showProgress(stage, completed = 0, total = 0, loaded = 0, totalBytes = 0) {
        if (!progress || !progressBar) return;
        const finiteTotal = Number(total) > 0 ? Number(total) : 0;
        const finiteCompleted = Math.max(0, Number(completed) || 0);
        const value = finiteTotal > 0 ? Math.max(0, Math.min(1, finiteCompleted / finiteTotal)) : 0;
        const percent = finiteTotal > 0 ? Math.round(value * 100) : 0;
        progressBar.style.width = (value * 100).toFixed(1) + '%';
        progress.classList.toggle('is-indeterminate', finiteTotal <= 0);
        progress.dataset.stage = stage;
        if (finiteTotal > 0) progress.setAttribute('aria-valuenow', String(percent));
        else progress.removeAttribute('aria-valuenow');
        if (progressTitle) progressTitle.textContent = stage === 'animation'
            ? t('loadingAnimation', null, '正在加载动画')
            : t('loadingModel', null, '正在加载模型...');
        if (progressValue) progressValue.textContent = finiteTotal > 0 ? percent + '%' : '...';
        if (progressDetail) progressDetail.textContent = finiteTotal > 0
            ? `${finiteCompleted} / ${finiteTotal} 文件 · ${formatBytes(loaded)} / ${formatBytes(totalBytes)}`
            : formatBytes(loaded);
        progress.hidden = false;
    }

    function hideProgress() {
        if (!progress || !progressBar) return;
        progress.hidden = true;
        progressBar.style.width = '0%';
        progress.classList.remove('is-indeterminate');
        progress.removeAttribute('data-stage');
        progress.removeAttribute('aria-valuenow');
        if (progressTitle) progressTitle.textContent = t('loadingModel', null, '正在加载模型...');
        if (progressValue) progressValue.textContent = '0%';
        if (progressDetail) progressDetail.textContent = '';
    }

    function filterAnimations() {
        const selected = animation.value;
        const visible = clips.filter(clip => !category.value || (clip.category || 'uncategorized') === category.value);
        animation.replaceChildren(new Option(t('defaultPose', null, '默认姿态'), ''));
        const current = clips.find(clip => clip.id === selected);
        if (current && !visible.includes(current)) {
            const group = document.createElement('optgroup');
            group.label = t('currentAnimation', null, '当前动画');
            group.append(new Option(current.name, current.id));
            animation.append(group);
        }
        visible.forEach(clip => animation.append(new Option(clip.name, clip.id)));
        animation.value = selected;
    }

    function updateStates() {
        const clip = clips.find(entry => entry.id === animation.value);
        const states = clip?.states || [];
        state.replaceChildren(new Option(t('selectState', null, '选择状态'), ''),
            ...states.map(entry => new Option(entry.name, entry.id)));
        state.disabled = states.length === 0;
        if (stateField) stateField.hidden = states.length === 0;
        if (states.length === 1) state.value = states[0].id;
    }

    function playSelection() {
        const clip = clips.find(entry => entry.id === animation.value);
        if (!clip || (clip.states?.length && !state.value)) {
            timeline.disabled = !animation.value;
            return;
        }
        if (!renderer) {
            showStatus('loading', t('loading', null, '正在加载'), t('webgpuHint', null, '需要支持 WebGPU 的浏览器'));
            timeline.disabled = true;
            return;
        }
        const animationId = clip.id;
        const stateId = state.value || undefined;
        if (typeof viewer?.ensureAnimation !== 'function') {
            renderer.playAnimation(animationId, true, stateId);
            timeline.disabled = false;
            return;
        }
        if (pending) return;
        showProgress('animation', 0, 0, 0, 0);
        pending = viewer.ensureAnimation(animationId).then(() => {
            if (disposed) return;
            renderer.playAnimation(animationId, true, stateId);
            timeline.disabled = false;
            showStatus('ready', '', '');
        }).catch(error => {
            if (disposed) return;
            console.error(error);
            showStatus('error', t('loadFailed', null, '加载失败'), error?.message || '');
            timeline.disabled = true;
        }).finally(() => {
            if (disposed) return;
            pending = null;
            hideProgress();
        });
    }

    function updatePlayback() {
        frame = 0;
        if (disposed || !root.isConnected) return;
        if (!renderer) {
            frame = requestAnimationFrame(updatePlayback);
            return;
        }
        const playback = renderer.getPlaybackState();
        if (!scrubbing) timeline.value = String(playback.time);
        timeline.max = String(Math.max(1, playback.duration));
        timeOutput.textContent = `${playback.time.toFixed(2)} / ${playback.duration.toFixed(2)}`;
        play.disabled = playback.id === null || playback.playing;
        pause.disabled = playback.id === null || !playback.playing;
        frame = requestAnimationFrame(updatePlayback);
    }

    viewer.addEventListener('catalog-loaded', event => {
        if (disposed) return;
        catalogReady = true;
        const ids = event.detail?.characters || [];
        if (character) {
            character.replaceChildren(new Option(t('selectCharacter', null, '请选择角色'), ''),
                ...ids.map(id => new Option(characterLabel(id), id)));
            character.disabled = ids.length === 0;
        }
        loadButton.disabled = ids.length === 0;
        resetAnimationControls();
        if (fixedCharacterId) {
            if (ids.includes(fixedCharacterId)) void loadSelectedCharacter();
            else {
                loadButton.disabled = true;
                showStatus('error', t('loadFailed', null, '加载失败'), '当前角色暂无模型');
            }
        } else {
            showStatus('ready', t('selectCharacter', null, '请选择角色'),
                t('selectCharacterHint', null, '从列表中选择一个角色，然后点击加载。'));
        }
    });

    viewer.addEventListener('character-loaded', event => {
        if (disposed || (fixedCharacterId && event.detail.characterId !== fixedCharacterId)) return;
        renderer = event.detail.renderer || null;
        clips = event.detail.animations || [];
        pending = null;
        if (character) {
            if (character.options.length <= 1) {
                character.replaceChildren(...(event.detail.characters || []).map(id => new Option(characterLabel(id), id)));
            }
            character.value = event.detail.characterId;
            character.disabled = false;
        }
        loadButton.disabled = false;
        category.disabled = animation.disabled = clips.length === 0;
        category.replaceChildren(new Option(t('allAnimations', null, '全部动画'), ''),
            ...['battle', 'interaction', 'dialogue', 'ui', 'locomotion', 'expression', 'cinematic', 'uncategorized']
                .filter(value => clips.some(clip => (clip.category || 'uncategorized') === value))
                .map(value => new Option(t(`categories.${value}`, null, value), value)));
        filterAnimations();
        updateStates();
        hideProgress();
        showStatus('ready', '', '');
        const hasPotentialTargets = (viewer?.listAttachments?.() || []).length > 0 || visibilityGroups().length > 0;
        if (potential) potential.checked = false;
        if (potentialLabel) potentialLabel.hidden = !hasPotentialTargets;
    });

    viewer.addEventListener('character-error', event => {
        if (disposed) return;
        showStatus('error', t('loadFailed', null, '加载失败'), event.detail?.error?.message || '');
        hideProgress();
        loadButton.disabled = false;
    });

    viewer.addEventListener('catalog-error', event => {
        if (disposed) return;
        catalogReady = false;
        loadButton.disabled = false;
        showStatus('error', t('loadFailed', null, '加载失败'), event.detail?.error?.message || '');
    });

    viewer.addEventListener('load-progress', event => {
        if (disposed) return;
        if (!progress || progress.hidden) return;
        const detail = event.detail || {};
        showProgress(
            progress.dataset.stage || 'model',
            Number(detail.completedFiles) || 0,
            Number(detail.totalFiles) || 0,
            Number(detail.loaded) || 0,
            Number(detail.total) || 0,
        );
    });

    async function loadSelectedCharacter() {
        const characterId = fixedCharacterId || character?.value;
        if (!characterId || typeof viewer?.loadCharacter !== 'function') return;
        if (!catalogReady) {
            loadButton.disabled = true;
            showStatus('loading', t('loading', null, '正在加载'), '');
            await viewer.reloadCatalog();
            return;
        }
        resetAnimationControls();
        loadButton.disabled = true;
        showStatus('loading', t('loadingModel', null, '正在加载模型...'), '');
        showProgress('model', 0, 0, 0, 0);
        try {
            await viewer.loadCharacter(characterId);
        } catch (error) {
            console.error(error);
            showStatus('error', t('loadFailed', null, '加载失败'), error?.message || '');
            hideProgress();
            loadButton.disabled = false;
        }
    }
    loadButton.onclick = loadSelectedCharacter;
    potential.onchange = () => applyPotential(Boolean(potential.checked));
    category.onchange = filterAnimations;
    animation.onchange = () => {
        updateStates();
        playSelection();
    };
    state.onchange = playSelection;
    play.onclick = () => {
        if (!animation.value || !renderer) return;
        playSelection();
    };
    pause.onclick = () => renderer?.pauseAnimation();
    timeline.oninput = () => {
        if (!scrubbing) {
            pausedBeforeScrub = !renderer?.getPlaybackState().playing;
        }
        scrubbing = true;
        renderer?.seekAnimation(Number(timeline.value));
    };
    timeline.onchange = () => {
        scrubbing = false;
        renderer?.seekAnimation(Number(timeline.value));
        if (!pausedBeforeScrub) renderer?.resumeAnimation();
    };
    frame = requestAnimationFrame(updatePlayback);
    const resume = () => {
        if (!disposed && !frame && root.isConnected) frame = requestAnimationFrame(updatePlayback);
    };
    window.addEventListener('ake:module-activate', resume);
    return () => {
        window.removeEventListener('ake:module-activate', resume);
        cancelAnimationFrame(frame);
        disposed = true;
        renderer = null;
        pending = null;
        loadButton.onclick = null;
        viewer.remove();
    };
    };
    if (standalone) return window.akeInitModelViewer(standalone);
}
