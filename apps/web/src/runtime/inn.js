import { cnRange, formatCnRangeParts } from './game-time.js';
import { gameTextContent } from './game-text.js';

export default function initialize() {
    'use strict';
    const life = window.AKELifeCatalog;
    const ui = window.AKEUI;
    const t = (key, args) => window.akeI18n.t(`modules.inn.${key}`, args);
    const sprites = '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/';
    const kindOf = row => row?.kind === 'chef' ? 'skill' : row?.kind;
    const kitchenKinds = new Set(['dish', 'drink', 'topic', 'skill', 'affix', 'category', 'requirement']);
    const farmingKinds = new Set(life.definitions.farming.map(([kind]) => kind));
    const wideKinds = new Set(['level', 'refresh', 'requirement', 'soil', 'stable']);
    const materialRow = items => items.length ? `<div class="ake-ui-material__items">${items.join('')}</div>` : '';
    const section = (title, content, c) => content ? `<section class="ake-ui-section">
        <header class="ake-ui-section__header ake-ui-section__header--nested"><h4 class="ake-ui-section__title">${c.rich(title)}</h4></header>
        <div class="ake-ui-section__body">${content}</div>
    </section>` : '';
    const disclosure = (title, content, c) => content ? `<details class="ake-ui-details">
        <summary><span>${c.rich(title)}</span>${ui.icon('disclosure').outerHTML}</summary>
        <div class="ake-ui-details__body">${content}</div>
    </details>` : '';

    function category(id, c) {
        const row = c.tables.InnDishCategoryTable?.[id];
        if (!row) { c.issue('missing-reference', 'InnDishCategoryTable', id); return c.h(c.t('unavailable')); }
        const label = c.name(row.name, id);
        const content = ui.materialItem({
            name: label, className: 'inn-category-mark',
            icon: row.richTextIconId ? sprites + 'inn/type/' + encodeURIComponent(row.richTextIconId) + '.png' : undefined
        });
        return ui.entryLinkHtml({ plugin: 'inn', id: `category:${id}`, label, contentHtml: content.outerHTML, className: 'ake-ui-badge' });
    }
    function tags(ids, c) {
        return (ids || []).map(id => {
            const row = c.tables.InnAffixTable?.[id];
            if (row) return c.link('inn', `affix:${id}`, c.name(row.name, id));
            c.issue('missing-reference', 'InnAffixTable', id);
            return ui.badge(c.t('unavailable')).outerHTML;
        });
    }
    function recipe(row, c) {
        const r = row.raw;
        const type = life.recipeCategory(row.kind, r, c.tables);
        const meta = [{
            label: t('price'), icon: sprites + 'walleticon/item_inn_currency_icon.png', value: ui.fragment(c.number(r.price))
        }];
        if (r.timeCost != null) meta.push({
            label: t('cookTime'), value: window.akeI18n.t('common.time.seconds', { count: r.timeCost })
        });
        let ingredients = '';
        if (r.ingredient?.length) {
            if (r.ingredient.length !== r.ingredientNum?.length) c.issue('parallel-array-mismatch', row.source, row.key, 'ingredient');
            ingredients = c.items(r.ingredient.map((id, i) => ({ id, count: r.ingredientNum?.[i] ?? '—' })), { layout: 'wrap' });
        }
        const unlock = [];
        if (r.unlockLevel > 0) unlock.push(ui.badge(t('level', { value: r.unlockLevel })).outerHTML);
        if (r.unlockTopicId) {
            const topic = c.tables.InnTopicTable?.[r.unlockTopicId];
            if (!topic) c.issue('missing-reference', 'InnTopicTable', r.unlockTopicId);
            const name = c.name(topic?.name, r.unlockTopicId);
            const label = r.unlockTopicStarNum > 0 ? `${name} · ${t('stars', { value: r.unlockTopicStarNum })}` : name;
            unlock.push(c.link('inn', `topic:${r.unlockTopicId}`, label));
        }
        const traits = [...(type ? [category(type, c)] : []), ...tags(r.affix, c)];
        return {
            meta,
            header: { title: row.name, subtitle: traits.length ? ui.fragment(`<span class="ake-ui-material__items">${traits.join('')}</span>`) : undefined },
            body: section(t('ingredients'), ingredients, c),
            footer: unlock.length ? ui.fragment(`<span>${c.h(t('unlock'))}</span>${materialRow(unlock)}`) : undefined
        };
    }
    function topic(row, c) {
        const r = row.raw, constants = c.tables.InnManagementConst || {};
        const popular = materialRow([...(r.hotCategory || []).map(id => category(id, c)), ...tags(r.hotAffix, c)]);
        const rates = [];
        if (r.hotCategory?.length && constants.topicHotCategoryTipRate != null) rates.push(c.h(t('categoryTip', { value: Number((constants.topicHotCategoryTipRate * 100).toFixed(2)) })));
        if (r.hotAffix?.length && constants.topicHotAffixTipRate != null) rates.push(c.h(t('tagTip', { value: Number((constants.topicHotAffixTipRate * 100).toFixed(2)) })));
        const description = [c.rich(r.desc), c.rich(r.extraDesc)].filter(Boolean)
            .map(text => `<div>${text}</div>`).join('');
        const requirements = section(t('menu'), c.rich(r.requirementDesc), c) + section(t('objective'), c.rich(r.objectiveDesc), c);
        const overview = section(t('description'), description, c)
            + section(t('popular'), popular + (rates.length ? `<p class="ake-ui-card__subtitle">${rates.join('<br>')}</p>` : ''), c);
        const rewards = (r.starRequiredScore || []).map((score, i) => [
            c.h(t('stars', { value: i + 1 })), c.number(score), c.reward(r.starsRewardId?.[i])
        ]);
        const keys = ['topicKPIScoreLimit', 'topicKPIScoreRankPoint', 'topicProfitScoreLimit', 'topicProfitScoreRankPoint', 'topicObjectiveScoreFactor'];
        const properties = ui.metaGrid(keys.filter(key => r[key] != null).map(key => ({
            label: window.akeI18n.t(`modules.life.fields.${key}`),
            value: ui.fragment(Array.isArray(r[key]) ? r[key].map(c.number).join(' / ') : c.number(r[key]))
        })), { layout: 'auto' });
        return {
            header: { title: row.name, subtitle: r.unlockLevel == null ? undefined : t('level', { value: r.unlockLevel }) },
            body: `${overview || requirements ? `<div class="ake-ui-card-grid" data-size="regular">${overview ? `<div>${overview}</div>` : ''}${requirements ? `<div>${requirements}</div>` : ''}</div>` : ''}
                ${rewards.length ? section(t('rewards'), c.table([t('rating'), t('score'), t('rewards')], rewards), c) : ''}
                ${disclosure(t('properties'), properties?.outerHTML, c)}`
        };
    }
    function bonus(row, c) {
        const r = row.raw, target = r.parameters?.[1]?.valueStringList?.[0];
        const name = c.text(r.name);
        const label = name.match(/[\[【]([^\]】]+)[\]】]/)?.[1] || name;
        // Same character attribute enum and assets as character.js.
        const elementIcons = { Physical: 'physical', Fire: 'fire', Pulse: 'pulse', Cryst: 'cold', Natural: 'nature' };
        const element = elementIcons[r.parameters?.[0]?.valueStringList?.[0]];
        const title = r.skillType === 1 && element
            ? ui.materialItem({ name: label, icon: sprites + 'elementicon/icon_charattrtype_' + element + '.png' })
            : label || row.name;
        let effects;
        if (r.skillType === 0) effects = [category(target, c)];
        else if (r.skillType === 1) effects = tags([target], c);
        else if (r.skillType === 2) effects = [ui.badge({ label: ui.materialItem({
            name: t('premium'), className: 'inn-category-mark', icon: sprites + 'inn/type/icon_inn_premium_rich.png'
        }) }).outerHTML];
        else { c.issue('unknown-skill-type', row.source, row.key, r.skillType); effects = [c.h(c.t('unavailable'))]; }
        const description = c.rich(r.desc);
        return { header: { title }, body: materialRow(effects) + (description ? `<div class="ake-ui-card__body">${description}</div>` : '') };
    }
    function otherEntry(row, c) {
        // Keep life-catalog's data relationships and adapt its presentation slots.
        const presentation = {
            ...c,
            item: (id, count) => id ? ui.badge({ label: ui.fragment(c.item(id, count)) }).outerHTML : '—',
            section: (title, html, open) => open ? section(title, html, c) : disclosure(title, html, c),
            table: (headings, rows) => {
                if (headings.length !== 2 || headings[0] !== window.akeI18n.t('modules.life.property')) return c.table(headings, rows);
                return ui.metaGrid(rows.map(([label, value]) => ({
                    label: ui.fragment(label), value: ui.fragment(String(value ?? '—'))
                })), { layout: wideKinds.has(row.kind) ? 'auto' : undefined })?.outerHTML || c.state();
            }
        };
        return { header: { title: row.name, subtitle: row.subtitle }, body: life.renderVillage(row, presentation) };
    }

    function entryCard(row, c) {
        const kind = row.kind;
        const { body, ...content } = kind === 'dish' || kind === 'drink' ? recipe(row, c)
            : kind === 'topic' ? topic(row, c)
            : kind === 'skill' ? bonus(row, c) : otherEntry(row, c);
        content.header.title = ui.entryLink({
            plugin: 'inn', id: row.id, label: row.name, content: gameTextContent(content.header.title)
        });
        const card = ui.card({
            density: 'regular',
            media: row.icon ? { src: row.icon } : undefined,
            attributes: { 'data-inn-entry': row.id, 'data-inn-kind': kind, tabindex: '-1' },
            ...content
        });
        if (body) {
            const wrapper = document.createElement('div');
            wrapper.className = 'inn-card-body';
            wrapper.append(ui.fragment(body));
            const inner = card.querySelector('.ake-ui-card__content');
            inner.insertBefore(wrapper, inner.querySelector('.ake-ui-card__footer'));
        }
        return card;
    }
    function operatingSchedule(c) {
        const T = c.tables, constants = T.InnManagementConst || {};
        const period = id => {
            const range = cnRange(T.TimeRangeTable, id);
            return formatCnRangeParts(range.open, range.close);
        };
        const dateParts = parts => c.h(parts.join(' ')).replace(/(?:– )?\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g,
            timestamp => `<span class="inn-period-part">${timestamp}</span>`);
        const activities = c.values(T.ActivityTable).filter(activity => activity.panelId === 'ActivityInn'
            || (constants.teachingQuestId && activity.introMissionQuestId === constants.teachingQuestId));
        const sections = activities.map(activity => {
            const mainWindow = cnRange(T.TimeRangeTable, activity.timeId);
            const main = formatCnRangeParts(mainWindow.open, mainWindow.close);
            const rows = c.values(T.ActivityConditionalMultiStageTable?.[activity.id]?.stageList)
                .sort((a, b) => a.sortId - b.sortId)
                .flatMap(stage => {
                    const active = period(stage.timeId);
                    if (!active.length) return [];
                    const calendar = stage.showTimeId === stage.timeId ? [] : period(stage.showTimeId);
                    const calendarText = calendar.join(' ');
                    const calendarNote = calendarText && calendarText !== active.join(' ')
                        ? c.h(t('calendarPeriod', { value: calendarText })).replace(c.h(calendarText), () => dateParts(calendar))
                        : '';
                    const label = c.text(stage.phaseName) || t('stageNumber', { value: stage.sortId });
                    const details = c.rich(stage.phaseDesc) || c.rich(stage.desc);
                    return [[`<strong>${c.rich(label)}</strong>${details ? `<div class="ake-ui-card__subtitle">${details}</div>` : ''}`,
                        dateParts(active) + (calendarNote ? `<div class="ake-ui-card__subtitle">${calendarNote}</div>` : '')]];
                });
            const name = c.name(activity.name, activity.id);
            const badge = main.length ? { label: t(mainWindow.close ? 'limitedEvent' : 'ongoingEvent'), tone: 'muted' } : null;
            return ui.card({
                density: 'regular', attributes: { 'data-inn-schedule': '' },
                header: { title: name, subtitle: main.length ? ui.fragment(dateParts(main)) : undefined, badges: badge ? [badge] : undefined },
                sections: rows.length ? [{ content: ui.fragment(c.table([t('stage'), t('eventPeriod')], rows)) }] : undefined
            }).outerHTML;
        });
        const chefTime = period(constants.privateChefOpenTime);
        if (chefTime.length) sections.push(ui.card({
            density: 'regular', attributes: { 'data-inn-schedule': '' },
            header: { title: t('privateChef'), subtitle: ui.fragment(dateParts(chefTime)), badges: constants.privateChefUnlockLevel == null ? undefined : [
                { label: t('level', { value: constants.privateChefUnlockLevel }) }
            ] }
        }).outerHTML);
        return sections;
    }

    function groupSection(title, groups, activeId, activeKind) {
        const section = document.createElement('section');
        section.className = 'inn-directory-group';
        const heading = document.createElement('h3');
        heading.className = 'ake-ui-tree__section-header';
        heading.textContent = title;
        section.append(heading);
        for (const { group, results } of groups) {
            section.append(ui.directoryItem({
                layout: 'entity',
                title: group.name, active: group.kind === activeKind && !results.some(row => row.id === activeId),
                count: String(group.members.length),
                plugin: 'inn',
                shortcutId: group.id,
                attributes: { 'data-catalog-id': group.id }
            }));
            if (!results.length) continue;
            const matches = document.createElement('div');
            matches.className = 'inn-directory-matches';
            matches.append(...results.map(row => ui.directoryItem({
                layout: 'entity', title: row.name, active: row.id === activeId,
                icon: row.icon ? { src: row.icon } : undefined,
                plugin: 'inn',
                shortcutId: row.id,
                attributes: { 'data-catalog-id': row.id }
            })));
            section.append(matches);
        }
        return section;
    }

    let entries = [], groups = [], schedule = [];
    life.mount('inn', {
        showRaw: false,
        optional: ['ActivityTable', 'ActivityConditionalMultiStageTable', 'TimeRangeTable'],
        build(c) {
            entries = life.build('inn', c);
            groups = life.definitions.inn.filter(([kind]) => kind !== 'chef').map(([kind]) => ({
                id: `group:${kind}`, kind, name: kind === 'skill' ? t('bonus') : window.akeI18n.t(`modules.life.${kind}`),
                members: entries.filter(row => row.kind === kind), sources: [], raw: {}
            }));
            schedule = operatingSchedule(c);
            if (schedule.length) groups.push({ id: 'group:schedule', kind: 'schedule', name: t('schedule'), members: schedule, sources: [], raw: {} });
            return [...groups, ...entries];
        },
        createView({ root, select }) {
            return {
                update({ activeId, ctx, rows }) {
                    if (!ctx) return;
                    if (!activeId) { select(groups[0].id, false); return; }
                    const activeKind = kindOf(rows.find(row => row.id === activeId));
                    const query = root.querySelector('[data-catalog-search]').value.trim();
                    const matches = row => window.AKEModuleSearch.matches(`${row.name} ${row.search || ''} ${ctx.hidden() ? row.id : ''}`, query);
                    const visible = groups.flatMap(group => {
                        if (!query || matches(group)) return [{ group, results: [] }];
                        const results = group.kind === 'schedule' ? [] : group.members.filter(matches);
                        return results.length ? [{ group, results }] : [];
                    });
                    const sections = [
                        [t('kitchenGroup'), visible.filter(({ group }) => kitchenKinds.has(group.kind))],
                        [t('managementGroup'), visible.filter(({ group }) => !kitchenKinds.has(group.kind) && !farmingKinds.has(group.kind))],
                        [window.akeI18n.t('modules.farming.title'), visible.filter(({ group }) => farmingKinds.has(group.kind))]
                    ];
                    const target = root.querySelector('[data-catalog-list]');
                    target.replaceChildren(...sections.filter(([, items]) => items.length)
                        .map(([title, items]) => groupSection(title, items, activeId, activeKind)));
                    if (!visible.length) target.innerHTML = ctx.state(ctx.t('noMatches'));
                }
            };
        },
        render(entry, c) {
            if (entry.kind === 'schedule') return `<div class="ake-ui-card-grid" data-size="full">${schedule.join('')}</div>`;
            return `<div data-inn-cards></div><div data-inn-progress>${ui.stateView({
                state: 'loading', density: 'compact', message: c.t('loading')
            }).outerHTML}</div>`;
        },
        mountDetail(entry, c, detail) {
            const kind = kindOf(entry);
            const group = groups.find(row => row.kind === kind);
            const article = detail.querySelector('.ake-ui-detail');
            article.dataset.akeTabPanel = '';
            article.firstElementChild.replaceWith(ui.detailHeader({
                title: group.name, titleElement: 'h1', badges: [{ label: t('entryCount', { count: group.members.length }) }],
                attributes: { 'data-ake-shortcut-id': entry.id, 'data-ake-shortcut-label': entry.name }
            }));
            detail.scrollTop = 0;
            if (kind === 'schedule') return;
            const list = detail.querySelector('[data-inn-cards]');
            const progress = detail.querySelector('[data-inn-progress]');
            const members = kind === 'skill'
                ? [...group.members].sort((a, b) => (a.raw.skillType === 1) - (b.raw.skillType === 1) || (a.raw.sortId ?? 0) - (b.raw.sortId ?? 0))
                : group.members;
            const focusId = entry.kind === 'chef'
                ? entry.raw.list?.map(id => `skill:${id}`).find(id => members.some(row => row.id === id))
                : entry.id;
            let grid = list;
            if (kind !== 'skill') {
                list.classList.add('ake-ui-card-grid');
                list.dataset.size = kind === 'topic' ? 'full' : wideKinds.has(kind) ? 'wide' : 'regular';
            }
            let cursor = 0, timer = 0, cancelled = false;
            const appendBatch = () => {
                if (cancelled) return;
                let batch = document.createDocumentFragment();
                const start = performance.now();
                let count = 0;
                let focusTarget = null;
                try {
                    do {
                        const row = members[cursor++];
                        if (!row) break;
                        if (kind === 'skill' && (cursor === 1 || (members[cursor - 2].raw.skillType === 1) !== (row.raw.skillType === 1))) {
                            grid.appendChild(batch);
                            batch = document.createDocumentFragment();
                            const title = t(row.raw.skillType === 1 ? 'attributeBonus' : 'hobbyBonus');
                            list.insertAdjacentHTML('beforeend', section(title, '<div class="ake-ui-card-grid" data-size="regular"></div>', c));
                            grid = list.lastElementChild.querySelector('.ake-ui-card-grid');
                        }
                        const card = entryCard(row, c);
                        batch.appendChild(card);
                        count++;
                        if (row.id === focusId) focusTarget = card;
                    } while (cursor < members.length && count < 4 && performance.now() - start < 8);
                    grid.appendChild(batch);
                    if (focusTarget) {
                        focusTarget.focus({ preventScroll: true });
                        focusTarget.scrollIntoView({ block: 'start' });
                    }
                    if (cursor < members.length) timer = window.setTimeout(appendBatch, 16);
                    else {
                        progress.remove();
                        if (!members.length) list.innerHTML = c.state();
                    }
                } catch (error) {
                    c.issue('render-failed', 'inn', entry.id, error.message);
                    ui.setState(progress, { state: 'error', message: c.t('loadFailed') });
                }
            };
            const onError = event => {
                if (!(event.target instanceof HTMLImageElement)) return;
                const row = entries.find(item => item.id === event.target.closest('[data-inn-entry]')?.dataset.innEntry);
                c.issue('missing-image', row?.source || 'inn', row?.key || '', event.target.getAttribute('src'));
                (event.target.closest('.ake-ui-card__media') || event.target).hidden = true;
            };
            detail.addEventListener('error', onError, true);
            // The catalog may immediately replace its initial selection. Start after that pass.
            timer = window.setTimeout(appendBatch, 0);
            return () => {
                cancelled = true;
                window.clearTimeout(timer);
                detail.removeEventListener('error', onError, true);
            };
        }
    });
}
