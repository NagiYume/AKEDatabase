<script setup>
import { reactive, ref } from 'vue'
import { navigation } from './navigation.js'

defineProps({ position: String })
const draft = ref('')
const failedImages = reactive(new Set())
const tr = key => window.akeI18n?.t(key) ?? key
function iconScale(module) {
  const scale = Number(module.navIconScale)
  return Number.isFinite(scale) && scale !== 1 ? { '--ake-icon-scale': Math.min(1.25, Math.max(0.75, scale)) } : undefined
}
</script>

<template>
  <template v-if="position === 'mobile'">
    <component v-for="m in [...navigation.top, ...navigation.modules]" :key="m.id"
      :is="m.externalUrl ? 'a' : 'div'" :href="m.externalUrl || undefined" class="mobile-menu-item" @click="!m.externalUrl && navigation.open(m, true)">
      <div class="title">{{ m.icon || '📦' }} {{ m.label }}</div><div class="desc">{{ m.summary }}</div>
    </component>
  </template>
  <template v-else-if="position === 'top'">
    <template v-for="m in navigation.top" :key="m.id">
      <form v-if="m.id === 'search'" class="ake-ui-directory__search ake-module-search-row" role="search" @submit.prevent="navigation.search(m, draft.trim())">
        <button type="submit" class="ake-ui-icon-button" :aria-label="tr('modules.search.submit')">
          <img class="sidebar-tool-icon" src="/public/images/assets/beyond/dynamicassets/gameplay/ui/prefabs/common/common_search_icon.png" alt="" aria-hidden="true" data-no-image-fallback>
        </button>
        <input id="sidebarSearchInput" v-model="draft" type="search" autocomplete="off" class="ake-ui-input" :placeholder="tr('modules.search.placeholder')" :aria-label="tr('modules.search.title')">
      </form>
      <button v-else type="button" class="module-item ake-ui-button" :data-id="m.id" @click="navigation.open(m)">
        <span class="module-title"><span class="module-name">{{ m.label }}</span></span>
      </button>
    </template>
  </template>
  <template v-else>
    <div v-if="navigation.error" class="ake-ui-state" data-state="error" data-density="compact">{{ navigation.error }}</div>
    <div v-else-if="!navigation.ready" class="ake-ui-state" data-state="loading" data-density="compact" data-indicator="none" data-visibility="assistive" data-i18n="nav.loadingModules">加载模块清单...</div>
    <div v-else-if="!navigation.modules.length" class="ake-ui-state" data-state="empty" data-density="compact">{{ tr('nav.noVisibleModules') }}</div>
    <component v-for="m in navigation.modules" :key="m.id" :is="m.externalUrl ? 'a' : 'div'"
      class="module-item" :class="{active: navigation.active === m.id}" :href="m.externalUrl || undefined" :data-id="m.id"
      :data-has-icon="!!(m.icon || m.navIcon) && !failedImages.has(m.id)" :title="m.icon || m.navIcon ? m.label : undefined" @click="!m.externalUrl && navigation.open(m)">
      <div class="module-title">
        <img v-if="m.navIcon && !failedImages.has(m.id)" class="module-nav-icon" :src="m.navIcon" :style="iconScale(m)" alt="" aria-hidden="true" data-no-image-fallback @error="failedImages.add(m.id)">
        <span v-else-if="!m.navIcon && m.icon" class="module-icon" aria-hidden="true">{{ m.icon }}</span>
        <span class="module-name">{{ m.label }}</span>
        <span v-if="m.hidden" class="module-hidden-marker" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></span>
      </div>
    </component>
  </template>
</template>
