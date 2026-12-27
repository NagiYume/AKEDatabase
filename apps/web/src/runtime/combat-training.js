import { gamePlainText } from './game-text.js'

export const trainingTables = ['CharBattleTagTable', 'CharId2DungeonIdTable', 'DungeonTable',
    'DungeonCharTutorialTable', 'DungeonCharTutorialStepTable']

const list = value => Array.isArray(value) ? value : []
const plain = ref => gamePlainText(window.AKEV3.text(ref, '')).trim()

// Identity is the explicit character -> training dungeon -> stage -> step
// chain. A shared icon, asset prefix or mention in another lesson is not a link.
export function trainingFor(id, tables, issue = () => {}) {
    const tags = []
    for (const key of list(tables.CharacterTable?.[id]?.charBattleTagIds)) {
        const name = plain(tables.CharBattleTagTable?.[key])
        if (name) tags.push({ key, name })
        else issue('missing-tag', 'CharBattleTagTable', key, id)
    }
    const result = { tags, stages: [], intro: '', dungeon: '' }
    const key = tables.CharId2DungeonIdTable?.[id]
    if (!key) return result
    const dungeon = tables.DungeonTable?.[key]
    if ((dungeon?.relatedCharId && dungeon.relatedCharId !== id) || (dungeon?.dungeonId && dungeon.dungeonId !== key)) {
        issue('conflicting-owner', 'DungeonTable', key, id)
        return result
    }
    result.dungeon = key
    if (!dungeon) issue('missing-training', 'DungeonTable', key, id)
    result.intro = plain(dungeon?.dungeonDesc)
    const stages = tables.DungeonCharTutorialTable?.[key]?.tutorialStageData
    if (!Array.isArray(stages)) issue('missing-training', 'DungeonCharTutorialTable', key, id)
    for (const [index, stage] of list(stages).entries()) {
        const steps = []
        let partial = false
        for (const ref of list(stage?.stepIds)) {
            const raw = tables.DungeonCharTutorialStepTable?.[ref]
            const label = plain(raw?.iconDesc)
            const instruction = plain(raw?.stepDesc)
            if (!instruction || raw.stepId && raw.stepId !== ref) {
                issue('missing-instruction', 'DungeonCharTutorialStepTable', ref, key)
                partial = true
                // Keep a gap: adjacent instructions cannot be joined across
                // a missing step and a partial chain is not an example combo.
                steps.push({ refs: [ref], missing: true })
                continue
            }
            const previous = steps.at(-1)
            if (previous?.instruction === instruction) {
                if (label && !previous.label.split(' → ').includes(label)) previous.label = [previous.label, label].filter(Boolean).join(' → ')
                previous.refs.push(ref)
            } else steps.push({ label, instruction, refs: [ref], icon: raw.stepIcon })
        }
        if (steps.length) result.stages.push({ number: stage.stage ?? index + 1, steps, partial })
    }
    return result
}

// Prefer a short example spanning multiple kinds of input. A repeated
// instruction is still one instruction, not a measured attack count.
export function featuredStage(stages) {
    let best = -1
    let score = -Infinity
    for (const [index, stage] of stages.entries()) {
        if (stage.partial) continue
        const kinds = new Set(stage.steps.map(item => item.label).filter(Boolean)).size
        const n = stage.steps.length
        const value = kinds * 3 + Math.min(n, 4) - Math.max(0, n - 5) * 2
        if (value >= score) { best = index; score = value }
    }
    return Math.max(best, 0)
}
