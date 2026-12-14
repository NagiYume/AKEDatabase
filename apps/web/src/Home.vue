<script setup>
import HomeWordmark from './HomeWordmark.vue'
import { navigation } from './navigation.js'

defineEmits(['tip'])
</script>
<template>
<div class="welcome-home">
    <div class="welcome-home__preferences" id="homeTutorialPreferences" hidden>
        <div id="homeTutorialLanguageField" hidden>
            <label id="homeTutorialLanguageLabel" for="homeTutorialLanguage" data-i18n="settings.language">Language</label>
            <select class="ake-ui-control ake-ui-control--select" id="homeTutorialLanguage" aria-labelledby="homeTutorialLanguageLabel"></select>
        </div>
        <div id="homeTutorialThemes" role="group" data-i18n-aria-label="settings.theme" hidden>
            <button v-for="theme in ['light', 'yellow', 'dark']" :key="theme" type="button"
                class="ake-ui-button ake-ui-button--secondary" :data-home-theme="theme"
                :data-i18n="'settings.themes.' + theme"></button>
        </div>
    </div>
    <button class="ake-ui-button ake-ui-button--secondary welcome-home__announcement" id="homeTipButton"
        type="button" aria-haspopup="dialog" aria-controls="tipModal" :aria-expanded="navigation.announcementOpen"
        @click="$emit('tip')" data-i18n="home.announcement">Announcement</button>
    <HomeWordmark />
    <img src="/public/images/index/main.webp"
         alt="home.heroImageAlt"
         data-i18n-alt="home.heroImageAlt"
         draggable="false"
         class="home-image">
    <div class="welcome-home__countdown" id="homeUpdateCountdown" data-i18n="version.loading">version.loading</div>
    <p class="welcome-home__precision" data-i18n="home.precisionNote">home.precisionNote</p>
    <footer class="welcome-home__footer">
        <p data-i18n="home.disclaimer">home.disclaimer</p>
        <a href="https://beian.miit.gov.cn/#/Integrated/index" target="_blank" rel="noopener noreferrer">浙ICP备2026014728号-1</a>
    </footer>
</div>
</template>
