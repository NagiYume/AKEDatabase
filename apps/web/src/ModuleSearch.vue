<script setup>
import { computed, ref, watch } from 'vue'
import AkeIcon from './AkeIcon.vue'
import { navigation } from './navigation.js'

const props = defineProps({ mobile: Boolean, dashboard: Boolean })
const field = ref(null)
const draft = ref('')
const focused = ref(false)
const tr = (key, params) => window.akeI18n?.t(key, params) ?? key
const search = computed(() => navigation.top.find(item => item.id === 'search'))
const query = computed(() => draft.value.trim())
const suggestions = computed(() => {
  const word = query.value.toLocaleLowerCase()
  if (!word || !focused.value) return []
  const matches = text => text.toLocaleLowerCase().includes(word) || window.AKEModuleSearch?.matches(text, word)
  const direct = []
  const related = []
  for (const item of navigation.configurable) {
    if (matches(item.label)) direct.push(item)
    else if (matches(tr('nav.categories.' + item.category))) related.push(item)
  }
  return [...direct, ...related]
})

function open(event, item) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || item.externalUrl) return
  event.preventDefault()
  focused.value = false
  draft.value = ''
  navigation.open(item, props.mobile)
}

function submit() {
  focused.value = false
  navigation.search(search.value, query.value, props.mobile)
}

function leave(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) focused.value = false
}

function handleKeys(event) {
  if (event.isComposing || !suggestions.value.length) return
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    field.value.focus()
    focused.value = false
    return
  }
  if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return
  event.preventDefault()
  const options = [field.value, ...event.currentTarget.querySelectorAll('.module-matches > *')]
  const offset = event.key === 'ArrowDown' ? 1 : -1
  options[(options.indexOf(event.target) + offset + options.length) % options.length].focus()
}

function focus() {
  if (!field.value || field.value.closest('[inert]')) return
  field.value.focus()
  field.value.select()
  focused.value = true
}
defineExpose({ focus })

watch(() => navigation.mobileMenuOpen, open => {
  if (props.mobile && !open) focused.value = false
})
</script>

<template>
  <form v-if="search" class="module-search" role="search" @submit.prevent="submit" @keydown="handleKeys" @focusout="leave">
    <div class="ake-ui-directory__search ake-module-search-row">
      <button type="submit" class="ake-ui-icon-button" :aria-label="tr('modules.search.submit')"
        :title="mobile ? tr('modules.search.submit') : tr('modules.search.submit') + ' (Ctrl + K)'">
        <AkeIcon name="search" />
      </button>
      <input :id="dashboard ? 'homeSearchInput' : undefined" ref="field" v-model="draft" type="search" autocomplete="off"
        class="ake-ui-input" :placeholder="tr(dashboard ? 'dashboard.search' : 'modules.search.placeholder')" :aria-label="tr('modules.search.title')"
        aria-keyshortcuts="Control+k Meta+k" @focus="focused = true" @input="focused = true" @click="focused = true">
      <kbd v-if="dashboard">Ctrl K</kbd>
    </div>
    <div v-if="suggestions.length" class="module-matches" @mousedown.prevent>
      <a v-for="item in suggestions" :key="item.id" :href="item.externalUrl || '?plugin=' + encodeURIComponent(item.id)"
        @click="open($event, item)">
        <span>{{ item.label }}</span>
        <small>{{ tr('nav.categories.' + item.category) }}</small>
      </a>
      <button type="submit">{{ tr('nav.searchAll', { query }) }}</button>
    </div>
  </form>
</template>
