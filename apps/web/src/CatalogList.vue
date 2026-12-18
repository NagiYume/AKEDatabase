<script setup>
import { gameTextHtml } from './runtime/game-text.js'
const props = defineProps({plugin: String, rows: Array, activeId: String, showIds: Boolean, emptyMessage: String})
const link = row => ({ ...row.changeAttributes, ...window.__akeRouter.selectionAttributes(props.plugin, row.id) })
</script>

<template>
  <div v-if="!rows.length" class="ake-ui-state" data-state="empty" data-density="compact">{{ emptyMessage }}</div>
  <a v-for="row in rows" v-bind="link(row)" :key="row.id" class="ake-ui-directory__item" data-layout="entity" data-density="regular"
    :class="{'is-active': row.id === activeId}" :aria-current="row.id === activeId ? 'true' : undefined" :data-catalog-id="row.id" :data-ake-shortcut-id="row.id"
    :data-accent="row.directoryAccent?.type" :data-accent-value="row.directoryAccent?.value"
    :style="row.iconBackground ? {'--ake-ui-nav-accent': row.iconBackground} : undefined">
    <span v-if="row.changeAttributes?.['data-ake-change-secondary']" class="ake-secondary-change">{{ row.changeAttributes['data-ake-change-secondary'] }}</span>
    <span v-if="row.icon" class="ake-ui-directory__item-media">
      <span v-if="row.iconBackground" class="ake-ui-icon-tile" :style="{'--ake-ui-icon-tile-bg': row.iconBackground, '--ake-spaceship-icon-filter': row.iconOriginalColors ? 'none' : undefined}">
        <img class="ake-ui-directory__item-icon" :src="row.icon" alt="" loading="lazy" decoding="async">
      </span>
      <img v-else class="ake-ui-directory__item-icon" :src="row.icon" alt="" loading="lazy" decoding="async">
    </span>
    <span class="ake-ui-directory__item-copy">
      <span v-if="row.name" class="ake-ui-directory__item-heading"><strong class="ake-ui-directory__item-title" v-html="gameTextHtml(row.name)"></strong></span>
      <span v-if="showIds || row.group || row.subtitle" class="ake-ui-directory__item-supporting">
        <small v-if="showIds" class="ake-ui-directory__item-id">{{ row.id }}</small>
        <small v-else class="ake-ui-directory__item-subtitle" v-html="gameTextHtml([row.group, row.subtitle].filter(Boolean).join(' · '))"></small>
      </span>
    </span>
  </a>
</template>
