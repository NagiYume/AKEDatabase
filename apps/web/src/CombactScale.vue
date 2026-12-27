<script setup>
import { computed, ref, watch } from 'vue'
import { t } from './runtime/combact-model.js'
import { formatNumber } from './runtime/combact-buffs.js'

const props = defineProps({ scale: { type: Object, required: true } })
const s = (key, params) => t('guideScaling.' + key, params)
const value = ref(props.scale.initial)
watch(() => props.scale, next => { value.value = next.initial })
const valid = computed(() => Number.isFinite(value.value) && value.value >= (props.scale.min ?? 0) && value.value <= props.scale.max
  && (!props.scale.integer || Number.isInteger(value.value)))
const output = computed(() => valid.value ? props.scale.sample(value.value) : [])
</script>

<template>
  <section class="combact-scaling">
    <h4>{{ scale.title }}</h4>
    <p>{{ scale.description }}</p>
    <div class="combact-example">
      <label>{{ s('try', { input: scale.input }) }}
        <input type="number" class="ake-ui-input" :min="scale.min ?? 0" :max="scale.max" :step="scale.integer ? 1 : 'any'"
          :inputmode="scale.integer ? 'numeric' : 'decimal'" :value="value" :aria-invalid="!valid"
          @input="value = $event.target.value === '' ? '' : $event.target.valueAsNumber">
      </label>
      <div aria-live="polite" class="combact-answer">
        <template v-if="valid">
          <span v-for="([key, amount], i) in output" :key="i"><small>{{ key }}</small><strong>{{ amount || '—' }}</strong></span>
        </template>
        <span v-else class="combact-note">{{ s(scale.min ? 'invalidCase' : scale.integer ? 'invalidCount' : 'invalid', { min: scale.min, n: formatNumber(scale.max) }) }}</span>
      </div>
    </div>
    <div class="combact-scroll" tabindex="0" role="region" :aria-label="scale.title">
      <table>
        <thead><tr>
          <th scope="col">{{ scale.headers[0] }}</th>
          <th v-for="(n, j) in scale.samples" :key="j" scope="col" :data-current="n === value">
            <button type="button" class="combact-focus" :aria-pressed="n === value" @click="value = n">{{ scale.headers[j + 1] }}</button>
          </th>
        </tr></thead>
        <tbody><tr v-for="(row, j) in scale.rows" :key="j">
          <th scope="row">{{ row[0] }}</th>
          <td v-for="(cell, k) in row.slice(1)" :key="k" :data-current="scale.samples[k] === value">{{ cell }}</td>
        </tr></tbody>
      </table>
    </div>
  </section>
</template>
