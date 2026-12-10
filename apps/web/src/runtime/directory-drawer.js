function directoryDrawer(element) {
    return element?.closest('.ake-ui-directory')?.querySelector(':scope > [data-directory-drawer]');
}

export function getDirectoryDrawerTrigger(element) {
    const id = directoryDrawer(element)?.id;
    return id ? document.querySelector(`#mobileDirectorySlot [data-directory-drawer-trigger][aria-controls="${CSS.escape(id)}"]`) : null;
}

export function isDirectoryDrawerOpen(element) {
    return Boolean(directoryDrawer(element)?.hasAttribute('data-open'));
}

export function closeDirectoryDrawer(element, options) {
    const drawer = directoryDrawer(element);
    if (drawer?.hasAttribute('data-open')) drawer.dispatchEvent(new CustomEvent('ake-close-directory', { detail: options }));
}
