import sprites from './businesscard-left-sprites.json'

const groupNames = new Set(['PersonalInfoNode', 'ProcessNode', 'PersonalCollectionNode', 'RegionalNode'])
const textNodes = new Set(['AgentNumTxt', 'AgentText', 'RegionalText', 'PlayerUidTxt', 'NameTxt', 'remarkTxt',
    'EmploymentText', 'EmploymentNumTxt', 'MapNameTxt', 'MapDetailsTxt', 'PowerText', 'AdventureLevelTxt'])
const variableImages = new Set(['EmploymentbgImage', 'EmploymentNumbgImage', 'EmploymentIconImag'])
const identityImages = /^(?:DesImage|HeadDecoNode\/|LineDecoNode\/|RightBtnNode\/BtnOther\/(?:OtherImage|Circle\d*)$|CommonPlayerHead\/AnimRoot\/Head(?:Shadow|Bg)$|EmploymentNode\/EmploymentIconImage$)/

function rgba(c) {
    return '#' + ['r', 'g', 'b', 'a'].map(key => Math.round(c[key] * 255).toString(16).padStart(2, '0')).join('')
}

// Unity RectTransform sizes are in the parent's local units; scale around the pivot before visiting children.
function childRect(rt, p) {
    const { m_AnchorMin: lo, m_AnchorMax: hi, m_AnchoredPosition: pos, m_SizeDelta: d, m_Pivot: pivot, m_LocalScale: scale } = rt
    const w = p.w * (hi.x - lo.x) + d.x
    const h = p.h * (hi.y - lo.y) + d.y
    return {
        x: p.x + p.sx * (p.w * lo.x + pos.x - d.x * pivot.x + w * (1 - scale.x) * pivot.x),
        y: p.y + p.sy * (p.h * (1 - hi.y) - pos.y - d.y * (1 - pivot.y) + h * (1 - scale.y) * (1 - pivot.y)),
        w, h, sx: p.sx * scale.x, sy: p.sy * scale.y
    }
}

export function buildCardLeft(doc, report = () => {}) {
    const groups = {}, colors = {}, cells = []
    const get = ptr => doc.objects[ptr?.m_PathID]?.data
    function visit(group, rt, parent, path, target) {
        const go = get(rt.m_GameObject)
        if (!go?.m_IsActive) return
        const name = go.m_Name
        const rect = childRect(rt, parent)
        const w = rect.w * rect.sx, h = rect.h * rect.sy
        const isCell = name === 'FriendBusinessCardRegionalCell'
        if (isCell) {
            target = []
            cells.push(target)
            rect.x = rect.y = 0 // HorizontalLayoutGroup positions the instances at runtime.
        }
        if (name === 'Light' || name.includes('RedDot') || name.includes('KeyHint')) return
        for (const { component } of go.m_Component) {
            const c = get(component)
            if (!c?.m_Enabled) continue
            if (c.m_fontColor && textNodes.has(name)) colors['--bc-' + name] = rgba(c.m_fontColor)
            if (!c.m_Sprite || !c.m_Color) continue
            if (variableImages.has(name)) colors['--bc-' + name] = rgba(c.m_Color)
            if (group === 'PersonalInfoNode' && !identityImages.test(path)) continue
            if (group === 'ProcessNode' && (path.includes('/Mask2d') || name === 'IconExploreImg')) continue
            if (group === 'RegionalNode' && name === 'IconImg') continue
            const source = c.imgRefPath?.toLowerCase().replace(/^assets\/beyond\//, '').replace(/\.png$/, '')
            const { m_FileID, m_PathID } = c.m_Sprite
            const ref = sprites[(m_FileID ? doc.externals[m_FileID - 1] : doc.cab) + ':' + m_PathID]
            if (!source && !ref && String(m_PathID) !== '0') {
                report('missing-left-sprite', path)
                continue
            }
            const width = Math.abs(w), height = Math.abs(h)
            if (!width || !height) continue
            const layer = {
                node: name, x: rect.x + Math.min(w, 0), y: rect.y + Math.min(h, 0), w: width, h: height,
                color: rgba(c.m_Color), path: source, sprite: ref?.sprite, flipX: w < 0, flipY: h < 0, pivot: [50, 50],
                rotate: -2 * Math.atan2(rt.m_LocalRotation.z, rt.m_LocalRotation.w) * 180 / Math.PI
            }
            if (c.m_Type === 1 && ref?.slice) layer.slice = ref.slice
            if (c.m_Type === 2 && ref?.tile) layer.tile = ref.tile
            target.push(layer)
        }
        for (const child of rt.m_Children) {
            const next = get(child)
            if (next?.m_AnchorMin) visit(group, next, rect, path + '/' + get(next.m_GameObject)?.m_Name, target)
        }
    }
    for (const entry of Object.values(doc.objects)) {
        if (entry.type !== 'RectTransform') continue
        const root = entry.data
        const group = get(root.m_GameObject)?.m_Name
        if (!groupNames.has(group)) continue
        groups[group] = []
        const parent = { x: 0, y: 0, w: root.m_SizeDelta.x, h: root.m_SizeDelta.y, sx: 1, sy: 1 }
        for (const ptr of root.m_Children) {
            const child = get(ptr)
            if (child?.m_AnchorMin) visit(group, child, parent, get(child.m_GameObject).m_Name, groups[group])
        }
    }
    return { groups, colors, cells }
}
