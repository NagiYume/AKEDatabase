<script>
export { default as createController } from '../runtime/misc-simulation-training-tasks.js'
export default {name: 'SimulationTrainingTasksPage'}
</script>

<template>
<section class="ake-ui-page" data-ake-view="activity-page" data-misc-module="simulation_training_tasks" aria-labelledby="simulationTrainingTasksTitle">
    <header class="ake-ui-page__header">
        <p class="ake-ui-page__eyebrow">选剑演武</p>
        <h2 id="simulationTrainingTasksTitle">演武集算任务</h2>
        <div class="misc-activity-meta" data-role="activity-meta" aria-live="polite"></div>
    </header>
    <main class="ake-ui-page__content" data-role="content">
        <p role="status">正在读取演武集算任务...</p>
    </main>
</section>
</template>
