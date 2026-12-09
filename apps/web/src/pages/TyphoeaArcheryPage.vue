<script>
export { default as createController } from '../runtime/misc-typhoea-archery.js'
export default {name: 'TyphoeaArcheryPage'}
</script>

<template>
<section class="ake-ui-page ake-ui-detail" data-ake-view="activity-page" data-ake-module="typhoea_archery" aria-labelledby="typhoeaArcheryTitle">
    <header class="ake-ui-detail-header">
        <div class="ake-ui-detail-copy">
            <div class="ake-ui-detail-eyebrow" data-i18n="modules.typhoeaArchery.eyebrow">提弗洛斯</div>
            <div class="ake-ui-detail-title-row">
                <h2 class="ake-ui-detail-title" id="typhoeaArcheryTitle" data-i18n="modules.typhoeaArchery.title">提弗洛斯的靶场</h2>
            </div>
            <p class="ake-ui-detail-subtitle" data-i18n="modules.typhoeaArchery.summary">记录靶场等级效果、训练关卡、芯片和词缀组合。</p>
        </div>
    </header>
    <div class="misc-activity-meta" data-role="meta" aria-live="polite"></div>
    <main class="ake-ui-page__content" data-role="content">
        <div class="ake-ui-state" data-state="loading" data-density="compact" role="status" data-i18n="modules.typhoeaArchery.loading">正在读取提弗洛斯的靶场数据</div>
    </main>
</section>
</template>
