<script setup>
import { ref } from 'vue'
import { gamePlainText } from './runtime/game-text.js'

const props = defineProps({ pool: Object, showHidden: Boolean, collapsible: Boolean })
const expanded = ref(false)
const tr = window.akeI18n.scope('modules.gacha.calendar.rewards')

function caption(step) {
    if (step.kind === 'each' || step.kind === 'unknown') return tr(step.kind)
    const unit = props.pool.weaponsPerIssue || 1
    if (step.kind === 'repeat') {
        return tr(step.cycleLength > 1 ? 'rotate' : 'repeat', { every: step.every / unit })
    }
    if (step.kind === 'hardGuarantee') {
        return tr(props.pool.type === 'weapon' ? 'weaponGuarantee' : 'hardGuarantee', { pulls: step.pulls / unit })
    }
    return tr(step.kind === 'once' ? 'once' : 'cumulative', { pulls: step.pulls / unit })
}

function tile(item, kind) {
    const urgent = kind === 'freeTenPull'
    const name = urgent ? tr('freeTenPull') : item.name || (props.showHidden && item.id) || tr('unknown')
    // A ticket illustrates the action. It is not an item granted to the player's inventory.
    const link = !urgent && item.id && window.__akeRouter.entryAttributes('v3_' + item.type, item.id, gamePlainText(name))
    return window.AKEUI.materialItem({
        variant: 'square', element: link ? 'a' : 'span', attributes: link || {},
        icon: item.id ? window.AKEV3.icon(item.type, item.id, item.icon) : '',
        name, rarity: item.starLevel, count: item.count,
        description: urgent || kind === 'testimonial' ? tr(kind + 'Hint') : gamePlainText(name)
    }).outerHTML
}
</script>

<template>
  <component v-if="pool.poolRewards.length" :is="collapsible ? 'details' : 'section'"
    :class="collapsible ? 'gc-pool-contents' : 'gc-pool-detail-block'" @toggle.self="expanded = $event.target.open">
    <summary v-if="collapsible">{{ tr('title') }}</summary>
    <strong v-else>{{ tr('title') }}</strong>
    <ol v-if="!collapsible || expanded" class="gc-rewards">
      <li v-for="(step, index) in pool.poolRewards" :key="index" class="gc-reward">
        <span v-if="index" class="gc-reward-arrow" aria-hidden="true">→</span>
        <div class="gc-reward-items">
          <template v-for="(item, i) in step.items" :key="i">
            <span v-if="i && item.group !== step.items[i - 1].group" class="gc-reward-cycle" aria-hidden="true">⇄</span>
            <span class="gc-reward-tile" v-html="tile(item, step.kind)"></span>
          </template>
          <span v-if="!step.items.length">{{ tr('unknown') }}</span>
        </div>
        <strong>{{ caption(step) }}</strong>
      </li>
    </ol>
    <div v-if="pool.rewardRule || pool.weaponsPerIssue" class="gc-reward-note">
      <small v-if="pool.weaponsPerIssue && pool.softGuarantee > 0">
        {{ tr('weaponSoft', { n: pool.weaponsPerIssue, pulls: pool.softGuarantee / pool.weaponsPerIssue }) }}
      </small>
      <small v-if="pool.rewardRule">{{ tr(pool.rewardRule) }}</small>
    </div>
  </component>
</template>
