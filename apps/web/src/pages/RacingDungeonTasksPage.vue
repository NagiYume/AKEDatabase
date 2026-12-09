<script>
export { default as createController } from '../runtime/misc-racing-dungeon-tasks.js'
export default {name: 'RacingDungeonTasksPage'}
</script>

<template>
<section class="ake-ui-page" data-ake-view="activity-page" data-ake-module="racing_dungeon_tasks" aria-labelledby="racingDungeonTasksTitle">
    <header class="ake-ui-page__header">
        <div>
            <p class="ake-ui-page__eyebrow">根脉奇境</p>
            <h2 id="racingDungeonTasksTitle" data-i18n="modules.misc.racingDungeonTasks.title">奇境任务</h2>
        </div>
    </header>
    <div class="misc-activity-meta" data-role="activity-meta" aria-live="polite"></div>
    <main class="ake-ui-page__content" data-role="content">
        <div class="ake-ui-state" data-state="loading" data-density="compact" role="status"><p>正在读取奇境任务…</p></div>
    </main>
</section>
</template>
