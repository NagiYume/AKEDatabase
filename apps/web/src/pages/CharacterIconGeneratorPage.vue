<script>
import AkeDetails from '../AkeDetails.vue'
export { default as createController } from '../runtime/misc-character-icon-generator.js'
export const cacheController = true
export default { name: 'CharacterIconGeneratorPage', components: { AkeDetails } }
</script>

<template>
<section class="ake-ui-tool ake-ui-page ake-ui-detail" data-ake-view="icon-generator" data-ake-module="character_icon_generator" aria-labelledby="miscIconGeneratorTitle">
    <header class="ake-ui-detail-header misc-icon-generator__header">
        <div class="ake-ui-detail-copy">
            <div class="ake-ui-detail-title-row">
                <h2 class="ake-ui-detail-title" id="miscIconGeneratorTitle" data-i18n="modules.misc.characterIconGenerator.title">角色图标生成器</h2>
            </div>
        </div>
        <span id="miscIconGeneratorStatus" class="ake-ui-state misc-icon-generator__status" data-density="compact" role="status" aria-live="polite"></span>
    </header>

    <div class="misc-icon-generator__workspace">
        <div class="misc-icon-generator__controls misc-icon-generator__picker">
            <section class="ake-ui-section" aria-labelledby="miscIconCharacterLabel">
                <header class="ake-ui-section__header">
                    <h3 class="ake-ui-section__title" id="miscIconCharacterLabel" data-i18n="modules.misc.characterIconGenerator.character">角色</h3>
                    <span id="miscIconCharacterCount" class="ake-ui-section__meta" aria-hidden="true"></span>
                </header>
                <label class="ake-ui-directory__search">
                    <span class="ake-ui-directory__search-icon" aria-hidden="true"></span>
                    <input id="miscIconCharacterSearch" class="ake-ui-input" type="search" autocomplete="off"
                        data-i18n-placeholder="modules.misc.characterIconGenerator.searchPlaceholder"
                        data-i18n-aria-label="modules.misc.characterIconGenerator.searchCharacter"
                        aria-label="搜索角色"
                        placeholder="搜索角色">
                </label>
                <div id="miscIconCharacterList" class="misc-icon-generator__character-list" role="listbox" aria-labelledby="miscIconCharacterLabel"></div>
            </section>

            <section class="ake-ui-section" aria-labelledby="miscIconSkillLabel">
                <header class="ake-ui-section__header">
                    <h3 class="ake-ui-section__title" id="miscIconSkillLabel" data-i18n="modules.misc.characterIconGenerator.skill">技能</h3>
                </header>
                <div id="miscIconSkillList" class="misc-icon-generator__skill-list" role="radiogroup" aria-labelledby="miscIconSkillLabel"></div>
            </section>
        </div>

        <section class="ake-ui-section misc-icon-generator__preview" aria-labelledby="miscIconPreviewLabel">
            <header class="ake-ui-section__header misc-icon-generator__preview-heading">
                <h3 class="ake-ui-section__title" id="miscIconPreviewLabel" data-i18n="modules.misc.characterIconGenerator.preview">预览</h3>
                <button id="miscIconDownload" class="ake-ui-button ake-ui-button--primary" type="button" disabled>
                    <span data-i18n="modules.misc.characterIconGenerator.downloadPng">下载 PNG</span>
                </button>
            </header>
            <p class="misc-icon-generator__selection" id="miscIconSelection"></p>
            <div class="misc-icon-generator__canvas-stage">
                <canvas id="miscIconCanvas" width="512" height="512" role="img"></canvas>
            </div>
        </section>

        <div class="misc-icon-generator__controls misc-icon-generator__options">
            <section class="ake-ui-section" aria-labelledby="miscIconLayoutLabel">
                <header class="ake-ui-section__header">
                    <h3 class="ake-ui-section__title" id="miscIconLayoutLabel" data-i18n="modules.misc.characterIconGenerator.layout">构图</h3>
                </header>
                <div class="ake-ui-filter__options" id="miscIconLayoutOptions" role="radiogroup" aria-labelledby="miscIconLayoutLabel">
                    <button class="ake-ui-filter__button is-active" type="button" data-layout="character" role="radio" aria-checked="true"
                        data-i18n="modules.misc.characterIconGenerator.characterFocus">角色主图</button>
                    <button class="ake-ui-filter__button" type="button" data-layout="skill" role="radio" aria-checked="false"
                        data-i18n="modules.misc.characterIconGenerator.skillFocus">技能主图</button>
                    <button class="ake-ui-filter__button" type="button" data-layout="skill-attributes" role="radio" aria-checked="false"
                        data-i18n="modules.misc.characterIconGenerator.skillAttributesFocus">技能带属性</button>
                </div>
            </section>

            <section class="ake-ui-section" aria-labelledby="miscIconSizeLabel">
                <header class="ake-ui-section__header">
                    <h3 class="ake-ui-section__title" id="miscIconSizeLabel" data-i18n="modules.misc.characterIconGenerator.size">尺寸</h3>
                </header>
                <div class="ake-ui-filter__options" id="miscIconSizeOptions" role="radiogroup" aria-labelledby="miscIconSizeLabel">
                    <button class="ake-ui-filter__button" type="button" data-size="192" role="radio" aria-checked="false">192 x 192</button>
                    <button class="ake-ui-filter__button is-active" type="button" data-size="256" role="radio" aria-checked="true">256 x 256</button>
                    <button class="ake-ui-filter__button" type="button" data-size="384" role="radio" aria-checked="false">384 x 384</button>
                    <button class="ake-ui-filter__button" type="button" data-size="512" role="radio" aria-checked="false">512 x 512</button>
                    <button class="ake-ui-filter__button" type="button" data-size="1024" role="radio" aria-checked="false">1024 x 1024</button>
                    <button class="ake-ui-filter__button" type="button" data-size="custom" role="radio" aria-checked="false"
                        data-i18n="modules.misc.characterIconGenerator.customSize">自定义</button>
                </div>
                <div id="miscIconCustomSizeOptions" hidden>
                    <label class="ake-ui-form-row">
                        <span data-i18n="modules.misc.characterIconGenerator.width">宽度</span>
                        <input id="miscIconCustomWidth" class="ake-ui-control" type="number" min="64" max="2048"
                            step="1" value="1024" inputmode="numeric">
                    </label>
                    <label class="ake-ui-form-row">
                        <span data-i18n="modules.misc.characterIconGenerator.height">高度</span>
                        <input id="miscIconCustomHeight" class="ake-ui-control" type="number" min="64" max="2048"
                            step="1" value="1024" inputmode="numeric">
                    </label>
                    <label class="ake-ui-form-row misc-icon-generator__toggle">
                        <input id="miscIconCustomLockRatio" class="ake-ui-switch" type="checkbox" checked>
                        <span data-i18n="modules.misc.characterIconGenerator.lockAspectRatio">锁定长宽比</span>
                    </label>
                </div>
            </section>

            <div id="miscIconSkillBackgroundOptions" class="misc-icon-generator__toggles" hidden>
                <label class="ake-ui-form-row misc-icon-generator__toggle">
                    <input id="miscIconTransparent" class="ake-ui-switch" type="checkbox">
                    <span data-i18n="modules.misc.characterIconGenerator.transparentBackground">透明背景</span>
                </label>
                <AkeDetails id="miscIconSkillLayerOptions" title="图层" title-key="modules.misc.characterIconGenerator.skillLayers" open hidden>
                    <label class="ake-ui-form-row misc-icon-generator__toggle">
                        <input class="ake-ui-switch" type="checkbox" data-skill-layer="skill" checked>
                        <span data-i18n="modules.misc.characterIconGenerator.skillLayer">技能主视觉</span>
                    </label>
                    <label class="ake-ui-form-row misc-icon-generator__toggle">
                        <input class="ake-ui-switch" type="checkbox" data-skill-layer="backgroundBase" checked>
                        <span data-i18n="modules.misc.characterIconGenerator.backgroundBaseLayer">背景底色</span>
                    </label>
                    <label class="ake-ui-form-row misc-icon-generator__toggle">
                        <input class="ake-ui-switch" type="checkbox" data-skill-layer="skillLine" checked>
                        <span data-i18n="modules.misc.characterIconGenerator.skillLineLayer">技能类型背景</span>
                    </label>
                    <label class="ake-ui-form-row misc-icon-generator__toggle">
                        <input class="ake-ui-switch" type="checkbox" data-skill-layer="skillColor" checked>
                        <span data-i18n="modules.misc.characterIconGenerator.skillColorLayer">属性颜色</span>
                    </label>
                    <label class="ake-ui-form-row misc-icon-generator__toggle">
                        <input class="ake-ui-switch" type="checkbox" data-skill-layer="character" checked>
                        <span data-i18n="modules.misc.characterIconGenerator.characterLayer">角色图标</span>
                    </label>
                    <label class="ake-ui-form-row misc-icon-generator__toggle">
                        <input class="ake-ui-switch" type="checkbox" data-skill-layer="portraitRing" checked>
                        <span data-i18n="modules.misc.characterIconGenerator.portraitRingLayer">角色外环</span>
                    </label>
                    <label class="ake-ui-form-row misc-icon-generator__toggle">
                        <input class="ake-ui-switch" type="checkbox" data-skill-layer="skillRing" checked>
                        <span data-i18n="modules.misc.characterIconGenerator.skillRingLayer">技能外环</span>
                    </label>
                    <label class="ake-ui-form-row misc-icon-generator__toggle">
                        <input class="ake-ui-switch" type="checkbox" data-skill-layer="decoration" checked>
                        <span data-i18n="modules.misc.characterIconGenerator.decorationLayer">装饰元素</span>
                    </label>
                </AkeDetails>
            </div>
        </div>
    </div>
</section>
</template>
