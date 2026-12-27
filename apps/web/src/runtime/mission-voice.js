// The shared table loader owns the version, language and data-source lifetime.
const indexes = new WeakMap();

export function missionVoiceIndex(table) {
    if (indexes.has(table)) return indexes.get(table);
    const index = new Map();
    for (const row of Object.values(table)) {
        if (!row?.path) continue;
        const id = row.path.split(/[\\/]/).pop().replace(/\.wem$/i, '');
        if (id) index.set(id.toLowerCase(), id);
    }
    indexes.set(table, index);
    return index;
}

export function resolveMissionVoice(index, audio) {
    const key = String(audio ?? '').trim().toLowerCase();
    if (!key || key === '0') return null;
    const id = index.get(key);
    if (id) return { id };
    // Other speakers can also address the two Endministrators differently.
    const M = index.get(key + '_m');
    const F = index.get(key + '_f');
    if (M && F) return { M, F };
    return M || F ? { id: M || F } : null;
}

export function missionVoices(root, t, initialVariant, updateLine) {
    const player = window.AKEVoicePlayer;
    const audio = window.akeI18n.scope('modules.character.audio');
    const labels = { play: audio('play'), pause: audio('pause'), error: audio('error') };
    let variant = initialVariant;

    function applyVariant(button) {
        button.dataset.akeVoiceId = variant === 'M' ? button.dataset.voiceM : button.dataset.voiceF;
        updateLine(button.parentElement, variant);
    }

    function selectVariant(next) {
        if (next === variant) return;
        variant = next;
        for (const tab of root.querySelectorAll('[data-mission-variant]')) {
            const active = tab.dataset.missionVariant === variant;
            tab.classList.toggle('is-active', active);
            tab.setAttribute('aria-pressed', String(active));
        }
        for (const button of root.querySelectorAll('[data-voice-m]')) {
            player.stopWithin(button);
            applyVariant(button);
        }
        for (const input of root.querySelectorAll('[data-cue-filter]')) {
            if (input.value) input.dispatchEvent(new Event('input'));
        }
    }

    function variantTabs() {
        const tabs = window.AKEUI.tabs({
            role: 'group', label: t('voiceVariant'), layout: 'equal',
            items: ['M', 'F'].map(key => ({
                label: t(key === 'M' ? 'voiceMale' : 'voiceFemale'),
                active: variant === key,
                attributes: { 'data-mission-variant': key }
            }))
        });
        tabs.addEventListener('click', event => {
            const tab = event.target.closest('[data-mission-variant]');
            if (tab) selectVariant(tab.dataset.missionVariant);
        });
        return tabs;
    }

    async function bind(container) {
        const controls = container.querySelector('.mission-voice-tools');
        const rows = container.querySelectorAll('[data-mission-audio]');
        controls.textContent = rows.length ? t('voiceLoading') : '';
        if (!rows.length) return;
        // Scene scripts and chat choices can replace all rows in the same panel.
        const current = () => container.isConnected && container.contains(rows[0]);
        let index;
        try {
            const table = await window.AKEV3.table('AudioDialog', undefined, { strict: true });
            if (!current()) return;
            index = missionVoiceIndex(table);
        } catch (error) {
            if (!current()) return;
            console.warn('Mission voice table unavailable', error);
            const retry = window.AKEUI.element('button', 'mission-text-action', t('retry'));
            retry.type = 'button';
            retry.addEventListener('click', () => bind(container));
            controls.replaceChildren(t('voiceUnavailable'), retry);
            return;
        }

        let playable = false;
        let hasVariants = false;
        for (const row of rows) {
            const voice = resolveMissionVoice(index, row.dataset.missionAudio);
            if (!voice) continue;
            const button = window.AKEUI.fragment(player.buttonHtml(voice.id || voice[variant], labels)).firstElementChild;
            row.append(button);
            if (!voice.id) {
                button.dataset.voiceM = voice.M;
                button.dataset.voiceF = voice.F;
                applyVariant(button);
                hasVariants = true;
            }
            playable = true;
        }
        controls.replaceChildren();
        if (!playable) return;
        controls.append(window.akeI18n.t('voice.language'), window.AKEUI.fragment(player.languageControlHtml()));
        if (hasVariants) controls.append(variantTabs());
    }

    return { bind, stopWithin: player.stopWithin };
}
