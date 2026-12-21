import { cnRange, cnTimestamp, formatCnRange } from './game-time.js';
import { catalogImagePath } from './ake-catalog.js';
import { gamePlainText } from './game-text.js';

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
    function cardFaces(c) {
        const color = key => {
            const value = c.tables.CardGameConst[key];
            if (typeof value === 'string' && /^[0-9a-f]{6}$/i.test(value)) return '#' + value;
            c.issue('invalid-color', 'CardGameConst', key, value);
            return '';
        };
        const black = color('blackSuitColor'), red = color('redSuitColor');
        const face = (suit, rank) => {
            if (rank > 13) {
                const joker = c.h(tr(rank === 14 ? 'smallJoker' : 'bigJoker'));
                return `<span class="cg-card cg-joker" role="img" aria-label="${joker}">${joker}</span>`;
            }
            const bg = suit === 'Spades' || suit === 'Clubs' ? black : red;
            const style = bg ? ` style="--cg-face: ${bg}"` : '';
            const name = suits[suit] + ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[rank] || rank);
            return `<span class="cg-card" role="img" aria-label="${name}"${style}>
                <img alt="" src="${catalogImagePath('cardgame/iconrank', 'icon_rank_' + rank)}">
                <img alt="" src="${catalogImagePath('cardgame/iconsuit', 'icon_suit_' + suit.toLowerCase())}">
            </span>`;
        };
        const tokenFace = token => {
            const match = /^pokerSuit(\w+)_(\d+)$/.exec(token);
            if (match && Object.hasOwn(suits, match[1]) && +match[2] >= 1 && +match[2] <= 15) {
                return face(match[1], +match[2]);
            }
            c.issue('unknown-card', 'CardGameDoudizhuCardTypeTable', token);
            const name = c.hidden() ? c.h(token) : '？';
            return `<span class="cg-card cg-joker" role="img" aria-label="${name}">${name}</span>`;
        };
        const group = cards => `<span class="cg-group">${cards.join('')}</span>`;
        const combine = groups => (groups || []).map(tokens => group(String(tokens).split(';').map(tokenFace))).join('');
        return {
            black, red,
            hand: row => `<div class="cg-hand">${[combine(row.cardCombine1), combine(row.cardCombine2)]
                .filter(Boolean).join('<strong>+</strong>')}</div>`,
            deck: () => Object.keys(suits).map(suit =>
                group(Array.from({ length: 13 }, (_, i) => face(suit, i + 1)))).join('')
        };
    }
    window.AKECatalog.mount({
        id: 'cardgame', tables,
        optional: ['TimeRangeTable', 'ActivityTable', 'ActivityPushPopupTable', 'ActivityConditionalMultiStageTable'],
        build(c) {
            const T = c.tables, pages = [];
            const add = (id, group, name, raw, body, search = '', header) => {
                pages.push({ id, group: tr(group), name, raw, body, search, header });
            };
            const grid = (keys, rows) => c.table(keys.map(key => tr(key)), rows);
            const media = (directory, icon, label, fullDirectory = directory) => {
                const path = catalogImagePath(directory, icon);
                if (icon && !path) c.issue('unresolved-media', directory || 'UserAvatarTable', icon);
                if (!path) return '';
                const title = c.h(gamePlainText(label || c.t('unnamed')));
                const dark = directory.startsWith('cardgame/icon');
                return `<div class="cg-icon${dark ? ' cg-icon-dark' : ''}">
                    <button type="button" data-catalog-media="${c.h(catalogImagePath(fullDirectory, icon))}"
                        data-media-title="${title}" aria-label="${c.h(c.t('showImage'))} · ${title}">
                        <img alt="" loading="lazy" decoding="async" src="${c.h(path)}">
                    </button></div>`;
            };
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
                const body = grid(['stage', 'period'], rows) + (notices.length ? c.section(tr('notices'), grid(['stage', 'period'], notices)) : '');
                schedules.push({ name: gamePlainText(name), total, body, open: cnTimestamp(cnRange(T.TimeRangeTable, totalId).open) });
            }
            schedules.sort((a, b) => (b.open || 0) - (a.open || 0));
            const centers = Object.entries(T.MultiplayerGameCenterTable).map(([id, row]) => {
                const name = c.text(row.gameName) || c.text(row.name);
                const desc = c.text(row.gameDesc) || c.text(row.desc);
                if (!name && !desc) c.issue('unknown-center-entry', 'MultiplayerGameCenterTable', id);
                return { id, name: c.name(name, id), desc, row };
            });
            const modeCards = centers.map(({ id, name, desc, row }) => {
                const guide = id.startsWith('cardgame-') && T.GameplayGuideTable[id];
                if (!guide) c.issue('missing-reference', 'GameplayGuideTable', id);
                const cover = media('multiplayer', row.gameSelectCardImgName, name);
                const players = Number.isFinite(row.roomMaxPlayerNum)
                    ? ui.badge(tr('players', { count: row.roomMaxPlayerNum })).outerHTML : '';
                return tile({
                    kind: 'mode', title: name, target: guide ? 'guide:' + id : null,
                    attributes: { 'data-cg-cover': Boolean(cover) },
                    image: cover || media('multiplayer', row.gameIntroIconName, name),
                    titleIcon: cover && catalogImagePath('multiplayer', row.gameIntroIconName),
                    body: c.rich(desc), subtitle: players + c.h(timeText(row.availableTimeId) || c.t('unavailable')),
                    footer: guide ? c.h(tr('guide')) + ' →' : ''
                });
            });
            const periods = schedules.map(({ name, total }) => ({ label: name, value: total }));
            const shortcuts = [
                ['relics', T.CardGameRelicInfoTable, 'relicGallery'], ['hands', T.CardGameDoudizhuCardTypeTable],
                ['shop'], ['rounds'], ['effects', T.CardGameBlackjackEffectTable], ['changes', T.CardGameCardChangTable],
                ['cards'], ['npcs', T.MultiplayerNpcPoolInfoTable], ['emoji', T.MultiplayerEmojiInfoTable],
                ['schedule', null, 'availability']
            ];
            const links = shortcuts.map(([id, table, key = id]) => {
                const label = tr(key);
                const count = table ? `<small>${Object.keys(table).length}</small>` : '';
                return ui.entryLinkHtml({ plugin: 'cardgame', id, label, className: 'ake-ui-badge',
                    contentHtml: c.h(label) + count });
            });
            add('overview', 'shared', tr('overview'), T.MultiplayerGameCenterTable,
                section(tr('eventTime'), ui.metaGrid(periods, { layout: 'auto' })?.outerHTML || c.state(c.t('unavailable')))
                + section(tr('availability'), gallery(modeCards, 'wide'))
                + section(tr('shortcuts'), `<nav class="cg-shortcuts">${links.join('')}</nav>`),
                searchable([...schedules.map(row => row.name), ...centers.flatMap(row => [row.name, row.desc])]));
            add('schedule', 'shared', tr('availability'), schedules.map(row => row.name),
                schedules.map(row => c.section(row.name, row.body, true)).join('') || c.state(c.t('unavailable')),
                schedules.map(row => row.name).join(' '));
            const guideTexts = Object.entries(T.TextTable).filter(([key]) => key.startsWith('guide_text_')).sort(byOrder);
            for (const [id, guide] of Object.entries(T.GameplayGuideTable).sort(byOrder)) {
                if (!id.startsWith('cardgame-')) continue;
                const mode = id.split('-')[1];
                let search = '';
                const sections = guide.guideGroups.map(({ guideGroupId }, index) => {
                    const stem = /^guide_group_(\w+?_newbie_\d+)(?:_|$)/.exec(guideGroupId)?.[1];
                    const lines = stem ? guideTexts.filter(([key]) => key.startsWith(`guide_text_${stem}_`)) : [];
                    if (!lines.length) c.issue('missing-guide-text', 'GameplayGuideTable', id, guideGroupId);
                    search += ' ' + searchable(lines.map(([, ref]) => ref));
                    return c.section(tr('lesson', { number: index + 1 }), lines.length
                        ? lines.map(([, ref]) => `<p>${c.rich(ref)}</p>`).join('') : c.state(c.t('unavailable')), index === 0);
                });
                const group = ['blackjack', 'doudizhu'].includes(mode) ? mode : 'shared';
                const dates = modePeriods.get(group) || [];
                const periodInfo = dates.length ? c.section(tr('availability'), dates.map(date => c.h(date)).join('<br>'), true) : '';
                add('guide:' + id, group, tr('guide') + ' · ' + tr(group), guide, periodInfo + sections.join(''), search);
            }

            const rounds = T.CardGameBlackjackRoundSettleTable;
            const initial = T.CardGameBlackjackConst;
            const settle = Object.entries(rounds).sort(byOrder).flatMap(([round, config]) =>
                Object.values(config.rankMap).sort((a, b) => a.rank - b.rank).map(rank =>
                    [c.h(round), c.number(rank.rank), c.number(rank.goldGain), c.number(rank.hpLoss)]));
            add('rounds', 'blackjack', tr('rounds'), { initial, rounds },
                ui.metaGrid([{ label: tr('initialHp'), value: ui.fragment(c.number(initial.initialHp)) }], { layout: 'cg-hp' }).outerHTML
                + grid(['round', 'rank', 'gold', 'hpLoss'], settle));

            const effects = Object.entries(T.CardGameBlackjackEffectTable).sort(byOrder);
            add('effects', 'blackjack', tr('effects'), T.CardGameBlackjackEffectTable,
                gallery(effects.map(([, r]) => {
                    const desc = c.text(r.desc).replace(/%s/g, '…') || c.t('unavailable');
                    return tile({ kind: 'effect', subtitle: c.rich(desc), image: media('cardgame/iconrelic', r.icon, desc) });
                }), 'narrow'),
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
                + section(tr('changes'), gallery(changeCards)),
                searchable(changes.flatMap(([, r]) => [r.name, r.desc])));
            const goods = Object.values(T.CardGameShopGoodsTable).sort((a, b) => a.slotType - b.slotType);
            const slots = new Map(), unnamed = [];
            for (const r of goods) {
                const title = c.name(r.name, r.goodsId);
                const image = media('cardgame/cardbagsmall', r.icon, title, 'cardgame/cardbag');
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
                return section(name || tr('slotType') + ' · ' + (slotType ?? c.t('unnamed')), gallery(offers));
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
            add('hands', 'doudizhu', tr('hands'), T.CardGameDoudizhuCardTypeTable,
                gallery(hands.map(([, r]) => tile({
                    title: c.name(r.cardTypeName), subtitle: c.rich(r.cardTypeDesc), body: faces.hand(r)
                })), 'wide'),
                searchable(hands.flatMap(([, r]) => [r.cardTypeName, r.cardTypeDesc])));
            const timings = Object.entries(T.LandLoardConst);
            add('timings', 'doudizhu', tr('timings'), T.LandLoardConst, grid(['action', 'milliseconds'], timings.map(([key, value]) => {
                const name = tr('timing.' + key, {}, '');
                if (!name) c.issue('unknown-timing', 'LandLoardConst', key);
                return [c.h(name || c.name(null, key)), c.number(value)];
            })));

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
                return [label(row?.name), descriptions.map(c.rich).join('<br>'), c.h(timeText(row?.displayTimeId) || '—')];
            });
            add('room', 'multiplayer', tr('room'), { room, center: T.MultiplayerGameCenterTable },
                grid(['achievement', 'requirement', 'displayPeriod'], achievements) + c.section(tr('sessionDuration'), c.number(room.ps5JoinSessionValidDuration), true)
                + c.section(tr('center'), grid(['name', 'description'], centers.map(({ name, desc }) =>
                    [label(name), c.rich(desc) || '—']))), searchable(achievementText));
            const npcs = Object.entries(T.MultiplayerNpcPoolInfoTable).sort(byOrder);
            const npcRows = npcs.map(([id, npc]) => {
                const char = T.CharacterTable[npc.templateId], avatar = T.UserAvatarTable[npc.avatarId];
                if (!avatar && npc.avatarId) c.issue('missing-reference', 'UserAvatarTable', id, npc.avatarId);
                if (!char && npc.templateId) c.issue('missing-reference', 'CharacterTable', id, npc.templateId);
                return tile({
                    title: c.name(npc.nickname), body: c.rich(npc.signature),
                    subtitle: char ? c.link('v3_character', npc.templateId, c.name(char.name)) : label(null),
                    image: media('', avatar?.icon?.replace(/^CharRemoteIcon\//i, 'charremoteicon/'), c.text(char?.name) || c.text(npc.nickname))
                });
            });
            add('npcs', 'multiplayer', tr('npcs'), T.MultiplayerNpcPoolInfoTable, gallery(npcRows, 'narrow'),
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
            const emojiSections = tabs.map(tab => c.section(c.name(tab.emojiTabName), emojiGrid(tab.emojiIds || []), true));
            const unassigned = Object.keys(T.MultiplayerEmojiInfoTable).filter(id => !listed.has(id));
            if (unassigned.length) emojiSections.push(c.section(tr('unassigned'), emojiGrid(unassigned), true));
            add('emoji', 'multiplayer', tr('emoji'), { tabs, emoji: T.MultiplayerEmojiInfoTable }, emojiSections.join('') || c.state(),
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
            add('relics', 'relics', tr('relicGallery'), T.CardGameRelicInfoTable,
                gallery(relicDetails.map(detail => tile({ ...detail,
                    image: media('cardgame/iconrelicsmall', detail.row.relicIcon, detail.title, 'cardgame/iconrelic') }))));
            for (const { target, title, row, body, subtitle } of relicDetails) {
                add(target, 'relics', title, row, '', c.text(row.relicDesc),
                    { image: media('cardgame/iconrelic', row.relicIcon, title), badges: subtitle, body });
            }
            for (const { target, title, row, image, body } of enhancements) {
                add(target, 'enhancements', title, row, '', c.text(row.desc), { image, body });
            }
            return pages;
        },
        mountDetail({ id }, c, detail) {
            if (id !== 'overview') return;
            for (const icon of detail.querySelectorAll('.cg-mode-icon')) {
                const card = icon.closest('[data-cg-cover]');
                const button = card.querySelector('[data-catalog-media]');
                const cover = button.querySelector('img');
                const fallback = icon.getAttribute('src');
                // Try the title art before handing any further errors back to AKEImageFallback.
                cover.dataset.akeImageFallback = 'defer';
                cover.addEventListener('error', () => {
                    delete cover.dataset.akeImageFallback;
                    delete card.dataset.cgCover;
                    button.dataset.catalogMedia = fallback;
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
        render(page) { return page.body; }
    });
}
