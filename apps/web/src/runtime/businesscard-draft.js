import { reactive, watch } from 'vue'
import { chapters, chapterFields } from './businesscard-assets.js'

const key = 'ake.businesscard.profile.v1'

// The template defines allowed fields and their types. Slot records use slot numbers,
// while regions have stable game IDs so a table reorder keeps their edits attached.
function collectChanges(base, value, field) {
    if (base === null || typeof base !== 'object') return value === base ? undefined : value
    const changes = {}
    for (const [index, item] of Object.entries(base)) {
        const change = collectChanges(item, value[index], index)
        if (change !== undefined) changes[field === 'regions' ? item.id : index] = change
    }
    return Object.keys(changes).length ? changes : undefined
}

function restore(base, edits, field) {
    if (edits === undefined) return structuredClone(base)
    if (base === null) return typeof edits === 'string' ? edits : null
    if (typeof base !== 'object') return typeof edits === typeof base ? edits : base
    if (!edits || typeof edits !== 'object') return structuredClone(base)
    if (Array.isArray(base)) {
        return base.map((item, index) => restore(item, edits[field === 'regions' ? item.id : index]))
    }
    return Object.fromEntries(Object.entries(base).map(([name, value]) =>
        [name, restore(value, edits[name], name)]))
}

export function openCardDraft(defaults, context) {
    let edits
    try {
        edits = JSON.parse(localStorage.getItem(key))
    } catch (error) {
        context.issue('draft-read', 'businesscard', key, error.message)
    }
    function chapterDefaults(id) {
        const preset = chapters.find(chapter => chapter.id === id)
        return preset ? { ...defaults, ...chapterFields(preset, context) } : defaults
    }
    const profile = reactive(restore(chapterDefaults(edits?.chapterId), edits))
    let reported = false
    const stop = watch(profile, () => {
        const changes = collectChanges(chapterDefaults(profile.chapterId), profile) ?? {}
        if (profile.chapterId !== defaults.chapterId) changes.chapterId = profile.chapterId
        try {
            if (Object.keys(changes).length) localStorage.setItem(key, JSON.stringify(changes))
            else localStorage.removeItem(key)
            reported = false
        } catch (error) {
            if (!reported) context.issue('draft-write', 'businesscard', key, error.message)
            reported = true
        }
    }, { flush: 'sync' })
    return { profile, stop }
}
