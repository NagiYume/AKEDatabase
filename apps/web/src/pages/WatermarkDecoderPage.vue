<script>
import { onMounted } from 'vue'
import initAkeWatermark from '../runtime/ake-watermark.js'
export { default as createController } from '../runtime/misc-watermark-decoder.js'
export default { name: 'WatermarkDecoderPage', setup() {
  onMounted(initAkeWatermark)
} }
</script>

<template>
<section class="ake-ui-page ake-ui-detail" data-ake-view="watermark-decoder" data-ake-module="watermark_decoder" aria-labelledby="miscWatermarkDecoderTitle">
    <header class="ake-ui-detail-header">
        <div class="ake-ui-detail-copy">
            <div class="ake-ui-detail-eyebrow" data-i18n="modules.misc.watermarkDecoder.eyebrow">频域水印</div>
            <div class="ake-ui-detail-title-row">
                <h2 class="ake-ui-detail-title" id="miscWatermarkDecoderTitle" data-i18n="modules.misc.watermarkDecoder.title">图片水印解析器</h2>
            </div>
            <p class="ake-ui-detail-subtitle" data-i18n="modules.misc.watermarkDecoder.summary">读取角色技能弹窗图片中的隐蔽定位水印。</p>
        </div>
    </header>

    <section class="ake-ui-section" aria-labelledby="miscWatermarkDecoderInputTitle">
        <header class="ake-ui-section__header">
            <h3 class="ake-ui-section__title" id="miscWatermarkDecoderInputTitle" data-i18n="modules.misc.watermarkDecoder.file">PNG 文件</h3>
        </header>
        <div class="ake-ui-toolbar watermark-decoder-toolbar">
            <input id="miscWatermarkDecoderFile" type="file" accept="image/png,image/*" hidden>
            <button id="miscWatermarkDecoderChooseFile" class="ake-ui-button ake-ui-button--secondary" type="button"
                data-i18n="modules.misc.watermarkDecoder.inputTitle">选择图片</button>
            <button id="miscWatermarkDecoderDecode" class="ake-ui-button ake-ui-button--primary" type="button" disabled
                data-i18n="modules.misc.watermarkDecoder.decode">解析水印</button>
            <kbd class="ake-ui-badge">Ctrl+V</kbd>
        </div>
        <div id="miscWatermarkDecoderStatus" aria-live="polite">
            <div class="ake-ui-state" data-state="empty" data-density="compact">
                <p class="ake-ui-state__message" data-i18n="modules.misc.watermarkDecoder.empty">请选择包含水印的 PNG 图片。</p>
            </div>
        </div>
    </section>

    <section id="miscWatermarkDecoderResult" class="ake-ui-section" aria-labelledby="miscWatermarkDecoderResultTitle" hidden>
        <header class="ake-ui-section__header">
            <h3 class="ake-ui-section__title" id="miscWatermarkDecoderResultTitle" data-i18n="modules.misc.watermarkDecoder.resultTitle">解析结果</h3>
        </header>
        <div id="miscWatermarkDecoderFields" class="ake-ui-section__body"></div>
    </section>
</section>
</template>
