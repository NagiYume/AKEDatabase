<script setup>
import { computed, ref, watch } from 'vue'
import AkeDetails from './AkeDetails.vue'
import { t } from './runtime/combact-model.js'

const props = defineProps({ route: { type: Object, required: true } })
const g = (key, params) => t('guideText.' + key, params)
const open = ref(false)
const limit = ref(12)
watch(() => props.route, () => { limit.value = 12 })
const count = computed(() => props.route.conditions.length)
</script>

<template>
  <div v-if="route.lead" class="combact-prerequisite">{{ route.lead }}</div>
  <slot />
  <div v-if="route.example" class="combact-note">{{ route.example }}</div>
  <AkeDetails v-if="count" class="combact-routes" @toggle="open = $event.target.open"
    :title="count > 1 ? g('variableRoute', { n: count }) : g('showRoute')">
    <template v-if="open">
      <p v-if="count > 1" class="combact-note">{{ g('sameOutcome') }}</p>
      <p v-for="line in route.conditions.slice(0, limit)" :key="line">{{ line }}</p>
      <button v-if="count > limit" type="button" class="ake-ui-button ake-ui-button--secondary"
        @click="limit += 20">{{ g('routesMore', { n: count - limit }) }}</button>
    </template>
  </AkeDetails>
</template>
