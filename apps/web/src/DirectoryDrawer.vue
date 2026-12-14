<script setup>
import { onActivated, onDeactivated, onMounted, ref, useId } from 'vue'
import AkeIcon from './AkeIcon.vue'
import MobileDrawer from './MobileDrawer.vue'

defineOptions({ inheritAttrs: false })
defineProps({
  titleKey: { type: String, required: true },
  buttonKey: { type: String, default: 'nav.pageDirectory' }
})
const open = defineModel({ type: Boolean, default: false })
const active = ref(false)
const panelId = useId()
const triggerId = panelId + '-trigger'
const tr = key => window.akeI18n?.t(key) ?? key

const activate = () => { active.value = true }
onMounted(activate)
onActivated(activate)
onDeactivated(() => { active.value = false })
</script>

<template>
  <MobileDrawer v-model="open" v-bind="$attrs" :id="$attrs.id || panelId" class="ake-ui-directory__sidebar"
    data-directory-drawer sidebar :title-key="titleKey" :trigger-id="triggerId">
    <slot />
  </MobileDrawer>
  <Teleport v-if="active" to="#mobileDirectorySlot">
    <button :id="triggerId" type="button" class="ake-ui-button mobile-bottom-bar__action" data-directory-drawer-trigger
      aria-haspopup="dialog" :aria-expanded="open" :aria-controls="$attrs.id || panelId" @click="open = true">
      <AkeIcon name="list" />
      <span :data-i18n="buttonKey">{{ tr(buttonKey) }}</span>
    </button>
  </Teleport>
</template>
