<script setup>
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, shallowRef, watch } from 'vue'
import RecipeFlowViewerPage from './RecipeFlowViewerPage.vue'
import ItemDirectory from '../ItemDirectory.vue'
import initOverview from '../runtime/module-overview.js'
import { createItemDetailRenderer } from '../runtime/v2-item.js'

const t = window.akeI18n.scope('modules.item')
const common = window.akeI18n.scope('common')
const detail = ref(null)
const flowItemId = ref(null)
const viewer = ref(null)
const all = shallowRef([])
const types = shallowRef({})
const query = ref('')
const selected = ref(null)
const selectedRarities = reactive(new Set())
const selectedCategories = reactive(new Set())
const mobileOpen = ref(false)
const expanded = ref(false)
const loaded = ref(false)
const showHidden = ref(window.akeData.getConfig().showHidden)
let generation = 0
let loadGeneration = 0
let requestedViewerTop = null
let requested = window.__deepLinkId
window.__deepLinkId = null

const category = item => item.categoryId || 'type:' + item.type
const categoryName = item => item.categoryName || types.value[item.type] || t('typeFallback', {type: item.type})
const rows = computed(() => all.value.filter(item => showHidden.value || !item.hidden).sort((a,b) => (a.priority || 999) - (b.priority || 999)))
const rarities = computed(() => [...new Set(rows.value.map(item => item.rarity))].sort((a,b) => a-b)
  .map(id => ({id, name: common('rarityStars', {rarity: id})})))
const categories = computed(() => {
  const groups = new Map()
  rows.value.forEach((item,index) => {
    const id = category(item)
    const order = item.categoryOrder ?? (1000 + Number(item.type || 0))
    if (!groups.has(id) || groups.get(id).order > order) groups.set(id, {id, name: categoryName(item), order, index})
  })
  return [...groups.values()].sort((a,b) => a.order-b.order || a.index-b.index || a.id.localeCompare(b.id,'zh-CN'))
})
const summary = computed(() => {
  const count = selectedRarities.size + selectedCategories.size
  return count ? common('filterCount', {count}) : common('filter')
})
const filtered = computed(() => {
  const term = query.value.toLowerCase()
  return rows.value.filter(item => (!term || [item.name,item.itemId].some(value => value && window.AKEModuleSearch.matches(value, term)))
    && (!selectedRarities.size || selectedRarities.has(item.rarity))
    && (!selectedCategories.size || selectedCategories.has(category(item))))
})

function toggle(set,id) {
  if (set.has(id)) set.delete(id)
  else set.add(id)
}
async function select(item, keepFlow = false, viewerTop = null) {
  mobileOpen.value = false
  if (!keepFlow) {
    flowItemId.value = null
    detail.value.style.minHeight = ''
    window.AKEUI.setState(detail.value, {state:'loading', message:t('loading')})
  }
  selected.value = item.itemId
  const revision = ++generation
  if (detail.value.isConnected) window.__akeRouter.updateUrl('v3_item', selected.value, {restoreScroll: !keepFlow && viewerTop === null})
  try {
    const data = await window.AKEV3.detail('item', selected.value)
    if (revision !== generation || !detail.value) return
    const render = createItemDetailRenderer(types.value)
    const panel = keepFlow && viewer.value?.$el
    const previousTop = panel ? panel.getBoundingClientRect().top : viewerTop
    detail.value.style.minHeight = ''
    detail.value.innerHTML = render(data, item)
    flowItemId.value = keepFlow || data.industrial || data.craftrecipes?.length ? item.itemId : null
    window.AKEModuleOverview.renderVersionDiff(detail.value, data, data.__versionDiff?.baseline ? render(data.__versionDiff.baseline, item) : '')
    if (previousTop !== null) {
      await nextTick()
      const currentPanel = viewer.value?.$el
      if (revision !== generation || !currentPanel?.isConnected || document.fullscreenElement === currentPanel) return
      const main = detail.value.closest('main')
      const targetScroll = main.scrollTop + currentPanel.getBoundingClientRect().top - previousTop
      if (targetScroll < 0) detail.value.style.minHeight = (detail.value.offsetHeight - targetScroll) + 'px'
      main.scrollTop = Math.max(0, targetScroll)
    }
  } catch(error) {
    if (revision === generation) window.AKEUI.setState(detail.value, {state:'error', message:t('loadFailed',{message:error.message})})
  }
}

function switchFlowItem(id) {
  const item = all.value.find(row => row.itemId === id)
  if (item) select(item, true)
}

function openItemFromViewer({ detail: { id, viewerTop } }) {
  const item = all.value.find(row => row.itemId === id)
  if (item) return select(item, false, viewerTop)
  requested = id
  requestedViewerTop = viewerTop
}

function followRecipe(event) {
  const filterBadge = event.target.closest('[data-item-filter]')
  if (filterBadge) {
    event.preventDefault()
    const value = filterBadge.dataset.filterValue
    if (filterBadge.dataset.itemFilter === 'rarity') toggle(selectedRarities, Number(value))
    else toggle(selectedCategories, 'type:' + value)
    expanded.value = true
    detail.value.closest('main')?.scrollTo({top:0,behavior:'smooth'})
    return
  }
  const link = event.target.closest('.v2i-craft-item[data-item-id]')
  const item = link && all.value.find(row => row.itemId === link.dataset.itemId)
  if (!item) return
  event.preventDefault()
  select(item)
  detail.value.closest('main')?.scrollTo({top:0,behavior:'smooth'})
  const list = detail.value.closest('.ake-ui-directory')?.querySelector('#v2itemList')
  list?.querySelector('[data-item-id="' + CSS.escape(item.itemId) + '"]')?.scrollIntoView({block:'nearest',behavior:'smooth'})
}

function updateDetail() {
  if (!loaded.value || !detail.value) return
  const id = requested || selected.value
  const item = id && filtered.value.find(row => row.itemId === id)
  if (requested && !item) window.__akeRouter.onDeepLinkNotFound?.(requested, all.value.some(row => row.itemId === requested))
  const viewerTop = requestedViewerTop
  requestedViewerTop = null
  requested = null
  if (item) return select(item, false, viewerTop)
  ++generation
  selected.value = null
  flowItemId.value = null
  if (!filtered.value.length) {
    window.AKEUI.setState(detail.value,{state:'empty',message:t('select')})
    return
  }
  window.AKEModuleOverview.render(detail.value,{
    title:t('overview.title'), description:t('overview.description'),
    group:item => ({id:item.categoryId,name:item.categoryName || t('otherItems'),order:item.categoryOrder}),
    onReset:() => { ++generation; selected.value = null; flowItemId.value = null },
    onSelect:select,
    sidebarSelector:item => '.ake-ui-directory__item[data-item-id="'+CSS.escape(item.itemId)+'"]',
    items:filtered.value.map(item => ({...item,id:item.itemId,image:item.icon,fallback:t('overview.fallback')}))
  })
}

async function refresh() {
  const revision = ++loadGeneration
  try {
    const items = await window.AKEV3.manifest('item')
    if (revision !== loadGeneration) return
    loaded.value = true
    all.value = items
  } catch(error) {
    if (revision === loadGeneration) window.AKEUI.setState(detail.value,{state:'error',message:t('loadFailed',{message:error.message})})
  }
}
function configChanged() {
  query.value = ''
  selectedCategories.clear()
  selectedRarities.clear()
  showHidden.value = window.akeData.getConfig().showHidden
  refresh()
}
watch(filtered, updateDetail, {flush:'post'})
onMounted(() => {
  initOverview()
  window.addEventListener('globalConfigChanged', configChanged)
  const ready = (async () => {
    await window.configLoaded
    try { types.value = (await window.akeLoadMaps()).item_type_map || {} } catch { types.value = {} }
    await refresh()
  })()
  window.__akeRouter.registerEntrySelector('v3_item', id => {
    const item = rows.value.find(row => row.itemId === id)
    return item ? select(item) : false
  }, ready)
})
onUnmounted(() => {
  ++generation
  ++loadGeneration
  window.removeEventListener('globalConfigChanged', configChanged)
})
</script>

<template>
<div class="ake-ui-directory" @ake-select-item="openItemFromViewer" data-ake-v3-module="item" data-ake-module="item">
  <aside class="ake-ui-directory__sidebar">
    <label class="ake-ui-directory__search">
      <input id="v2itemSearchInput" v-model="query" class="ake-ui-input" data-i18n-placeholder="modules.item.search">
    </label>
    <div class="ake-ui-filter" :class="{'is-expanded': expanded}" id="v2itemFilterBar">
      <button class="ake-ui-filter__toggle" id="v2itemFilterToggle" type="button" :aria-expanded="expanded" @click="expanded = !expanded" aria-controls="v2itemFilterContent">
        <span id="v2itemFilterSummary" class="ake-ui-filter__summary">{{ summary }}</span>
        <span class="ake-ui-filter__chevron" aria-hidden="true">
        </span>
      </button>
      <div class="ake-ui-filter__content" id="v2itemFilterContent" :hidden="!expanded">
        <div class="ake-ui-filter__group">
          <span class="ake-ui-filter__label" data-i18n="common.rarity">common.rarity</span>
          <div class="ake-ui-filter__options" id="v2itemRarityFilter">
            <button v-for="option in rarities" :key="option.id" type="button" class="ake-ui-filter__button" data-layout="compact" data-density="regular" :aria-pressed="selectedRarities.has(option.id)" :class="{'is-active': selectedRarities.has(option.id)}" @click="toggle(selectedRarities, option.id)">{{ option.name }}</button>
          </div>
        </div>
        <div class="ake-ui-filter__group">
          <span class="ake-ui-filter__label" data-i18n="common.category">common.category</span>
          <div class="ake-ui-filter__options" id="v2itemCategoryFilter">
            <button v-for="option in categories" :key="option.id" type="button" class="ake-ui-filter__button" data-layout="compact" data-density="regular" :aria-pressed="selectedCategories.has(option.id)" :class="{'is-active': selectedCategories.has(option.id)}" @click="toggle(selectedCategories, option.id)">{{ option.name }}</button>
          </div>
        </div>
      </div>
    </div>
    <div id="v2itemList" class="ake-ui-directory__list">
      <ItemDirectory :items="filtered" :selected="selected" :category-name="categoryName" @select="select" />
      <div v-if="loaded && !filtered.length" class="ake-ui-state">{{ t("noMatches") }}</div>
    </div>
  </aside>
  <main @click="followRecipe" id="v2itemDetail" class="ake-ui-directory__content">
    <div ref="detail" data-ake-overview-host><div class="ake-ui-state" data-state="loading" data-layout="page" data-i18n="modules.item.loading">modules.item.loading</div></div>
    <RecipeFlowViewerPage ref="viewer" v-if="flowItemId" :item-id="flowItemId" @switch-item="switchFlowItem" />
  </main>
  <button class="ake-ui-directory__mobile-button" @click="mobileOpen = true" id="v2itemMobileListBtn" type="button" data-i18n="common.list">common.list</button>
  <div id="v2itemMobileListOverlay" class="ake-ui-directory__mobile-overlay" :aria-hidden="!mobileOpen" :class="{'is-open': mobileOpen}" @click.self="mobileOpen = false">
    <section class="ake-ui-directory__mobile-panel">
      <header class="ake-ui-directory__mobile-header" data-i18n="modules.item.select">modules.item.select</header>
      <div class="ake-ui-directory__mobile-list" id="v2itemMobileListContent">
        <ItemDirectory v-if="mobileOpen" :items="filtered" :selected="selected" :category-name="categoryName" @select="select" />
      </div>
    </section>
  </div>
</div>
</template>
