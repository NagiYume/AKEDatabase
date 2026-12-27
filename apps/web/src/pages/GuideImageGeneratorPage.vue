<script>
import { onMounted } from 'vue'
import AkeDetails from '../AkeDetails.vue'
import initMiscGuideReferenceDraw from '../runtime/misc-guide-reference-draw.js'
import initMiscGuideReferenceTemplate from '../runtime/misc-guide-reference-template.js'
export { default as createController } from '../runtime/misc-guide-image-generator.js'
export default {name: 'GuideImageGeneratorPage', components: { AkeDetails }, setup() {
  onMounted(() => {
    initMiscGuideReferenceDraw()
    initMiscGuideReferenceTemplate()

  })
}}
</script>

<template>
<section class="ake-ui-tool ake-ui-page ake-ui-detail guide-image-generator" data-ake-view="guide-image-generator" data-ake-module="guide_image_generator" aria-labelledby="guideImageGeneratorTitle">
    <header class="ake-ui-detail-header misc-icon-generator__header">
        <div class="ake-ui-detail-copy">
            <div class="ake-ui-detail-title-row">
                <h2 class="ake-ui-detail-title" id="guideImageGeneratorTitle">兔头攻略图生成器</h2>
            </div>
        </div>
        <div id="guideImageGeneratorStatus" aria-live="polite"></div>
    </header>

    <div class="misc-icon-generator__workspace">
        <div class="misc-icon-generator__controls ake-ui-scroll-y">
            <AkeDetails title="输出设置" open>
                <div class="ake-ui-form-row">
                    <label for="guideImageMode">版式</label>
                    <select id="guideImageMode" class="ake-ui-control ake-ui-control--select">
                        <option value="horizontal">横版攻略图</option>
                        <option value="vertical">竖版攻略图</option>
                    </select>
                </div>
                <div class="ake-ui-form-row">
                    <label for="guideImageTitle">竖版标题</label>
                    <input id="guideImageTitle" class="ake-ui-control" type="text" maxlength="80" placeholder="留空则不显示顶部标题">
                </div>
                <div class="ake-ui-form-row">
                    <label for="guideImageBackground">背景色</label>
                    <input id="guideImageBackground" class="ake-ui-control" type="color" value="#eeeeee">
                </div>
                <div class="ake-ui-form-row">
                    <label for="guideImageRatioTitle">倍率图标题</label>
                    <input id="guideImageRatioTitle" class="ake-ui-control" type="text" value="倍率分布(无buff)">
                </div>
                <div class="ake-ui-form-row">
                    <label for="guideImageDamageTitle">伤害图标题</label>
                    <input id="guideImageDamageTitle" class="ake-ui-control" type="text" value="伤害分布(有buff)">
                </div>
            </AkeDetails>

            <AkeDetails title="干员信息" open>
                <div class="ake-ui-form-row">
                    <label for="guideImageCharacter">选择干员</label>
                    <select id="guideImageCharacter" class="ake-ui-control ake-ui-control--select"></select>
                </div>
                <div class="ake-ui-form-row">
                    <label for="guideImageCharacterName">显示名称</label>
                    <input id="guideImageCharacterName" class="ake-ui-control" type="text" maxlength="40">
                </div>
                <div class="ake-ui-form-row">
                    <label for="guideImageDescription">简介</label>
                    <textarea id="guideImageDescription" class="ake-ui-control" rows="3" maxlength="500"></textarea>
                </div>
                <div class="ake-ui-form-row">
                    <label for="guideImageBuildNote">技能加点说明</label>
                    <textarea id="guideImageBuildNote" class="ake-ui-control" rows="2" maxlength="300"></textarea>
                </div>
                <div class="ake-ui-form-row">
                    <label for="guideImageRotationNote">推荐手法</label>
                    <textarea id="guideImageRotationNote" class="ake-ui-control" rows="3" maxlength="500"></textarea>
                </div>
            </AkeDetails>

            <AkeDetails title="技能加点">
                <div id="guideImageSkills"></div>
            </AkeDetails>
            <AkeDetails title="武器推荐">
                <div id="guideImageWeapons" class="ake-ui-list"></div>
            </AkeDetails>
            <AkeDetails title="装备推荐">
                <div id="guideImageEquips" class="ake-ui-list"></div>
            </AkeDetails>

            <AkeDetails title="潜能收益">
                <div class="ake-ui-form-row">
                    <label for="guideImagePotentialLabels">阶段标签</label>
                    <input id="guideImagePotentialLabels" class="ake-ui-control" type="text" value="0潜,1潜,2潜,3潜,4潜,5潜,5+6潜">
                </div>
                <div class="ake-ui-form-row">
                    <label for="guideImagePotentialValues">数值</label>
                    <input id="guideImagePotentialValues" class="ake-ui-control" type="text" value="100,110,115,115,119,134,163">
                </div>
                <div class="ake-ui-form-row">
                    <label for="guideImagePotentialNote">说明</label>
                    <input id="guideImagePotentialNote" class="ake-ui-control" type="text" value="数值可按实际攻略内容修改">
                </div>
            </AkeDetails>

            <AkeDetails title="队伍配装（竖版）">
                <div id="guideImageTeam"></div>
                <div class="ake-ui-form-row">
                    <label for="guideImageTeamNote">队伍说明</label>
                    <textarea id="guideImageTeamNote" class="ake-ui-control" rows="3" maxlength="300">可在这里补充队伍循环、装备选择和使用说明。</textarea>
                </div>
            </AkeDetails>

            <AkeDetails title="分布图（横版）">
                <div class="ake-ui-form-row">
                    <label for="guideImageRatio">倍率分布</label>
                    <input id="guideImageRatio" class="ake-ui-control" type="text" value="大招:0,战技:54.3,连携:16.55,普攻:29.15">
                </div>
                <div class="ake-ui-form-row">
                    <label for="guideImageDamage">伤害分布</label>
                    <input id="guideImageDamage" class="ake-ui-control" type="text" value="大招:0,战技:65.87,连携:13.2,普攻:20.93">
                </div>
            </AkeDetails>

            <AkeDetails title="模块位置与大小">
                <div id="guideImageLayoutFields" class="ake-ui-list"></div>
            </AkeDetails>
        </div>

        <section class="ake-ui-section misc-icon-generator__preview" aria-labelledby="guideImagePreviewLabel">
            <header class="ake-ui-section__header misc-icon-generator__preview-heading">
                <h3 class="ake-ui-section__title" id="guideImagePreviewLabel">预览</h3>
                <span class="ake-ui-section__meta" id="guideImageDimensions"></span>
            </header>
            <div class="ake-ui-toolbar guide-image-actions">
                <button id="guideImageExport" class="ake-ui-button ake-ui-button--primary" type="button">导出 PNG</button>
                <button id="guideImageLayoutToggle" class="ake-ui-button ake-ui-button--secondary" type="button" aria-pressed="false">布局模式</button>
                <button id="guideImageLayoutReset" class="ake-ui-button ake-ui-button--secondary" type="button">重置布局</button>
                <button id="guideImageSave" class="ake-ui-button ake-ui-button--secondary" type="button">导出配置</button>
                <button id="guideImageLoad" class="ake-ui-button ake-ui-button--secondary" type="button">导入配置</button>
                <input id="guideImageConfigInput" type="file" accept="application/json,.json" hidden>
            </div>
            <div class="misc-icon-generator__canvas-stage">
                <div class="guide-image-preview-wrap">
                    <canvas id="guideImageCanvas" width="1920" height="1080" role="img" aria-label="攻略图预览"></canvas>
                    <div id="guideImageLayoutOverlay" hidden></div>
                </div>
            </div>
        </section>
    </div>
</section>
</template>
