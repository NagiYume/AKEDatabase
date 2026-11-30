<script>
export { default as createController } from '../runtime/misc-contingency-contract-tasks.js'
export default {name: 'ContingencyContractTasksPage'}
</script>

<template>
<section class="ake-ui-page" data-ake-view="activity-page" data-misc-module="contingency_contract_tasks" aria-labelledby="contingencyContractTasksTitle">
    <header class="ake-ui-page__header">
        <p class="ake-ui-page__eyebrow">危机合约</p>
        <h2 id="contingencyContractTasksTitle">合约任务</h2>
        <div class="misc-activity-meta" data-role="activity-meta" aria-live="polite"></div>
    </header>
    <main class="ake-ui-page__content" data-role="content">
        <p role="status">正在读取合约任务...</p>
    </main>
</section>
</template>
