<script setup>
import { gameTextHtml } from './runtime/game-text.js'
defineProps({ items: Array, selected: String, categoryName: Function })
defineEmits(['select'])
const vChange = (node, {value}) => window.AKEModuleOverview.markVersionChange(node, value)
const link = item => window.__akeRouter.selectionAttributes('v3_item', item.itemId)
</script>
<template>
  <a v-for="item in items" :key="item.itemId" v-bind="link(item)" class="ake-ui-directory__item" data-layout="entity" data-density="regular"
    data-accent="rarity" :data-accent-value="item.rarity || 1" :data-item-id="item.itemId" :data-ake-shortcut-id="item.itemId" v-change="item"
    :aria-current="item.itemId === selected ? 'true' : undefined" :class="{'is-active': item.itemId === selected}" @click="$emit('select', item)">
    <span v-if="item.icon" class="ake-ui-directory__item-media"><img class="ake-ui-directory__item-icon" :src="item.icon" alt="" loading="lazy" decoding="async"></span>
    <span class="ake-ui-directory__item-copy">
      <span class="ake-ui-directory__item-heading"><strong class="ake-ui-directory__item-title" v-html="gameTextHtml(item.name)"></strong></span>
      <span class="ake-ui-directory__item-supporting"><small class="ake-ui-directory__item-id">{{ item.itemId }}</small><span class="ake-ui-directory__item-meta"><span class="ake-ui-directory__item-tag" data-kind="item-category" v-html="gameTextHtml(categoryName(item))"></span></span></span>
    </span>
  </a>
</template>
