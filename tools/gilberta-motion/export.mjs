// Run from the repository root with node tools/gilberta-motion/export.mjs [output.html]
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { makeAtlas } from './atlas.mjs'

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8')
const runtime = name => read('../../apps/web/src/gilberta/' + name + '.mjs')
const moduleURL = code => JSON.stringify('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
const uri = (mime, content) => 'data:image/' + mime + ';base64,' + Buffer.from(content).toString('base64')

export async function exportPreview(filename, rasterize) {
    if (!/\.html?$/i.test(filename)) throw Error('Choose an HTML output file')
    const { svg, regions } = makeAtlas()
    const atlas = rasterize ? uri('png', await rasterize(svg)) : uri('svg+xml', svg)
    const style = read('lab.css').replace('$STAGE', () => uri('svg+xml', read('stage.svg')))
    // Keep the same module dependencies as the homepage even over file://.
    const embed = name => moduleURL(runtime(name).replace(/'\.\/(\w+)\.mjs'/g, (_, dependency) => embed(dependency)))
    const player = read('player.js').replace(/'\.\.\/\.\.\/apps\/web\/src\/gilberta\/(\w+)\.mjs'/g, (_, name) => embed(name))
    const script = player + `
startPreview(${JSON.stringify(regions)}).catch(error => {
    document.getElementById('hint').textContent = '载入失败，请用新版浏览器打开本地 HTML 文件。'
    console.error(error)
})`
    const html = read('preview.html')
        .replace('/* lab.css */', () => style)
        .replace('$ATLAS', () => atlas)
        .replace('/* player */', () => script)
    writeFileSync(filename, html)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    await exportPreview(process.argv[2] || 'gilberta-preview.html')
}
