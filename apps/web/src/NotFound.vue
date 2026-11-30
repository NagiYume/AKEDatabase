<script setup>
defineProps({isHidden: Boolean})
defineEmits(['home'])
</script>
<template>
<div class="not-found-page">
    <div class="not-found-code">404</div>
    <div class="not-found-title" data-i18n="errors.notFoundTitle">errors.notFoundTitle</div>
    <div class="not-found-desc" data-i18n="errors.notFoundDesc">errors.notFoundDesc</div>

<div v-if="isHidden" class="not-found-hint">
    <p data-i18n="errors.hiddenContentHint">errors.hiddenContentHint</p>
    <p data-i18n="errors.hiddenContentHelp">errors.hiddenContentHelp</p>
</div>

    <button class="not-found-home-btn" id="notFoundHomeBtn" @click="$emit('home')"  data-i18n="errors.returnHome">errors.returnHome</button>
</div>
</template>
