function rgba({ r, g, b, a }) {
    const rgb = [r, g, b].map(value => Math.round(value * 255))
    return `rgba(${rgb.join(',')},${a})`
}

// MedalGroup uses a horizontal scroll list of overlapping 114-unit cells.
// MedalSlotHolder moves the second slot down to produce the staggered row.
export function prepareRightStyle(doc) {
    const styles = { medals: {}, operators: {}, signature: {}, closed: {} }
    for (const object of Object.values(doc.objects)) {
        if (object.type !== 'GameObject' || !object.data) continue
        const go = object.data
        if (!['slotList', 'TextName', 'RoleDisplayText', 'SignTxt', 'Blocks2Image'].includes(go.m_Name)) continue
        const components = go.m_Component.map(({ component }) => doc.objects[component.m_PathID]?.data)
        if (go.m_Name === 'slotList') {
            const list = components.find(component => component?._cellTemplate)
            const cell = doc.objects[list?._cellTemplate.m_PathID]?.data
            if (cell?.m_Name !== 'MainMedalSlot') continue
            const cellComponents = cell.m_Component.map(({ component }) => doc.objects[component.m_PathID]?.data)
            const size = cellComponents.find(component => component?.m_SizeDelta)?.m_SizeDelta
            const config = cellComponents.find(component => component?.itemList)?.itemList
            if (!size || !config) continue
            const step = size.x + list._space.x
            const offset = key => config.find(item => item.name === key)?.vector2Value
            const odd = offset('HOLDER_POS_ODD'), even = offset('HOLDER_POS_EVEN')
            if (!odd || !even) continue
            Object.assign(styles.medals, {
                '--slot-width': size.x, '--slot-height': size.y, '--slot-column': step * 2,
                '--slot-stagger-x': step + even.x - odd.x, '--slot-stagger-y': odd.y - even.y,
                '--slot-padding': list._padding.left
            })
        } else if (go.m_Name === 'Blocks2Image') {
            const tint = components.find(component => component?.m_Enabled && component.m_Sprite)?.m_Color
            if (tint) styles.closed.color = rgba(tint)
        } else {
            const label = components.find(component => component?.m_fontColor)
            if (!label) continue
            const section = { TextName: 'medals', RoleDisplayText: 'operators', SignTxt: 'signature' }[go.m_Name]
            styles[section]['--card-label-color'] = rgba(label.m_fontColor)
        }
    }
    return styles
}
