const paths = Object.freeze({
    history: 'M3 12a9 9 0 1 0 2.6-6.4L3 8m0-5v5h5m4-1v5l3 2',
    settings: 'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h5m4 0h9M7 4h4v4H7zM13 10h4v4h-4zM8 16h4v4H8z',
    growth: 'M4 20v-6m6 6V9m6 11V5m-13 5 7-6 3 1 7-3',
    skills: 'm4 4 4 1 12 13-2 2L5 8zM4 20l6-6m4-4 6-6-1 4-3 3M4 15l5 5m6 0 5-5',
    materials: 'M3 8h18v12H3zM8 8V4h8v4M7 8v12m10-12v12',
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
    megaphone: 'M3 9h4l13-5v16L7 15H3zM7 9v6l1 5h3l-1-4M22 10v4',
    search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM16 16l4 4',
    lock: 'M8 11V7a4 4 0 0 1 8 0v4M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Z'
});

export function iconPath(name) {
    return Object.hasOwn(paths, name) ? paths[name] : undefined;
}
