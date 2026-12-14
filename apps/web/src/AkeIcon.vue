<script setup>
import { computed } from 'vue'
import { iconPath } from './runtime/ake-icon-paths.js'

const props = defineProps({ name: { type: String, required: true } })
const path = computed(() => iconPath(props.name))
</script>

<template>
  <svg v-if="path" class="ake-ui-icon" :class="`ake-ui-icon--${name}`" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
    <path :d="path" />
  </svg>
</template>
