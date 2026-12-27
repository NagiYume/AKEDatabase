<script setup>
import { computed, nextTick, ref } from 'vue'
import AkeIcon from './AkeIcon.vue'
import { navigation } from './navigation.js'

const props = defineProps({ item: { type: Object, required: true }, mobile: Boolean })
const failed = ref(false)
const tr = key => window.akeI18n?.t(key) ?? key
const current = computed(() => !props.item.shortcut && navigation.active === props.item.id)
const action = computed(() => tr(props.item.pinned ? 'nav.unpin' : 'settings.moduleMenu.pin') + ' · ' + props.item.label)

function open(event) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || props.item.externalUrl) return
  event.preventDefault()
  if (props.item.shortcut) navigation.openEntryShortcut(props.item, props.mobile)
  else navigation.open(props.item, props.mobile)
}

async function togglePin(event) {
  const root = event.currentTarget.closest('.module-directory')
  const { item } = props
  navigation.setPinned(item, !item.pinned)
  await nextTick()
  root?.querySelector('[data-id="' + CSS.escape(item.id) + '"]')?.focus()
}
</script>

<template>
  <div class="module-row">
    <a :class="[mobile ? 'ake-ui-directory__item' : 'module-item', { active: !mobile && current, 'is-active': mobile && current }]"
      :data-layout="mobile ? 'entity' : undefined" :href="item.shortcut || item.externalUrl || '?plugin=' + encodeURIComponent(item.id)"
      :data-id="item.id" :data-category="item.category" draggable="false"
      :data-module-draggable="!mobile && !item.shortcut ? '' : undefined"
      :data-entry-shortcut="!mobile ? item.shortcut : undefined"
      :data-shortcut-module="item.moduleId" :data-shortcut-entry="item.entryId"
      :aria-current="current ? 'page' : undefined" :aria-label="item.unread ? item.label + ' · ' + tr('nav.moduleUpdated') : item.label"
      :title="item.label" @click="open">
      <span class="module-title">
        <img v-if="item.navIcon && !failed" class="module-nav-icon" :src="item.navIcon"
          :style="{ '--ake-icon-scale': item.navIconScale || 1 }" alt="" draggable="false" data-no-image-fallback @error="failed = true">
        <span v-else class="module-symbol" aria-hidden="true">{{ item.icon || Array.from(item.label)[0] }}</span>
        <span class="module-name">{{ item.label }}</span>
        <AkeIcon v-if="item.externalUrl" name="external" />
        <span v-if="item.hidden" class="module-hidden-marker"><AkeIcon name="lock" /></span>
        <span v-if="item.unread" class="ake-ui-badge module-update-badge" data-density="compact">{{ tr('nav.moduleUpdated') }}</span>
      </span>
    </a>
    <button v-if="!mobile && !item.shortcut" type="button" class="ake-ui-icon-button module-pin" data-variant="quiet"
      :aria-label="action" :title="action" @click="togglePin">
      <AkeIcon :name="item.pinned ? 'unpin' : 'pin'" />
    </button>
  </div>
</template>
