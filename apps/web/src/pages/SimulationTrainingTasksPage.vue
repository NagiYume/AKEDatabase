<script>
export { default as createController } from '../runtime/misc-simulation-training-tasks.js'
export default {name: 'SimulationTrainingTasksPage'}
</script>

<template>
<section class="ake-ui-page ake-ui-detail" data-ake-view="activity-page" data-ake-module="simulation_training_tasks" aria-labelledby="simulationTrainingTasksTitle">
    <header class="ake-ui-detail-header">
        <div class="ake-ui-detail-copy">
            <div class="ake-ui-detail-eyebrow">选剑演武</div>
            <div class="ake-ui-detail-title-row">
                <h2 class="ake-ui-detail-title" id="simulationTrainingTasksTitle" data-i18n="modules.misc.simulationTrainingTasks.title">演武集算任务</h2>
            </div>
        </div>
    </header>
    <div class="misc-activity-meta" data-role="activity-meta" aria-live="polite"></div>
    <main class="ake-ui-page__content" data-role="content">
        <div class="ake-ui-state" data-state="loading" data-density="compact" role="status"><p>正在读取演武集算任务…</p></div>
    </main>
</section>
</template>
