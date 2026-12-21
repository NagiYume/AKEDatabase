import { ref } from 'vue'

// Both light palettes live in light.css. Keep first paint in index.html in sync.
export const themes = ['light', 'classic', 'yellow', 'dark']
export const currentTheme = ref(document.documentElement.dataset.akeTheme || 'light')
