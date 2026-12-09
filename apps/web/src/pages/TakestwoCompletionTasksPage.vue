<script>
export { default as createController } from '../runtime/misc-takestwo-completion-tasks.js'
export default {name: 'TakestwoCompletionTasksPage'}
</script>

<template>
<section class="ake-ui-page" data-ake-view="activity-page" data-ake-module="takestwo_completion_tasks" aria-labelledby="takestwoCompletionTasksTitle">
    <header class="ake-ui-page__header">
        <h2 id="takestwoCompletionTasksTitle" data-i18n="modules.misc.takestwoCompletionTasks.title">竞技大会完成度任务</h2>
    </header>
    <div class="misc-activity-meta" data-role="activity-meta" aria-live="polite"></div>
    <main class="ake-ui-page__content" data-role="content">
        <div class="ake-ui-state" data-state="loading" data-density="compact" role="status"><p>正在读取竞技大会完成度…</p></div>
    </main>
</section>
</template>
