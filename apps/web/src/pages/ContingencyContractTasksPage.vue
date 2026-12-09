<script>
export { default as createController } from '../runtime/misc-contingency-contract-tasks.js'
export default {name: 'ContingencyContractTasksPage'}
</script>

<template>
<section class="ake-ui-page ake-ui-detail" data-ake-view="activity-page" data-ake-module="contingency_contract_tasks" aria-labelledby="contingencyContractTasksTitle">
    <header class="ake-ui-detail-header">
        <div class="ake-ui-detail-copy">
            <div class="ake-ui-detail-eyebrow">危机合约</div>
            <div class="ake-ui-detail-title-row">
                <h2 class="ake-ui-detail-title" id="contingencyContractTasksTitle">合约任务</h2>
            </div>
        </div>
    </header>
    <div class="misc-activity-meta" data-role="activity-meta" aria-live="polite"></div>
    <main class="ake-ui-page__content" data-role="content">
        <div class="ake-ui-state" data-state="loading" data-density="compact" role="status"><p>正在读取合约任务…</p></div>
    </main>
</section>
</template>
