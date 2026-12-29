<script setup>
import { computed } from 'vue'
import { navigation } from './navigation.js'
import { preload, preloadAll, preloadPrimary, stopPreload } from './primary-preload.js'

const active = computed(() => ['preparing', 'running'].includes(preload.phase))
const tr = key => window.akeI18n?.t('settings.preload.' + key, preload)
const status = computed(() => {
  const {scope, phase} = preload
  if (scope === 'all' && phase === 'empty') return 'emptyAll'
  return phase
})
function label(scope) {
  if (preload.scope === scope && active.value) return tr('stop')
  if (preload.scope === scope && ['partial', 'error'].includes(preload.phase)) return tr('retry')
  return tr(scope === 'all' ? 'startAll' : 'start')
}
</script>

<template>
  <div v-if="navigation.ready" class="app-section app-section--standalone-action">
    <div class="app-actions app-preload-actions">
      <button type="button" class="ake-ui-button ake-ui-button--primary" data-primary-preload
          :disabled="active && preload.scope !== 'primary'"
          @click="active ? stopPreload() : preloadPrimary()">{{ label('primary') }}</button>
      <button type="button" class="ake-ui-button ake-ui-button--secondary" data-all-preload
          :disabled="active && preload.scope !== 'all'"
          @click="active ? stopPreload() : preloadAll()">{{ label('all') }}</button>
    </div>
    <p class="app-help" role="status" aria-live="polite" aria-atomic="true">{{ tr(status) }}</p>
  </div>
</template>
