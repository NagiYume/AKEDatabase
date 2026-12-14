import { h, render } from 'vue'
import CombactViewer from '../CombactViewer.vue'
import { catalogImagePath } from './ake-catalog.js'
import { visibleCombatSkill } from './combat-sources.js'
import { gamePlainText } from './game-text.js'

const groupOrder = { 0: 0, 1: 1, 3: 2, 2: 3 }

function build(ctx) {
    const { CharGrowthTable, CharacterTable } = ctx.tables
    const rows = []
    for (const [id, growth] of Object.entries(CharGrowthTable)) {
        if (!visibleCombatSkill({ id }, ctx.hidden())) {
            ctx.issue('excluded', 'CharGrowthTable', id)
            continue
        }
        const character = CharacterTable[id]
        if (!character) ctx.issue('missing-reference', 'CharacterTable', id)
        const groups = Object.entries(growth.skillGroupMap || {}).map(([key, group]) => ({
            ...group, key, title: gamePlainText(ctx.name(group.name, key)),
            iconPath: catalogImagePath('skillicon', group.icon),
            order: groupOrder[group.skillGroupType] ?? 4
        })).sort((a, b) => a.order - b.order)
        if (!groups.length) {
            ctx.issue('missing-group', 'CharGrowthTable', id)
            continue
        }
        for (const group of groups) {
            if (!Array.isArray(group.skillIdList) || !group.skillIdList.length) ctx.issue('missing-actions', 'CharGrowthTable', id, group.key)
            if (group.order === 4) ctx.issue('unknown-type', 'CharGrowthTable', id, group.skillGroupType)
        }
        rows.push({
            id, name: ctx.text(character?.name) || ctx.name(growth.name, id), group: '',
            icon: catalogImagePath('charremoteicon', 'icon_' + id),
            search: [growth.engName, ...groups.map(group => group.title)].join(' '),
            groups, order: character?.sortOrder ?? Infinity,
            sources: [{ table: 'CharGrowthTable', key: id }]
        })
    }
    return rows.sort((a, b) => a.order - b.order)
}

export default function mountCombact() {
    return window.AKECatalog.mount({
        id: 'combact', showRaw: false, primary: ['CharGrowthTable'],
        tables: ['CharGrowthTable', 'CharacterTable', 'SkillPatchTable', 'CharacterPotentialTable', 'PotentialTalentEffectTable'],
        optional: ['CharacterPotentialTable', 'PotentialTalentEffectTable'],
        build,
        render: () => '<div data-combact-viewer></div>',
        mountDetail(row, ctx, detail) {
            const root = detail.querySelector('[data-combact-viewer]')
            detail.scrollTop = 0
            render(h(CombactViewer, { row, tables: ctx.tables, hidden: ctx.hidden(), issue: ctx.issue }), root)
            return () => render(null, root)
        }
    })
}
