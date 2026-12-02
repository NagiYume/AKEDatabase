<script setup>
import { computed, ref } from 'vue'
import BusinesscardPreview from './BusinesscardPreview.vue'
import { tr, chapterFields, chapters as chapterRecords } from './runtime/businesscard-assets.js'
import { cnRange, formatCnRange } from './runtime/game-time.js'

const props = defineProps({ row: Object, profile: Object, context: Object })
const c = props.context
const p = props.profile
const t = c.tables
const expanded = ref(!!props.row.expanded)
const compare = ref(false)
const itemOptions = table => Object.entries(table)
    .sort(([,a], [,b]) => a.sort - b.sort)
    .map(([id, row]) => ({ id, label: c.name(t.ItemTable[row.itemId]?.name, id) }))
const namedOptions = (table, field) => Object.entries(table)
    .map(([id, row]) => ({ id, label: c.name(row[field], id) }))
const chapters = chapterRecords.map(chapter => chapterFields(chapter, c))
const avatars = itemOptions(t.UserAvatarTable)
const frames = itemOptions(t.UserAvatarTableFrame)
function unownedPeriod(itemId) {
    const item = t.ItemTable[itemId]
    if (item?.notObtainShow || !item?.notObtainShowTimeId) return ''
    const { open, close } = cnRange(t.TimeRangeTable, item.notObtainShowTimeId)
    return (open || close) ? formatCnRange(open, close) : ''
}
const themePeriod = computed(() => unownedPeriod(props.row.itemId))
const avatarPeriod = computed(() => unownedPeriod(t.UserAvatarTable[p.avatar]?.itemId))
const framePeriod = computed(() => unownedPeriod(t.UserAvatarTableFrame[p.frame]?.itemId))
const characters = namedOptions(t.CharacterTable, 'name')
const achievements = namedOptions(t.AchievementTable, 'name')
const seasons = namedOptions(t.SeasonTowerTable, 'name')
const contracts = Object.keys(t.ActivityContingencyContractTable).map(id => ({id, label: c.name(t.ActivityTable[id]?.name, id)}))
const ranks = namedOptions(t.SeasonTowerRankTable, 'rankName')
const levels = Object.keys(t.CharLevelUpTable).map(Number).sort((a,b) => a-b)
const potentials = Array.from({ length: t.GlobalConst.charMaxPotentialLevel + 1 }, (_,i) => i)
const seasonText = computed({
    get: () => p.season ?? seasons.find(s => s.id === p.seasonId)?.label ?? '',
    set: value => { p.season = value }
})
const rankText = computed({
    get: () => p.rank ?? ranks.find(s => s.id === p.rankId)?.label ?? '',
    set: value => { p.rank = value }
})
function chooseOperator(index, id) {
    const slot = p.operators[index]
    const existing = id ? p.operators.findIndex(other => other.id === id) : -1
    if (existing >= 0 && existing !== index) {
        // Move both characters with their own level and potential.
        p.operators[index] = p.operators[existing]
        p.operators[existing] = slot
    } else {
        slot.id = id
    }
    p.operators = [...p.operators.filter(other => other.id), ...p.operators.filter(other => !other.id)]
}
function changeMedal(slot) {
    const row = t.AchievementTable[slot.id]
    slot.level = row?.levelInfos?.[row.initLevel] ? row.initLevel : Number(Object.keys(row?.levelInfos ?? {})[0] ?? 1)
    slot.plated = false
}
</script>

<template>
    <div class="businesscard-editor">
        <div class="businesscard-editor__toolbar">
            <button class="ake-ui-button" type="button" :disabled="compare" @click="expanded = !expanded">{{ tr(expanded ? 'collapse' : 'expand') }}</button>
            <label><input type="checkbox" v-model="compare"> {{ tr('compare') }}</label>
            <span v-if="themePeriod" class="ake-ui-card__meta">{{ tr('themeUnownedVisible') }} · {{ themePeriod }}</span>
            <span v-for="season in row.passSeasons" :key="season.id" class="ake-ui-card__meta">{{ tr('passSeason') }} · {{ season.name }}<template v-if="season.time"> · {{ season.time }}</template></span>
        </div>
        <div class="businesscard-preview">
            <BusinesscardPreview v-for="open in (compare ? [true, false] : [expanded])" :key="compare ? String(open) : 'preview'"
                :row="row" :context="context" :profile="p" :expanded="open" :caption="compare"
                :season="seasonText" :rank="rankText" @toggle="expanded = !expanded" />
        </div>
        <details class="ake-ui-section" open>
            <summary class="ake-ui-section__title">{{ tr('profile') }}</summary>
            <div class="businesscard-editor__fields">
                <label>{{ tr('avatar') }}<select v-model="p.avatar" class="ake-ui-input"><option v-for="o in avatars" :key="o.id" :value="o.id">{{ o.label }}</option></select><small v-if="avatarPeriod">{{ tr('unownedVisible') }} · {{ avatarPeriod }}</small></label>
                <label>{{ tr('frame') }}<select v-model="p.frame" class="ake-ui-input"><option value="">{{ tr('none') }}</option><option v-for="o in frames" :key="o.id" :value="o.id">{{ o.label }}</option></select><small v-if="framePeriod">{{ tr('unownedVisible') }} · {{ framePeriod }}</small></label>
                <label v-for="key in ['nickname','shortId','remark','psName','uid','birthday','joining','authority','exploration','chapter','progress','agents','weapons','docs','signature']" :key="key">
                    {{ tr(key) }}<input class="ake-ui-input" v-model="p[key]">
                </label>
                <label>{{ tr('chapterPreset') }}<select class="ake-ui-input" :value="p.chapterId" @change="Object.assign(p, chapters.find(ch => ch.chapterId === $event.target.value))">
                    <option v-for="ch in chapters" :key="ch.chapterId" :value="ch.chapterId">{{ ch.progress }} · {{ ch.chapter }}</option>
                </select></label>
                <label><span>{{ tr('dateDisplay') }}</span><select class="ake-ui-input" v-model="p.birthdayVisible"><option :value="true">{{ tr('birthday') }}</option><option :value="false">{{ tr('joining') }}</option></select></label>
            </div>
        </details>
        <details class="ake-ui-section">
            <summary class="ake-ui-section__title">{{ tr('operators') }}</summary>
            <fieldset v-for="(slot, i) in p.operators" :key="i" class="businesscard-editor__fields">
                <legend>{{ tr('slot') }} {{ i + 1 }}</legend>
                <label>{{ tr('operator') }}<select class="ake-ui-input" :value="slot.id" @change="chooseOperator(i, $event.target.value)"><option value="">{{ tr('none') }}</option><option v-for="o in characters" :key="o.id" :value="o.id">{{ o.label }}</option></select></label>
                <label>{{ tr('level') }}<select class="ake-ui-input" v-model="slot.level" :disabled="!slot.id"><option v-for="level in levels" :key="level" :value="level">{{ level }}</option></select></label>
                <label>{{ tr('potential') }}<select class="ake-ui-input" v-model="slot.potential" :disabled="!slot.id"><option v-for="n in potentials" :key="n" :value="n">{{ n }}</option></select></label>
            </fieldset>
        </details>
        <details class="ake-ui-section">
            <summary class="ake-ui-section__title">{{ tr('medals') }}</summary>
            <fieldset v-for="(slot,i) in p.medals" :key="i" class="businesscard-editor__fields">
                <legend>{{ tr('slot') }} {{ i+1 }}</legend>
                <label>{{ tr('medal') }}<select class="ake-ui-input" v-model="slot.id" @change="changeMedal(slot)"><option value="">{{ tr('none') }}</option><option v-for="o in achievements" :key="o.id" :value="o.id">{{ o.label }}</option></select></label>
                <label>{{ tr('level') }}<select class="ake-ui-input" v-model="slot.level" :disabled="!slot.id"><option v-for="(_,level) in t.AchievementTable[slot.id]?.levelInfos" :key="level" :value="Number(level)">{{ level }}</option></select></label>
                <label><span>{{ tr('plated') }}</span><input type="checkbox" v-model="slot.plated" :disabled="!t.AchievementTable[slot.id]?.canBePlated"></label>
            </fieldset>
        </details>
        <details class="ake-ui-section">
            <summary class="ake-ui-section__title">{{ tr('regions') }} · {{ tr('tower') }}</summary>
            <fieldset v-for="region in p.regions" :key="region.id" class="businesscard-editor__fields">
                <legend>{{ c.name(t.DomainDataTable[region.id].domainName, region.id) }}</legend>
                <label>{{ tr('region') }}<input class="ake-ui-input" v-model="region.name"></label>
                <label>{{ tr('level') }}<input class="ake-ui-input" v-model="region.level"></label>
                <label><span>{{ tr('visible') }}</span><input type="checkbox" v-model="region.visible"></label>
            </fieldset>
            <div class="businesscard-editor__fields">
                <label>{{ tr('season') }}<select class="ake-ui-input" v-model="p.seasonId" @change="p.season = null"><option value="">{{ tr('none') }}</option><option v-for="o in seasons" :key="o.id" :value="o.id">{{ o.label }}</option></select></label>
                <label>{{ tr('rank') }}<select class="ake-ui-input" v-model="p.rankId" @change="p.rank = null"><option v-for="o in ranks" :key="o.id" :value="o.id">{{ o.label }}</option></select></label>
                <label>{{ tr('seasonText') }}<input class="ake-ui-input" v-model="seasonText"></label>
                <label>{{ tr('contract') }}<select class="ake-ui-input" v-model="p.contractId"><option value="">{{ tr('none') }}</option><option v-for="o in contracts" :key="o.id" :value="o.id">{{ o.label }}</option></select></label>
                <label>{{ tr('contractScore') }}<input class="ake-ui-input" v-model="p.contractScore" :disabled="!p.contractId"></label>
                <label>{{ tr('rankText') }}<input class="ake-ui-input" v-model="rankText"></label>
            </div>
        </details>
        <details class="ake-ui-section">
            <summary class="ake-ui-section__title">{{ tr('captions') }}</summary>
            <div class="businesscard-editor__fields"><label v-for="(_,key) in p.labels" :key="key">{{ tr(key) }}<input class="ake-ui-input" v-model="p.labels[key]"></label></div>
        </details>
    </div>
</template>
