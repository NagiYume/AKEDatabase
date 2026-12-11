<script setup>
import { computed, reactive, ref, onMounted, onBeforeUnmount, watch, useId } from 'vue'
import AkeIcon from './AkeIcon.vue'
import { asset, sprites, parts, tr, motion } from './runtime/businesscard-assets.js'
import BusinesscardFooter from './BusinesscardFooter.vue'
import layouts from './runtime/businesscard-layout.json'

const props = defineProps({ row: Object, context: Object, profile: Object, expanded: Boolean, caption: Boolean, season: String, rank: String })
defineEmits(['toggle'])
const p = props.profile
const t = props.context.tables
const sprite = path => asset(sprites + path)
const part = path => asset(parts + path)
const unit = n => 'calc(' + n + ' * var(--unit))'
const color = value => /^[0-9a-f]{6}$/i.test(value) ? '#' + value : undefined
const operators = computed(() => p.operators.map(slot => {
    const char = t.CharacterTable[slot.id]
    const profession = t.CharProfessionTable[char?.profession]?.iconId
    const element = t.CharTypeTable[char?.charTypeId]
    return { ...slot, name: char ? props.context.name(char.name, slot.id) : '',
        color: color(t.RarityColorTable[char?.rarity]?.color),
        profession: profession && sprite('charprofessionicon/' + profession + '_s'),
        element: element?.icon && sprite('elementicon/' + element.icon), elementColor: color(element?.color) }
}))
const missingPortraits = reactive(new Set())
function portraitUnavailable(id) {
    missingPortraits.add(id)
    props.context.issue('missing-portrait', 'CharacterTable', id, 'CharIcon/icon_' + id)
}
const contractTier = computed(() => {
    const cfg = t.ActivityContingencyContractTable[p.contractId]
    if (!cfg || !(Number(p.contractScore) > 0)) return ''
    const tier = cfg.rangeArray.filter(threshold => Number(p.contractScore) >= threshold).length
    return ['low', 'middle', 'high'][tier] || ''
})
const potentialLines = [[8.8,150.7,-144],[2.4,156.4,-216],[5.8,164.3,-288],[14.4,163.5,0],[16.2,155.1,-72]]
const collection = ['agents','weapons','docs']
const leftGroups = computed(() => props.row.left?.groups ?? layouts.layers)
function leftLayerStyle(layer) {
    const regionalMask = layer.node === 'RegionaldecoImage'
    if (layer.tile) return {
        ...layerRect(layer), backgroundColor: layer.color,
        maskImage: 'url("' + part(layer.sprite) + '")',
        maskSize: layer.tile.map(unit).join(' '), maskRepeat: 'repeat'
    }
    if (regionalMask || layer.sprite === 'common_deco_white') {
        return { ...layerRect(layer), backgroundColor: layer.color,
            maskImage: 'url("' + part(layer.sprite) + '")', maskSize: '100% 100%' }
    }
    return layerStyle(layer)
}
function copyUid() {
    navigator.clipboard?.writeText(p.uid).catch(() => {})
}
const count = value => /^\d$/.test(value) ? '0' + value : value
const rankImage = computed(() => t.SeasonTowerRankTable[p.rankId]?.tagSmallPic)
// The SS graphic in SeasonTowerTag overrides rank 6's regular S tagPic.
const bannerImage = computed(() => p.rankId === '6' ? 'tag_seasontower_splus' : t.SeasonTowerRankTable[p.rankId]?.tagPic)
const medalIcon = slot => slot.id ? sprite('medalicon/' + slot.id + '_lv' + String(slot.level).padStart(2,'0') + (slot.plated ? '_plating' : '')) : part('achievement_slot_deco01')
const partBackground = name => ({ backgroundImage: 'url(' + part(name) + ')' })
const arrow = part('btn_icon_commom_onwards')
const frame = ref(null)
const previewDialog = ref(null)
const dialogBody = ref(null)
const enlarged = ref(false)
function previewCard() {
    previewDialog.value.showModal()
    enlarged.value = true
}
const playing = new Set()
function stopMotion() {
    playing.forEach(animation => animation.cancel())
    playing.clear()
}
const left = 'BusinessCardState/Ani/ContentNode/LeftNode/AniNode/LeftLayout/LayoutInfo/'
const right = 'BusinessCardState/Ani/ContentNode/RightNode/AniNode/'
const introNodes = new Map([
    [left + 'PersonalInfoNode', 'identity'], [left + 'ProcessNode', 'progress'],
    [left + 'PersonalCollectionNode', 'collection'], [left + 'RegionalNode', 'regions'],
    [left + 'RegionalNode/RegionalLayout', 'region-list'],
    [left + 'ProcessNode/ExploreProgressNode', 'chapter'],
    [left + 'PersonalInfoNode/EmploymentNode', 'birthday'], [left + 'PersonalInfoNode/LayoutName', 'name'],
    [left + 'PersonalInfoNode/PlayerUidTxt', 'uid'], [left + 'PersonalInfoNode/CommonPlayerHead/AnimRoot', 'avatar'],
    [left + 'PersonalCollectionNode/FilesNode', 'docs'], [left + 'PersonalCollectionNode/AgentNode', 'agents'],
    [left + 'PersonalCollectionNode/ArmsNode', 'weapons'], [left + 'ProcessNode/SocialNode/PowerBtn', 'authority'],
    [left + 'ProcessNode/SocialNode/WorldBtn', 'exploration'], [right + 'BusinessCardMedalNode', 'medals'],
    [right + 'SignBtn', 'signature'], [right + 'BusinessCardRoleNode', 'operators'],
    [right + 'SeasonTowerNode', 'season'], [right + 'CloseNode', 'closed']
])
const clips = { intro: 'friendbusinesscard_in_part_1', expand: 'friendbusinesscard_change', close: 'friendclosenode_in' }
function playMotion(mode) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    for (const track of motion[clips[mode]] ?? []) {
        const targets = mode === 'intro' ? [introNodes.get(track.path)] : mode === 'close' ? ['closed'] : ['medals','operators','season','signature']
        if (!targets[0]) continue
        const end = track.keys.at(-1)[0]
        if (!end) continue
        const frames = track.keys.map(([time,value,easing]) => ({
            offset: time / end, easing: easing || 'linear',
            ...(track.attribute === 'm_AnchoredPosition.x' ? { translate: unit(value) + ' 0' } : { opacity: value })
        }))
        if (frames[0].offset > 0) frames.unshift({ ...frames[0], offset: 0 })
        for (const target of targets) {
            const el = frame.value?.querySelector('.businesscard-preview__' + target)
            if (!el) continue
            const animation = el.animate(frames, { duration: end * 1000 })
            playing.add(animation)
            animation.onfinish = () => playing.delete(animation)
        }
    }
}
onMounted(() => playMotion('intro'))
watch(() => props.expanded, open => {
    stopMotion()
    playMotion(open ? 'expand' : 'close')
}, { flush: 'post' })
onBeforeUnmount(stopMotion)

const layerRect = layer => ({ left: unit(layer.x), top: unit(layer.y), width: unit(layer.w), height: unit(layer.h) })
const patternPrefix = useId()
function backgroundClip(clip) {
    if (!clip) return undefined
    const inset = [clip.y, 2400 - clip.x - clip.w, 1350 - clip.y - clip.h, clip.x]
    return 'inset(' + inset.map(unit).join(' ') + ')'
}

// The tiled sprites have horizontal caps and repeat from the lower-left corner.
// Unity exports a one-pixel inset in the source texture (three pixels at the top).
function tileColumns(layer) {
    const { width, left, right } = layer.tile
    const middle = width - left - right
    const space = layer.w - left - right
    return [
        { x: 0, width: left, step: left, sourceX: 1, sample: left },
        { x: left, width: space, step: middle || space, sourceX: 1 + left, sample: middle || 1 },
        { x: layer.w - right, width: right, step: right, sourceX: 1 + width - right, sample: right }
    ].filter(column => column.width > 0)
}
function layerStyle(layer) {
    const style = layerRect(layer)
    if (!layer.path && !layer.sprite) return { ...style, backgroundColor: layer.color }
    const url = 'url("' + (layer.path ? asset(layer.path) : part(layer.sprite)) + '")'
    const alpha = parseInt(layer.color.slice(7,9), 16) / 255
    style.opacity = alpha
    if (layer.rotate || layer.flipX || layer.flipY) {
        style.transform = 'rotate(' + (layer.rotate || 0) + 'deg) scale(' + (layer.flipX ? -1 : 1) + ',' + (layer.flipY ? -1 : 1) + ')'
        style.transformOrigin = layer.pivot.map(value => value + '%').join(' ')
    }
    if (layer.tile) return style
    const themed = layer.color.toLowerCase().startsWith('#be92ff')
    if (themed && !layer.slice) return { ...style, maskImage: url, maskSize: '100% 100%', backgroundColor: props.row.accent }
    if (layer.slice) {
        style.filter = 'brightness(' + parseInt(layer.color.slice(1,3), 16) / 255 + ')'
        const [top, right, bottom, left] = layer.slice
        const scaleX = Math.min(1, layer.w / (left + right || 1))
        const scaleY = Math.min(1, layer.h / (top + bottom || 1))
        const widths = [top * scaleY, right * scaleX, bottom * scaleY, left * scaleX].map(unit).join(' ')
        style.borderStyle = 'solid'
        style.borderColor = 'transparent'
        style.boxSizing = 'border-box'
        style.borderWidth = widths
        style.borderImageSource = url
        style.borderImageSlice = layer.slice.join(' ') + ' fill'
        style.borderImageWidth = widths
        if (layer.sprite === 'deco_friend_block') style.filter = 'url(#' + patternPrefix + '-closed-tint)'
    } else {
        style.backgroundImage = url
        style.filter = 'brightness(' + parseInt(layer.color.slice(1,3), 16) / 255 + ')'
    }
    return style
}
</script>

<template>
    <figure ref="frame" class="businesscard-preview__figure">
        <figcaption v-if="caption" class="ake-ui-section__title">{{ tr(expanded ? 'expanded' : 'collapsed') }}</figcaption>
        <dialog ref="previewDialog" class="businesscard-preview__dialog" :aria-label="tr('viewCard')" @close="enlarged = false">
            <div ref="dialogBody"></div>
            <button type="button" class="ake-ui-icon-button businesscard-preview__dismiss" data-variant="quiet" autofocus
                :aria-label="tr('closePreview')" @click="previewDialog.close()"><AkeIcon name="close" /></button>
        </dialog>
        <Teleport :to="dialogBody || 'body'" :disabled="!enlarged">
            <div class="businesscard-preview__frame">
                <div class="businesscard-preview__card" :style="{ '--businesscard-accent': row.accent }">
                    <div v-for="(layer,i) in row.background" :key="i"
                        :style="{ position: 'absolute', inset: 0, pointerEvents: 'none', clipPath: backgroundClip(layer.clip) }">
                        <img v-if="layer.node === 'ThemeBgImg'" class="businesscard-preview__art" :src="asset(layer.path)" :style="layerRect(layer)" :alt="row.name">
                        <svg v-else-if="layer.tile" class="businesscard-preview__layer" :style="layerStyle(layer)"
                            :viewBox="[0, 0, layer.w, layer.h].join(' ')" preserveAspectRatio="none" aria-hidden="true">
                            <g v-for="(column,k) in tileColumns(layer)" :key="k">
                                <defs>
                                    <pattern :id="patternPrefix+'-tile-'+i+'-'+k" patternUnits="userSpaceOnUse"
                                        :x="column.x" :y="layer.h % layer.tile.height" :width="column.step" :height="layer.tile.height"
                                        :viewBox="[column.sourceX, 3, column.sample, layer.tile.height].join(' ')" preserveAspectRatio="none">
                                        <image :href="part(layer.sprite)" :width="layer.tile.width + 4" :height="layer.tile.height + 4"/>
                                    </pattern>
                                </defs>
                                <rect :x="column.x" :width="column.width" :height="layer.h" :fill="'url(#'+patternPrefix+'-tile-'+i+'-'+k+')'"/>
                            </g>
                        </svg>
                        <i v-else class="businesscard-preview__layer" :style="layerStyle(layer)"></i>
                    </div>
                    <div class="businesscard-preview__content">
                        <button v-if="expanded && !caption" class="businesscard-preview__collapse" type="button" :aria-label="tr('collapse')" @click="$emit('toggle')"></button>
                        <div class="businesscard-preview__left">
                            <div class="businesscard-preview__identity" :style="row.left?.colors">
                                <i v-for="(layer,i) in leftGroups.PersonalInfoNode" :key="i" class="businesscard-preview__layer" :style="leftLayerStyle(layer)"></i>
                                <div class="businesscard-preview__avatar">
                                    <img v-if="t.UserAvatarTable[p.avatar]?.icon" :src="sprite(t.UserAvatarTable[p.avatar].icon)" :alt="tr('avatar')">
                                    <img v-if="t.UserAvatarTableFrame[p.frame]?.icon" class="businesscard-preview__avatar-frame" :src="sprite('headframeicon/' + t.UserAvatarTableFrame[p.frame].icon)" alt="">
                                </div>
                                <div class="businesscard-preview__name">
                                    <small v-if="p.psName"><img :src="part('icon_friend_sony')" alt="">{{ p.psName }}</small>
                                    <div class="businesscard-preview__nickname">
                                        <b>{{ p.remark || p.nickname }}{{ !p.remark && p.shortId ? '#' + p.shortId : '' }}</b>
                                        <img v-if="p.seasonId && rankImage" class="businesscard-preview__name-rank" :src="sprite('seasontower/' + rankImage)" :alt="rank">
                                        <span v-if="contractTier" class="businesscard-preview__record" :style="{ backgroundImage:'url('+part('bg_contract_tag_' + contractTier)+')' }">{{ p.contractScore }}<img :src="part('icon_contract_tag_' + contractTier)" alt=""></span>
                                    </div>
                                    <span v-if="p.remark">{{ p.nickname }}{{ p.shortId ? '#' + p.shortId : '' }}</span>
                                </div>
                                <div class="businesscard-preview__birthday"><span>{{ p.birthdayVisible ? p.labels.birthday : p.labels.joining }}</span><b>{{ p.birthdayVisible ? p.birthday : p.joining }}</b><button type="button" :aria-label="tr('dateDisplay')" @click="p.birthdayVisible = !p.birthdayVisible"><img :src="part('icon_tips_mode_switch')" alt=""></button></div>
                                <button type="button" class="businesscard-preview__uid" :aria-label="'UID ' + p.uid" @click="copyUid">{{ p.labels.uidLabel }} {{ p.uid }}<img :src="part('btn_icon_commom_copy')" alt=""></button>
                            </div>
                            <div class="businesscard-preview__progress" :style="row.left?.colors">
                                <i v-for="(layer,i) in leftGroups.ProcessNode" :key="i" class="businesscard-preview__layer" :style="leftLayerStyle(layer)"></i>
                                <div v-for="key in ['authority','exploration']" :key="key" class="businesscard-preview__level" :class="'businesscard-preview__'+key">
                                    <span>{{ p.labels[key] }}</span><b>{{ p[key] }}</b>
                                </div>
                                <div class="businesscard-preview__chapter" :style="{ backgroundImage: 'url(' + sprite('mission/chapterbgiconnew/' + p.chapterBg) + ')' }"><img :src="sprite('mission/chaptericonnew/' + p.chapterIcon)" alt=""><strong>{{ p.chapter }}</strong><span>{{ p.progress }}</span></div>
                            </div>
                            <div class="businesscard-preview__collection" :style="row.left?.colors">
                                <i v-for="(layer,i) in leftGroups.PersonalCollectionNode" :key="i" class="businesscard-preview__layer" :style="leftLayerStyle(layer)"></i>
                                <div v-for="key in collection" :key="key" :class="'businesscard-preview__'+key"><b>{{ count(p[key]) }}</b><span>{{ p.labels[key] }}</span></div>
                            </div>
                            <div class="businesscard-preview__regions" :style="row.left?.colors">
                                <i v-for="(layer,i) in leftGroups.RegionalNode" :key="i" class="businesscard-preview__layer" :style="leftLayerStyle(layer)"></i>
                                <strong>{{ p.labels.regions }}</strong>
                                <div class="businesscard-preview__region-list">
                                    <div v-for="(region, index) in p.regions" v-show="region.visible" :key="region.id">
                                        <i v-for="(layer,i) in row.left?.cells[index]" :key="i" class="businesscard-preview__layer" :style="leftLayerStyle(layer)"></i>
                                        <img :src="sprite('adventure/' + t.DomainDataTable[region.id].domainBlackboxIcon)" alt="">
                                        <span>{{ p.labels.level }} <b>{{ region.level }}</b></span><span>{{ region.name }}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <template v-if="expanded">
                            <div class="businesscard-preview__medals" :style="row.rightStyle?.medals">
                                <i v-for="(layer,i) in layouts.layers.BusinessCardMedalNode" :key="i" class="businesscard-preview__layer" :style="layerStyle(layer)"></i>
                                <strong>{{ p.labels.medals }}</strong>
                                <div class="businesscard-preview__medal-list">
                                    <span v-for="(slot,i) in p.medals" :key="i">
                                        <i v-if="slot.id" :style="partBackground('achievement_slot_iconshdown0')"></i>
                                        <img :src="medalIcon(slot)" :alt="slot.id ? context.name(t.AchievementTable[slot.id]?.name, slot.id) : ''">
                                    </span>
                                </div>
                                <img class="businesscard-preview__onwards" :src="arrow" alt="">
                            </div>
                            <div class="businesscard-preview__operators" :style="row.rightStyle?.operators">
                                <i v-for="(layer,i) in layouts.role" :key="'role-'+i" class="businesscard-preview__layer" :style="layerStyle(layer)"></i>
                                <i v-for="(layer,i) in layouts.layers.BusinessCardRoleNode" :key="i" class="businesscard-preview__layer" :style="layerStyle(layer)"></i>
                                <strong class="businesscard-preview__operators-label">{{ p.labels.operators }}</strong>
                                <img class="businesscard-preview__onwards" :src="arrow" alt="">
                                <div class="businesscard-preview__operator-list">
                                    <div v-for="(slot,i) in operators" :key="i" class="businesscard-preview__operator" :style="{ '--rarity': slot.color, '--element': slot.elementColor, ...partBackground(slot.id ? 'bg_char_func' : 'bg_common_00_07_03_03_p2') }">
                                        <template v-if="slot.id">
                                            <img v-if="!missingPortraits.has(slot.id)" @error="portraitUnavailable(slot.id)" class="businesscard-preview__portrait" :src="sprite('charicon/icon_' + slot.id)" :alt="slot.name">
                                            <span v-else class="businesscard-preview__portrait-fallback">{{ slot.name }}</span>
                                            <img class="businesscard-preview__portrait-light" :src="part('cover_quality_light01')" alt="">
                                            <span v-if="slot.profession" class="businesscard-preview__profession" :style="{ '--bc-profession-bg': 'url(' + part('bg_charinfo') + ')' }"><img :src="slot.profession" alt=""></span>
                                            <div class="businesscard-preview__potential" :title="tr('potential') + ' ' + slot.potential">
                                                <img :src="part('deco_potential_bg01')" alt="">
                                                <img v-if="slot.potential === t.GlobalConst.charMaxPotentialLevel" class="businesscard-preview__potential-max" :src="part('deco_potential_fnish')" alt="">
                                                <i v-for="(line,index) in potentialLines.slice(0,slot.potential + 1)" :key="index"
                                                    :style="{left: unit((line[0]-4)*0.8), top: unit((line[1]-140.5)*0.8), transform:'rotate('+line[2]+'deg)', maskImage:'url('+part('deco_breakthrough_lines')+')', backgroundColor: index < slot.potential ? 'white' : '#ffdf2a'}"></i>
                                            </div>
                                            <div class="businesscard-preview__operator-footer"><img v-if="slot.element" :src="slot.element" alt=""><i :style="partBackground('deco_commontext')"></i><small>{{ p.labels.lv }}</small><b>{{ slot.level }}</b></div>
                                            <i class="businesscard-preview__rarity" :style="{maskImage:'url(' + part('bg_char_color') + ')'}"></i>
                                        </template>
                                        <img v-else class="businesscard-preview__empty-operator" :src="part('icon_friend_card_role')" alt="">
                                    </div>
                                </div>
                            </div>
                            <div v-if="p.seasonId" class="businesscard-preview__season">
                                <i v-for="(layer,i) in layouts.season" :key="i" class="businesscard-preview__layer" :style="layerStyle(layer)"></i>
                                <strong :style="partBackground('deco_seasontower_17')">{{ p.labels.tower }}</strong><span class="businesscard-preview__season-name" :style="partBackground('bg_seasontower_2')">{{ season }}</span>
                                <span class="businesscard-preview__rank"><span :style="partBackground('bg_seasontower_4')">{{ rank }}</span><img v-if="bannerImage" :src="sprite('seasontower/' + bannerImage)" alt=""></span>
                                <img class="businesscard-preview__onwards" :src="arrow" alt="">
                            </div>
                        </template>
                        <div v-else class="businesscard-preview__closed" :style="row.rightStyle?.closed">
                            <svg width="0" height="0" aria-hidden="true" focusable="false">
                                <defs>
                                    <filter :id="patternPrefix + '-closed-tint'">
                                        <feFlood flood-color="currentColor"/>
                                        <feComposite in2="SourceAlpha" operator="in"/>
                                    </filter>
                                </defs>
                            </svg>
                            <i v-for="(layer,i) in layouts.layers.CloseNode" :key="i" class="businesscard-preview__layer" :style="layerStyle(layer)"></i>
                            <button v-if="!caption" type="button" :aria-label="tr('expand')" @click="$emit('toggle')"></button>
                        </div>
                        <div v-if="p.signature" class="businesscard-preview__signature" :style="row.rightStyle?.signature">
                            <i class="businesscard-preview__signature-bg" :style="{borderImageSource:'url(' + part('bg_friend_mask_shadow_p2') + ')'}"></i>
                            <span class="businesscard-preview__quote"><i :style="partBackground('deco_friend_card_sign')"></i><img :src="part('deco_friend_cell_quotation_mark')" alt=""></span>
                            <span>{{ p.signature }}</span>
                            <span class="businesscard-preview__quote"><i :style="partBackground('deco_friend_card_sign')"></i><img :src="part('deco_friend_cell_quotation_mark')" alt=""></span>
                        </div>
                    </div>
                    <BusinesscardFooter :theme="row.id" :theme-label="p.labels.changeTheme" :interactive="!caption" @preview="previewCard" />
                </div>
            </div>
        </Teleport>
        <BusinesscardFooter compact :theme="row.id" :theme-label="p.labels.changeTheme" :interactive="!caption" @preview="previewCard" />
    </figure>
</template>
