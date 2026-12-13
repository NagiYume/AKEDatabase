// Assemble the shared character texture for the homepage and offline preview.
import { readFileSync } from 'node:fs'

const source = new URL('./gilberta-parts.png', import.meta.url)
const use = (name, x = 0, y = 0) => `<use href="#gil-${name}" x="${x}" y="${y}"/>`

export function makeAtlas() {
    const sheet = readFileSync(source).toString('base64')
    function artwork(file) {
        const shapes = readFileSync(new URL(file, import.meta.url), 'utf8').match(/<defs>([\s\S]*?)<\/defs>/)
        if (!shapes) throw Error('Cannot locate artwork in ' + file)
        return shapes[1]
    }
    const defs = [
        `<image id="gil-sheet" href="data:image/png;base64,${sheet}" width="1254" height="1254"/>`,
        artwork('parts.svg'), artwork('arms.svg')
    ]
    const pieces = []
    // x, y are offsets from the part's pivot, in the original drawing units.
    function add(name, x, y, w, h, content, density = 1) {
        pieces.push({ name, x, y, w, h, content, density })
    }
    add('head', -270, -440, 540, 552, use('head', -284, -495))
    add('tail', -57, -110, 520, 580, use('curl', -795, -122) + use('hair', -795, -122))
    add('ear', -100, -292, 191, 338, use('ear', -660, -472))
    add('coat', -301, -416, 636, 661, use('coat', -430, -1014))
    for (const [name, dx, trim] of [['left', -1011, 'ring'], ['right', -1172, 'tab']]) {
        add(name, -100, -64, 200, 661, use(name + 'Boot', dx, -666) +
            use(name + 'Shin', dx, -666) + use(name, dx, -666) + use(trim))
        add(name + '-thigh', -100, -64, 200, 252, use(name, dx, -666) + use(trim))
        add(name + '-shin', -84, -60, 176, 402, use(name + 'Shin', dx, -790))
        add(name + '-boot', -112, -56, 212, 224, use(name + 'Boot', dx, -1098))
    }
    // Higher texel density for the small glove panels and finger joints.
    for (const [name, x, y, w, h, density] of [
        ['coat', -60, 12, 120, 160, 3], ['lining', -60, 108, 120, 86, 3],
        ['tuck', -43, -22, 86, 45, 3], ['yoke', -50, -32, 104, 106, 3],
        ['inner', -25, -15, 50, 134, 3], ['band', -22, -27, 44, 32, 4],
        ['little', -9, -8, 18, 39, 4], ['ring', -9, -8, 18, 47, 4],
        ['middle', -9, -8, 18, 51, 4], ['index', -9, -8, 18, 48, 4],
        ['pad', -8, -5, 16, 26, 4],
        ['shell', -24, -14, 48, 56, 4], ['tendons', -21, -2, 42, 38, 4],
        ['creases', -21, -2, 42, 38, 4], ['opposable', -12, -9, 24, 42, 5],
        ['neck', -46, -72, 92, 90, 2]
    ]) add('arm-' + name, x, y, w, h, `<use href="#arm-${name}"/>`, density)
    // Keep pupils separate for gaze tracking.
    add('white', -48, -43, 96, 86, '<ellipse rx="43" ry="39" fill="url(#gil-sclera)"/>', 2)
    add('iris', -39, -46, 78, 91, '<g clip-path="url(#gil-iris-window)">' +
        use('pupil') + use('reflection') + '</g>', 2)
    add('lashes', -50, -54, 115, 104, use('lashes'), 2)
    add('closed', -47, -22, 94, 49, '<path d="M-38 2Q-3 22 35 2L44 -3Q42 5 34 10Q-9 30 -38 2Z" fill="#442426"/>', 2)
    add('wink', -48, -26, 104, 50, '<path d="M-38 10Q-13 -19 23 -9Q34 -5 48 -13L40 -3L52 -5Q45 5 33 6L41 13Q3 -6 -38 10Z" fill="#391e2a"/><path d="M-32 8Q-5 -5 24 3" stroke="#633346" fill="none" stroke-width="2.5"/>', 3)
    add('smile', -30, -10, 60, 34, '<path d="M-21 0Q0 14 21 0" stroke="#743838" stroke-width="6" stroke-linecap="round" fill="none"/>', 2)
    add('laugh', -33, -11, 66, 57, '<path d="M-25 -4Q0 2 25 -4Q19 32 0 31Q-20 30 -25 -4Z" fill="#a64546" stroke="#6c3233" stroke-width="4"/><path d="M-15 18Q0 6 15 18Q0 31 -15 18" fill="#ff9d90"/>', 2)

    const size = 2048
    const regions = {}
    let u = 4, v = 4, rowHeight = 0
    const art = pieces.sort((a, b) => b.h * b.density - a.h * a.density).map(({ name, x, y, w, h, content, density }) => {
        const width = w * density, height = h * density
        if (u + width + 4 > size) {
            u = 4
            v += rowHeight + 8
            rowHeight = 0
        }
        if (v + height + 4 > size) throw Error('Texture atlas is full')
        regions[name] = { x, y, w, h, u: u / size, v: v / size, du: width / size, dv: height / size }
        const group = `<g transform="translate(${u} ${v}) scale(${density}) translate(${-x} ${-y})">${content}</g>`
        u += width + 8
        rowHeight = Math.max(rowHeight, height)
        return group
    })
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${size}" height="${size}"><defs>${defs.join('')}</defs>${art.join('')}</svg>`
    return { svg: svg.replaceAll(' href=', ' xlink:href='), regions }
}
