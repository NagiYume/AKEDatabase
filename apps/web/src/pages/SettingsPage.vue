<script setup>
import { ref, onActivated, watch } from 'vue'
import PrimaryPreload from '../PrimaryPreload.vue'
import { entryOpenModes, navigation } from '../navigation.js'
import { currentTheme, themes } from '../themes.js'
const windowApi = window.akeData
const themeSelect = ref(null)
const entryModeSelect = ref(null)
watch(() => navigation.entryOpenMode, () => window.AKEUI.refreshSelect(entryModeSelect.value), { flush: 'post' })
const showHidden = ref(windowApi.getConfig().showHidden)
watch(currentTheme, () => window.AKEUI.refreshSelect(themeSelect.value), { flush: 'post' })
onActivated(() => {
  showHidden.value = windowApi.getConfig().showHidden
})
</script>
<template>
<div class="ake-ui-page" data-ake-module="settings">
<section class="ake-ui-section">
    <h3 data-i18n="modules.settings.basicTitle">基础设置</h3>
    <div class="ake-ui-form-row">
        <label id="settingsThemeLabel" for="themeSelect" data-i18n="settings.theme">页面样式：</label>
        <select ref="themeSelect" class="ake-ui-control ake-ui-control--select" id="themeSelect" aria-labelledby="settingsThemeLabel"
            :value="currentTheme" @change="windowApi.setTheme($event.target.value)">
            <option v-for="name in themes" :key="name" :value="name">{{ windowApi.t('settings.themes.' + name) }}</option>
        </select>
    </div>
    <div class="ake-ui-form-row">
        <label id="settingsEntryModeLabel" for="entryModeSelect" data-i18n="settings.entryOpenMode">新条目的打开方式：</label>
        <select ref="entryModeSelect" class="ake-ui-control ake-ui-control--select" id="entryModeSelect" aria-labelledby="settingsEntryModeLabel"
            :value="navigation.entryOpenMode" @change="windowApi.setEntryOpenMode($event.target.value)">
            <option v-for="(key, mode) in entryOpenModes" :key="mode" :value="mode">{{ windowApi.t(key) }}</option>
        </select>
    </div>
    <div class="ake-ui-form-row">
        <label for="showHomeMascot" data-i18n="settings.showHomeMascot">显示首页小人：</label>
        <input class="ake-ui-switch" type="checkbox" id="showHomeMascot" v-model="navigation.showHomeMascot">
    </div>
    <div class="ake-ui-form-row">
        <label for="visitorAnalytics" data-i18n="settings.visitorAnalytics">允许匿名访问统计：</label>
        <input class="ake-ui-switch" type="checkbox" id="visitorAnalytics" :disabled="navigation.analyticsLocked" v-model="navigation.visitorAnalytics">
    </div>
    <div class="ake-ui-form-row">
        <label for="showHiddenCheck" data-i18n="settings.showHidden">显示隐藏模块：</label>
        <input class="ake-ui-switch" type="checkbox" id="showHiddenCheck" v-model="showHidden" @change="windowApi.toggleShowHidden(showHidden)">
    </div>
</section>
<PrimaryPreload />
</div>
</template>
