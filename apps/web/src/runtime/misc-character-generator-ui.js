export function normalizeCharacterSearch(value) {
    return value.trim().toLocaleLowerCase();
}

export function renderCharacterOptions({ list, count, characters, query, selectedId, avatarPath, emptyMessage }) {
    const search = normalizeCharacterSearch(query);
    const visible = characters.filter(character => !search || window.AKEModuleSearch.matches(character.searchText, search));
    count.textContent = `${visible.length}/${characters.length}`;
    if (!visible.length) {
        window.AKEUI.setState(list, { message: emptyMessage, density: 'compact' });
        return;
    }
    const plugin = list.closest('[data-ake-module]').dataset.akeModule;
    list.replaceChildren(...visible.map(character => window.AKEUI.card({
        element: 'a',
        interactive: true,
        density: 'compact',
        media: { src: avatarPath(character.id) },
        header: { title: character.name },
        attributes: {
            role: 'option',
            'aria-selected': String(character.id === selectedId),
            'data-character-id': character.id,
            ...window.__akeRouter.selectionAttributes(plugin, character.id),
            'data-ake-shortcut-id': character.id,
            'data-ake-shortcut-label': character.name,
            title: character.name
        }
    })));
}

export function renderSkillOptions(list, skills, selectedKey) {
    list.replaceChildren(...skills.map(({ key, icon, name, type }) => window.AKEUI.card({
        interactive: true,
        density: 'compact',
        media: { src: icon, loading: false },
        header: { title: name, subtitle: type },
        attributes: {
            role: 'radio',
            'aria-checked': String(key === selectedKey),
            'data-skill-type': key,
            title: name
        }
    })));
}
