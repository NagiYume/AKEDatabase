// Shared CPU renderer for the homepage, offline player and frame export.
// The canvas is square. All hit tests and artwork use the seat as the origin.
export const cameras = {
    full: { span: 1660, x: 0, y: -240 },
    arms: { span: 912, x: 0, y: -174 },
    right: { span: 572, x: -222, y: -182 },
    hand: { span: 170, x: -90, y: -35 },
    left: { span: 572, x: 222, y: -182 }
}

// Premultiplied texels prevent pale fringes on hair and other cut-out edges.
export function texture(data, width) {
    for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3] / 255
        data[i] *= a
        data[i + 1] *= a
        data[i + 2] *= a
    }
    return { data, width }
}

export function renderPixels(frame, atlas, pixels, width, wire = false, camera = cameras.full) {
    const { vertices: v, indices, depth } = frame
    // Only the rotating gloves intersect in depth. All other artwork keeps
    // its authored draw order. Reuse one scratch buffer for both canvases.
    if (!atlas.z || atlas.z.length < width * width) atlas.z = new Float32Array(width * width)
    else atlas.z.fill(0, 0, width * width)
    const { data, width: size } = atlas
    const scale = width / camera.span
    const left = width * .5 - .5 - camera.x * scale
    const top = width * .5 - .5 - camera.y * scale
    pixels.fill(0)
    for (let idx = 0; idx < indices.length; idx += 3) {
        const a = indices[idx] * 6, b = indices[idx + 1] * 6, c = indices[idx + 2] * 6
        const opacityA = v[a+5], opacityB = v[b+5], opacityC = v[c+5]
        if (!(opacityA || opacityB || opacityC)) continue
        const za = depth[indices[idx]]
        const zb = za && depth[indices[idx + 1]], zc = za && depth[indices[idx + 2]]
        const x0 = v[a] * scale + left, y0 = v[a+1] * scale + top
        const bx = (v[b] - v[a]) * scale, by = (v[b+1] - v[a+1]) * scale
        const cx = (v[c] - v[a]) * scale, cy = (v[c+1] - v[a+1]) * scale
        const area = bx * cy - cx * by
        if (Math.abs(area) < .0001) continue
        const xmin = Math.max(0, Math.ceil(x0 + Math.min(0, bx, cx)))
        const xmax = Math.min(width - 1, Math.floor(x0 + Math.max(0, bx, cx)))
        const ymin = Math.max(0, Math.ceil(y0 + Math.min(0, by, cy)))
        const ymax = Math.min(width - 1, Math.floor(y0 + Math.max(0, by, cy)))
        if (xmin > xmax || ymin > ymax) continue
        const u0 = v[a+2] * size - .5, v0 = v[a+3] * size - .5
        const ub = (v[b+2] - v[a+2]) * size, vb = (v[b+3] - v[a+3]) * size
        const uc = (v[c+2] - v[a+2]) * size, vc = (v[c+3] - v[a+3]) * size
        const dx = cy / area, dy = -cx / area, ex = -by / area, ey = bx / area
        const ew = wire ? .62 * Math.hypot(dx, dy) : 0
        const fw = wire ? .62 * Math.hypot(ex, ey) : 0
        const gw = wire ? .62 * Math.hypot(dx + ex, dy + ey) : 0
        for (let y = ymin; y <= ymax; y++) {
            let l = (xmin - x0) * dx + (y - y0) * dy
            let r = (xmin - x0) * ex + (y - y0) * ey
            for (let x = xmin; x <= xmax; x++, l += dx, r += ex) {
                if (l < 0 || r < 0 || l + r > 1) continue
                const u = u0 + ub * l + uc * r, w = v0 + vb * l + vc * r
                const tx = u | 0, ty = w | 0
                const tl = (ty * size + tx) * 4, bl = tl + size * 4
                const s = u - tx, t = w - ty
                const nw = (1-s)*(1-t), ne = s*(1-t), sw = (1-s)*t, se = s*t
                const opacity = opacityA + (opacityB-opacityA)*l + (opacityC-opacityA)*r
                const alpha = (data[tl+3]*nw + data[tl+7]*ne + data[bl+3]*sw + data[bl+7]*se) * opacity
                if (alpha < .5) continue
                if (za) {
                    const z = za * (1-l-r) + zb * l + zc * r
                    const offset = y * width + x
                    if (z < atlas.z[offset]) continue
                    if (alpha >= 127) atlas.z[offset] = z
                }
                const o = (y * width + x) * 4
                const behind = pixels[o+3] * (1 - alpha / 255)
                const combined = alpha + behind
                const light = v[a+4] * (1-l-r) + v[b+4] * l + v[c+4] * r
                const stroke = wire && (l < ew || r < fw || 1-l-r < gw)
                for (let k = 0; k < 3; k++) {
                    const sample = data[tl+k]*nw + data[tl+k+4]*ne + data[bl+k]*sw + data[bl+k+4]*se
                    let color = sample * light * 255 * opacity
                    if (stroke) color = color * .39 + (k === 0 ? 39 : k === 1 ? 244 : 218) * alpha * .61
                    pixels[o+k] = (color + pixels[o+k] * behind) / combined
                }
                pixels[o+3] = combined
            }
        }
    }
}
