<script>
export { default as createController } from '../runtime/misc-weekly-tasks.js'
export default {name: 'WeeklyTasksPage'}
</script>

<template>
<section class="ake-ui-page" data-ake-view="task-page" data-ake-module="weekly_tasks" aria-labelledby="miscWeeklyTitle">
    <header class="ake-ui-page__header">
        <div>
            <div class="ake-ui-page__eyebrow" data-i18n="modules.misc.weeklyTasks.eyebrow">周期任务</div>
            <h2 id="miscWeeklyTitle" data-i18n="modules.misc.weeklyTasks.title">每周事务</h2>
            <p class="ake-ui-page__summary" data-i18n="modules.misc.weeklyTasks.summary">查看每周任务批次、事务积分与里程碑奖励。</p>
        </div>
        <div class="ake-ui-page__status" id="miscWeeklyStatus"></div>
    </header>

    <div class="ake-ui-toolbar">
        <div class="misc-week-controls" role="group" data-i18n-aria-label="modules.misc.weeklyTasks.weekLabel" aria-label="任务周">
            <button class="ake-ui-button ake-ui-button--secondary ake-ui-button--icon" type="button" id="miscWeeklyPrevious"
                data-i18n-aria-label="modules.misc.weeklyTasks.previousWeek" aria-label="上一周" disabled></button>
            <select class="ake-ui-control ake-ui-control--select" id="miscWeeklySelect"
                data-i18n-aria-label="modules.misc.weeklyTasks.weekLabel" aria-label="任务周" disabled></select>
            <button class="ake-ui-button ake-ui-button--secondary ake-ui-button--icon" type="button" id="miscWeeklyNext"
                data-i18n-aria-label="modules.misc.weeklyTasks.nextWeek" aria-label="下一周" disabled></button>
        </div>
        <button class="ake-ui-button ake-ui-button--secondary" type="button" id="miscWeeklyCurrent"
            data-i18n="modules.misc.weeklyTasks.currentWeek" disabled>当前周</button>
    </div>

    <section class="ake-ui-section" aria-labelledby="miscWeeklyMilestoneTitle">
        <header class="ake-ui-section__header">
            <h3 class="ake-ui-section__title" id="miscWeeklyMilestoneTitle" data-i18n="modules.misc.weeklyTasks.milestones">事务积分里程碑</h3>
        </header>
        <div id="miscWeeklyMilestones" class="ake-ui-card-grid" data-size="compact"></div>
    </section>

    <section class="ake-ui-section" aria-labelledby="miscWeeklyListTitle">
        <div class="ake-ui-section__header">
            <h3 class="ake-ui-section__title" id="miscWeeklyListTitle" data-i18n="modules.misc.weeklyTasks.taskList">任务列表</h3>
            <span id="miscWeeklyCount" class="ake-ui-section__meta" role="status"></span>
        </div>
        <div id="miscWeeklyTasks" class="misc-task-grid"></div>
    </section>
</section>
</template>
