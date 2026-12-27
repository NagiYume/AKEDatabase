import { cnRange, cnTimestamp, formatCnRange } from './game-time.js';
import { catalogImagePath } from './ake-catalog.js';
import { gamePlainText } from './game-text.js';
import CardgameDirectory from '../CardgameDirectory.vue';
import { h, render } from 'vue';
import CardgamePanels from '../CardgamePanels.vue';

export default function initialize() {
    'use strict';
    const tr = window.akeI18n.scope('modules.cardgame');
    const tables = [
        "GameplayGuideTable",
        "TextTable",
        "CardGameConst",
        "CardMaterialTable",
        "CardGameBlackjackConst",
        "CardGameBlackjackRoundSettleTable",
        "CardGameBlackjackEffectTable",
        "CardGameCardChangTable",
        "CardGameCardEnhanceTable",
        "CardGameRelicInfoTable",
        "CardGameShopGoodsTable",
        "CardGameDoudizhuCardTypeTable",
        "LandLoardConst",
        "MultiplayerGameConst",
        "MultiplayerEmojiInfoTable",
        "MultiplayerEmojiTabTable",
        "MultiplayerNpcPoolInfoTable",
        "MultiplayerGameCenterTable",
        "CharacterTable",
        "UserAvatarTable",
        "AchievementTable",
        "TimeRangeTable",
        "ActivityPushPopupTable",
        "ActivityTable",
        "ActivityConditionalMultiStageTable"
    ];
    const ui = window.AKEUI;
    const suits = { Spades: '♠', Clubs: '♣', Hearts: '♥', Diamonds: '♦' };
    // 教学图中的 J、Q、K 共用兔子轮廓，分别配长矛、花和剑。
    const courtMarks = {
        11: '<path d="M17 45 5 66h9v17h3zM38 68h12v3L38 82zm0 17 12-11v11z"/>',
        12: `<path d="M35 21v-6l5 2 4-7 4 7 5-2v6zM34 68l10-2 10 2-3 5-4 2v9h-6v-9l-4-2z"/>
            <path d="M11 56Q3 52 1 58l6 1-2 5q7 0 6-8m0 0q8-4 10 2l-6 1 2 5q-7 0-6-8m0 0q-5-2-4-8l4 3 4-3q1 6-4 8M12 72Q4 73 3 66q8-2 9 6m3 10q3-7 10-4-3 7-10 4"/>
            <path d="M11 63c8 9 1 14 1 21" fill="none" stroke="currentColor" stroke-width="1.5"/>`,
        13: `<path d="M9 29l6 6v37H9zM7 73h10v3H7zm4 4h2v8h-2zM34 21l-1-10 6 4 5-9 5 9 6-4-1 10zM36 68h16l-8 13z"/>
            <path fill="white" d="M44 57q-5-5-10 1l-4 1q8 6 14 1 6 5 14-1l-4-1q-5-6-10-1"/>`
    };
    function courtFigure(rank) {
        return `<svg class="cg-court" viewBox="0 0 60 86" fill="currentColor" aria-hidden="true">
            <path d="M22 1q10 0 10 15v9h23v-9Q55 1 65 1v64H24v-3h-5v-3h3z"/>
            <path fill="white" d="M26 43q4-19 10 0l-5-4zm0 2 5 4 5-4q-6 19-10 0m25-2q5-19 10 0l-5-4zm0 2 5 4 5-4q-5 19-10 0"/>
            ${courtMarks[rank]}
        </svg>`;
    }
    function cardFaces(c) {
        const color = key => {
            const value = c.tables.CardGameConst[key];
            if (typeof value === 'string' && /^[0-9a-f]{6}$/i.test(value)) return '#' + value;
            c.issue('invalid-color', 'CardGameConst', key, value);
            return '';
        };
        const black = color('blackSuitColor'), red = color('redSuitColor');
        const face = (suit, rank) => {
            if (rank === 14 || rank === 15) {
                const small = rank === 14;
                const joker = c.h(tr(small ? 'smallJoker' : 'bigJoker'));
                const src = '/public/images/assets/beyond/dynamicassets/gameplay/ui/prefabs/cardgame/deco_card_game_hud_'
                    + (small ? '162' : '163') + '.png';
                return `<span class="cg-card cg-joker" data-rank="${rank}" role="img" aria-label="${joker}">
                    <img alt="" src="${src}">
                </span>`;
            }
            const ink = suit === 'Spades' || suit === 'Clubs' ? black : red;
            const style = ink ? ` style="--cg-face: ${ink}"` : '';
            const name = suits[suit] + ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[rank] || rank);
            const symbol = catalogImagePath('cardgame/iconsuit', 'icon_suit_' + suit.toLowerCase());
            return `<span class="cg-card cg-standard" data-rank="${rank}" role="img" aria-label="${name}"${style}>
                <img class="cg-rank" alt="" src="${catalogImagePath('cardgame/iconrank', 'icon_rank_' + rank)}">
                <img class="cg-suit" alt="" src="${symbol}">
                ${courtMarks[rank] ? courtFigure(rank) : `<img class="cg-pip" alt="" src="${symbol}">`}
            </span>`;
        };
        const tokenFace = token => {
            const match = /^pokerSuit(\w+)_(\d+)$/.exec(token);
            if (match && Object.hasOwn(suits, match[1]) && +match[2] >= 1 && +match[2] <= 15) {
                return face(match[1], +match[2]);
            }
            c.issue('unknown-card', 'CardGameDoudizhuCardTypeTable', token);
            const name = c.hidden() ? c.h(token) : '？';
            return `<span class="cg-card cg-unknown" role="img" aria-label="${name}">${name}</span>`;
        };
        const group = cards => `<span class="cg-group">${cards.join('')}</span>`;
        const combine = groups => (groups || []).map(tokens => group(String(tokens).split(';').map(tokenFace))).join('');
        return {
            black, red,
            hand: row => `<div class="cg-hand">${[combine(row.cardCombine1), combine(row.cardCombine2)]
                .filter(Boolean).join('<strong>+</strong>')}</div>`,
            deck: () => Object.keys(suits).map(suit =>
                group(Array.from({ length: 13 }, (_, i) => face(suit, i + 1)))).join('') + group([face(null, 14), face(null, 15)])
        };
    }
    window.AKECatalog.mount({
        id: 'cardgame', tables, directoryComponent: CardgameDirectory,
        optional: ['TimeRangeTable', 'ActivityTable', 'ActivityPushPopupTable', 'ActivityConditionalMultiStageTable'],
        build(c) {
            const T = c.tables, pages = [];
            const add = (id, group, name, raw, body, search = '', header) => {
                const panel = typeof body === 'object' && body ? body : null;
                pages.push({ id, group: tr(group), groupKey: group, name, raw, search, header, panel,
                    body: panel ? '<div class="cg-panel"></div>' : body });
            };
            const grid = (keys, rows) => c.table(keys.map(key => tr(key)), rows);
            const records = items => items.length ? `<div class="cg-records cg-gallery">${items.join('')}</div>` : c.state();
            const media = (directory, icon, label) => {
                const path = catalogImagePath(directory, icon);
                if (icon && !path) c.issue('unresolved-media', directory || 'UserAvatarTable', icon);
                if (!path) return '';
                const dark = directory.startsWith('cardgame/icon');
                return `<img class="cg-icon${dark ? ' cg-icon-dark' : ''}" loading="lazy" decoding="async"
                    alt="${c.h(gamePlainText(label || ''))}" src="${c.h(path)}">`;
            };
            const lines = entries => entries.length
                ? `<dl class="cg-lines">${entries.map(([name, value]) =>
                    `<div><dt>${name}</dt><dd>${value || '—'}</dd></div>`).join('')}</dl>` : c.state();
            const gallery = (items, size = 'regular') => items.length
                ? `<div class="cg-gallery ake-ui-card-grid" data-size="${size}">${items.join('')}</div>` : c.state();
            const tile = ({ title, target, titleIcon, image, subtitle, body, footer, kind, attributes }) => {
                const link = target && ui.entryLink({ plugin: 'cardgame', id: target, label: title, className: 'cg-link' });
                const heading = titleIcon
                    ? ui.fragment(`<img class="cg-mode-icon" alt="" loading="lazy" src="${c.h(titleIcon)}">${link?.outerHTML || c.rich(title)}`)
                    : link || title;
                return ui.card({
                    attributes: { 'data-cg-kind': kind, ...attributes },
                    media: image ? ui.fragment(image) : null,
                    header: { title: heading, subtitle: subtitle ? ui.fragment(subtitle) : null },
                    sections: body ? [{ content: ui.fragment(body) }] : [],
                    footer: footer ? ui.fragment(footer) : null
                }).outerHTML;
            };
            const section = (title, html) => ui.section({ title, content: ui.fragment(html) }).outerHTML;
            const searchable = refs => refs.map(ref => c.text(ref)).filter(Boolean).join(' ');
            const label = ref => c.rich(c.name(ref));
            const byOrder = ([a], [b]) => a.localeCompare(b, 'en', { numeric: true });
            const timeText = id => {
                const { open, close } = cnRange(T.TimeRangeTable, id);
                if (id && !open && !close) c.issue('missing-reference', 'TimeRangeTable', id);
                return open || close ? formatCnRange(open, close) : '';
            };
            const modes = { blackjack: 'blackjack', landlord: 'doudizhu', doudizhu: 'doudizhu' };
            const events = new Map();
            const eventFor = id => {
                if (!events.has(id)) events.set(id, { stages: new Map(), popups: [] });
                return events.get(id);
            };
            for (const timeId of Object.keys(T.TimeRangeTable)) {
                const stage = /^time_(activity_cardgame_.+?)_stage_(.+)$/.exec(timeId);
                if (stage) eventFor(stage[1]).stages.set(timeId, stage[2]);
            }
            for (const popup of Object.values(T.ActivityPushPopupTable)) {
                if (popup.activityId?.startsWith('activity_cardgame_')) eventFor(popup.activityId).popups.push(popup);
            }
            for (const [id, activity] of Object.entries(T.ActivityTable)) {
                if (id.startsWith('activity_cardgame_')) eventFor(id).activity = activity;
            }
            const modePeriods = new Map();
            const schedules = [];
            for (const [id, event] of events) {
                const stages = T.ActivityConditionalMultiStageTable[id]?.stageList || {};
                for (const stage of Object.values(stages)) {
                    if (stage.timeId && !event.stages.has(stage.timeId)) event.stages.set(stage.timeId, '');
                }
                const popup = event.popups.find(row => row.previewCountdownTimeId);
                const totalId = event.activity?.timeId || popup?.previewCountdownTimeId;
                const name = c.text(event.activity?.name) || c.text(popup?.title) || tr('availability');
                const rows = [];
                const total = timeText(totalId) || c.t('unavailable');
                if (totalId) rows.push([c.h(tr('eventTime')), c.h(total)]);
                const byStart = (a, b) => (cnTimestamp(cnRange(T.TimeRangeTable, a).open) || 0) - (cnTimestamp(cnRange(T.TimeRangeTable, b).open) || 0);
                for (const [timeId, type] of [...event.stages].sort(([a], [b]) => byStart(a, b))) {
                    const mode = modes[type];
                    const stage = Object.values(stages).find(row => row.timeId === timeId);
                    const period = timeText(timeId);
                    const name = mode ? tr(mode) : c.text(stage?.phaseName) || c.text(stage?.name);
                    rows.push([c.rich(name || tr('stage')), c.h(period || c.t('unavailable'))]);
                    if (!mode) c.issue('unknown-stage', 'TimeRangeTable', timeId);
                    if (mode && period) {
                        if (!modePeriods.has(mode)) modePeriods.set(mode, []);
                        modePeriods.get(mode).push(period);
                    }
                }
                const popups = event.popups.filter(row => row.isEnable !== false && row.timeId)
                    .sort((a, b) => byStart(a.timeId, b.timeId));
                const notices = popups.map(row => [
                    c.h(tr('notice.' + row.style, {}, tr('notice.other'))), c.h(timeText(row.timeId) || c.t('unavailable'))
                ]);
                const body = lines(rows) + (notices.length ? c.section(tr('notices'), lines(notices)) : '');
                schedules.push({ name: gamePlainText(name), total, body, open: cnTimestamp(cnRange(T.TimeRangeTable, totalId).open) });
            }
            schedules.sort((a, b) => (b.open || 0) - (a.open || 0));
            const centers = Object.entries(T.MultiplayerGameCenterTable).map(([id, row]) => {
                const name = c.text(row.gameName) || c.text(row.name);
                const desc = c.text(row.gameDesc) || c.text(row.desc);
                if (!name && !desc) c.issue('unknown-center-entry', 'MultiplayerGameCenterTable', id);
                return { id, name: c.name(name, id), desc, row };
            });
            const shortcut = (id, table, key = id) => {
                const label = tr(key);
                const count = table ? `<small>${Object.keys(table).length}</small>` : '';
                const guide = key === 'guide';
                return ui.entryLinkHtml({
                    plugin: 'cardgame', id, label, className: guide ? 'ake-ui-badge cg-guide' : 'ake-ui-badge',
                    contentHtml: `<span>${c.h(label)}</span>${guide ? '<span aria-hidden="true">→</span>' : count}`
                });
            };
            const shortcuts = (label, links) => links.length
                ? `<nav class="cg-shortcuts" aria-label="${c.h(gamePlainText(label))}">${links.join('')}</nav>` : '';
            const modeLinks = new Map([
                ['blackjack', [
                    shortcut('relics', T.CardGameRelicInfoTable, 'relicGallery'), shortcut('rounds'),
                    shortcut('effects', T.CardGameBlackjackEffectTable),
                    shortcut('changes', T.CardGameCardChangTable), shortcut('shop')
                ]],
                ['doudizhu', [shortcut('hands', T.CardGameDoudizhuCardTypeTable), shortcut('timings'), shortcut('cards')]]
            ]);
            const sharedLinks = [
                shortcut('room'), shortcut('npcs', T.MultiplayerNpcPoolInfoTable),
                shortcut('emoji', T.MultiplayerEmojiInfoTable), shortcut('cards')
            ];
            const modeIcons = new Map();
            const modeCards = centers.map(({ id, name, desc, row }) => {
                const guide = id.startsWith('cardgame-') && T.GameplayGuideTable[id];
                if (!guide) c.issue('missing-reference', 'GameplayGuideTable', id);
                const mode = modes[id.split('-')[1]];
                const titleIcon = catalogImagePath('multiplayer', row.gameIntroIconName);
                if (mode && titleIcon) modeIcons.set(mode, titleIcon);
                const links = [...(modeLinks.get(mode) || [])];
                if (!mode) c.issue('unknown-mode', 'MultiplayerGameCenterTable', id);
                if (guide) links.unshift(shortcut('guide:' + id, null, 'guide'));
                const cover = media('multiplayer', row.gameSelectCardImgName, name);
                const players = Number.isFinite(row.roomMaxPlayerNum)
                    ? ui.badge(tr('players', { count: row.roomMaxPlayerNum })).outerHTML : '';
                return tile({
                    kind: 'mode', title: name,
                    attributes: { 'data-cg-cover': Boolean(cover) },
                    image: cover || media('multiplayer', row.gameIntroIconName, name),
                    titleIcon: cover && titleIcon,
                    body: c.rich(desc), subtitle: players + c.h(timeText(row.availableTimeId) || c.t('unavailable')),
                    footer: shortcuts(name, links)
                });
            });
            const periods = schedules.map(({ name, total }) =>
                `<div><strong>${c.h(name)}</strong><span>${c.h(tr('period'))} · ${c.h(total)}</span></div>`).join('');
            const schedule = shortcut('schedule', null, 'availability');
            add('overview', 'shared', tr('overview'), T.MultiplayerGameCenterTable,
                `<div class="cg-periods"><div>${periods || c.state(c.t('unavailable'))}</div>${schedule}</div>`
                + gallery(modeCards, 'wide')
                + section(tr('sharedLinks'), shortcuts(tr('sharedLinks'), sharedLinks)),
                searchable([...schedules.map(row => row.name), ...centers.flatMap(row => [row.name, row.desc])]));
            add('schedule', 'shared', tr('availability'), schedules.map(row => row.name),
                schedules.map(row => section(row.name, row.body)).join('') || c.state(c.t('unavailable')),
                schedules.map(row => row.name).join(' '));
            const guideTexts = Object.entries(T.TextTable).filter(([key]) => key.startsWith('guide_text_')).sort(byOrder);
            for (const [id, guide] of Object.entries(T.GameplayGuideTable).sort(byOrder)) {
                if (!id.startsWith('cardgame-')) continue;
                const mode = id.split('-')[1];
                const chapters = [];
                const search = [];
                for (const [index, { guideGroupId }] of guide.guideGroups.entries()) {
                    const stem = /^guide_group_(\w+?_newbie_\d+)(?:_|$)/.exec(guideGroupId)?.[1];
                    const entries = stem ? guideTexts.filter(([key]) => key.startsWith(`guide_text_${stem}_`)) : [];
                    if (!entries.length) c.issue('missing-guide-text', 'GameplayGuideTable', id, guideGroupId);
                    search.push(...entries.map(([, ref]) => ref));
                    // Keep the input variants of the same numbered instruction together.
                    const steps = new Map();
                    for (const [key, ref] of entries) {
                        const step = key.slice(('guide_text_' + stem + '_').length).split('_')[0];
                        if (!steps.has(step)) steps.set(step, []);
                        steps.get(step).push(c.rich(ref) || c.state(c.t('unavailable')));
                    }
                    const parts = [...steps.values()];
                    const title = tr('lesson', { number: index + 1 });
                    if (!parts.length) chapters.push({ title, text: [c.state(c.t('unavailable'))] });
                    for (let i = 0; i < parts.length; i += 5) {
                        chapters.push({
                            title: parts.length > 5 ? title + ' · ' + (i / 5 + 1) : title,
                            text: parts.slice(i, i + 5).flat()
                        });
                    }
                }
                const group = modes[mode] || 'shared';
                const related = group === 'blackjack' ? [shortcut('rounds'), shortcut('relics', null, 'relicGallery'), shortcut('shop')]
                    : group === 'doudizhu' ? [shortcut('hands'), shortcut('timings')] : [];
                const other = centers.find(center => center.id !== id && center.id.startsWith('cardgame-') && T.GameplayGuideTable[center.id]);
                const switchMode = other ? c.link('cardgame', 'guide:' + other.id, tr('guide') + ' · ' + other.name) : '';
                add('guide:' + id, group, tr('guide') + ' · ' + tr(group), guide,
                    { type: 'guide', chapters, dates: modePeriods.get(group) || [], switchMode,
                        links: shortcuts(tr('guide'), related) }, searchable(search));
            }

            const rounds = T.CardGameBlackjackRoundSettleTable;
            const initial = T.CardGameBlackjackConst;
            const rankSet = new Set();
            const ranges = [];
            for (const [round, config] of Object.entries(rounds).sort(byOrder)) {
                const ranks = Object.values(config.rankMap).sort((a, b) => a.rank - b.rank);
                const signature = JSON.stringify(ranks.map(r => [r.rank, r.goldGain, r.hpLoss]));
                const previous = ranges.at(-1);
                if (previous && Number(round) === Number(previous.end) + 1 && signature === previous.signature) {
                    previous.end = round;
                    continue;
                }
                const cells = new Map();
                for (const rank of ranks) {
                    rankSet.add(rank.rank);
                    cells.set(rank.rank, [c.number(rank.goldGain), c.number(rank.hpLoss)]);
                }
                ranges.push({ start: round, end: round, cells, signature });
            }
            add('rounds', 'blackjack', tr('rounds'), { initial, rounds }, {
                type: 'rounds', ranges, ranks: [...rankSet].sort((a, b) => a - b),
                hp: c.number(initial.initialHp)
            });

            const effects = Object.entries(T.CardGameBlackjackEffectTable).sort(byOrder);
            add('effects', 'blackjack', tr('effects'), T.CardGameBlackjackEffectTable,
                records(effects.map(([, r]) => {
                    const desc = c.text(r.desc).replace(/%s/g, '…') || c.t('unavailable');
                    return `<div class="cg-record">${media('cardgame/iconrelic', r.icon, desc)}<div>${c.rich(desc)}</div></div>`;
                })),
                searchable(effects.map(([, r]) => r.desc)));

            const enhancements = Object.entries(T.CardGameCardEnhanceTable).sort(byOrder).map(([id, row]) => {
                const title = c.name(row.name, id);
                return { title, target: 'enhance:' + id, row, body: c.rich(row.desc),
                    image: media('cardgame/iconchange', row.icon, title) };
            });
            const changes = Object.entries(T.CardGameCardChangTable).sort(byOrder);
            const changeCards = changes.map(([id, r]) => {
                const goods = T.CardGameShopGoodsTable[r.shopGoodsId], enhance = T.CardGameCardEnhanceTable[r.enhanceType];
                if (!goods) c.issue('missing-reference', 'CardGameCardChangTable', id, r.shopGoodsId);
                if (r.enhanceType && !enhance) c.issue('missing-reference', 'CardGameCardEnhanceTable', id, r.enhanceType);
                const title = c.name(r.name, id);
                const offer = ui.badge({ label: c.name(goods?.name, r.shopGoodsId), tone: 'muted' });
                const link = enhance ? c.link('cardgame', 'enhance:' + r.enhanceType, c.name(enhance.name)) : '';
                return tile({ kind: 'change', title, body: c.rich(r.desc),
                    image: media('cardgame/iconchange', r.icon, title), footer: offer.outerHTML + link });
            });
            add('changes', 'blackjack', tr('changes'), T.CardGameCardChangTable,
                section(tr('enhancements'), gallery(enhancements.map(tile), 'narrow'))
                + section(tr('changes'), records(changeCards)),
                searchable(changes.flatMap(([, r]) => [r.name, r.desc])));
            const goods = Object.values(T.CardGameShopGoodsTable).sort((a, b) => a.slotType - b.slotType);
            const slots = new Map(), unnamed = [];
            for (const r of goods) {
                const title = c.name(r.name, r.goodsId);
                const image = media('cardgame/cardbagsmall', r.icon, title);
                if (!c.text(r.name) && !c.text(r.desc) && !image) {
                    unnamed.push(r);
                    continue;
                }
                if (!slots.has(r.slotType)) slots.set(r.slotType, []);
                slots.get(r.slotType).push(tile({ kind: 'shop', title, body: c.rich(r.desc), image }));
            }
            const shop = [...slots].map(([slotType, offers]) => {
                const name = tr('slot.' + slotType, {}, '');
                if (!name) c.issue('unknown-slot', 'CardGameShopGoodsTable', slotType);
                return section(name || tr('slotType') + ' · ' + (slotType ?? c.t('unnamed')), records(offers));
            });
            if (unnamed.length) {
                const summary = tr('unnamedOffers', { count: unnamed.length });
                shop.push(c.hidden()
                    ? c.section(summary, grid(['goodsId', 'slotType'], unnamed.map(r => [c.h(r.goodsId), c.h(r.slotType)])))
                    : `<p class="cg-unnamed">${c.h(summary)}</p>`);
            }
            add('shop', 'blackjack', tr('shop'), T.CardGameShopGoodsTable, shop.join('') || c.state(),
                searchable(goods.flatMap(r => [r.name, r.desc])));

            const faces = cardFaces(c);
            const hands = Object.entries(T.CardGameDoudizhuCardTypeTable).sort(byOrder);
            const categories = new Map();
            for (const [id, row] of hands) {
                const key = row.cardDisplayType;
                if (!categories.has(key)) {
                    const title = tr('handGroup.' + key, {}, '');
                    if (!title) c.issue('unknown-hand-group', 'CardGameDoudizhuCardTypeTable', id, key);
                    categories.set(key, { title: title || tr('hand') + ' · ' + (key ?? c.t('unnamed')), items: [] });
                }
                categories.get(key).items.push({
                    name: label(row.cardTypeName), desc: c.rich(row.cardTypeDesc), example: faces.hand(row)
                });
            }
            add('hands', 'doudizhu', tr('hands'), T.CardGameDoudizhuCardTypeTable,
                { type: 'hands', categories: [...categories.values()] },
                searchable(hands.flatMap(([, r]) => [r.cardTypeName, r.cardTypeDesc])));
            const timings = Object.entries(T.LandLoardConst);
            add('timings', 'doudizhu', tr('timings'), T.LandLoardConst, section(tr('milliseconds'), lines(timings.map(([key, value]) => {
                const name = tr('timing.' + key, {}, '');
                if (!name) c.issue('unknown-timing', 'LandLoardConst', key);
                return [c.h(name || c.name(null, key)), c.number(value)];
            }))));

            const materials = Object.values(T.CardMaterialTable);
            const styles = materials.map(r => {
                const name = tr('style.' + r.cardType, {}, '');
                if (!name) c.issue('unknown-style', 'CardMaterialTable', r.cardType);
                return ui.badge(name || c.name(null, r.cardType)).outerHTML;
            });
            add('cards', 'shared', tr('cards'), { colors: T.CardGameConst, materials },
                `<div class="cg-deck">${faces.deck()}</div>`
                + section(tr('color'), ui.metaGrid([
                    { label: '♠ ♣', value: faces.black || c.t('unavailable') },
                    { label: '♥ ♦', value: faces.red || c.t('unavailable') }
                ], { layout: 'auto' }).outerHTML)
                + section(tr('styles'), styles.length ? `<div class="ake-ui-card__badges">${styles.join('')}</div>` : c.state()));

            const room = T.MultiplayerGameConst;
            const achievementText = [];
            const achievements = (room.achievementIds || []).map(id => {
                const row = T.AchievementTable[id];
                if (!row) c.issue('missing-reference', 'AchievementTable', id);
                const descriptions = Object.values(row?.levelInfos || {}).map(level => level.completeDesc);
                achievementText.push(row?.name, ...descriptions);
                return tile({ kind: 'achievement', title: c.name(row?.name), body: descriptions.map(c.rich).join('<br>'),
                    footer: c.h(tr('displayPeriod')) + ' · ' + c.h(timeText(row?.displayTimeId) || '—') });
            });
            add('room', 'multiplayer', tr('room'), { room, center: T.MultiplayerGameCenterTable },
                gallery(achievements) + lines([[c.h(tr('sessionDuration')), c.number(room.ps5JoinSessionValidDuration)]])
                + c.section(tr('center'), grid(['name', 'description'], centers.map(({ name, desc }) =>
                    [label(name), c.rich(desc) || '—']))), searchable(achievementText));
            const npcs = Object.entries(T.MultiplayerNpcPoolInfoTable).sort(byOrder);
            const npcRows = npcs.map(([id, npc]) => {
                const char = T.CharacterTable[npc.templateId], avatar = T.UserAvatarTable[npc.avatarId];
                if (!avatar && npc.avatarId) c.issue('missing-reference', 'UserAvatarTable', id, npc.avatarId);
                if (!char && npc.templateId) c.issue('missing-reference', 'CharacterTable', id, npc.templateId);
                return tile({
                    kind: 'npc', title: c.name(npc.nickname), body: c.rich(npc.signature),
                    subtitle: char ? c.link('v3_character', npc.templateId, c.name(char.name)) : label(null),
                    image: media('', avatar?.icon?.replace(/^CharRemoteIcon\//i, 'charremoteicon/'), c.text(char?.name) || c.text(npc.nickname))
                });
            });
            add('npcs', 'multiplayer', tr('npcs'), T.MultiplayerNpcPoolInfoTable, records(npcRows),
                searchable(npcs.flatMap(([, r]) => [T.CharacterTable[r.templateId]?.name, r.nickname, r.signature])));
            const listed = new Set();
            const emojiGrid = ids => gallery(ids.map(id => {
                const r = T.MultiplayerEmojiInfoTable[id];
                if (!r) c.issue('missing-reference', 'MultiplayerEmojiInfoTable', id);
                listed.add(id);
                return tile({ kind: 'emoji', title: c.name(r?.emojiDesc),
                    subtitle: c.h(tr('voices')) + ' · ' + c.number(r?.interjectionIds?.length),
                    image: media('multiplayer/emoji', r?.emojiIcon, c.text(r?.emojiDesc)) });
            }), 'compact');
            const tabs = Object.values(T.MultiplayerEmojiTabTable).sort((a, b) => a.sortId - b.sortId);
            const emojiSections = tabs.map(tab => ({ title: c.name(tab.emojiTabName), html: emojiGrid(tab.emojiIds || []) }));
            const unassigned = Object.keys(T.MultiplayerEmojiInfoTable).filter(id => !listed.has(id));
            if (unassigned.length) emojiSections.push({ title: tr('unassigned'), html: emojiGrid(unassigned) });
            add('emoji', 'multiplayer', tr('emoji'), { tabs, emoji: T.MultiplayerEmojiInfoTable },
                { type: 'emoji', categories: emojiSections },
                searchable([...tabs.map(r => r.emojiTabName), ...Object.values(T.MultiplayerEmojiInfoTable).map(r => r.emojiDesc)]));
            const relics = Object.entries(T.CardGameRelicInfoTable).sort(byOrder);
            const showRarity = new Set(relics.map(([, r]) => r.rarity)).size > 1;
            const relicDetails = relics.map(([id, r]) => {
                const count = r.occupySlotCount;
                const badges = [ui.badge(count === 0 ? { label: tr('noSlot'), tone: 'muted' }
                    : tr('slotCount', { count: count ?? '—' })).outerHTML];
                if (showRarity) badges.push(ui.badge(tr('rarity') + ' · ' + (r.rarity ?? '—')).outerHTML);
                return { target: 'relic:' + id, title: c.name(r.relicName, id), row: r, body: c.rich(r.relicDesc),
                    subtitle: `<span class="ake-ui-card__badges">${badges.join('')}</span>` };
            });
            const back = shortcut('overview');
            const relatedPages = {
                hands: [shortcut('timings'), shortcut('cards')], timings: [shortcut('hands')], cards: [shortcut('hands')],
                rounds: [shortcut('effects'), shortcut('hands')], effects: [shortcut('rounds'), shortcut('relics', null, 'relicGallery')],
                changes: [shortcut('shop'), shortcut('relics', null, 'relicGallery')], shop: [shortcut('changes')],
                room: [shortcut('emoji'), shortcut('npcs')], npcs: [shortcut('room'), shortcut('emoji')], emoji: [shortcut('room'), shortcut('npcs')]
            };
            add('relics', 'relics', tr('relicGallery'), T.CardGameRelicInfoTable, {
                type: 'relics',
                items: relicDetails.map(({ title, target, row, body, subtitle }) => ({
                    target, title: gamePlainText(title), slots: row.occupySlotCount, body, subtitle,
                    text: gamePlainText(title + ' ' + c.text(row.relicDesc)),
                    image: media('cardgame/iconrelicsmall', row.relicIcon, title)
                })),
                links: shortcuts(tr('relicGallery'), [shortcut('changes'), shortcut('shop')])
            });
            for (const { target, title, row, body, subtitle } of relicDetails) {
                add(target, 'relics', title, row, '', c.text(row.relicDesc),
                    { image: media('cardgame/iconrelic', row.relicIcon, title), badges: subtitle, body });
            }
            for (const { target, title, row, image, body } of enhancements) {
                add(target, 'enhancements', title, row, '', c.text(row.desc), { image, body });
            }
            for (const page of pages) {
                page.groupIcon = modeIcons.get(page.groupKey);
                if (page.id === 'overview') continue;
                if (page.id.startsWith('relic:')) page.directoryParent = 'relics';
                if (page.id.startsWith('enhance:')) page.directoryParent = 'changes';
                const parent = page.directoryParent === 'relics' ? shortcut('relics', null, 'relicGallery')
                    : page.directoryParent ? shortcut(page.directoryParent) : '';
                const related = relatedPages[page.id] || [];
                page.nav = `<nav class="cg-back" aria-label="${c.h(tr('title'))}">${back}${parent}${related.join('')}</nav>`;
            }
            // Keep individual deep links, but route directory searches to the page containing each item.
            const byId = new Map(pages.map(page => [page.id, page]));
            for (const page of pages) {
                const parent = byId.get(page.directoryParent);
                if (parent) parent.search += ' ' + [page.group, page.name, page.search, c.hidden() ? page.id : ''].join(' ');
            }
            return pages;
        },
        mountDetail({ id, panel }, c, detail) {
            detail.scrollTop = 0;
            if (panel) {
                const host = detail.querySelector('.cg-panel');
                render(h(CardgamePanels, { panel }), host);
                return () => render(null, host);
            }
            if (id !== 'overview') return;
            for (const icon of detail.querySelectorAll('.cg-mode-icon')) {
                const card = icon.closest('[data-cg-cover]');
                if (!card) continue;
                const cover = card.querySelector('.cg-icon');
                if (!cover) continue;
                const fallback = icon.getAttribute('src');
                // Try the title art before handing any further errors back to AKEImageFallback.
                cover.dataset.akeImageFallback = 'defer';
                cover.addEventListener('error', () => {
                    delete cover.dataset.akeImageFallback;
                    delete card.dataset.cgCover;
                    cover.src = fallback;
                    icon.remove();
                }, { once: true });
            }
        },
        detailHeaderOptions({ header }) {
            if (!header) return {};
            return {
                className: 'cg-hero', iconClassName: 'cg-hero-media',
                icon: header.image ? ui.fragment(header.image) : null,
                content: ui.fragment(`${header.badges || ''}<div class="ake-ui-detail-summary">${header.body}</div>`)
            };
        },
        render(page) {
            if (page.id === 'overview') return page.body;
            return `<div class="cg-subpage" data-cg-page="${page.id.split(':')[0]}">${page.body}${page.nav}</div>`;
        }
    });
}
