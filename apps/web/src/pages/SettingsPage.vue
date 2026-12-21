<script setup>
import { ref, onActivated, watch } from 'vue'
import PrimaryPreload from '../PrimaryPreload.vue'
import { currentTheme, themes } from '../themes.js'
const windowApi = window.akeData
const themeSelect = ref(null)
const showHidden = ref(windowApi.getConfig().showHidden)
watch(currentTheme, () => window.AKEUI.refreshSelect(themeSelect.value), { flush: 'post' })
onActivated(() => {
  showHidden.value = windowApi.getConfig().showHidden
})
</script>
<template>
<div class="ake-ui-page" data-ake-module="settings">
<section class="ake-ui-section">
    <h3 data-i18n="modules.settings.basicTitle">modules.settings.basicTitle</h3>
    <div class="ake-ui-form-row">
        <label id="settingsThemeLabel" for="themeSelect" data-i18n="settings.theme">settings.theme</label>
        <select ref="themeSelect" class="ake-ui-control ake-ui-control--select" id="themeSelect" aria-labelledby="settingsThemeLabel"
            :value="currentTheme" @change="windowApi.setTheme($event.target.value)">
            <option v-for="name in themes" :key="name" :value="name">{{ windowApi.t('settings.themes.' + name) }}</option>
        </select>
    </div>
    <div class="ake-ui-form-row">
        <label for="showHiddenCheck" data-i18n="settings.showHidden">settings.showHidden</label>
        <input type="checkbox" id="showHiddenCheck" v-model="showHidden" @change="windowApi.toggleShowHidden(showHidden)">
    </div>
</section>
<PrimaryPreload />
<section class="ake-ui-section">
    <h3 data-i18n="modules.settings.aboutTitle">modules.settings.aboutTitle</h3>
    <p data-i18n="modules.settings.aboutBody">modules.settings.aboutBody</p>
    <p data-i18n="modules.settings.aboutTheme">modules.settings.aboutTheme</p>
</section>
</div>
</template>
