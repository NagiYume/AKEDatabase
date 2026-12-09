import { cnRange, formatCnRange } from './game-time.js';

export default function createController(context) {
    'use strict';
    return mount(context);

    function mount(context) {
        const life = window.AKELifeCatalog;
        const ui = window.AKEUI;
        const t = window.akeI18n.scope('modules.life');
        const sprites = '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/';
        let entries = [], groups = [];
        function handVisual(row, c) {
            const icons = row.showIcon || [], numbers = row.showNumber || [];
            if (icons.length !== numbers.length) c.issue('parallel-array-mismatch', 'GambleBattleHandTypeTable', row.handTypeID, 'showIcon/showNumber');
            // showIcon is the source sprite name; numbers survive missing assets.
            const hand = ui.materialItems(Array.from({ length: Math.max(icons.length, numbers.length) }, (_, index) => ({
                name: ui.fragment(c.number(numbers[index])),
                icon: icons[index] ? `${sprites}activity/activitygamblebattle/${encodeURIComponent(icons[index])}.png` : '',
                className: 'gamble-illustration'
            })));
            hand?.setAttribute('aria-label', t('fields.showNumber'));
            return hand;
        }
        function content(entry, c) {
            const body = ui.element('div', 'gamble-entry__body');
            const hand = entry.kind === 'hand' ? handVisual(entry.raw, c) : null;
            if (hand) body.append(hand);
            body.append(ui.fragment(life.renderGamble(entry, c) + c.raw(entry.raw)));
            return ui.card({
                header: { title: entry.name, id: c.hidden() ? entry.id : undefined },
                sections: [{ content: body }],
                attributes: { 'data-gamble-entry': entry.id, tabindex: '-1' }
            }).outerHTML;
        }
        const controller = life.mount('gamble', {
            root: context.root, deepId: context.routeId, navigate: context.navigate,
            showRaw: false,
            optional: ['ActivityConditionalMultiStageTable', 'ActivityConditionalMultiStageMilestoneTable', 'TimeRangeTable'],
            build(c) {
                entries = life.build('gamble', c);
                groups = life.definitions.gamble.map(([kind]) => ({
                    id: `category:${kind}`, kind, name: window.akeI18n.t(`modules.life.${kind}`), sources: [], raw: {}
                }));
                const eventId = c.tables.GambleBattleConst.gambleBattleActivityId;
                const event = c.tables.ActivityTable[eventId];
                const stages = c.values(c.tables.ActivityConditionalMultiStageTable?.[eventId]?.stageList);
                if (event || stages.length) groups.unshift({
                    id: 'category:schedule', kind: 'schedule', name: t('eventSchedule'), sources: [], raw: {},
                    event, stages: stages.sort((a, b) => a.sortId - b.sortId)
                });
                // Source routes and coverage stay intact; only the directory is grouped.
                return [...groups, ...entries];
            },
            createView({ root, select }) {
                return {
                    status() {},
                    update({ activeId, ctx }) {
                        if (!ctx) return;
                        if (!activeId) { select(groups[0].id, false); return; }
                        const active = [...groups, ...entries].find(e => e.id === activeId);
                        for (const target of root.querySelectorAll('[data-catalog-list], [data-catalog-mobile-list]')) {
                            target.replaceChildren(...groups.map(group => ui.directoryItem({
                                layout: 'entity',
                                title: group.name, active: group.kind === active?.kind,
                                shortcutId: group.id,
                                attributes: { 'data-catalog-id': group.id }
                            })));
                        }
                    }
                };
            },
            render(entry, c) {
                if (entry.kind === 'schedule') {
                    const period = id => {
                        const { open, close } = cnRange(c.tables.TimeRangeTable, id);
                        return c.h(formatCnRange(open, close)) || '—';
                    };
                    const total = entry.event ? c.section(c.name(entry.event.name), period(entry.event.timeId), true) : '';
                    const table = c.table([t('stage'), t('periodDates'), t('stageContent')], entry.stages.map(stage =>
                        [c.h(c.text(stage.phaseName) || stage.sortId), period(stage.timeId), c.rich(stage.phaseDesc)]));
                    return `<div class="ake-ui-list">${total}${table}</div>`;
                }
                const members = entries.filter(e => e.kind === entry.kind);
                if (!members.length) return c.state();
                const size = ['pool', 'milestone'].includes(entry.kind) ? 'full' : 'wide';
                return `<div class="ake-ui-card-grid" data-size="${size}">${members.map(e => content(e, c)).join('')}</div>`;
            },
            mountDetail(entry, c, detail) {
                // Search and legacy links open the category and focus the original record.
                const group = groups.find(g => g.kind === entry.kind);
                detail.querySelector('.ake-ui-detail').firstElementChild.replaceWith(ui.detailHeader({ title: group.name }));
                const onError = event => {
                    if (event.target.matches?.('.gamble-illustration > img')) event.target.hidden = true;
                };
                detail.addEventListener('error', onError, true);
                for (const img of detail.querySelectorAll('.gamble-illustration > img')) if (img.complete && !img.naturalWidth) img.hidden = true;
                const target = Array.from(detail.querySelectorAll('[data-gamble-entry]')).find(node => node.dataset.gambleEntry === entry.id);
                if (target) {
                    target.classList.add('is-target');
                    target.focus({ preventScroll: true });
                    target.scrollIntoView({ block: 'start' });
                } else detail.scrollTop = 0;
                return () => detail.removeEventListener('error', onError, true);
            }
        });
        return {
            async mount() { await controller.ready; },
            onRoute(id) { return controller.select(id, false); },
            destroy() { controller.destroy(); }
        };
    }

}
