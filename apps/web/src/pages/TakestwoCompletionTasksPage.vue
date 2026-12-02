<script>
export { default as createController } from '../runtime/misc-takestwo-completion-tasks.js'
export default {name: 'TakestwoCompletionTasksPage'}
</script>

<template>
<section class="ake-ui-page" data-ake-view="activity-page" data-misc-module="takestwo_completion_tasks" aria-labelledby="takestwoCompletionTasksTitle">
    <header class="ake-ui-page__header">
        <h2 id="takestwoCompletionTasksTitle" data-i18n="modules.misc.takestwoCompletionTasks.title">竞技大会完成度任务</h2>
        <div class="misc-activity-meta" data-role="activity-meta" aria-live="polite"></div>
    </header>
    <main class="ake-ui-page__content" data-role="content">
        <p role="status">正在读取竞技大会完成度...</p>
    </main>
</section>
</template>
