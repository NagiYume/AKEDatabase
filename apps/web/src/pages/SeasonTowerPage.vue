<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
import { onMounted } from 'vue'
import initAkeStats from '../runtime/ake-stats.js'
import initAkeCombatData from '../runtime/ake-combat-data.js'
import initAkeEnemyRenderer from '../runtime/ake-enemy-renderer.js'
import initSeasonTower from '../runtime/season-tower.js'

onMounted(() => {
  initAkeStats()
  initAkeCombatData()
  initAkeEnemyRenderer()
  initSeasonTower()
})
</script>

<template>
<div class="ake-ui-directory" id="seasonTowerModule" data-ake-module="season-tower">
    <DirectoryDrawer title-key="modules.seasonTower.select">
        <header class="ake-ui-directory__sidebar-header"><strong data-i18n="modules.seasonTower.title">战争回响</strong><small data-i18n="modules.seasonTower.select">选择赛季</small></header>
        <nav class="ake-ui-directory__list" id="seasonTowerList" aria-label="赛季列表"></nav>
    </DirectoryDrawer>
    <main class="ake-ui-directory__content" id="seasonTowerDetail">
        <div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.seasonTower.loading">正在读取战争回响数据</div>
    </main>
</div>
</template>
