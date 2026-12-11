<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import DirectoryDrawer from './DirectoryDrawer.vue'
import initModuleOverview from './runtime/module-overview.js'
import initAkeStats from './runtime/ake-stats.js'
import initAkeCombatData from './runtime/ake-combat-data.js'
import initAkeEnemyRenderer from './runtime/ake-enemy-renderer.js'
import initV2Dungeon from './runtime/dungeon.js'

defineProps({ moduleId: String, titleKey: String })
const root = ref(null)
const mobileOpen = ref(false)
let dispose

onMounted(() => {
  initModuleOverview(root.value)
  initAkeStats()
  initAkeCombatData()
  initAkeEnemyRenderer()
  dispose = initV2Dungeon(root.value, () => { mobileOpen.value = false })
})
onUnmounted(() => dispose?.())
</script>

<template>
  <div ref="root" class="ake-ui-directory" :data-ake-v3-module="moduleId" :data-ake-module="moduleId">
    <DirectoryDrawer v-model="mobileOpen" :title-key="titleKey">
      <label class="ake-ui-directory__search">
        <input id="v2dungeonSearchInput" class="ake-ui-input" type="search"
          data-i18n-placeholder="modules.dungeon.search" data-i18n-aria-label="modules.dungeon.search">
      </label>
      <div id="v2dungeonList" class="ake-ui-directory__list"></div>
    </DirectoryDrawer>
    <main id="v2dungeonDetail" class="ake-ui-directory__content">
      <div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.dungeon.loading">modules.dungeon.loading</div>
    </main>
  </div>
</template>
