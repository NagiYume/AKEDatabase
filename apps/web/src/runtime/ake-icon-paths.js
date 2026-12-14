const paths = Object.freeze({
    pin: 'M8 3h8l-1 7 3 3v2H6v-2l3-3-1-7ZM12 15v6',
    unpin: 'M3 3l18 18M8 3h8l-1 7 3 3M8 11l-2 2v2h9m-3 0v6',
    external: 'M13 4h7v7m0-7-10 10m0-9H4v15h15v-6',
    fullscreen: 'M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4',
    'exit-fullscreen': 'M4 8h4V4m12 4h-4V4M8 20v-4H4m12 4v-4h4',
    download: 'M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4',
    'arrow-right': 'M3 12h17m-5-5 5 5-5 5',
    'chevron-right': 'M9 5l7 7-7 7',
    'chevron-left': 'M15 5l-7 7 7 7',
    close: 'M6 6l12 12M18 6L6 18',
    home: 'M3 10.5 12 3l9 7.5M5 9v11h14V9m-10 11v-6h6v6',
    menu: 'M3 6h18M3 12h18M3 18h18',
    list: 'M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1',
    search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM16 16l4 4',
    lock: 'M8 11V7a4 4 0 0 1 8 0v4M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Z'
});

export function iconPath(name) {
    return Object.hasOwn(paths, name) ? paths[name] : undefined;
}
