<script>
export { default as createController } from '../runtime/misc-typhoea-archery.js'
export default {name: 'TyphoeaArcheryPage'}
</script>

<template>
<section class="ake-ui-page" data-ake-view="typhoea-archery" data-misc-module="typhoea_archery" aria-labelledby="typhoeaArcheryTitle">
    <header class="ake-ui-page__header">
        <div class="ake-ui-page__eyebrow" data-i18n="modules.typhoeaArchery.eyebrow">提弗洛斯</div>
        <h2 id="typhoeaArcheryTitle" data-i18n="modules.typhoeaArchery.title">提弗洛斯的靶场</h2>
        <p class="ake-ui-page__summary" data-i18n="modules.typhoeaArchery.summary">记录靶场等级效果、训练关卡、芯片和词缀组合。</p>
        <div class="ake-ui-page__status" data-role="meta" role="status" aria-live="polite"></div>
    </header>
    <main class="ake-ui-page__content" data-role="content">
        <div class="ake-ui-state" data-state="loading" role="status" data-i18n="modules.typhoeaArchery.loading">正在读取提弗洛斯的靶场数据</div>
    </main>
</section>
</template>
