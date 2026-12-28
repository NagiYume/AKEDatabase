export default function initialize() {
if (window.AKESearchIndex) return;
// Module table dependencies, not proof that every field is displayed.
// Shared I18nTextTable_<language> hydration is infrastructure, not module ownership.
// Maintain alongside module adapters; see the repository development skill.
window.AKESearchIndex = {
  "gamble": {
    "tables": ["ItemTable", "RewardTable", "GambleBattleHandTypeTable", "GambleBattleCardTable", "GambleBattleCardPoolTable", "GambleBattleEnemyBuffTable", "ActivityCommonUIMilestoneTable", "GambleBattleHandTypePoolTable", "GambleBattleConst", "ActivityCommonCoinRewardTable", "EnemyTable", "EnemyTemplateDisplayInfoTable", "ActivityTable", "DungeonTable", "TimeRangeTable", "ActivityConditionalMultiStageTable", "ActivityConditionalMultiStageMilestoneTable"],
    "sources": ["apps/web/src/pages/GamblePage.vue", "apps/web/src/runtime/life-catalog.js", "apps/web/src/runtime/ake-catalog.js"]
  },
  "recipe_flow_viewer": {
    "tables": ["ItemTable", "FactoryMachineCraftTable", "FactoryMachineCraftGroupTable", "FactoryManualCraftTable", "FactoryHubCraftTable", "FactoryBuildingTable", "FactoryEnvDisplayTable", "EquipFormulaTable", "EquipFormulaChainTable", "SpaceshipGrowCabinFormulaTable", "SpaceshipGrowCabinSeedFormulaTable", "SpaceshipManufactureFormulaTable", "FactoryFuelItemTable", "FactoryPowerStationTable", "FactoryMinerTable", "FactoryGasMinerTable", "FactoryFluidPumpInTable", "FactoryFluidConsumeItemTable", "FactoryFluidConsumeTable", "FactoryVaporizerTable", "WikiDefaultCraftTable", "WikiEntryDataReverseTable", "WikiCraftJumpTable", "DungeonSeriesTable", "FactoryBuildingItemReverseTable"],
    "sources": ["apps/web/src/pages/RecipeFlowViewerPage.vue", "apps/web/src/runtime/recipe-data.js", "apps/web/src/runtime/misc-recipe-flow-viewer.js"]
  },
  "businesscard": {
    "tables": ["BusinessCardTopicTable", "ItemTable", "CharacterTable", "UserAvatarTable", "UserAvatarTableFrame", "CharProfessionTable", "CharTypeTable", "RarityColorTable", "CharLevelUpTable", "GlobalConst", "ActivityTable", "ActivityContingencyContractTable", "TextTable", "DomainDataTable", "AchievementTable", "SeasonTowerTable", "SeasonTowerRankTable", "TimeRangeTable", "BattlePassSeasonTable"],
    "sources": ["apps/web/src/pages/BusinesscardPage.vue", "apps/web/src/runtime/businesscard.js", "apps/web/src/BusinesscardEditor.vue", "apps/web/src/BusinesscardPreview.vue", "apps/web/src/runtime/ake-catalog.js"],
    "coverage": "Theme names displayed from ItemTable via BusinessCardTopicTable.itemId. Exact results open businesscard with the topic ID. Profile editor dependencies do not define theme search results."
  },
  "inn": {
    "tables": ["ItemTable", "RewardTable", "InnDishTable", "InnDrinkTable", "InnTopicTable", "InnCharSkillTable", "InnSkillTable", "InnLevelTable", "InnExpansionTable", "InnMilestoneTable", "InnMilestoneLevelTable", "InnRequirementTable", "InnAffixTable", "InnDishCategoryTable", "InnRandomRuleTable", "InnDescribeTable", "InnGoodsRandomTable", "InnManagementConst", "CharacterTable", "CropObtainWayTable", "InnRanchAnimalTable", "ShopGoodsTable", "InnRanchFeedTable", "InnRanchStableGroupTable", "SoilMgrTable", "SoilMgrFeatureTable", "InnRanchStateTable", "InnRanchStableId2GroupId", "RanchConst", "FactorySoilConst", "ActivityTable", "ActivityConditionalMultiStageTable", "TimeRangeTable"],
    "sources": ["apps/web/src/pages/InnPage.vue", "apps/web/src/runtime/inn.js", "apps/web/src/runtime/life-catalog.js", "apps/web/src/runtime/ake-catalog.js"],
    "coverage": "Grouped inn and farming categories with recipe cards, topic summaries and combined operator bonus rules. Chef routes remain compatible but individual character bonuses are not displayed or indexed."
  },
  "search": {
    "tables": [],
    "sources": [
      "apps/web/src/pages/SearchPage.vue"
    ],
    "coverage": "No primary TableCfg text entries; site content, assets, or remote search."
  },
  "tech_tree": {
    "baselineTables": true,
    "tables": [
      "DomainDataTable",
      "DungeonTable",
      "FacSTTBuildingDomainLimitTechTable",
      "FacSTTCategoryTable",
      "FacSTTConditionTable",
      "FacSTTGroupTable",
      "FacSTTLayerTable",
      "FacSTTNodeTable",
      "FacSTTPackConditionTable",
      "FactoryBuildingItemTable",
      "FactoryBuildingTable",
      "FactoryMachineCrafterTable",
      "FactoryMachineCraftModeTable",
      "ItemTable",
      "MachineId2MachineTechIdTable",
      "RewardTable"
    ],
    "sources": [
      "apps/web/src/runtime/ake-catalog.js",
      "apps/web/src/runtime/tech-tree.js",
      "apps/web/src/runtime/tech-tree-view.js",
      "apps/web/src/pages/TechTreePage.vue"
    ]
  },
  "factory": {
    "baselineTables": true,
    "tables": [
      "DomainDataTable",
      "FacSTTBuildingDomainLimitTechTable",
      "FacSTTNodeTable",
      "FactoryBatteryItemTable",
      "FactoryBattleTable",
      "FactoryBoxValveTable",
      "FactoryBuildingItemTable",
      "FactoryBuildingTable",
      "FactoryFluidConsumeTable",
      "FactoryFluidContainerTable",
      "FactoryFluidPumpInTable",
      "FactoryFluidPumpOutTable",
      "FactoryFluidSprayTable",
      "FactoryFluidValveTable",
      "FactoryFuelItemTable",
      "FactoryGasContainerTable",
      "FactoryGasMinerTable",
      "FactoryGridBeltTable",
      "FactoryGridConnecterTable",
      "FactoryGridRouterTable",
      "FactoryHubTable",
      "FactoryLiquidConnectorTable",
      "FactoryLiquidPipeTable",
      "FactoryLiquidRouterTable",
      "FactoryMachineCrafterTable",
      "FactoryMachineCraftGroupTable",
      "FactoryMachineCraftModeTable",
      "FactoryMachineCraftTable",
      "FactoryMinerTable",
      "FactoryPowerPoleTable",
      "FactoryPowerStationTable",
      "FactoryQuickBarTypeTable",
      "FactoryStoragerTable",
      "FactoryTransmuterTable",
      "FactoryUndergroundPipeTable",
      "ItemTable",
      "MachineId2MachineTechIdTable",
      "RewardTable"
    ],
    "sources": [
      "apps/web/src/pages/FactoryPage.vue",
      "apps/web/src/runtime/ake-catalog.js",
      "apps/web/src/runtime/factory.js"
    ]
  },
  "spaceship": {
    "baselineTables": true,
    "coverage": "Room details: room:0, room:1, room:2, room:5 and credit. Logistics filter includes all character skill slots and levels, unknown rooms and unassigned skills; raw configuration is excluded.",
    "tables": [
      "CharacterTable",
      "ItemTable",
      "RewardTable",
      "SpaceshipCharSkillTable",
      "SpaceshipClueDataIndex2IdTable",
      "SpaceshipCommandCenterLvTable",
      "SpaceshipControlCenterLvTable",
      "SpaceshipCreditTable",
      "SpaceshipDomainMoneyExchangeRateDataTable",
      "SpaceshipGrowCabinFormulaTable",
      "SpaceshipGrowCabinFormulaShowingTypeTable",
      "SpaceshipGrowCabinLvTable",
      "SpaceshipGrowCabinSeedFormulaTable",
      "SpaceshipGuestRoomClueLvTable",
      "SpaceshipGuestRoomLvTable",
      "SpaceshipManufactureFormulaTable",
      "SpaceshipManufacturingStationLvTable",
      "SpaceshipRoomLvHelperTable",
      "SpaceshipRoomAttrTypeTable",
      "SpaceshipRoomLvTable",
      "SpaceshipRoomTypeTable",
      "SpaceshipSkillTable"
    ],
    "sources": [
      "apps/web/src/runtime/ake-catalog.js",
      "apps/web/src/runtime/recipe-data.js",
      "apps/web/src/runtime/recipe-row.js",
      "apps/web/src/runtime/spaceship.js",
      "apps/web/src/runtime/spaceship-skills.js",
      "apps/web/src/pages/SpaceshipPage.vue"
    ]
  },
  "adventure": {
    "tables": [
      "AdventureBookStageRewardTable",
      "AdventureLevelTable",
      "AdventureTaskGroupTable",
      "AdventureTaskTable",
      "AdventureWorldLevelTable",
      "AdventureWorldLevelUnlockTaskGroupTable",
      "DailyActivationRewardTable",
      "DomainDataTable",
      "ItemTable",
      "RewardTable",
      "SystemJumpTable",
      "TextTable"
    ],
    "sources": [
      "apps/web/src/pages/AdventurePage.vue",
      "apps/web/src/runtime/adventure.js",
      "apps/web/src/runtime/ake-catalog.js"
    ]
  },
  "tutorial": {
    "tables": [
      "EnemyTemplateDisplayInfoTable",
      "ItemTable",
      "PrtsAllItem",
      "RewardTable",
      "WikiCategoryTable",
      "WikiEntryDataTable",
      "WikiEntryTable",
      "WikiGroupTable",
      "WikiTutorialPageByEntryTable",
      "WikiTutorialPageTable"
    ],
    "sources": [
      "apps/web/src/runtime/ake-catalog.js",
      "apps/web/src/runtime/tutorial.js",
      "apps/web/src/pages/TutorialPage.vue"
    ]
  },
  "settings": {
    "tables": [],
    "sources": [
      "apps/web/src/pages/SettingsPage.vue",
      "apps/web/src/pages/SettingsPage.vue"
    ],
    "coverage": "No primary TableCfg text entries; site content, assets, or remote search."
  },
  "hidden-example": {
    "tables": [],
    "sources": [
      "apps/web/src/pages/HiddenExamplePage.vue"
    ],
    "coverage": "No primary TableCfg text entries; site content, assets, or remote search."
  },
  "model-viewer": {
    "tables": [],
    "sources": [
      "apps/web/src/runtime/ake-model-viewer.js",
      "apps/web/public/plugin/js/ake-renderer.js",
      "apps/web/src/pages/ModelViewerPage.vue"
    ],
    "coverage": "No primary TableCfg text entries; site content, assets, or remote search."
  },
  "v3_buff": {
    "tables": [
      "AttributeShowConfigTable",
      "CharacterTable",
      "CharGrowthTable",
      "CharacterPotentialTable",
      "PotentialTalentEffectTable",
      "SkillPatchTable",
      "EnemyTable",
      "EnemyTemplateDisplayInfoTable"
    ],
    "sources": [
      "apps/web/src/runtime/module-overview.js",
      "apps/web/src/runtime/buff-data.js",
      "apps/web/src/runtime/combact-buffs.js",
      "apps/web/src/runtime/combact-scaling.js",
      "apps/web/src/runtime/combat-panel.js",
      "apps/web/src/runtime/combat-groups.js",
      "apps/web/src/CombactScale.vue",
      "apps/web/src/runtime/buff-title.js",
      "apps/web/src/runtime/combat-targets.js",
      "apps/web/src/runtime/combat-values.js",
      "apps/web/src/runtime/combat-formulas.js",
      "apps/web/src/runtime/combat-links.js",
      "apps/web/src/runtime/combat-prose.js",
      "apps/web/src/runtime/combat-effects.js",
      "apps/web/src/runtime/combat-sources.js",
      "apps/web/src/runtime/combat-entries.js",
      "apps/web/src/runtime/skill-data.js",
      "apps/web/src/runtime/buff.js",
      "apps/web/src/pages/BuffPage.vue"
    ],
    "coverage": "BuffData assets determine membership. SkillPatchTable supplies levels only for verified creation sites. A skill text hit alone cannot identify a Buff."
  },
  "combact": {
    "tables": [
      "CharBattleTagTable",
      "CharId2DungeonIdTable",
      "DungeonTable",
      "DungeonCharTutorialTable",
      "DungeonCharTutorialStepTable",
      "HyperlinkTextTable",
      "CharacterTable",
      "CharGrowthTable",
      "SkillPatchTable",
      "CharacterPotentialTable",
      "PotentialTalentEffectTable",
      "AttributeShowConfigTable",
      "ItemTable",
      "RewardTable"
    ],
    "sources": [
      "apps/web/src/pages/CombactPage.vue",
      "apps/web/src/CombactDirectory.vue",
      "apps/web/src/CombactViewer.vue",
      "apps/web/src/CombactBrief.vue",
      "apps/web/src/CombactSummary.vue",
      "apps/web/src/runtime/combat-summary.js",
      "apps/web/src/CombactBenefits.vue",
      "apps/web/src/CombactRoutes.vue",
      "apps/web/src/CombactScale.vue",
      "apps/web/src/runtime/combat-panel.js",
      "apps/web/src/runtime/combat-formulas.js",
      "apps/web/src/runtime/combat-links.js",
      "apps/web/src/runtime/combat-prose.js",
      "apps/web/src/runtime/combat-training.js",
      "apps/web/src/runtime/combact-brief.js",
      "apps/web/src/CombactGuide.vue",
      "apps/web/src/runtime/combact-guide.js",
      "apps/web/src/runtime/combact-range.js",
      "apps/web/src/runtime/combact-scaling.js",
      "apps/web/src/runtime/combat-range.js",
      "apps/web/src/CombactStatus.vue",
      "apps/web/src/runtime/ake-catalog.js",
      "apps/web/src/runtime/combact.js",
      "apps/web/src/runtime/combat-entries.js",
      "apps/web/src/runtime/combact-model.js",
      "apps/web/src/runtime/combat-overview.js",
      "apps/web/src/runtime/combact-data.js",
      "apps/web/src/runtime/combact-buffs.js",
      "apps/web/src/runtime/skill-data.js",
      "apps/web/src/runtime/buff-data.js",
      "apps/web/src/runtime/buff-title.js",
      "apps/web/src/runtime/combat-groups.js",
      "apps/web/src/runtime/combat-sources.js",
      "apps/web/src/runtime/combat-effects.js",
      "apps/web/src/runtime/combat-targets.js",
      "apps/web/src/runtime/combat-values.js"
    ],
    "coverage": "Character IDs own skill groups, level values, talents and potentials. Battle tags and tutorial steps follow explicit character, dungeon and stage references. Shared SkillData and BuffData assets are not indexed by the text service."
  },
  "v3_skill": {
    "tables": [
      "AttributeShowConfigTable",
      "CharacterTable",
      "CharGrowthTable",
      "CharacterPotentialTable",
      "HyperlinkTextTable",
      "EnemyTable",
      "EnemyTemplateDisplayInfoTable",
      "PotentialTalentEffectTable",
      "SkillPatchTable"
    ],
    "sources": [
      "apps/web/src/runtime/module-overview.js",
      "apps/web/src/runtime/skill-data.js",
      "apps/web/src/runtime/buff-data.js",
      "apps/web/src/runtime/ake-action-graph.js",
      "apps/web/src/runtime/combact-data.js",
      "apps/web/src/runtime/combact-buffs.js",
      "apps/web/src/runtime/combact-guide.js",
      "apps/web/src/runtime/combact-model.js",
      "apps/web/src/runtime/combact-scaling.js",
      "apps/web/src/runtime/combat-formulas.js",
      "apps/web/src/runtime/combat-links.js",
      "apps/web/src/runtime/combat-panel.js",
      "apps/web/src/runtime/combat-prose.js",
      "apps/web/src/CombactBenefits.vue",
      "apps/web/src/CombactRoutes.vue",
      "apps/web/src/CombactScale.vue",
      "apps/web/src/runtime/combat-groups.js",
      "apps/web/src/runtime/combat-targets.js",
      "apps/web/src/runtime/combat-values.js",
      "apps/web/src/runtime/combat-range.js",
      "apps/web/src/runtime/ake-action-graph-layout.js",
      "apps/web/src/runtime/combat-sources.js",
      "apps/web/src/runtime/combat-entries.js",
      "apps/web/src/runtime/combat-effects.js",
      "apps/web/src/runtime/combat-overview.js",
      "apps/web/src/runtime/buff-title.js",
      "apps/web/src/runtime/ake-action-graph-view.js",
      "plugin/js/vendor/dagre-3.1.1/dagre.min.js",
      "apps/web/src/runtime/skill.js",
      "apps/web/src/pages/SkillPage.vue"
    ],
    "coverage": "SkillData assets determine skill membership; listed tables supply descriptions and ownership."
  },
  "akegf": {
    "tables": [],
    "sources": ["apps/web/src/pages/AkegfPage.vue", "apps/web/src/runtime/akegf.js"],
    "coverage": "Markdown page IDs home, standard, validator and partners address static documents; no TableCfg record routes."
  },
  "akeblueprint": {
    "tables": [],
    "sources": ["plugin/manifest.json"],
    "coverage": "External navigation link with no local entries or TableCfg record routes."
  },
  "about": {
    "tables": [],
    "sources": [
      "apps/web/src/pages/AboutPage.vue",
      "apps/web/src/pages/AboutPage.vue"
    ],
    "coverage": "No primary TableCfg text entries; site content, assets, or remote search."
  },
  "asset": {
    "tables": [],
    "sources": [
      "apps/web/src/pages/AssetPage.vue",
      "apps/web/src/runtime/asset.js"
    ],
    "coverage": "No primary TableCfg text entries; site content, assets, or remote search."
  },
  "research": {
    "tables": [],
    "sources": [
      "apps/web/src/runtime/module-overview.js",
      "apps/web/src/pages/ResearchPage.vue"
    ],
    "coverage": "No primary TableCfg text entries; site content, assets, or remote search."
  },
  "model-viewer": {
    "tables": [],
    "sources": ["apps/web/src/pages/ModelViewerPage.vue", "apps/web/src/runtime/ake-model-viewer.js"],
    "coverage": "No primary TableCfg text entries."
  },
  "update_copy": {
    "tables": ["CharacterTable", "WeaponBasicTable", "EnemyTemplateDisplayInfoTable", "EquipTable", "ActivityTable", "ShopGroupTable", "ShopTable", "CashShopGroupTable", "CashShopTable", "ShopGoodsTable", "CashShopGoodsTable", "RewardTable", "ItemTable", "GachaWeaponPoolTable", "GiftpackCashShopGoodsDataTable", "CashShopHideInGameTable", "AchievementTable", "AchievementTypeTable", "DungeonSeriesTable", "SeasonTowerTable", "ActivityContingencyContractTable", "PrtsAllItem", "PrtsReading", "RichContentTable", "RadioTable", "ReadingPopUpTable", "DialogTextTable", "SNSChatTable", "SNSDialogTable", "SNSDialogTopicTable"],
    "sources": ["apps/web/src/pages/UpdateCopyPage.vue", "apps/web/src/runtime/misc-update-copy.js"],
    "versionComparison": {"entryId": "update_copy", "coverage": "Names are generated from two user-selected snapshots; current-version text hits cannot prove an added entry or an exact jump.", "tables": ["CharacterTable", "WeaponBasicTable", "EnemyTemplateDisplayInfoTable", "EquipTable", "ActivityTable", "ShopGroupTable", "ShopTable", "CashShopGroupTable", "CashShopTable", "ShopGoodsTable", "CashShopGoodsTable", "RewardTable", "ItemTable", "GachaWeaponPoolTable", "GiftpackCashShopGoodsDataTable", "CashShopHideInGameTable", "AchievementTable", "AchievementTypeTable", "DungeonSeriesTable", "SeasonTowerTable", "ActivityContingencyContractTable", "PrtsAllItem", "PrtsReading", "RichContentTable", "RadioTable", "ReadingPopUpTable", "DialogTextTable", "SNSChatTable", "SNSDialogTable", "SNSDialogTopicTable"]}
  },
  "weekly_tasks": {
    "baselineTables": true,
    "tables": ["ActivityWeeklyTaskTable", "ActivityWeeklyTaskMileStoneTable", "ActivityTable", "TimeRangeTable", "RewardTable", "ItemTable"],
    "sources": ["apps/web/src/pages/WeeklyTasksPage.vue", "apps/web/src/runtime/misc-weekly-tasks.js"],
    "coverage": "Candidate module only. Exact entry association is not indexed."
  },
  "protocol_pass_tasks": {
    "baselineTables": true,
    "tables": ["BattlePassSeasonTable", "BattlePassTaskLabelTable", "BattlePassTaskSubLabelMapTable", "BattlePassTaskGroupTable", "BattlePassTaskTable", "BattlePassConditionTable", "BattlePassLevelTable", "BattlePassOverrideLevelTable", "BattlePassTrackTable", "TimeRangeTable", "RewardTable", "ItemTable"],
    "sources": ["apps/web/src/pages/ProtocolPassTasksPage.vue", "apps/web/src/runtime/misc-protocol-pass-tasks.js"],
    "coverage": "Candidate module only. Exact entry association is not indexed."
  },
  "simulation_training_tasks": {
    "tables": ["ActivityTable", "ActivityConditionalMultiStageTaskConfigTable", "ActivityConditionalMultiStageTaskCompleteConditionTable", "RewardTable", "ItemTable", "TimeRangeTable", "SimulationTrainingConst"],
    "sources": ["apps/web/src/pages/SimulationTrainingTasksPage.vue", "apps/web/src/runtime/misc-simulation-training-tasks.js"],
    "coverage": "Candidate module only. Exact entry association is not indexed."
  },
  "typhoea_archery": {
    "tables": ["TyphoeaArcheryConst", "TyphoeaArcheryLevelTable", "TyphoeaArcheryDailyTrainTable", "TyphoeaArcheryDailyLevelId2RankId", "TyphoeaArcherySimulateTrainGroupTable", "TyphoeaArcherySimulateTrainTable", "TyphoeaArcheryChipTable", "TyphoeaShootingRangeAffixTable", "TyphoeaShootingRangeAffixCombinationTable", "DomainDataTable", "RewardTable", "ItemTable", "ActivityTable", "TimeRangeTable"],
    "sources": ["apps/web/src/pages/TyphoeaArcheryPage.vue", "apps/web/src/runtime/misc-typhoea-archery.js"],
    "coverage": "Candidate module only. Exact entry association is not indexed."
  },
  "contingency_contract_tasks": {
    "tables": ["ActivityTable", "ActivityContingencyContractTable", "ActivityContingencyContractTaskGroupTable", "ActivityConditionalMultiStageTaskConfigTable", "ActivityConditionalMultiStageTaskCompleteConditionTable", "RewardTable", "ItemTable", "TimeRangeTable", "ContingencyContractTable", "ActivityConditionalMultiStageTable"],
    "sources": ["apps/web/src/pages/ContingencyContractTasksPage.vue", "apps/web/src/runtime/misc-contingency-contract-tasks.js"],
    "coverage": "Candidate module only. Exact entry association is not indexed."
  },
  "racing_dungeon_tasks": {
    "tables": ["ActivityTable", "ActivityRacingDungeonTable", "ActivityConditionalMultiStageTable", "ActivityConditionalMultiStageTaskConfigTable", "ActivityConditionalMultiStageTaskCompleteConditionTable", "ActivityRacingDungeonMilestoneTable", "RewardTable", "ItemTable", "TimeRangeTable"],
    "sources": ["apps/web/src/pages/RacingDungeonTasksPage.vue", "apps/web/src/runtime/misc-racing-dungeon-tasks.js"],
    "coverage": "Candidate module only. Exact entry association is not indexed."
  },
  "takestwo_completion_tasks": {
    "tables": ["ActivityTable", "ActivityConditionalMultiStageTable", "ActivityConditionalMultiStageCompleteConditionTable", "ActivityConditionalMultiStageTaskConfigTable", "ActivityConditionalMultiStageTaskCompleteConditionTable", "DungeonTable", "RewardTable", "ItemTable", "TimeRangeTable", "ActivityDungeonTable", "DungeonNormal2RaidTable"],
    "sources": ["apps/web/src/pages/TakestwoCompletionTasksPage.vue", "apps/web/src/runtime/misc-takestwo-completion-tasks.js"],
    "coverage": "Candidate module only. Exact entry association is not indexed."
  },
  "character_icon_generator": {
    "tables": ["CharacterTable", "CharGrowthTable", "SkillPatchTable"],
    "sources": ["apps/web/src/pages/CharacterIconGeneratorPage.vue", "apps/web/src/runtime/misc-character-icon-generator.js"],
    "coverage": "Candidate module only. Exact entry association is not indexed."
  },
  "character_skill_popup_generator": {
    "tables": ["CharacterTable", "CharGrowthTable", "SkillPatchTable", "HyperlinkTextTable", "RichTextStyleTable", "PotentialTalentEffectTable"],
    "sources": ["apps/web/src/pages/CharacterSkillPopupGeneratorPage.vue", "apps/web/src/runtime/ake-watermark.js", "apps/web/src/runtime/misc-character-skill-popup-generator.js"],
    "coverage": "Candidate module only. Exact entry association is not indexed."
  },
  "guide_image_generator": {
    "tables": ["CharacterTable", "CharGrowthTable", "SkillPatchTable", "ItemTable", "WeaponBasicTable", "EquipTable", "AttributeFilterTable", "AttributeShowConfigTable"],
    "sources": ["apps/web/src/pages/GuideImageGeneratorPage.vue", "apps/web/src/runtime/misc-guide-reference-draw.js", "apps/web/src/runtime/misc-guide-image-generator.js"],
    "coverage": "Candidate module only. Exact entry association is not indexed."
  },
  "watermark_decoder": {
    "tables": [],
    "sources": ["apps/web/src/pages/WatermarkDecoderPage.vue", "apps/web/src/runtime/ake-watermark.js"],
    "coverage": "No primary TableCfg text entries."
  },
  "baker": {
    "baselineTables": true,
    "tables": [
      "ItemTable",
      "SNSChatTable",
      "SNSDialogOptionTable",
      "SNSDialogTable",
      "SNSDialogTopicTable"
    ],
    "sources": [
      "apps/web/src/pages/BakerPage.vue",
      "apps/web/src/runtime/baker.js",
      "apps/web/src/runtime/module-overview.js"
    ]
  },
  "v3_archive": {
    "baselineTables": ["PrtsFirstLv", "PrtsAllItem", "PrtsReading", "DialogTextTable", "PrtsInvestigate", "PrtsNote", "RichContentTable"],
    "tables": [
      "DialogTextTable",
      "DomainDataTable",
      "LevelDescTable",
      "PrtsAllItem",
      "PrtsCategory",
      "PrtsFirstLv",
      "PrtsInvestigate",
      "PrtsNote",
      "PrtsPage",
      "PrtsReading",
      "RadioTable",
      "ReadingPopUpIconTable",
      "ReadingPopUpTable",
      "RichContentTable"
    ],
    "sources": [
      "apps/web/src/runtime/ake-voice-player.js",
      "apps/web/src/runtime/module-overview.js",
      "apps/web/src/runtime/archive.js",
      "apps/web/src/runtime/ake-asset-index.js",
      "apps/web/src/pages/ArchivePage.vue"
    ],
    "coverage": "Prts tables and indexed LevelData/LevelScriptData narrative references; GameplayConfig NPC dialogue and ambient dialogue are outside archive coverage."
  },
  "v3_cc": {
    "baselineTables": ["CcTagTable", "ActivityContingencyContractTable", "ActivityTable", "DungeonTable", "ContingencyContractTable", "TimeRangeTable", "ActivityConditionalMultiStageTable", "ActivityConditionalMultiStageTaskConfigTable"],
    "coverage": "Activity gameId -> contractGroupMap.contractMap.tagId; task configs are scoped by activityId and grouped by taskGroupId. Missing tagTerms are reported; BuffData defaults are not substituted for missing effect parameters.",
    "tables": [
      "ActivityConditionalMultiStageTable",
      "ActivityConditionalMultiStageTaskConfigTable",
      "ActivityContingencyContractTable",
      "ActivityContingencyContractTaskGroupTable",
      "ActivityTable",
      "CcTagTable",
      "CcTagTipTable",
      "ContingencyContractKeyLockTable",
      "ContingencyContractLevelTable",
      "ContingencyContractTable",
      "DungeonSeriesTable",
      "DungeonTable",
      "EnemyAttributeTemplateTable",
      "EnemyTable",
      "EnemyTemplateDisplayInfoTable",
      "ItemTable",
      "RewardTable",
      "ShopGoodsTable",
      "ShopGroupTable",
      "ShopTable",
      "TimeRangeTable"
    ],
    "sources": [
      "apps/web/src/runtime/ake-combat-data.js",
      "apps/web/src/runtime/ake-enemy-renderer.js",
      "apps/web/src/runtime/ake-stats.js",
      "apps/web/src/runtime/module-overview.js",
      "apps/web/src/runtime/cc.js",
      "apps/web/src/runtime/cc-spawner-conditions.js",
      "apps/web/src/runtime/dungeon-combat-data.js",
      "apps/web/src/runtime/table-data.js#dungeon",
      "apps/web/src/runtime/table-data.js#cc",
      "apps/web/src/pages/CcPage.vue"
    ]
  },
  "season_tower": {
    "baselineTables": ["SeasonTowerTable","TimeRangeTable","GameMechanicGroupTable","SeasonTowerGameGroupTable","DungeonTable","SeasonTowerDungeonTable","GameMechanicTable","RewardTable","ItemTable","SeasonTowerRankTable","SeasonTowerConst"],
    "tables": [
      "ActivityTable",
      "DungeonSeriesTable",
      "DungeonTable",
      "EnemyAttributeTemplateTable",
      "EnemyTable",
      "EnemyTemplateDisplayInfoTable",
      "GameMechanicGroupTable",
      "GameMechanicTable",
      "IntroTable",
      "ItemTable",
      "RewardTable",
      "SeasonTowerConst",
      "SeasonTowerDungeonTable",
      "SeasonTowerGameGroupTable",
      "SeasonTowerRankTable",
      "SeasonTowerTable",
      "TimeRangeTable"
    ],
    "sources": [
      "apps/web/src/runtime/ake-combat-data.js",
      "apps/web/src/runtime/ake-enemy-renderer.js",
      "apps/web/src/runtime/ake-stats.js",
      "apps/web/src/runtime/season-tower.js",
      "apps/web/src/runtime/dungeon-combat-data.js",
      "apps/web/src/runtime/dungeon-extra-spawners.js",
      "apps/web/src/pages/SeasonTowerPage.vue"
    ]
  },
  "cardgame": {
    "tables": ["GameplayGuideTable", "TextTable", "CardGameConst", "CardMaterialTable", "CardGameBlackjackConst", "CardGameBlackjackRoundSettleTable", "CardGameBlackjackEffectTable", "CardGameCardChangTable", "CardGameCardEnhanceTable", "CardGameRelicInfoTable", "CardGameShopGoodsTable", "CardGameDoudizhuCardTypeTable", "LandLoardConst", "MultiplayerGameConst", "MultiplayerEmojiInfoTable", "MultiplayerEmojiTabTable", "MultiplayerNpcPoolInfoTable", "MultiplayerGameCenterTable", "CharacterTable", "UserAvatarTable", "AchievementTable", "ItemTable", "RewardTable", "TimeRangeTable", "ActivityTable", "ActivityPushPopupTable", "ActivityConditionalMultiStageTable"],
    "sources": ["apps/web/src/pages/CardgamePage.vue", "apps/web/src/runtime/cardgame.js", "apps/web/src/runtime/ake-catalog.js"]
  },
  "monument": {
    "baselineTables": ["ActivityTable", "ActivityConditionalMultiStageTable", "ActivityConditionalMultiStageCompleteConditionTable", "HighDifficultyGameIdToSeriesIdTable", "TimeRangeTable", "DungeonTable", "HighDifficultySeriesTable", "DungeonSeriesTable", "HighDifficultyBossGroupTable", "HighDifficultyBossGameTable"],
    "tables": [
      "ActivityConditionalMultiStageCompleteConditionTable",
      "ActivityConditionalMultiStageTable",
      "ActivityTable",
      "DungeonSeriesTable",
      "DungeonTable",
      "EnemyAttributeTemplateTable",
      "EnemyTable",
      "EnemyTemplateDisplayInfoTable",
      "HighDifficultyBossGameTable",
      "HighDifficultyBossGroupTable",
      "HighDifficultySeriesTable",
      "HighDifficultyGameIdToSeriesIdTable",
      "ItemTable",
      "RewardTable",
      "TimeRangeTable"
    ],
    "sources": [
      "apps/web/src/runtime/ake-combat-data.js",
      "apps/web/src/runtime/ake-enemy-renderer.js",
      "apps/web/src/runtime/ake-stats.js",
      "apps/web/src/runtime/module-overview.js",
      "apps/web/src/runtime/dungeon.js",
      "apps/web/src/runtime/dungeon-combat-data.js",
      "apps/web/src/runtime/dungeon-stage.js",
      "apps/web/src/runtime/table-data.js#monument",
      "apps/web/src/pages/MonumentPage.vue"
    ]
  },
  "v3_achievement": {
    "baselineTables": ["AchievementTypeTable", "AchievementTable", "TimeRangeTable", "ActivityAchievementDataTable", "ActivityTable", "HighDifficultySeriesTable", "HighDifficultyBossGroupTable"],
    "tables": [
      "AchievementTable",
      "AchievementTypeTable",
      "HighDifficultySeriesTable",
      "HighDifficultyBossGroupTable",
      "ActivityAchievementDataTable",
      "ActivityTable",
      "TimeRangeTable"
    ],
    "sources": [
      "apps/web/src/runtime/achievement.js",
      "apps/web/src/runtime/module-overview.js",
      "apps/web/src/runtime/table-data.js#achievement",
      "apps/web/src/pages/AchievementPage.vue"
    ]
  },
  "v3_dungeon": {
    "baselineTables": ["DungeonSeriesTable", "DungeonTable", "ActivityTable", "ActivityConditionalMultiStageTable", "TimeRangeTable", "ActivityDungeonTable", "ActivityDungeonState", "ActivityGameEntranceGameTable", "HighDifficultyBossGroupTable", "HighDifficultyBossGameTable", "ActivityConditionalMultiStageCompleteConditionTable", "HighDifficultyGameIdToSeriesIdTable", "HighDifficultySeriesTable"],
    "tables": [
      "DungeonSeriesTable",
      "DungeonTable",
      "EnemyAttributeTemplateTable",
      "EnemyTable",
      "EnemyTemplateDisplayInfoTable",
      "GameMechanicTable",
      "ItemTable",
      "RewardTable",
      "ActivityConditionalMultiStageCompleteConditionTable",
      "ActivityConditionalMultiStageTable",
      "ActivityDungeonState",
      "ActivityDungeonTable",
      "ActivityGameEntranceGameTable",
      "ActivityTable",
      "HighDifficultyBossGameTable",
      "HighDifficultyBossGroupTable",
      "HighDifficultyGameIdToSeriesIdTable",
      "HighDifficultySeriesTable",
      "TimeRangeTable"
    ],
    "sources": [
      "apps/web/src/runtime/ake-combat-data.js",
      "apps/web/src/runtime/ake-enemy-renderer.js",
      "apps/web/src/runtime/ake-stats.js",
      "apps/web/src/runtime/module-overview.js",
      "apps/web/src/runtime/dungeon.js",
      "apps/web/src/runtime/dungeon-combat-data.js",
      "apps/web/src/runtime/dungeon-extra-spawners.js",
      "apps/web/src/runtime/dungeon-stage.js",
      "apps/web/src/runtime/dungeon-spawn-map.js",
      "apps/web/src/runtime/table-data.js#dungeon",
      "apps/web/src/pages/DungeonPage.vue"
    ]
  },
  "energy_point": {
    "baselineTables": ["WorldEnergyPointGroupTable","WorldEnergyPointTable","GemTable","LevelDescTable","GameMechanicTable","ItemTable","RewardTable","RewardDropTable"],
    "tables": [
      "WorldEnergyPointGroupTable", "WorldEnergyPointTable", "GemTable", "LevelDescTable",
      "GameMechanicTable", "RewardTable", "RewardDropTable", "ItemTable",
      "EnemyTable", "EnemyTemplateDisplayInfoTable", "EnemyAttributeTemplateTable",
      "WikiEnemyDropTable", "FactoryManualCraftFormulaUnlockTable", "DistributionInfoTable", "SystemJumpTable"
    ],
    "sources": [
      "apps/web/src/pages/EnergyPointPage.vue",
      "apps/web/src/runtime/energy-point.js",
      "apps/web/src/runtime/energy-point-data.js",
      "apps/web/src/runtime/enemy-drop-data.js",
      "apps/web/src/runtime/dungeon-stage.js",
      "apps/web/src/runtime/dungeon-spawn-map.js"
    ]
  },
  "v3_item": {
    "baselineTables": ["UseItemTable", "EquipItemTable", "ItemTable", "ItemTypeTable", "ItemShowingTypeTable", "GiftItemTable", "TimeRangeTable"],
    "tables": [
      "BusinessCardTopicTable",
      "EnemyTable",
      "EnemyTemplateDisplayInfoTable",
      "WikiEnemyDropTable",
      "EquipFormulaChainTable",
      "EquipFormulaTable",
      "EquipItemTable",
      "EquipTable",
      "EquipSuitTable",
      "FactoryBatteryItemTable",
      "FactoryBuildingTable",
      "FactoryItemTable",
      "FactoryBuildingItemTable",
      "FactoryBuildingItemReverseTable",
      "FactoryEnvDisplayTable",
      "FactoryHubCraftTable",
      "FactoryMachineCraftGroupTable",
      "FactoryMachineCraftTable",
      "FactoryManualCraftTable",
      "ItemIconCompositeTable",
      "ItemShowingTypeTable",
      "ItemTable",
      "ItemTypeTable",
      "SpaceshipGrowCabinFormulaTable",
      "SpaceshipGrowCabinSeedFormulaTable",
      "SpaceshipManufactureFormulaTable",
      "SystemJumpTable",
      "FactoryFuelItemTable",
      "FactoryPowerStationTable",
      "FactoryMinerTable",
      "FactoryGasMinerTable",
      "FactoryFluidPumpInTable",
      "FactoryFluidConsumeItemTable",
      "FactoryFluidConsumeTable",
      "FactoryVaporizerTable",
      "WikiDefaultCraftTable",
      "WikiEntryDataReverseTable",
      "WikiCraftJumpTable",
      "DungeonSeriesTable",
      "UseItemTable",
      "WeaponBasicTable",
      "GiftItemTable",
      "TimeRangeTable"
    ],
    "sources": [
      "apps/web/src/runtime/module-overview.js",
      "apps/web/src/runtime/item.js",
      "apps/web/src/runtime/enemy-drop-data.js",
      "apps/web/src/runtime/recipe-row.js",
      "apps/web/src/runtime/recipe-data.js",
      "apps/web/src/runtime/misc-recipe-flow-viewer.js",
      "apps/web/src/pages/RecipeFlowViewerPage.vue",
      "apps/web/src/runtime/table-data.js#item",
      "apps/web/src/pages/ItemPage.vue"
    ]
  },
  "v3_shop": {
    "baselineTables": true,
    "tables": [
      "ActivityShopAdditionalTable",
      "ActivityTable",
      "CashShopGoodsTable",
      "CashShopGroupTable",
      "CashShopHideInGameTable",
      "CashShopHintTextTable",
      "CashShopRechargeTable",
      "CashShopRecommendTable",
      "CashShopTable",
      "DomainDataTable",
      "GachaWeaponPoolContentTable",
      "GachaWeaponPoolTable",
      "GiftpackCashShopGoodsDataTable",
      "ItemTable",
      "RewardTable",
      "ShopChannelDevelopmentTable",
      "ShopGoodsTable",
      "ShopGoodsTagCommonTable",
      "ShopGoodsTagTable",
      "ShopGroupDomainTable",
      "ShopGroupTable",
      "ShopMonthlyPassRewardTable",
      "ShopTable",
      "TimeRangeTable",
      "WeaponBasicTable"
    ],
    "sources": [
      "apps/web/src/runtime/module-overview.js",
      "apps/web/src/runtime/shop.js",
      "apps/web/src/runtime/gacha-periods.js",
      "apps/web/src/runtime/shop-rotation.js",
      "apps/web/src/runtime/shop-sale-periods.js",
      "apps/web/src/pages/ShopPage.vue"
    ]
  },
  "region": {
    "baselineTables": ["DomainDataTable","SettlementBasicDataTable","DomainDepotTable","DomainDepotLevelTable","KiteStationLevelTable","RecycleBinTable","ShopChannelDevelopmentTable","RewardTable","ItemTable","TimeRangeTable","LevelDescTable","SettlementTagTable","ShopGoodsTable","FactorySewageTreatPlantStoreTable","SimulationTrainingLevelTable","TyphoeaArcheryConst","TyphoeaArcheryLevelTable"],
    "tables": [
      "DomainDataTable",
      "DomainDepotLevelTable",
      "DomainDepotTable",
      "FacPanelStoreActionDescTable",
      "FacPanelStoreConditionDescTable",
      "FacSTTNodeTable",
      "FactoryFreeBusTable",
      "FactoryGasMinerTable",
      "FactoryLevelRegionTable",
      "FactoryMainRegionTable",
      "FactoryMinerTable",
      "FactoryPanelStoreTable",
      "FactorySewageTreatPlantStoreTable",
      "ItemTable",
      "KiteStationLevelTable",
      "LevelDescTable",
      "RecycleBinTable",
      "RewardTable",
      "SettlementBasicDataTable",
      "SettlementTagTable",
      "ShopChannelDevelopmentTable",
      "ShopGoodsTable",
      "SimulationTrainingLevelTable",
      "TyphoeaArcheryConst",
      "TyphoeaArcheryLevelTable",
      "ActivityTable",
      "TimeRangeTable"
    ],
    "sources": [
      "apps/web/src/runtime/ake-asset-index.js",
      "apps/web/src/runtime/region.js",
      "apps/web/src/pages/RegionPage.vue"
    ]
  },
  "v3_mission": {
    "tables": [
      "AudioDialog",
      "CharacterTable",
      "Dialog2DTextTable",
      "DialogOptionTable",
      "DialogSummaryTable",
      "DialogTextTable",
      "EnemyTemplateDisplayInfoTable",
      "ItemTable",
      "LevelDescTable",
      "MissionExtraInfoTable",
      "MissionChapterSelectTable",
      "MissionTypeInfoTable",
      "NpcTable",
      "PrtsRecord",
      "RadioTable",
      "ReadingPopUpTable",
      "RemoteCommonTable",
      "RewardTable",
      "RichContentTable",
      "SNSChatTable",
      "SNSDialogOptionTable",
      "SNSDialogTable",
      "TextTable",
      "ActivityConditionalMultiStageTable",
      "ActivitySnapshotChallengeTable",
      "ActivityTable",
      "TimeRangeTable"
    ],
    "sources": [
      "apps/web/src/runtime/ake-voice-player.js",
      "apps/web/src/runtime/mission-voice.js",
      "apps/web/src/runtime/mission.js",
      "apps/web/src/runtime/mission-flow.js",
      "apps/web/src/runtime/mission-actions.js",
      "apps/web/src/runtime/mission-details.js",
      "apps/web/src/runtime/mission-story.js",
      "apps/web/src/runtime/mission-tracking.js",
      "apps/web/src/runtime/mission-video.json",
      "apps/web/src/runtime/mission-transcript.json",
      "apps/web/src/runtime/mission-recording.js",
      "apps/web/src/runtime/mission-messages.js",
      "apps/web/src/runtime/mission-search.js",
      "apps/web/src/runtime/mission-instances.js",
      "apps/web/src/pages/MissionPage.vue"
    ],
    "coverage": "MissionRuntimeAsset defines membership and dependencies. MissionChapterSelectTable normalizes chapter keys. MissionAreaTable, NPC proxies and scripts supply trigger context. Recording keys link observed dialogue, options, SNS, reading panels, documents, radio, remote calls and title cards to missions. AudioDialog paths resolve playback only. A video-only subtitle has no table search key."
  },
  "v3_activity": {
    "baselineTables": ["ActivityTable", "ActivityTagTable", "TimeRangeTable", "InstructionBook", "RewardTable"],
    "tables": [
      "ActivityArknightsBirthMultiStageTable",
      "ActivityBenefitsTable",
      "ActivityCharTrial",
      "ActivityConditionalMultiStageTable",
      "ActivityConditionalMultiStageTaskConfigTable",
      "ActivityDungeonFightingStageTable",
      "ActivityLevelRewardsTable",
      "ActivityRacingDungeonMilestoneTable",
      "ActivityReflowTable",
      "ActivityTable",
      "ActivityTagTable",
      "ActivityWeeklyTaskMileStoneTable",
      "CheckInRewardTable",
      "DungeonTable",
      "InstructionBook",
      "ItemTable",
      "RewardTable",
      "TimeRangeTable",
      "ActivityConditionalMultiStageMilestoneTable",
      "ActivityPushPopupTable",
      "WonderBuildConst"
    ],
    "sources": [
      "apps/web/src/runtime/activity.js",
      "apps/web/src/runtime/activity-schedule.js",
      "apps/web/src/runtime/activity-timeline.js",
      "apps/web/src/runtime/module-overview.js",
      "apps/web/src/runtime/table-data.js#activity",
      "apps/web/src/pages/ActivityPage.vue"
    ]
  },
  "v3_gacha": {
    "tables": [
      "ActivityBannerTable",
      "ActivityTable",
      "CharGachaConst",
      "CharacterPotentialTable",
      "CharacterTable",
      "GachaCharPoolContentTable",
      "GachaCharPoolTable",
      "GachaCharPoolTypeTable",
      "GachaPoolCharPresetTable",
      "GachaWeaponPoolContentTable",
      "GachaWeaponPoolTable",
      "GachaWeaponPoolTypeTable",
      "ItemTable",
      "RewardTable",
      "ShopGoodsTable",
      "ShopGroupTable",
      "ShopTable",
      "SystemJumpTable",
      "TimeRangeTable"
    ],
    "sources": [
      "apps/web/src/runtime/gacha-periods.js",
      "apps/web/src/runtime/gacha-calendar.js",
      "apps/web/src/runtime/gacha-scroll.js",
      "apps/web/src/GachaCalendar.vue",
      "apps/web/src/GachaRewards.vue",
      "apps/web/src/pages/GachaPage.vue"
    ]
  },
  "v3_equip": {
    "baselineTables": ["SkillPatchTable", "EquipSuitTable", "EquipTable", "ItemTable", "AttributeFilterTable", "AttributeShowConfigTable"],
    "tables": [
      "AdventureLevelTable",
      "AttributeFilterTable",
      "AttributeShowConfigTable",
      "EquipConst",
      "EquipEnhanceCostTable",
      "EquipEnhanceGuaranteeTimesRuleTable",
      "EquipFormulaChainTable",
      "EquipFormulaReverseTable",
      "EquipFormulaTable",
      "EquipPackFormulaTable",
      "EquipPackTable",
      "EquipSuitTable",
      "EquipTable",
      "EquipTechConst",
      "ItemTable",
      "RewardTable",
      "ShopChannelDevelopmentTable",
      "ShopGoodsTable",
      "ShopTable",
      "SkillPatchTable",
      "ActivityCharTrial",
      "ActivityTable",
      "DungeonTable",
      "TimeRangeTable"
    ],
    "sources": [
      "apps/web/src/runtime/module-overview.js",
      "apps/web/src/runtime/ake-advanced-links.js",
      "apps/web/src/runtime/equip.js",
      "apps/web/src/runtime/recipe-row.js",
      "apps/web/src/runtime/table-data.js#equip",
      "apps/web/src/pages/EquipPage.vue"
    ]
  },
  "v3_enemy": {
    "baselineTables": ["EnemyAttributeTemplateTable", "EnemyAbilityDescTable", "EnemyTemplateDisplayInfoTable", "EnemyTable", "DisplayEnemyTypeTable", "WikiGroupTable", "WikiEntryTable", "WikiEntryDataTable"],
    "tables": [
      "DisplayEnemyTypeTable",
      "DistributionInfoTable",
      "EnemyAbilityDescTable",
      "EnemyAttributeTemplateTable",
      "EnemyTable",
      "EnemyTemplateDisplayInfoTable",
      "ItemTable",
      "WikiEnemyDropTable",
      "WikiGroupTable",
      "WikiEntryTable",
      "WikiEntryDataTable",
      "SystemJumpTable",
      "WorldEnergyPointGroupTable",
      "WorldEnergyPointTable"
    ],
    "sources": [
      "apps/web/src/runtime/ake-stats.js",
      "apps/web/src/runtime/module-overview.js",
      "apps/web/src/runtime/ake-advanced-links.js",
      "apps/web/src/runtime/enemy.js",
      "apps/web/src/runtime/enemy-drop-data.js",
      "apps/web/src/runtime/energy-point-data.js",
      "apps/web/src/runtime/table-data.js#enemy",
      "apps/web/src/pages/EnemyPage.vue"
    ]
  },
  "v3_weapon": {
    "baselineTables": ["SkillPatchTable", "WeaponBreakThroughTemplateTable", "WeaponUpgradeTemplateTable", "WeaponBasicTable", "ItemTable", "GemTagKeyToWeaponTable", "GemTable", "ForesightWeaponTable", "ForesightWeaponGemwishlistTable"],
    "tables": [
      "ForesightGrowthStageTable",
      "ForesightWeaponGemwishlistTable",
      "ForesightWeaponTable",
      "GemTable",
      "GemTagKeyToWeaponTable",
      "ItemTable",
      "SkillPatchTable",
      "WeaponBasicTable",
      "WeaponBreakThroughTemplateTable",
      "WeaponTalentTemplateTable",
      "WeaponUpgradeTemplateSumTable",
      "WeaponUpgradeTemplateTable",
      "GachaWeaponPoolTable",
      "RewardTable",
      "ShopGoodsTable",
      "TimeRangeTable"
    ],
    "sources": [
      "apps/web/src/runtime/module-overview.js",
      "apps/web/src/runtime/ake-advanced-links.js",
      "apps/web/src/runtime/weapon.js",
      "apps/web/src/runtime/table-data.js#weapon",
      "apps/web/src/pages/WeaponPage.vue"
    ]
  },
  "v3_character": {
    "baselineTables": ["SkillPatchTable", "CharacterPotentialTable", "PotentialTalentEffectTable", "ItemTable", "CharProfessionTable", "CharacterTable", "CharGrowthTable", "RewardTable", "CharWpnRecommendTable", "SpaceshipCharSkillTable", "SpaceshipSkillTable", "ForesightCharGrowthTable", "ForesightCharWpnRecommendTable", "GachaCharPoolTable", "SystemJumpTable", "ActivityCharacterGiftConfigTable", "ActivityTable", "TimeRangeTable", "ActivityCharTrial", "DungeonTable"],
    "tables": [
      "AIBarkText",
      "AudioDialog",
      "CharacterPotentialTable",
      "CharacterTable",
      "CharGrowthTable",
      "CharProfessionTable",
      "CharWpnRecommendTable",
      "DialogTextTable",
      "ForesightCharGrowthTable",
      "ForesightCharWpnRecommendTable",
      "ForesightGrowthStageTable",
      "ItemTable",
      "PotentialTalentEffectTable",
      "ResponsiveDialog",
      "RewardTable",
      "SkillPatchTable",
      "SpaceshipCharSkillTable",
      "SpaceshipSkillTable",
      "ActivityCharacterGiftConfigTable",
      "ActivityCharTrial",
      "ActivityTable",
      "DungeonTable",
      "GachaCharPoolTable",
      "SystemJumpTable",
      "TimeRangeTable"
    ],
    "sources": [
      "apps/web/src/runtime/ake-voice-player.js",
      "apps/web/src/runtime/module-overview.js",
      "apps/web/src/runtime/ake-advanced-links.js",
      "apps/web/src/runtime/character.js",
      "apps/web/src/runtime/combat-entries.js",
      "apps/web/src/runtime/table-data.js#character",
      "apps/web/src/pages/CharacterPage.vue"
    ]
  }
};
}
