<script setup>
import { computed } from 'vue'
import { navigation } from './navigation.js'
import { preload, preloadPrimary, stopPreload } from './primary-preload.js'

const active = computed(() => ['preparing', 'running'].includes(preload.phase))
const label = computed(() => active.value ? 'stop' : ['partial', 'error'].includes(preload.phase) ? 'retry' : 'start')
const tr = key => window.akeI18n?.t('settings.preload.' + key, preload)
</script>

<template>
  <div v-if="navigation.ready" class="app-section app-section--standalone-action">
    <button type="button" class="ake-ui-button ake-ui-button--primary" data-primary-preload
        @click="active ? stopPreload() : preloadPrimary()">{{ tr(label) }}</button>
    <p class="app-help" role="status" aria-live="polite" aria-atomic="true">{{ tr(preload.phase) }}</p>
  </div>
</template>
