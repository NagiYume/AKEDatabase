<script setup>
import { computed, reactive, ref } from 'vue'
import AkeIcon from './AkeIcon.vue'
import { navigation } from './navigation.js'

const props = defineProps({ position: String, secondary: Boolean })
const emit = defineEmits(['select'])
const draft = ref('')
const failedImages = reactive(new Set())
const tr = key => window.akeI18n?.t(key) ?? key
const modules = computed(() => props.secondary ? navigation.secondary : navigation.primary)
const mobile = computed(() => props.position === 'mobile')

function isCurrent(module) {
  return !module.shortcut && navigation.active === module.id
}

function iconScale(module) {
  const scale = Number(module.navIconScale)
  return Number.isFinite(scale) && scale !== 1 ? { '--ake-icon-scale': Math.min(1.25, Math.max(0.7, scale)) } : undefined
}

function hasIcon(module) {
  return module.navIcon && !failedImages.has(module.id)
}

function open(event, module) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  emit('select')
  if (module.shortcut) {
    event.preventDefault()
    navigation.openEntryShortcut(module, mobile.value)
    return
  }
  if (!module.externalUrl) {
    event.preventDefault()
    navigation.open(module, mobile.value)
  }
}

function submitSearch(module) {
  emit('select')
  navigation.search(module, draft.value.trim(), mobile.value)
}
</script>

<template>
  <template v-if="position === 'top' || (mobile && !secondary)">
    <template v-for="m in navigation.top" :key="m.id">
      <form v-if="m.id === 'search'" class="ake-ui-directory__search ake-module-search-row" role="search"
        @submit.prevent="submitSearch(m)">
        <button type="submit" class="ake-ui-icon-button" :aria-label="tr('modules.search.submit')">
          <AkeIcon v-if="mobile" name="search" />
          <img v-else class="sidebar-tool-icon" src="/public/images/assets/beyond/dynamicassets/gameplay/ui/prefabs/common/common_search_icon.png" alt="" aria-hidden="true" data-no-image-fallback>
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
    <a v-for="m in modules" :key="m.id" :class="[mobile ? 'ake-ui-directory__item' : 'module-item', { active: !mobile && isCurrent(m), 'is-active': mobile && isCurrent(m) }]"
      :data-layout="mobile ? 'entity' : undefined"
      :href="m.shortcut || m.externalUrl || '?plugin=' + encodeURIComponent(m.id)" :data-id="m.id"
      draggable="false" :data-module-draggable="position === 'desktop' && !m.shortcut ? '' : undefined"
      :data-entry-shortcut="position === 'desktop' ? m.shortcut : undefined"
      :data-shortcut-module="m.moduleId" :data-shortcut-entry="m.entryId"
      :data-module-promoted="m.promoted || undefined"
      :aria-current="isCurrent(m) ? 'page' : undefined" :title="m.label" @click="open($event, m)">
      <template v-if="mobile">
        <span v-if="hasIcon(m) || m.icon" class="ake-ui-directory__item-media" aria-hidden="true">
          <img v-if="hasIcon(m)" class="module-nav-icon" :src="m.navIcon" :style="iconScale(m)" alt="" draggable="false" data-no-image-fallback @error="failedImages.add(m.id)">
          <span v-else>{{ m.icon }}</span>
        </span>
        <span class="ake-ui-directory__item-copy">
          <span class="ake-ui-directory__item-heading">
            <strong class="ake-ui-directory__item-title">{{ m.label }}</strong>
            <AkeIcon v-if="m.hidden" name="lock" />
            <span v-if="m.unread" class="ake-ui-badge" data-density="compact">{{ tr('nav.moduleUpdated') }}</span>
          </span>
          <small v-if="m.summary" class="ake-ui-directory__item-subtitle">{{ m.summary }}</small>
        </span>
      </template>
      <span v-else class="module-title">
        <img v-if="hasIcon(m)" class="module-nav-icon" :src="m.navIcon" :style="iconScale(m)" alt="" aria-hidden="true" draggable="false" data-no-image-fallback @error="failedImages.add(m.id)">
        <span v-else-if="m.icon" class="module-icon" aria-hidden="true">{{ m.icon }}</span>
        <span class="module-name">{{ m.label }}</span>
        <span v-if="m.hidden" class="module-hidden-marker" aria-hidden="true"><AkeIcon name="lock" /></span>
        <span v-if="m.unread" class="ake-ui-badge module-update-badge" data-density="compact">{{ tr('nav.moduleUpdated') }}</span>
      </span>
    </a>
  </template>
</template>
