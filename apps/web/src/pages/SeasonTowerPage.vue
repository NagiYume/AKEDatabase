<script setup>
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
    <aside class="ake-ui-directory__sidebar">
        <header class="ake-ui-directory__sidebar-header"><strong data-i18n="modules.seasonTower.title">战争回响</strong><small data-i18n="modules.seasonTower.select">选择赛季</small></header>
        <nav class="ake-ui-directory__list" id="seasonTowerList" aria-label="赛季列表"></nav>
    </aside>
    <main class="ake-ui-directory__content" id="seasonTowerDetail">
        <div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.seasonTower.loading">正在读取战争回响数据</div>
    </main>
    <button class="ake-ui-directory__mobile-button" id="seasonTowerMobileButton" type="button" data-i18n="modules.seasonTower.seasons">赛季</button>
    <div class="ake-ui-directory__mobile-overlay" id="seasonTowerMobileOverlay" aria-hidden="true">
        <section class="ake-ui-directory__mobile-panel">
            <header class="ake-ui-directory__mobile-header"><strong data-i18n="modules.seasonTower.select">选择赛季</strong><button type="button" aria-label="关闭">×</button></header>
            <div id="seasonTowerMobileList" class="ake-ui-directory__mobile-list"></div>
        </section>
    </div>
</div>
</template>
