import { h, render } from 'vue'
import CombactViewer from '../CombactViewer.vue'
import CombactDirectory from '../CombactDirectory.vue'
import { catalogImagePath } from './ake-catalog.js'
import { combactEntryIssue } from './combat-entries.js'
import { trainingFor, trainingTables } from './combat-training.js'
import { gamePlainText } from './game-text.js'

const groupOrder = { 0: 0, 1: 1, 3: 2, 2: 3 }

function build(ctx) {
    const { CharGrowthTable, CharacterTable } = ctx.tables
    const rows = []
    for (const [id, growth] of Object.entries(CharGrowthTable)) {
        const issue = combactEntryIssue(id, growth)
        if (issue) {
            ctx.issue(issue, 'CharGrowthTable', id)
            continue
        }
        const character = CharacterTable[id]
        if (!character) ctx.issue('missing-reference', 'CharacterTable', id)
        const groups = Object.entries(growth.skillGroupMap || {}).map(([key, group]) => ({
            ...group, key, title: gamePlainText(ctx.text(group.name)) || (ctx.hidden() ? key : window.akeI18n.t('modules.combact.unnamedSkill')),
            iconPath: catalogImagePath('skillicon', group.icon),
            order: groupOrder[group.skillGroupType] ?? 4
        })).sort((a, b) => a.order - b.order)
        for (const group of groups) {
            if (!Array.isArray(group.skillIdList) || !group.skillIdList.length) ctx.issue('missing-actions', 'CharGrowthTable', id, group.key)
            if (group.order === 4) ctx.issue('unknown-type', 'CharGrowthTable', id, group.skillGroupType)
        }
        const training = trainingFor(id, ctx.tables, ctx.issue)
        rows.push({
            entityKind: 'character', rarity: Number(character?.rarity ?? growth.rarity) || 0,
            id, training, name: ctx.text(character?.name) || ctx.text(growth.name)
                || (ctx.hidden() ? id : window.akeI18n.t('modules.combact.unnamedOperator')), group: '',
            icon: catalogImagePath('charremoteicon', 'icon_' + id),
            search: [growth.engName, training.intro, ...training.tags.map(tag => tag.name),
                ...training.stages.flatMap(stage => stage.steps.flatMap(step => [step.label, step.instruction])),
                ...groups.map(group => group.title),
                ...groups.map(group => gamePlainText(ctx.text(group.desc)))].join(' '),
            groups, order: character?.sortOrder ?? Infinity,
            sources: [{ table: 'CharGrowthTable', key: id }]
        })
    }
    return rows.sort((a, b) => a.order - b.order)
}

export default function mountCombact() {
    let roster = []
    return window.AKECatalog.mount({
        id: 'combact', showRaw: false, primary: ['CharGrowthTable'],
        directoryComponent: CombactDirectory,
        tables: ['CharGrowthTable', 'CharacterTable', 'SkillPatchTable', 'CharacterPotentialTable', 'PotentialTalentEffectTable', ...trainingTables],
        optional: ['CharacterPotentialTable', 'PotentialTalentEffectTable', ...trainingTables],
        build(ctx) {
            roster = build(ctx)
            // Keep the original order for cross-operator examples.
            return [...roster].sort((a, b) => b.rarity - a.rarity)
        },
        render: () => '<div data-combact-viewer></div>',
        mountDetail(row, ctx, detail) {
            const root = detail.querySelector('[data-combact-viewer]')
            detail.scrollTop = 0
            render(h(CombactViewer, { row, roster, tables: ctx.tables, hidden: ctx.hidden(), issue: ctx.issue }), root)
            return () => render(null, root)
        }
    })
}
