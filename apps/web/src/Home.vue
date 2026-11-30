<script setup>
defineEmits(['tip','browse'])
</script>
<template>
<div class="welcome-home">
    <button class="ake-ui-button ake-ui-button--secondary welcome-home__announcement" id="homeTipButton" @click="$emit('tip')"  type="button" data-i18n="home.announcement">Announcement</button>
    <img src="/public/images/index/main.webp"
         alt="home.heroImageAlt"
         data-i18n-alt="home.heroImageAlt"
         class="home-image">
    <button class="ake-ui-button ake-ui-button--primary welcome-home__browse" id="homeBrowseButton" @click="$emit('browse')"  type="button" data-i18n="nav.selectModule">Select module</button>
    <div class="welcome-home__countdown" id="homeUpdateCountdown" data-i18n="version.loading">version.loading</div>
    <p class="welcome-home__precision" data-i18n="home.precisionNote">home.precisionNote</p>
    <footer class="welcome-home__footer">
        <p data-i18n="home.disclaimer">home.disclaimer</p>
        <a href="https://beian.miit.gov.cn/#/Integrated/index" target="_blank" rel="noopener noreferrer">浙ICP备2026014728号-1</a>
    </footer>
</div>
</template>
