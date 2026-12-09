<script setup>
import { onMounted, ref } from 'vue'

defineProps({ title: { type: String, required: true }, titleKey: String })
const summary = ref(null)
onMounted(() => summary.value.append(window.AKEUI.icon('disclosure')))
</script>

<template>
    <details class="ake-ui-details">
        <summary ref="summary"><span :data-i18n="titleKey">{{ title }}</span></summary>
        <div class="ake-ui-details__body"><slot /></div>
    </details>
</template>
