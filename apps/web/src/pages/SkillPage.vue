<script>
import { loadLibrary } from '../libraries.js'

export async function prepare() {
  await loadLibrary("/plugin/js/vendor/dagre-3.1.1/dagre.min.js")
}
</script>

<script setup>
import DirectoryDrawer from '../DirectoryDrawer.vue'
import { h, onMounted, render } from 'vue'
import CombactBenefits from '../CombactBenefits.vue'
import CombactScale from '../CombactScale.vue'

function mountGuide(host, guide) {
  if (!guide.scaling.length && !guide.benefits.length) return
  render(h('div', { class: 'combact combact-guide' }, [
    ...guide.scaling.map((scale, i) => h(CombactScale, { scale, key: i })),
    h(CombactBenefits, { rows: guide.benefits, withTitle: true })
  ]), host)
  return () => render(null, host)
}

import initAkeActionGraph from '../runtime/ake-action-graph.js'
import initV3SkillData from '../runtime/skill-data.js'
import initV3BuffData from '../runtime/buff-data.js'
import initModuleOverview from '../runtime/module-overview.js'
import initAkeActionGraphView from '../runtime/ake-action-graph-view.js'
import initV3Skill from '../runtime/skill.js'

onMounted(() => {
  initAkeActionGraph()
  initV3SkillData()
  initV3BuffData()
  initModuleOverview()
  initAkeActionGraphView()
  initV3Skill(mountGuide)
})
</script>

<template>
<div class="ake-ui-directory" id="combatv3Module" data-ake-module="skill">
    <DirectoryDrawer title-key="modules.combat.buttons.selectSkill" button-key="modules.combat.buttons.skillList" aria-label="技能列表" data-i18n-aria-label="modules.combat.aria.sidebar">
        <header class="ake-ui-directory__sidebar-header">
            <h1 data-i18n="modules.combat.title">Skill</h1>
            <div class="ake-ui-directory__meta" id="combatv3ListMeta" aria-live="polite" data-i18n="modules.combat.loading.directory">正在读取数据</div>
        </header>

        <label class="ake-ui-directory__search" for="combatv3SearchInput">
            <span class="ake-ui-directory__search-icon" aria-hidden="true"></span>
            <input
                id="combatv3SearchInput"
                type="search"
                autocomplete="off"
                spellcheck="false"
                placeholder="角色、怪物或技能"
                aria-label="搜索角色、怪物或技能"
                data-i18n-placeholder="modules.combat.search.placeholder"
                data-i18n-aria-label="modules.combat.aria.search"
            >
        </label>

        <nav
            class="ake-ui-tree"
            id="combatv3GroupList"
            aria-label="角色、怪物与技能"
            data-i18n-aria-label="modules.combat.aria.directory"
        ></nav>
    </DirectoryDrawer>

    <main class="ake-ui-directory__content" id="combatv3Detail" tabindex="-1" aria-live="polite">
        <div class="ake-ui-state" data-state="loading" data-layout="page">
            <div>
                <h2 data-i18n="modules.combat.title">Skill</h2>
                <p data-i18n="modules.combat.loading.skillData">正在读取技能数据</p>
            </div>
        </div>
    </main>


    <div
        class="combatv3-timeline-tooltip"
        id="combatv3TimelineTooltip"
        role="tooltip"
        aria-hidden="true"
    ></div>
</div>
</template>
