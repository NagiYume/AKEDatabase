<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import AkeIcon from './AkeIcon.vue'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  titleKey: { type: String, required: true },
  triggerId: { type: String, required: true },
  desktopTriggerId: String,
  sidebar: Boolean,
  desktopModal: Boolean
})
const open = defineModel({ type: Boolean, required: true })
const titleId = computed(() => `${props.triggerId}-drawer-title`)
const panel = ref(null)
const closeButton = ref(null)
const desktop = matchMedia('(min-width: 1000px)')
const wide = ref(desktop.matches)
const tr = key => window.akeI18n?.t(key) ?? key
let restoreFocus = true

function close(event) {
  if (!open.value) return
  restoreFocus = event?.type !== 'ake:module-deactivate' && event?.detail?.restoreFocus !== false
  open.value = false
}

function updateViewport(event) {
  wide.value = event.matches
  if (event.matches && !props.desktopModal) close()
}

function onModuleDeactivate(event) {
  if (!props.desktopModal) close(event)
}

function handleKeys(event) {
  if (!open.value || event.defaultPrevented) return
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    return
  }
  if (event.key !== 'Tab') return
  const controls = [...panel.value.querySelectorAll('button, input, select, textarea, a[href], summary, [tabindex]')]
    .filter(control => control.tabIndex >= 0 && control.getClientRects().length && !control.matches(':disabled') && !control.closest('[inert]'))
  const first = controls[0]
  const last = controls.at(-1)
  if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
    event.preventDefault()
    const target = event.shiftKey ? last : first
    target?.focus()
  }
}

watch(open, value => {
  if (value) closeButton.value?.focus({ preventScroll: true })
  else if (restoreFocus && (!wide.value || props.desktopModal)) {
    const trigger = wide.value ? props.desktopTriggerId || props.triggerId : props.triggerId
    document.getElementById(trigger)?.focus({ preventScroll: true })
  }
  restoreFocus = true
}, { flush: 'post' })

onMounted(() => {
  desktop.addEventListener('change', updateViewport)
  window.addEventListener('ake:module-deactivate', onModuleDeactivate)
})
onUnmounted(() => {
  desktop.removeEventListener('change', updateViewport)
  window.removeEventListener('ake:module-deactivate', onModuleDeactivate)
})
</script>

<template>
  <component :is="sidebar ? 'aside' : 'section'" ref="panel" v-bind="$attrs" class="ake-ui-mobile-drawer"
    :class="{ 'ake-ui-mobile-drawer--sidebar': sidebar, 'ake-ui-mobile-drawer--desktop-modal': desktopModal }"
    :data-open="open || undefined" :role="open ? 'dialog' : undefined"
    :aria-modal="open || undefined" :aria-labelledby="open ? titleId : $attrs['aria-labelledby']"
    :inert="!open && (!sidebar || !wide) || undefined" @keydown="handleKeys" @ake-close-directory="close">
    <header class="ake-ui-mobile-drawer__header">
      <div class="ake-ui-mobile-drawer__heading">
        <slot name="leading" />
        <strong :id="titleId" class="ake-ui-mobile-drawer__title" :data-i18n="titleKey">{{ tr(titleKey) }}</strong>
      </div>
      <button ref="closeButton" type="button" class="ake-ui-icon-button" data-variant="quiet"
        :aria-label="tr('modules.catalog.close')" data-i18n-aria-label="modules.catalog.close" @click="close">
        <AkeIcon name="close" />
      </button>
    </header>
    <slot />
  </component>
  <div class="ake-ui-mobile-drawer__backdrop" :class="{ 'ake-ui-mobile-drawer__backdrop--desktop-modal': desktopModal }"
    :data-open="open || undefined" aria-hidden="true" @click="close"></div>
</template>
