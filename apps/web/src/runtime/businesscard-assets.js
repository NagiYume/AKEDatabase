import references from './businesscard-references.json'
import { buildCardLeft } from './businesscard-left.js'
import { prepareRightStyle } from './businesscard-right.js'

export const { chapters, motion } = references

function anchoredRect(rt, parent) {
    const { m_AnchorMin: lo, m_AnchorMax: hi, m_AnchoredPosition: pos, m_SizeDelta: size, m_Pivot: pivot } = rt
    return {
        x: parent.x + parent.w * lo.x + pos.x - size.x * pivot.x,
        y: parent.y + parent.h * (1 - hi.y) - pos.y - size.y * (1 - pivot.y),
        w: parent.w * (hi.x - lo.x) + size.x,
        h: parent.h * (hi.y - lo.y) + size.y
    }
}

// The panel's VerticalLayoutGroup controls the height and width of its active rows.
// Their serialized RectTransforms still contain the values from before layout.
function layoutRows(parent, children, group) {
    const pad = group.m_Padding
    const available = parent.h - pad.m_Top - pad.m_Bottom - group.m_Spacing * Math.max(0, children.length - 1)
    const sizes = children.map(child => {
        const layout = child.components.find(c => c?.m_Enabled && c.m_PreferredHeight !== undefined)
        const min = Math.max(0, layout?.m_MinHeight ?? 0)
        const preferred = Math.max(min, layout?.m_PreferredHeight ?? 0)
        const flex = Math.max(0, layout?.m_FlexibleHeight ?? 0)
        return { min, preferred, flex }
    })
    const total = key => sizes.reduce((sum, child) => sum + child[key], 0)
    const minimum = total('min'), preferred = total('preferred')
    // The banded backgrounds give surplus height to Center and Botom. Full-bleed
    // backgrounds have only an unsized Center and rely on the group's expansion.
    const requestedFlex = total('flex')
    const expandEvenly = !requestedFlex && group.m_ChildForceExpandHeight
    const flex = expandEvenly ? children.length : requestedFlex
    const between = preferred === minimum ? 0 : Math.max(0, Math.min(1, (available - minimum) / (preferred - minimum)))
    const extra = flex ? Math.max(0, available - preferred) / flex : 0
    let y = parent.y + pad.m_Top
    return sizes.map(size => {
        const h = size.min + (size.preferred - size.min) * between + extra * (expandEvenly ? 1 : size.flex)
        const rect = { x: parent.x + pad.m_Left, y, w: parent.w - pad.m_Left - pad.m_Right, h }
        y += h + group.m_Spacing
        return rect
    })
}

function backgroundLayers(doc, report) {
    const object = ref => doc.objects[ref?.m_PathID]?.data
    function readNode(rt) {
        const node = object(rt?.m_GameObject)
        if (!node?.m_IsActive || !rt.m_AnchorMin) return null
        return { rt, name: node.m_Name, components: node.m_Component.map(c => object(c.component)) }
    }
    const root = doc.objects[doc.root].data
    const transform = root.m_Component.map(c => object(c.component)).find(c => c?.m_AnchorMin)
    const layers = []
    function visit({ rt, name, components }, rect, clip) {
        const mask = components.find(c => c?.m_Enabled && c.m_Softness && c.m_Padding)
        if (mask) {
            const pad = mask.m_Padding
            clip = { x: rect.x + pad.x, y: rect.y + pad.w, w: rect.w - pad.x - pad.z, h: rect.h - pad.y - pad.w }
        }
        for (const data of components) {
            if (!data?.m_Enabled || !data.m_Sprite || !data.m_Color) continue
            const channels = ['r', 'g', 'b', 'a'].map(k => Math.min(255, Math.max(0, Math.round(data.m_Color[k] * 255))))
            const layer = { ...rect, clip, node: name, color: '#' + channels.map(v => v.toString(16).padStart(2, '0')).join('') }
            if (data.imgRefPath) {
                layer.path = data.imgRefPath.toLowerCase().replace(/^assets\/beyond\//, '').replace(/\.png$/, '')
            } else if (String(data.m_Sprite.m_PathID) !== '0') {
                const cab = data.m_Sprite.m_FileID ? doc.externals[data.m_Sprite.m_FileID - 1] : doc.cab
                const key = cab + ':' + data.m_Sprite.m_PathID
                layer.sprite = references.sprites[key]
                if (!layer.sprite) {
                    report('missing-prefab-sprite', key)
                    continue
                }
            }
            const source = layer.path || layer.sprite
            if (data.m_Type === 1) layer.slice = references.borders[source]
            if (data.m_Type === 2) layer.tile = references.tiles[source]
            layer.flipX = rt.m_LocalScale.x < 0
            layer.flipY = rt.m_LocalScale.y < 0
            layer.rotate = -2 * Math.atan2(rt.m_LocalRotation.z, rt.m_LocalRotation.w) * 180 / Math.PI
            layer.pivot = [100 * rt.m_Pivot.x, 100 * (1 - rt.m_Pivot.y)]
            layers.push(layer)
        }
        // The content branch is rendered by the editable foreground.
        const children = rt.m_Children.map(ref => readNode(object(ref))).filter(child => child && child.name !== 'ContentNode')
        const group = components.find(c => c?.m_Enabled && c.m_ChildControlHeight && c.m_ChildControlWidth)
        const rows = group && layoutRows(rect, children, group)
        children.forEach((child, i) => visit(child, rows ? rows[i] : anchoredRect(child.rt, rect), clip))
    }
    const panel = readNode(transform)
    if (panel) visit(panel, { x: 0, y: 0, w: 2400, h: 1350 }, null)
    if (!layers.some(layer => layer.node === 'ThemeBgImg')) report('unmapped-prefab', doc.asset)
    return layers
}

export async function loadCardPrefab(panel, signal, report) {
    if (!/^[a-z0-9_]+$/i.test(panel || '')) throw new Error('无效的主题面板名称')
    const path = 'assets/beyond/' + parts + panel.toLowerCase() + '.prefab'
    const source = await window.akeDataSource.ready
    const file = path + '.json'
    const url = new URL(window.akeDataSource.resolveUrl('/public/Prefab/' + file), window.location.href)
    if (!source.debugMode) {
        const record = (await window.akeAssetIndex.ready).prefabData?.files?.[file]
        if (!record) throw new Error('资产索引缺少 ' + file)
        url.searchParams.set('v', record.version)
        url.searchParams.set('md5', record.md5)
    }
    const response = await fetch(url, { signal })
    if (!response.ok) throw new Error('HTTP ' + response.status)
    const doc = await response.json()
    if (doc.asset !== path || !doc.objects?.[doc.root]) throw new Error('Prefab 根节点或资源路径不匹配')
    return { background: backgroundLayers(doc, report), left: buildCardLeft(doc, report), rightStyle: prepareRightStyle(doc) }
}

const assetRoot = '/public/images/assets/beyond/'
export const sprites = 'dynamicassets/gameplay/ui/sprites/'
export const parts = 'dynamicassets/gameplay/ui/prefabs/friend/friendbusinesscard/'
export const tr = key => window.akeI18n.t('cardEditor.' + key)

export function asset(path) {
    if (!path) return undefined
    const url = assetRoot + path.toLowerCase() + '.png'
    return window.akeDataSource?.resolveUrl(url) || url
}

export function chapterFields(chapter, context) {
    const text = key => context.text(context.tables.TextTable[key])
    return {
        chapterId: chapter.id, chapterIcon: chapter.icon || 'chapter_main_icon_01',
        chapterBg: chapter.bgIcon || 'chapter_main_bg_icon_01', chapter: text(chapter.episodeName),
        progress: [text(chapter.chapterNum), text(chapter.episodeNum)].filter(Boolean).join(' — ')
    }
}
