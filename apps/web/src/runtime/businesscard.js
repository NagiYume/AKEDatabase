import { h, render } from 'vue'
import BusinesscardEditor from '../BusinesscardEditor.vue'
import initAkeCatalog from './ake-catalog.js'
import { asset, sprites, tr, chapterFields, chapters, loadCardPrefab } from './businesscard-assets.js'
import sample from './businesscard-profile.json'
import { openCardDraft } from './businesscard-draft.js'
import { cnRange, formatCnRange } from './game-time.js'

const tables = ['BusinessCardTopicTable', 'UserAvatarTable', 'UserAvatarTableFrame', 'CharacterTable',
    'CharProfessionTable', 'CharTypeTable', 'RarityColorTable', 'CharLevelUpTable', 'GlobalConst',
    'ActivityTable', 'ActivityContingencyContractTable', 'TextTable', 'DomainDataTable', 'AchievementTable', 'SeasonTowerTable', 'SeasonTowerRankTable',
    'BattlePassSeasonTable', 'TimeRangeTable']

function createProfile(c) {
    // UIText._textId on each prefab label. Editable overrides live only in this preview.
    const labelKeys = {
        birthday: 'ui_friend_card_birthday', joining: 'ui_friend_card_firstday',
        authority: 'ui_friend_card_adv_level', exploration: 'ui_friend_card_world_level',
        agents: 'ui_friend_card_operator', weapons: 'ui_friend_card_weapon', docs: 'ui_friend_card_document',
        regions: 'ui_friend_card_develop', level: 'ui_friend_card_develop_level',
        medals: 'ui_friend_card_achievement', operators: 'ui_friend_card_operator_area',
        tower: 'ui_seasontowersettlementpanel_title', changeTheme: 'ui_friend_card_change_theme'
    }
    const labels = Object.fromEntries(Object.entries(labelKeys)
        .map(([field, key]) => [field, c.text(c.tables.TextTable[key]) || tr(field)]))
    const defaults = structuredClone(sample)
    const chapter = chapters.find(row => row.id === defaults.chapterId) ?? chapters[0]
    return {
        ...defaults, ...chapterFields(chapter, c), labels: { ...labels, ...defaults.labels },
        regions: Object.entries(c.tables.DomainDataTable).map(([id, domain]) => ({
            id, name: c.name(domain.domainName, id), level: '', visible: true, ...defaults.regions[id]
        }))
    }
}

export default function createController(context) {
    initAkeCatalog()
    let draft
    const catalog = window.AKECatalog.mount({
        id: 'businesscard', root: context.root, deepId: context.routeId, navigate: context.navigate,
        tables, primary: ['BusinessCardTopicTable'], optional: ['BattlePassSeasonTable', 'TimeRangeTable'], showRaw: false,
        build(c) {
            draft ??= openCardDraft(createProfile(c), c)
            return Object.entries(c.tables.BusinessCardTopicTable)
                .sort(([, a], [, b]) => (a.sort ?? Infinity) - (b.sort ?? Infinity))
                .map(([id, topic]) => {
                    const item = c.tables.ItemTable[topic.itemId]
                    if (!item) c.issue('missing-reference', 'BusinessCardTopicTable', id, topic.itemId)
                    const passSeasons = Object.entries(c.tables.BattlePassSeasonTable || {})
                        .filter(([, season]) => season.bussinessCardId === id)
                        .map(([seasonId, season]) => {
                            const { open, close } = cnRange(c.tables.TimeRangeTable, `time_${seasonId}`)
                            return { id: seasonId, name: c.name(season.name, seasonId),
                                time: open || close ? formatCnRange(open, close) : '' }
                        })
                    return { id, name: c.name(item?.name, id), icon: asset(sprites + 'themeicon/themechangebg/' + id),
                        itemId: topic.itemId, passSeasons, panelPrefab: topic.panelPrefab, background: [], expanded: topic.expand,
                        accent: /^[0-9a-f]{6}$/i.test(topic.color) ? '#' + topic.color : '#fff',
                        sources: [{ table: 'BusinessCardTopicTable', key: id }] }
                })
        },
        render: () => '<div data-card-editor></div>',
        mountDetail(row, c, detail) {
            const target = detail.querySelector('[data-card-editor]')
            const pending = new AbortController()
            const paint = current => render(h(BusinesscardEditor, { row: current, context: c, profile: draft.profile }), target)
            const report = (type, value) => c.issue(type, 'Prefab', row.panelPrefab, value)
            paint(row)
            loadCardPrefab(row.panelPrefab, pending.signal, report).then(panel => {
                if (!pending.signal.aborted) paint({ ...row, ...panel })
            }).catch(error => {
                if (!pending.signal.aborted) report('prefab-load-error', error.message)
            })
            return () => {
                pending.abort()
                render(null, target)
            }
        }
    })
    const destroyCatalog = catalog.destroy
    catalog.destroy = () => {
        draft?.stop()
        destroyCatalog()
    }
    return catalog
}
