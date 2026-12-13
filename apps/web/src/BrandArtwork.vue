<script setup>
import mark from '../brand/B-Vector/Light/mark.svg'
import markDark from '../brand/B-Vector/Dark/mark.svg'
import wordmark from '../brand/B-Vector/Light/wordmark.svg'
import wordmarkDark from '../brand/B-Vector/Dark/wordmark.svg'
import horizontal from '../brand/B-Vector/Light/horizontal.svg'
import horizontalDark from '../brand/B-Vector/Dark/horizontal.svg'

defineProps({ variant: { type: String, required: true } })
const artwork = {
    mark: [mark, markDark],
    wordmark: [wordmark, wordmarkDark],
    horizontal: [horizontal, horizontalDark]
}
</script>

<template>
    <span class="brand-artwork">
        <img v-for="src in artwork[variant]" :key="src" :src="src"
            :alt="variant === 'mark' ? '' : 'AKEData'" draggable="false">
    </span>
</template>
