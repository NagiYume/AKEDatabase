import initAkeCatalog from './ake-catalog.js';
import { cnRange } from './game-time.js';
import initLifeCatalog from './life-catalog.js';
import { taskDateRange } from './misc-task-periods.js';

export default function createController(context) {
    'use strict';
    initAkeCatalog();
    initLifeCatalog();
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
            })), 'ake-ui-material__items gamble-hand');
            if (hand) {
                hand.setAttribute('role', 'group');
                hand.setAttribute('aria-label', t('fields.showNumber'));
            }
            return hand;
        }
        function content(entry, c) {
            const body = ui.element('div', 'gamble-entry__body');
            const hand = entry.kind === 'hand' ? handVisual(entry.raw, c) : null;
            if (hand) body.append(hand);
            body.append(ui.fragment(life.renderGamble(entry, c) + c.raw(entry.raw)));
            for (const image of body.querySelectorAll('.gamble-illustration > img')) {
                image.dataset.akeImageFallback = 'defer';
            }
            if (['pool', 'milestone'].includes(entry.kind)) {
                for (const table of body.querySelectorAll('.ake-ui-table-shell')) table.tabIndex = 0;
            }
            return ui.card({
                header: { title: ui.entryLink({ plugin: 'gamble', id: entry.id, label: entry.name }), id: c.hidden() ? entry.id : undefined },
                sections: body.hasChildNodes() ? [{ content: body }] : [],
                attributes: { 'data-gamble-entry': entry.id, 'data-gamble-kind': entry.kind, tabindex: '-1' }
            }).outerHTML;
        }

        function period(c, id) {
            const { open, close } = cnRange(c.tables.TimeRangeTable, id);
            return taskDateRange(open, close) || '—';
        }

        function renderSchedule(entry, c) {
            const schedule = ui.element('div', 'gamble-schedule');
            if (entry.event) {
                schedule.append(ui.metaGrid([{
                    label: t('periodDates'),
                    value: period(c, entry.event.timeId),
                    note: window.akeI18n.t('gameTime.zone')
                }]));
            }
            const list = entry.stages.length ? ui.progressionList({
                element: 'ol',
                className: 'gamble-schedule__stages',
                rows: entry.stages.map(stage => {
                    const timing = ui.element('div', 'gamble-schedule__timing');
                    const name = c.rich(stage.phaseName) || c.h(stage.sortId);
                    timing.append(ui.element('strong', 'ake-ui-progression__title', ui.fragment(name)), period(c, stage.timeId));
                    const description = c.rich(stage.phaseDesc);
                    return { element: 'li', stage: timing, content: description ? ui.fragment(description) : null };
                })
            }) : ui.fragment(c.state());
            schedule.append(ui.section({ title: t('stage'), content: list }));
            return schedule.outerHTML;
        }

        function headerOptions(entry, c) {
            const group = groups.find(group => group.kind === entry.kind);
            const event = entry.kind === 'schedule' && entry.event;
            return {
                title: event ? c.text(event.name) || group.name : group.name,
                eyebrow: event ? group.name : undefined,
                icon: undefined,
                subtitle: undefined,
                id: undefined
            };
        }

        function renderGroup(entry, c) {
            if (entry.kind === 'schedule') return renderSchedule(entry, c);
            const members = entries.filter(member => member.kind === entry.kind);
            if (!members.length) return c.state();
            const size = ['pool', 'milestone'].includes(entry.kind) ? 'full'
                : entry.kind === 'hand' ? 'wide' : 'regular';
            const noticeKey = { hand: 'scoreNotice', pool: 'poolNotice' }[entry.kind];
            const notice = noticeKey ? ui.element('p', 'gamble-category-note', t(noticeKey)).outerHTML : '';
            return `${notice}<div class="ake-ui-card-grid gamble-entry-grid" data-size="${size}">${members.map(member => content(member, c)).join('')}</div>`;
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
            createView({ root }) {
                return {
                    update({ activeId, ctx }) {
                        if (!ctx) return;
                        const active = activeId ? [...groups, ...entries].find(e => e.id === activeId) : groups[0];
                        const target = root.querySelector('[data-catalog-list]');
                        target.replaceChildren(...groups.map(group => ui.directoryItem({
                            layout: 'entity',
                            title: group.name, active: group.kind === active?.kind,
                            plugin: 'gamble',
                            shortcutId: group.id,
                            attributes: { 'data-catalog-id': group.id }
                        })));
                    }
                };
            },
            detailHeaderOptions: headerOptions,
            render: renderGroup,
            renderOverview(_, c) {
                const entry = groups[0];
                const header = ui.detailHeader(headerOptions(entry, c));
                return `<article class="ake-ui-detail">${header.outerHTML}${renderGroup(entry, c)}</article>`;
            },
            mountDetail(entry, _, detail) {
                return mountEntries(detail, entry.id);
            },
            mountOverview(detail) {
                return mountEntries(detail);
            }
        });

        function mountEntries(detail, entryId) {
            const onError = event => {
                if (event.target.matches?.('.gamble-illustration > img')) event.target.hidden = true;
            };
            detail.addEventListener('error', onError, true);
            for (const img of detail.querySelectorAll('.gamble-illustration > img')) {
                if (img.complete && !img.naturalWidth) img.hidden = true;
            }
            // Search and legacy links open the category and focus the original record.
            const target = Array.from(detail.querySelectorAll('[data-gamble-entry]')).find(node => node.dataset.gambleEntry === entryId);
            if (target) {
                target.classList.add('is-target');
                target.focus({ preventScroll: true });
                target.scrollIntoView({ block: 'start', inline: 'nearest' });
            } else detail.scrollTop = 0;
            return () => detail.removeEventListener('error', onError, true);
        }
        return {
            async mount() { await controller.ready; },
            onRoute(id) { return controller.select(id, false); },
            destroy() { controller.destroy(); }
        };
    }

}
