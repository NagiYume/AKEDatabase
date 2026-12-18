<script setup>
import { nextTick, ref, watch } from 'vue'
import AkeIcon from './AkeIcon.vue'
import ModuleRow from './ModuleRow.vue'
import { navigation } from './navigation.js'

const props = defineProps({ mobile: Boolean })
const root = ref(null)
const tr = key => window.akeI18n?.t(key) ?? key
const panelId = id => (props.mobile ? 'mobile-category-' : 'sidebar-category-') + id
const activeGroup = group => group.modules.some(item => item.id === navigation.active)

async function editFavorites() {
  navigation.openSettings?.()
  await nextTick()
  document.querySelector('#settingsModal .app-module-menu input')?.focus()
}

async function toggle(group, event) {
  const button = event.currentTarget
  const opening = navigation.expandedCategory !== group.id
  navigation.expandCategory(opening ? group.id : '')
  await nextTick()
  const first = button.nextElementSibling?.querySelector('.module-row')
  if (opening) first?.scrollIntoView({ block: 'nearest' })
  button.scrollIntoView({ block: 'nearest' })
}

watch(() => [navigation.active, props.mobile && navigation.mobileMenuOpen], async ([id, open], previous) => {
  if (!id || (props.mobile && !open)) return
  const group = navigation.categories.find(activeGroup)
  if (open && !previous?.[1] && group) navigation.expandCategory(group.id)
  await nextTick()
  root.value?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' })
}, { flush: 'post' })
</script>

<template>
  <div ref="root" class="module-directory">
    <div v-if="navigation.error" class="ake-ui-state" data-state="error" data-density="compact">{{ navigation.error }}</div>
    <div v-else-if="!navigation.ready" class="ake-ui-state" data-state="loading" data-density="compact" data-indicator="none" data-visibility="assistive">{{ tr('nav.loadingModules') }}</div>
    <template v-else>
      <section class="module-favorites" :data-module-menu-list="mobile ? undefined : 'primary'">
        <h2 class="module-favorites-title">
          {{ tr('nav.favorites') }}
          <button v-if="!mobile" type="button" :aria-label="tr('settings.moduleMenu.pin')"
            :title="tr('settings.moduleMenu.pin')" @click="editFavorites">+</button>
        </h2>
        <div v-if="navigation.primary.length" class="module-favorites-items">
          <ModuleRow v-for="item in navigation.primary" :key="item.id" :item="item" :mobile="mobile" />
        </div>
        <p v-else class="module-empty">{{ tr(mobile ? 'nav.emptyMobile' : 'nav.emptyFavorites') }}</p>
      </section>
      <h2 v-if="!mobile" class="module-favorites-title">{{ tr('dashboard.library') }}</h2>
      <section v-for="group in navigation.categories" :key="group.id" class="module-group">
        <button type="button" class="module-category" :class="{ 'is-current': activeGroup(group) }"
          :aria-label="group.unread ? group.label + ' · ' + tr('nav.moduleUpdated') + ' ' + group.unread : group.label"
          :title="group.label" :data-menu-category="group.id" :aria-expanded="navigation.expandedCategory === group.id"
          :aria-controls="panelId(group.id)" @click="toggle(group, $event)">
          <img v-if="group.icon?.navIcon" class="module-nav-icon" :src="group.icon.navIcon" alt=""
            :style="{ '--ake-icon-scale': group.icon.navIconScale || 1 }" draggable="false" data-no-image-fallback
            @error="$event.target.hidden = true">
          <span class="module-name">{{ group.label }}</span>
          <span v-if="group.unread" class="ake-ui-badge" data-density="compact" :title="tr('nav.moduleUpdated')">{{ group.unread }}</span>
          <AkeIcon name="chevron-right" />
        </button>
        <div :id="panelId(group.id)" class="module-group-items" v-show="navigation.expandedCategory === group.id"
          :data-module-menu-list="mobile ? undefined : 'secondary'" :data-category="group.id">
          <template v-if="navigation.expandedCategory === group.id">
            <ModuleRow v-for="item in group.modules" :key="item.id" :item="item" :mobile="mobile" />
          </template>
        </div>
      </section>
    </template>
  </div>
</template>
