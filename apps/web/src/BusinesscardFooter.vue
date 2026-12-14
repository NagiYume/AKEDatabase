<script setup>
import { asset, parts, tr } from './runtime/businesscard-assets.js'
import { getDirectoryDrawerTrigger } from './runtime/directory-drawer.js'

const props = defineProps({ theme: String, themeLabel: String, interactive: Boolean, compact: Boolean })
defineEmits(['preview'])
const image = name => asset(parts + name)
const unit = value => 'calc(' + value + ' * var(--unit))'
const markings = [
    { sprite: 'deco_friend_card_bottom', x: 0, width: 96, opacity: .478 },
    { sprite: 'deco_friend_card_bottom_06', x: 96.8, width: 16, opacity: .478 },
    { sprite: 'deco_friend_card_bottom_06', x: 109.9, width: 16, opacity: .478 },
    { sprite: 'deco_friend_card_bottom_03', x: 492, width: 156, opacity: .169 },
    { sprite: 'deco_friend_card_bottom_02', x: 938, width: 156, opacity: .169 },
    { sprite: 'deco_friend_card_bottom_02', x: 1600, width: 156, opacity: .169 }
]
function chooseTheme(event) {
    const catalog = event.currentTarget.closest('[data-ake-module="businesscard"]')
    const open = getDirectoryDrawerTrigger(catalog)
    if (open?.getClientRects().length) open.click()
    else catalog?.querySelector('[data-catalog-search]')?.focus()
}
async function copyLink() {
    const url = window.__akeRouter.entryUrl('businesscard', props.theme)
    try {
        await navigator.clipboard.writeText(url)
        window.showToast?.(tr('themeLinkCopied'), 'success')
    } catch {
        window.showToast?.(tr('themeLinkFailed'), 'error')
    }
}
</script>

<template>
    <div v-if="compact" class="businesscard-preview__actions">
        <button v-if="interactive" class="ake-ui-button ake-ui-button--secondary" type="button" @click="chooseTheme">{{ themeLabel }}</button>
        <button class="ake-ui-button ake-ui-button--secondary" type="button" aria-haspopup="dialog" @click="$emit('preview')">{{ tr('viewCard') }}</button>
        <button v-if="interactive" class="ake-ui-button ake-ui-button--secondary" type="button" @click="copyLink">{{ tr('copyThemeLink') }}</button>
    </div>
    <div v-else class="businesscard-footer">
        <img v-for="mark in markings" :key="mark.x" class="businesscard-footer__mark"
            :src="image(mark.sprite)" alt="" :style="{left: unit(mark.x), width: unit(mark.width), opacity: mark.opacity}">
        <div class="businesscard-footer__actions" :inert="!interactive">
            <button type="button" @click="chooseTheme">{{ themeLabel }}<img :src="image('btn_icon_commom_change_theme')" alt=""></button>
            <button type="button" :aria-label="tr('viewCard')" :title="tr('viewCard')" @click="$emit('preview')"><img :src="image('btn_icon_commom_hide')" alt=""></button>
            <button type="button" :aria-label="tr('copyThemeLink')" :title="tr('copyThemeLink')" @click="copyLink"><img :src="image('btn_icon_commom_share')" alt=""></button>
        </div>
    </div>
</template>
