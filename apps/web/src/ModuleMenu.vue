<script setup>
import { computed, reactive, ref } from 'vue'
import { navigation } from './navigation.js'

const props = defineProps({ position: String, secondary: Boolean })
const emit = defineEmits(['select'])
const draft = ref('')
const failedImages = reactive(new Set())
const tr = key => window.akeI18n?.t(key) ?? key
const modules = computed(() => props.secondary ? navigation.secondary : navigation.primary)

function isCurrent(module) {
  return !module.shortcut && navigation.active === module.id
}

function iconScale(module) {
  const scale = Number(module.navIconScale)
  return Number.isFinite(scale) && scale !== 1 ? { '--ake-icon-scale': Math.min(1.25, Math.max(0.7, scale)) } : undefined
}

function open(event, module) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  emit('select')
  if (module.shortcut) {
    event.preventDefault()
    navigation.openEntryShortcut(module, props.position === 'mobile')
    return
  }
  if (!module.externalUrl) {
    event.preventDefault()
    navigation.open(module, props.position === 'mobile')
  }
}

function submitSearch(module) {
  emit('select')
  navigation.search(module, draft.value.trim(), props.position === 'mobile')
}
</script>

<template>
  <template v-if="position === 'top' || (position === 'mobile' && !secondary)">
    <template v-for="m in navigation.top" :key="m.id">
      <form v-if="m.id === 'search'" class="ake-ui-directory__search ake-module-search-row" role="search"
        @submit.prevent="submitSearch(m)">
        <button type="submit" class="ake-ui-icon-button" :aria-label="tr('modules.search.submit')">
          <img class="sidebar-tool-icon" src="/public/images/assets/beyond/dynamicassets/gameplay/ui/prefabs/common/common_search_icon.png" alt="" aria-hidden="true" data-no-image-fallback>
        </button>
        <input :id="position === 'top' ? 'sidebarSearchInput' : undefined" v-model="draft" type="search" autocomplete="off"
          class="ake-ui-input" :placeholder="tr('modules.search.placeholder')" :aria-label="tr('modules.search.title')">
      </form>
      <button v-else type="button" class="module-item ake-ui-button" :data-id="m.id" @click="open($event, m)">
        <span class="module-title"><span class="module-name">{{ m.label }}</span></span>
      </button>
    </template>
  </template>

  <template v-if="position !== 'top'">
    <div v-if="navigation.error" class="ake-ui-state" data-state="error" data-density="compact">{{ navigation.error }}</div>
    <div v-else-if="!navigation.ready" class="ake-ui-state" data-state="loading" data-density="compact" data-indicator="none" data-visibility="assistive">{{ tr('nav.loadingModules') }}</div>

    <div v-else-if="secondary && !modules.length" class="ake-ui-state" data-state="empty"
      data-density="compact">{{ tr('nav.noSecondaryModules') }}</div>
    <a v-for="m in modules" :key="m.id" class="module-item"
      :class="{ active: isCurrent(m), 'mobile-menu-item': position === 'mobile' }"
      :href="m.shortcut || m.externalUrl || '?plugin=' + encodeURIComponent(m.id)" :data-id="m.id"
      draggable="false" :data-module-draggable="position === 'desktop' && !m.shortcut ? '' : undefined"
      :data-entry-shortcut="position === 'desktop' ? m.shortcut : undefined"
      :data-shortcut-module="m.moduleId" :data-shortcut-entry="m.entryId"
      :data-module-promoted="m.promoted || undefined"
      :aria-current="isCurrent(m) ? 'page' : undefined" :title="m.label" @click="open($event, m)">
      <span class="module-title">
        <img v-if="m.navIcon && !failedImages.has(m.id)" class="module-nav-icon" :src="m.navIcon" :style="iconScale(m)" alt="" aria-hidden="true" draggable="false" data-no-image-fallback @error="failedImages.add(m.id)">
        <span v-else-if="m.icon" class="module-icon" aria-hidden="true">{{ m.icon }}</span>
        <span class="module-name">{{ m.label }}</span>
        <span v-if="m.hidden" class="module-hidden-marker" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></span>
        <span v-if="m.unread" class="ake-ui-badge module-update-badge" data-density="compact">{{ tr('nav.moduleUpdated') }}</span>
      </span>
      <small v-if="position === 'mobile' && m.summary" class="desc">{{ m.summary }}</small>
    </a>
  </template>
</template>
