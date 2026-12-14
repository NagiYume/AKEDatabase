<script>
import { onMounted } from 'vue'
import AkeDetails from '../AkeDetails.vue'
import initAkeWatermark from '../runtime/ake-watermark.js'
export { default as createController } from '../runtime/misc-character-skill-popup-generator.js'
export const cacheController = true
export default {name: 'CharacterSkillPopupGeneratorPage', components: { AkeDetails }, setup() {
  onMounted(() => {
    initAkeWatermark()
  })
}}
</script>

<template>
<section class="ake-ui-tool ake-ui-page ake-ui-detail" data-ake-view="icon-generator" data-ake-module="character_skill_popup_generator" aria-labelledby="miscSkillPopupGeneratorTitle">
    <header class="ake-ui-detail-header misc-icon-generator__header">
        <div class="ake-ui-detail-copy">
            <div class="ake-ui-detail-title-row">
                <h2 class="ake-ui-detail-title" id="miscSkillPopupGeneratorTitle" data-i18n="modules.misc.characterSkillPopupGenerator.title">角色技能弹窗生成器</h2>
            </div>
        </div>
        <span id="miscSkillPopupGeneratorStatus" class="ake-ui-state misc-icon-generator__status" data-density="compact" role="status" aria-live="polite"></span>
    </header>

    <div class="misc-icon-generator__workspace">
        <div class="misc-icon-generator__controls misc-icon-generator__picker">
            <section class="ake-ui-section" aria-labelledby="miscSkillPopupCharacterLabel">
                <header class="ake-ui-section__header">
                    <h3 class="ake-ui-section__title" id="miscSkillPopupCharacterLabel" data-i18n="modules.misc.characterSkillPopupGenerator.character">角色</h3>
                    <span id="miscSkillPopupCharacterCount" class="ake-ui-section__meta" aria-hidden="true"></span>
                </header>
                <label class="ake-ui-directory__search">
                    <span class="ake-ui-directory__search-icon" aria-hidden="true"></span>
                    <input id="miscSkillPopupCharacterSearch" class="ake-ui-input" type="search" autocomplete="off"
                        data-i18n-placeholder="modules.misc.characterSkillPopupGenerator.searchPlaceholder"
                        data-i18n-aria-label="modules.misc.characterSkillPopupGenerator.searchCharacter"
                        aria-label="搜索角色"
                        placeholder="搜索角色">
                </label>
                <div id="miscSkillPopupCharacterList" class="misc-icon-generator__character-list" role="listbox" aria-labelledby="miscSkillPopupCharacterLabel"></div>
            </section>

            <section class="ake-ui-section" aria-labelledby="miscSkillPopupSkillLabel">
                <header class="ake-ui-section__header">
                    <h3 class="ake-ui-section__title" id="miscSkillPopupSkillLabel" data-i18n="modules.misc.characterSkillPopupGenerator.skill">技能</h3>
                </header>
                <div id="miscSkillPopupSkillList" class="misc-icon-generator__skill-list" role="radiogroup" aria-labelledby="miscSkillPopupSkillLabel"></div>
            </section>

            <section class="ake-ui-section" aria-labelledby="miscSkillPopupLevelLabel">
                <header class="ake-ui-section__header">
                    <h3 class="ake-ui-section__title" id="miscSkillPopupLevelLabel" data-i18n="modules.misc.characterSkillPopupGenerator.level">技能等级</h3>
                </header>
                <select id="miscSkillPopupLevel" class="ake-ui-control ake-ui-control--select" aria-label="技能等级"
                    data-i18n-aria-label="modules.misc.characterSkillPopupGenerator.level"></select>
            </section>

            <section id="miscSkillPopupLizhiyanConditions" class="ake-ui-section" aria-labelledby="miscSkillPopupLizhiyanConditionsLabel" hidden>
                <header class="ake-ui-section__header">
                    <h3 class="ake-ui-section__title" id="miscSkillPopupLizhiyanConditionsLabel">诀分支条件</h3>
                </header>
                <div class="ake-ui-form-row">
                    <label for="miscSkillPopupLizhiyanWill">意志值</label>
                    <input id="miscSkillPopupLizhiyanWill" class="ake-ui-control" type="number" min="0" step="1" value="500">
                </div>
                <div class="ake-ui-form-row">
                    <label for="miscSkillPopupLizhiyanWisd">智识值</label>
                    <input id="miscSkillPopupLizhiyanWisd" class="ake-ui-control" type="number" min="0" step="1" value="500">
                </div>
            </section>
        </div>

        <section class="ake-ui-section misc-icon-generator__preview" aria-labelledby="miscSkillPopupPreviewLabel">
            <header class="ake-ui-section__header misc-icon-generator__preview-heading">
                <h3 class="ake-ui-section__title" id="miscSkillPopupPreviewLabel" data-i18n="modules.misc.characterSkillPopupGenerator.preview">预览</h3>
                <button id="miscSkillPopupDownload" class="ake-ui-button ake-ui-button--primary" type="button" disabled>
                    <span data-i18n="modules.misc.characterSkillPopupGenerator.downloadPng">下载 PNG</span>
                </button>
            </header>
            <p class="misc-icon-generator__selection" id="miscSkillPopupSelection"></p>
            <div class="misc-icon-generator__canvas-stage">
                <canvas id="miscSkillPopupCanvas" width="1428" height="1280" role="img"></canvas>
            </div>
        </section>

        <div class="misc-icon-generator__controls misc-icon-generator__options">
            <section class="ake-ui-section" aria-labelledby="miscSkillPopupOptionsLabel">
                <header class="ake-ui-section__header">
                    <h3 class="ake-ui-section__title" id="miscSkillPopupOptionsLabel">显示选项</h3>
                </header>
                <div class="misc-icon-generator__toggles">
                    <label class="ake-ui-form-row misc-icon-generator__toggle">
                        <input id="miscSkillPopupBackgroundToggle" class="ake-ui-switch" type="checkbox">
                        <span>显示角色立绘背景</span>
                    </label>
                    <label class="ake-ui-form-row misc-icon-generator__toggle">
                        <input id="miscSkillPopupEditorToggle" class="ake-ui-switch" type="checkbox">
                        <span>启用自主编辑</span>
                    </label>
                </div>
            </section>

            <AkeDetails id="miscSkillPopupEditor" title="自主编辑" open hidden>
                <p id="miscSkillPopupEditorWarning" class="ake-ui-state misc-icon-generator__status" data-density="compact" data-state="error" role="alert" hidden
                    >您正在修改游戏内原始文本，网站不对导出后信息真实性负责</p>
                <div class="ake-ui-form-row">
                    <label for="miscSkillPopupEditorName">技能名称</label>
                    <input id="miscSkillPopupEditorName" class="ake-ui-control" type="text" maxlength="80">
                </div>
                <div class="ake-ui-form-row">
                    <label>背景图片</label>
                    <div class="ake-ui-list">
                        <button id="miscSkillPopupEditorChooseBackground" class="ake-ui-button ake-ui-button--secondary" type="button">选择背景图片</button>
                        <input id="miscSkillPopupEditorBackground" type="file" accept="image/png,image/jpeg,image/webp" hidden>
                        <button id="miscSkillPopupEditorClearBackground" class="ake-ui-button ake-ui-button--secondary" type="button">清除自定义背景</button>
                    </div>
                </div>
                <div class="ake-ui-form-row">
                    <label for="miscSkillPopupEditorStyle">描述样式</label>
                    <select id="miscSkillPopupEditorStyle" class="ake-ui-control ake-ui-control--select"></select>
                </div>
                <div class="ake-ui-form-row">
                    <label for="miscSkillPopupEditorDescription">技能描述</label>
                    <textarea id="miscSkillPopupEditorDescription" class="ake-ui-control" rows="10" maxlength="12000"></textarea>
                </div>
                <section class="ake-ui-section">
                    <header class="ake-ui-section__header ake-ui-section__header--nested">
                        <h4 class="ake-ui-section__title">附加信息</h4>
                    </header>
                    <div id="miscSkillPopupEditorExtras" class="ake-ui-list"></div>
                    <button id="miscSkillPopupEditorAddExtra" class="ake-ui-button ake-ui-button--secondary" type="button">添加附加信息</button>
                </section>
            </AkeDetails>
        </div>
    </div>
</section>
</template>
