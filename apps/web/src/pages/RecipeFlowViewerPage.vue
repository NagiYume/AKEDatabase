<script>
export { default as createController } from '../runtime/misc-recipe-flow-viewer.js'
export const cacheController = true
export default {name: 'RecipeFlowViewerPage'}
</script>

<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import mountFlow from '../runtime/misc-recipe-flow-viewer.js'

const props = defineProps({ itemId: String })
const emit = defineEmits(['switch-item'])
const panelRoot = ref(null)
const lifetime = new AbortController()
let controller
watch(() => props.itemId, id => controller?.selectItem(id))
onBeforeUnmount(() => lifetime.abort())
onMounted(async () => {
    if (!props.itemId) return
    const root = panelRoot.value
    const signal = lifetime.signal
    try {
        window.akeData?.translateDOM?.(root)
        const initialId = props.itemId
        controller = await mountFlow({
            root, routeId: initialId, signal,
            onSwitchItem: id => emit('switch-item', id),
            table: name => window.AKEV3.table(name),
            text: (value, fallback) => window.AKEV3.text(value, fallback),
            escapeHtml: value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
                .replaceAll('>', '&gt;').replaceAll('"', '&quot;'),
            on: (target, type, fn, options) => target.addEventListener(type, fn,
                { ...(typeof options === 'boolean' ? { capture: options } : options), signal }),
            setTimeout: window.setTimeout.bind(window)
        })
        if (initialId !== props.itemId) controller?.selectItem(props.itemId)
    } catch (error) {
        if (!signal.aborted) window.AKEUI.setState(root.querySelector('#recipeFlowViewerUpstream'),
            { state: 'error', message: error.message })
    }
})
</script>

<template>
<section ref="panelRoot" class="recipe-flow-panel" data-ake-entry-target="self" data-ake-view="recipe-flow-viewer" data-ake-module="recipe_flow_viewer" aria-labelledby="recipeFlowViewerTitle">
    <header class="recipe-flow-top">
        <div class="recipe-flow-heading">
            <h2 id="recipeFlowViewerTitle" data-i18n="modules.misc.recipeFlowViewer.title">Recipe Flow Viewer</h2>
            <strong id="recipeFlowViewerMainItem" class="ake-ui-badge" data-tone="muted"></strong>
        </div>
        <div v-if="!itemId" class="recipe-flow-picker">
            <input id="recipeFlowViewerSearch" class="ake-ui-control" type="search" autocomplete="off" spellcheck="false" disabled
                role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="recipeFlowViewerOptions"
                data-i18n-placeholder="modules.misc.recipeFlowViewer.searchPlaceholder"
                data-i18n-aria-label="modules.misc.recipeFlowViewer.searchItem" aria-label="Search items">
            <div id="recipeFlowViewerResults" class="ake-ui-tree" hidden>
                <div class="ake-ui-tree__section-header">
                    <span id="recipeFlowViewerResultsLabel" data-i18n="modules.misc.recipeFlowViewer.searchResults">Search results</span>
                    <span id="recipeFlowViewerResultCount" role="status"></span>
                </div>
                <div id="recipeFlowViewerOptions" role="listbox" aria-labelledby="recipeFlowViewerResultsLabel"></div>
            </div>
        </div>
        <div class="recipe-flow-actions">
            <button class="ake-ui-button ake-ui-button--secondary recipe-flow-interaction" type="button"
                data-flow-interaction data-i18n="modules.misc.recipeFlowViewer.touchControls"
                aria-pressed="false" disabled>Pan and zoom</button>
            <button id="recipeFlowViewerFullscreen" class="ake-ui-button ake-ui-button--secondary ake-ui-button--icon" type="button"
                data-i18n-aria-label="modules.misc.recipeFlowViewer.fullscreen" aria-label="Full screen" disabled></button>
            <button id="recipeFlowViewerExport" class="ake-ui-button ake-ui-button--secondary ake-ui-button--icon" type="button"
                data-i18n-aria-label="modules.misc.recipeFlowViewer.exportPng" aria-label="Export PNG" disabled></button>
        </div>
        <div id="recipeFlowViewerStatus" role="status" aria-live="polite"></div>
    </header>
    <div id="recipeFlowViewerUpstream"></div>
    <output id="recipeFlowViewerZoom" hidden></output>
    <section id="recipeFlowViewerSelected" class="recipe-flow-inspector" aria-live="polite" hidden></section>
</section>
</template>
