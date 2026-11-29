<script>
export { default as createController } from '../runtime/misc-racing-dungeon-tasks.js'
export default {name: 'RacingDungeonTasksPage'}
</script>

<template>
<section class="ake-ui-page" data-ake-view="activity-page" data-misc-module="racing_dungeon_tasks" aria-labelledby="racingDungeonTasksTitle">
    <header class="ake-ui-page__header">
        <p class="ake-ui-page__eyebrow">根脉奇境</p>
        <h2 id="racingDungeonTasksTitle">奇境任务</h2>
        <div class="misc-activity-meta" data-role="activity-meta" aria-live="polite"></div>
    </header>
    <main class="ake-ui-page__content" data-role="content">
        <p role="status">正在读取奇境任务...</p>
    </main>
</section>
</template>
