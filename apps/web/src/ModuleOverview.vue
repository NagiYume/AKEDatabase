<script setup>
import OverviewImage from './OverviewImage.vue'
import { gamePlainText, gameTextHtml } from './runtime/game-text.js'

const props = defineProps({options: Object, groups: Array, route: String})
const variant = props.options.variant || 'icon'
const t = (...args) => window.akeData.t(...args)
const rarity = item => Number(item.rarity) >= 1 && Number(item.rarity) <= 6
const tagLabel = tag => typeof tag === 'string' ? tag : tag.label
function select(event,item) {
  if (event.target.closest('.tag-hyperlink')) return
  props.options.onSelect(item)
  const selector = props.options.sidebarSelector?.(item)
  if (selector) requestAnimationFrame(() => document.querySelector(selector)?.scrollIntoView({block:'center',behavior:'smooth'}))
}
</script>

<template>
  <div class="ake-ui-page" :data-overview-variant="variant">
    <header class="ake-overview-heading" data-level="page">
      <div class="ake-overview-heading__main">
        <h1 class="ake-overview-heading__title" v-html="gameTextHtml(options.title)"></h1>
        <span class="ake-overview-heading__meta">{{ t('overview.count',{count:options.items.length}) }}</span>
      </div>
      <p class="ake-overview-heading__description" v-html="gameTextHtml(options.description || t('overview.hint'))"></p>
    </header>
    <section v-for="group in groups" :key="group.id" class="ake-ui-section">
      <header class="ake-overview-heading" data-level="group" :data-tone="group.id === '__version_diff__' ? 'version' : undefined">
        <div class="ake-overview-heading__main">
          <h2 class="ake-overview-heading__title" v-html="gameTextHtml(group.name)"></h2>
          <span class="ake-overview-heading__meta">{{ group.items.length }}</span>
        </div>
      </header>
      <div class="ake-ui-card-grid" :data-overview-variant="variant">
        <button v-for="item in group.items" :key="item.id" type="button" class="ake-ui-card is-interactive" :class="{'has-media':variant !== 'text'}"
          data-ake-component="card" data-card-kind="overview" data-variant="entity" data-density="compact" data-layout="aligned"
          :data-accent="rarity(item) ? 'rarity' : item.outline ? 'status' : undefined"
          :data-accent-value="rarity(item) ? item.rarity : item.outline?.replace(/^status-/, '')"
          :data-overview-variant="variant" :data-tags-layout="options.tagsLayout || undefined"
          :data-ake-entry-plugin="item.id && route || undefined" :data-ake-entry-id="route && item.id || undefined"
          :data-ake-entry-label="route && item.id ? gamePlainText(item.name) : undefined"
          :aria-label="options.showSummary ? undefined : item.id ? gamePlainText(item.name) + ' · ' + item.id : gamePlainText(item.name)"
          @click="select($event,item)">
          <div class="ake-ui-card__content">
            <div class="ake-ui-card__header">
              <OverviewImage v-if="variant !== 'text'" :item="item"/>
              <span v-if="variant !== 'text' && item.mediaIcons?.length" class="ake-ui-card__media-icons character-card-corner-icons">
                <span v-for="(icon,i) in item.mediaIcons.slice(0,2).filter(icon => icon?.src)" :key="i" class="character-card-corner-icon"
                  :class="{'tag-hyperlink':icon.tagId}" :data-tag-id="icon.tagId || undefined"
                  :title="!icon.tagId && icon.label ? gamePlainText(icon.label) : undefined" :data-kind="icon.kind || undefined"><img :src="icon.src" :alt="gamePlainText(icon.label)"></span>
              </span>
              <div class="ake-ui-card__heading"><h3 class="ake-ui-card__title" :title="gamePlainText(item.name)" v-html="gameTextHtml(item.name)"></h3></div>
              <span v-if="item.icons?.length" class="ake-ui-card__meta">
                <img v-for="(icon,i) in item.icons.filter(icon => icon?.src)" :key="i" class="ake-ui-meta-icon"
                  :src="icon.src" :alt="gamePlainText(icon.label)" :title="icon.tooltip !== false ? gamePlainText(icon.label) : undefined" :data-kind="icon.kind || undefined">
              </span>
            </div>
            <div class="ake-ui-card__id">{{ item.id }}</div>
            <p v-if="options.showSummary && item.summary" class="ake-ui-card__summary" v-html="gameTextHtml(item.summary)"></p>
            <div v-if="!options.showSummary || item.isForesight || item.changeType || item.tags?.some(Boolean) || item.period?.length" class="ake-ui-card__badges">
              <span v-if="item.isForesight" class="ake-ui-badge ake-ui-badge--change ake-ui-badge--foresight">{{ item.cornerTag || '前瞻' }}</span>
              <template v-else>
                <span v-for="type in item.changeTypes" :key="type" class="ake-ui-badge ake-ui-badge--change" :data-tone="type">{{ t('versionDiff.' + type) }}</span>
              </template>
              <span v-for="(tag,i) in (item.tags || []).filter(Boolean)" :key="i" class="ake-ui-badge" :style="tag.attributes?.style" v-html="gameTextHtml(tagLabel(tag))"></span>
              <span v-if="item.period?.length" class="ake-ui-badge ake-ui-card__period">
                <span v-for="(part,i) in item.period" :key="i" v-html="gameTextHtml(part)"></span>
              </span>
            </div>
          </div>
        </button>
      </div>
    </section>
  </div>
</template>
