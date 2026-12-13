// Regenerate only after changing the drawings, atlas layout or resting pose.
// Run with sharp available to this tool. The site only loads static assets.
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { makeAtlas } from './atlas.mjs'
import { createMotion, createRig } from '../../apps/web/src/gilberta/rig.mjs'
import { renderPixels, texture } from '../../apps/web/src/gilberta/raster.mjs'

const asset = name => new URL('../../apps/web/src/assets/gilberta-' + name, import.meta.url)

export async function generateAssets(sharp) {
    const { svg, regions } = makeAtlas()
    const sheet = await sharp(Buffer.from(svg)).resize(1792).webp({ quality: 95, alphaQuality: 100 }).toBuffer()
    const { data, info } = await sharp(sheet).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const atlas = texture(new Uint8ClampedArray(data), info.width)
    const pose = createMotion()(0, 0, { actionTime: 0 })
    const frame = createRig(regions)(pose)
    const width = 960
    const pixels = new Uint8ClampedArray(width * width * 4)
    renderPixels(frame, atlas, pixels, width)
    const still = await sharp(pixels, { raw: { width, height: width, channels: 4 } })
        .resize(480).webp({ quality: 94 }).toBuffer()
    writeFileSync(asset('sheet.webp'), sheet)
    writeFileSync(asset('rest.webp'), still)
    writeFileSync(asset('regions.json'), JSON.stringify(regions, null, 2) + '\n')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    await generateAssets((await import('sharp')).default)
}
