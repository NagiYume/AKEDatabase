<script setup>
defineProps({state: String, title: String, message: String, layout: String})
</script>
<template>
  <div class="ake-ui-state" :data-state="state" :data-layout="layout" :role="state === 'error' ? 'alert' : 'status'">
    <strong v-if="title" class="ake-ui-state__title">{{ title }}</strong>
    <p v-if="message" class="ake-ui-state__message">{{ message }}</p>
  </div>
</template>
