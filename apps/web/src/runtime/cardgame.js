import { cnRange, cnTimestamp, formatCnRange } from './game-time.js';
import { catalogImagePath } from './ake-catalog.js';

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
    const suits = { Diamonds: '♦', Clubs: '♣', Hearts: '♥', Spades: '♠' };
    function example(cards, c) {
        return (cards || []).map(group => group.split(';').map(token => {
            const match = /^pokerSuit(\w+)_(\d+)$/.exec(token);
            if (!match || !suits[match[1]] || +match[2] < 1 || +match[2] > 15) {
                c.issue('unknown-card', 'CardGameDoudizhuCardTypeTable', token);
                return c.hidden() ? c.h(token) : '？';
            }
            const rank = +match[2];
            if (rank > 13) return c.h(tr(rank === 14 ? 'smallJoker' : 'bigJoker'));
            return suits[match[1]] + ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[rank] || rank);
        }).join(' ')).join('<br>');
    }
    window.AKECatalog.mount({
        id: 'cardgame', tables,
        optional: ['TimeRangeTable', 'ActivityTable', 'ActivityPushPopupTable', 'ActivityConditionalMultiStageTable'],
        build(c) {
            const T = c.tables, pages = [];
            const add = (id, group, name, raw, body, search = '') => {
                pages.push({ id, group: tr(group), name, raw, body, search });
            };
            const grid = (keys, rows) => c.table(keys.map(key => tr(key)), rows);
            const media = (directory, icon, label) => {
                const path = catalogImagePath(directory, icon);
                if (icon && !path) c.issue('unresolved-media', directory || 'UserAvatarTable', icon);
                return path ? `<button type="button" class="ake-ui-button" data-catalog-media="${c.h(path)}" data-media-title="${c.h(label)}">${c.h(c.t('showImage'))}</button>` : '—';
            };
            const searchable = refs => refs.map(c.text).filter(Boolean).join(' ');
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
                if (totalId) rows.push([c.h(tr('eventTime')), c.h(timeText(totalId) || c.t('unavailable'))]);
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
                schedules.push({ name: name.replace(/<[^>]+>/g, ''), body, open: cnTimestamp(cnRange(T.TimeRangeTable, totalId).open) });
            }
            schedules.sort((a, b) => (b.open || 0) - (a.open || 0));
            if (schedules.length) add('schedule', 'shared', tr('availability'), schedules.map(row => row.name),
                schedules.map(row => c.section(row.name, row.body, true)).join(''), schedules.map(row => row.name).join(' '));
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
                c.section(tr('initialHp'), c.number(initial.initialHp), true) + grid(['round', 'rank', 'gold', 'hpLoss'], settle));

            const effects = Object.entries(T.CardGameBlackjackEffectTable).sort(byOrder);
            add('effects', 'blackjack', tr('effects'), T.CardGameBlackjackEffectTable,
                grid(['effect', 'image'], effects.map(([, r]) => [c.rich(c.text(r.desc).replace(/%s/g, '…')), media('cardgame/iconrelic', r.icon, c.text(r.desc))])),
                searchable(effects.map(([, r]) => r.desc)));

            const changes = Object.entries(T.CardGameCardChangTable).sort(byOrder);
            const changeRows = changes.map(([id, r]) => {
                const goods = T.CardGameShopGoodsTable[r.shopGoodsId], enhance = T.CardGameCardEnhanceTable[r.enhanceType];
                if (!goods) c.issue('missing-reference', 'CardGameCardChangTable', id, r.shopGoodsId);
                return [label(r.name), c.rich(r.desc), label(goods?.name), enhance ? c.link('cardgame', 'enhance:' + r.enhanceType, c.name(enhance.name)) : '—'];
            });
            add('changes', 'blackjack', tr('changes'), T.CardGameCardChangTable, grid(['name', 'description', 'goods', 'enhancement'], changeRows),
                searchable(changes.flatMap(([, r]) => [r.name, r.desc])));
            const goods = Object.values(T.CardGameShopGoodsTable).sort((a, b) => a.slotType - b.slotType);
            const shopRows = [], unnamedSlots = new Map();
            for (const r of goods) {
                if (!c.hidden() && !c.text(r.name) && !c.text(r.desc) && !r.icon) {
                    unnamedSlots.set(r.slotType, (unnamedSlots.get(r.slotType) || 0) + 1);
                    continue;
                }
                shopRows.push([c.rich(c.name(r.name, r.goodsId)), c.number(r.slotType), c.rich(r.desc) || '—', media('cardgame/cardbagsmall', r.icon, c.text(r.name))]);
            }
            for (const [slot, count] of unnamedSlots) shopRows.push([c.h(tr('unnamedOffers', { count })), c.number(slot), '—', '—']);
            add('shop', 'blackjack', tr('shop'), T.CardGameShopGoodsTable, grid(['goods', 'slotType', 'description', 'image'], shopRows),
                searchable(goods.flatMap(r => [r.name, r.desc])));

            const hands = Object.entries(T.CardGameDoudizhuCardTypeTable).sort(byOrder);
            add('hands', 'doudizhu', tr('hands'), T.CardGameDoudizhuCardTypeTable,
                grid(['hand', 'description', 'example'], hands.map(([, r]) => [label(r.cardTypeName), c.rich(r.cardTypeDesc),
                    [example(r.cardCombine1, c), example(r.cardCombine2, c)].filter(Boolean).join(' + ')])),
                searchable(hands.flatMap(([, r]) => [r.cardTypeName, r.cardTypeDesc])));
            const timings = Object.entries(T.LandLoardConst);
            add('timings', 'doudizhu', tr('timings'), T.LandLoardConst, grid(['action', 'milliseconds'], timings.map(([key, value]) =>
                [c.h(tr('timing.' + key, {}, key)), c.number(value)])));

            const materials = Object.values(T.CardMaterialTable);
            add('cards', 'shared', tr('cards'), { colors: T.CardGameConst, materials },
                grid(['suit', 'color'], [[c.h('♠ ♣'), c.h(T.CardGameConst.blackSuitColor)], [c.h('♥ ♦'), c.h(T.CardGameConst.redSuitColor)]])
                + c.section(tr('styles'), materials.map(r => c.h(tr('style.' + r.cardType, {}, c.t('unnamed')))).join(' · '), true));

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
                + c.section(tr('center'), grid(['name', 'description'], Object.entries(T.MultiplayerGameCenterTable).map(([id, row]) => {
                    if (!c.text(row.name) && !c.text(row.desc)) c.issue('unknown-center-entry', 'MultiplayerGameCenterTable', id);
                    return [label(row.name), c.rich(row.desc) || '—'];
                }))), searchable(achievementText));
            const npcs = Object.entries(T.MultiplayerNpcPoolInfoTable).sort(byOrder);
            const npcRows = npcs.map(([id, npc]) => {
                const char = T.CharacterTable[npc.templateId], avatar = T.UserAvatarTable[npc.avatarId];
                if (!avatar && npc.avatarId) c.issue('missing-reference', 'UserAvatarTable', id, npc.avatarId);
                return [char ? c.link('v3_character', npc.templateId, c.name(char.name)) : label(null), label(npc.nickname),
                    c.rich(npc.signature) || '—', media('', avatar?.icon?.replace(/^CharRemoteIcon\//i, 'charremoteicon/'), c.text(char?.name))];
            });
            add('npcs', 'multiplayer', tr('npcs'), T.MultiplayerNpcPoolInfoTable, grid(['character', 'nickname', 'signature', 'avatar'], npcRows),
                searchable(npcs.flatMap(([, r]) => [T.CharacterTable[r.templateId]?.name, r.nickname, r.signature])));
            const listed = new Set();
            const emojiGrid = ids => grid(['emoji', 'voices', 'image'], ids.map(id => {
                const r = T.MultiplayerEmojiInfoTable[id];
                if (!r) c.issue('missing-reference', 'MultiplayerEmojiInfoTable', id);
                listed.add(id);
                return [label(r?.emojiDesc), c.number(r?.interjectionIds?.length), media('multiplayer/emoji', r?.emojiIcon, c.text(r?.emojiDesc))];
            }));
            const tabs = Object.values(T.MultiplayerEmojiTabTable).sort((a, b) => a.sortId - b.sortId);
            const emojiSections = tabs.map(tab => c.section(c.name(tab.emojiTabName), emojiGrid(tab.emojiIds || []), true));
            const unassigned = Object.keys(T.MultiplayerEmojiInfoTable).filter(id => !listed.has(id));
            if (unassigned.length) emojiSections.push(c.section(tr('unassigned'), emojiGrid(unassigned), true));
            add('emoji', 'multiplayer', tr('emoji'), { tabs, emoji: T.MultiplayerEmojiInfoTable }, emojiSections.join(''),
                searchable([...tabs.map(r => r.emojiTabName), ...Object.values(T.MultiplayerEmojiInfoTable).map(r => r.emojiDesc)]));
            for (const [id, r] of Object.entries(T.CardGameRelicInfoTable).sort(byOrder)) {
                add('relic:' + id, 'relics', c.name(r.relicName, id), r, c.rich(r.relicDesc)
                    + grid(['rarity', 'slots', 'image'], [[c.number(r.rarity), c.number(r.occupySlotCount), media('cardgame/iconrelic', r.relicIcon, c.text(r.relicName))]]), c.text(r.relicDesc));
            }
            for (const [id, r] of Object.entries(T.CardGameCardEnhanceTable).sort(byOrder)) {
                add('enhance:' + id, 'enhancements', c.name(r.name, id), r, c.rich(r.desc) + media('cardgame/iconchange', r.icon, c.text(r.name)), c.text(r.desc));
            }
            return pages;
        },
        render(page) { return page.body; }
    });
}
