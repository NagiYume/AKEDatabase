<script setup>
import { computed, ref } from 'vue'
const props = defineProps({item: Object})
const index = ref(0)
const sources = computed(() => [...new Set([props.item.image, props.item.imageFallback].filter(Boolean))])
</script>

<template>
  <div class="ake-ui-card__media" :class="{'uses-fallback': index > 0 && !!sources[index], 'is-placeholder': !sources[index]}">
    <img v-if="sources[index]" :src="sources[index]" alt="" loading="lazy" decoding="async" @error="index++">
    <template v-else>{{ item.fallback || 'DATA' }}</template>
  </div>
</template>
