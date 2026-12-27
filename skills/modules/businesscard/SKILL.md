---
name: businesscard
description: 维护名片编辑预览的主题、玩家资料、游戏 Prefab 布局和展示状态。
---

# 名片预览

名片预览默认位于「资源与工具」，模块入口为 `/?plugin=businesscard`，主题直链为 `/?plugin=businesscard&id=<主题 ID>`。物品详情和全站搜索通过 BusinessCardTopicTable.itemId 定位对应主题。入口 [BusinesscardPage.vue](../../../apps/web/src/pages/BusinesscardPage.vue) 挂载 AKECatalog，[适配器](../../../apps/web/src/runtime/businesscard.js) 从 BusinessCardTopicTable 枚举主题，按 sort 排序，经 itemId 读取 ItemTable.name。全站搜索仍按主题道具归属。编辑用表只供应选择器。

宽度 800px 及以下时，选择主题、放大预览和复制主题链接使用画布下方的 AKE 通用按钮。并排对照在窄屏转为上下排列，每张名片都可单独放大。放大窗口按可用高度和安全区缩放 16:9 画布。

## 游戏读取路径

- 游戏 Lua 的 FriendBusinessCardRootCtrl 依照 friendInfo.businessCardTopicId 查 panelPrefab。主题试用初态由 topic.expand 决定，真实玩家名片由 friendInfo.expandFlag 决定。网页按试用初态展示，支持切换和两态对照。
- CommonPlayerHead 读取 UserAvatarTable.icon 的相对路径及 UserAvatarTableFrame.icon 的 HeadFrameIcon 图。BusinessCardRoleNode 取四个展示槽的 templateId、level、potentialLevel。CharFormationHeadCell 分别经 CharProfessionTable.iconId + `_s`、CharTypeTable.icon 和 RarityColorTable.color 取职业、属性和稀有度。潜能上限取 GlobalConst.charMaxPotentialLevel。账号等级和潜能属于编辑草稿。
- BusinessCardPersonalInfoNode 处理昵称、短编号、备注、PSN 名、生日与入职日。BusinessCardProcessNode 取 ChapterInfo 的章节名、编号、图标及背景；目前主线预设取自 VFS 的 `assets/beyond/dynamicassets/gameplay/mission/chaptertable.asset → chapterList` 中 Main 类型，语言键由 TextTable 解析。收藏个位数补零，地区名称/颜色取 DomainDataTable，等级由玩家资料提供。
- MedalGroup 将十个槽按列优先排列。选择 AchievementTable 记录和 levelInfos 等级，Medal.lua 的图名为 `<achieveId>_lv%02d`，镀层追加 `_plating`。SeasonTowerNode 和个人信息节点通过赛季、评级和活动记录决定展示。SS 正常尺寸标签依照 Prefab 的 SS 状态使用 splus。危机合约档位按 ActivityContingencyContractTable.rangeArray 判定，编辑器里的活动选择模拟游戏的开放状态。

## Prefab 解包与发布

AKEDataTool 的「Prefab解析」与图片解析共用四步界面，可单步执行或按勾选顺序执行。

1. 检查官方最新版本和索引。
2. 合并并校验 Bundle、InitialBundle、BundleManifest 的 VFS。
3. 用「Prefab容器正则」匹配 VFS 中的游戏路径。默认选择名片主题面板、通用名片组件、根面板、预览和主题切换面板。可编辑完整正则、增删包含与排除规则或恢复默认。解析结果写到工作区的 prefab-output。
4. 复核版本、正则、大小和 MD5，将文件原样复制到 public/Prefab。每个源 Prefab 对应一个未压缩的 UTF-8 文件，例如 `public/Prefab/assets/beyond/dynamicassets/gameplay/ui/prefabs/friend/friendbusinesscardrootpanel.prefab.json`。文件记录组件树、对象 ID、外部 CAB 引用，无法解析的组件附有原始字节。解析与发布清单保存在工具工作区。

命令行入口为 `python -m ake_tool prefabs`。已有校验过的工作 VFS 可加 `--prepared-vfs`，自定义范围可用 `--containers_filter` 或多次指定 `--include`、`--exclude`。上传时到「资产上传」勾选「Prefab 数据」，比较并同步本次发布的文件。索引 `asset-sync-index.json → prefabData.files` 按游戏相对路径保存每个文件的 size、md5 和 version，沿用正式资产版本格式。

网页按当前主题的 BusinessCardTopicTable.panelPrefab 寻址，用普通 JSON 读取该面板的实际背景图层与布局。正式源和调试源均按所选数据域直接请求 Prefab。章节、动画和跨 CAB Sprite 的辅助映射保存在网页运行时的 businesscard-references.json 中。

## 编辑与展示

主题列表使用 AKECatalog 的实体目录。编辑工具栏、下拉和开关采用 AKEUI，资料、干员、奖章、地区和标题设置使用 [AkeDetails](../../../apps/web/src/AkeDetails.vue) 折叠栏。

当前主题、头像、头像框均以各自的 itemId 读取 ItemTable.notObtainShowTimeId，未获得状态的展示时段显示在编辑器相应控件旁。通行证来源以 BattlePassSeasonTable.bussinessCardId 关联主题记录键，按协议通行证模块的赛季编号约定读取国服赛期；首期主题键与物品键不同。

[初始资料](../../../apps/web/src/runtime/businesscard-profile.json) 保存示例头像、框、四个干员和十个奖章、个人信息、收藏数及赛季等字段。地区名、章节与标题默认随游戏文本语言解析。[编辑器](../../../apps/web/src/BusinesscardEditor.vue) 与[画布](../../../apps/web/src/BusinesscardPreview.vue) 使用同一草稿；修改字段后即时更新，并将相对初始值的差异保存在本浏览器 `ake.businesscard.profile.v1`。地区按游戏 ID、干员和奖章按展示槽记录。重新解包仅更新游戏资源。

游戏 1.7.2 的「蜜境蘑城」在 1536 × 864 的实机画面中，章节条左上角约为 (221, 432)，宽约 359 像素。网页据此用 2400 × 1350 作为参考画幅，居中放置 1920 × 1080 的[内容布局](../../../apps/web/src/runtime/businesscard-layout.json)，左栏再相对内容锚点左移 87 单位。各主题按自身 Prefab 的启用节点、锚点、矩形遮罩、Sprite 引用和图像类型绘制背景。网页主节点的进场与展开、收起效果读取导出 AnimationClip 的时间、权重和切线。中文字体经 sourceCNFontId → I18N_FontSearchData → DefaultFont_CN.ttf 确认，网页使用同字形的 [WOFF2](../../../apps/web/public/fonts/businesscard-cn.woff2)。

已在 Endfield.exe 与 Edge 中对照「蜜境蘑城」的展开态。简略态装饰线通过 Prefab 的 Blocks2Image 颜色叠到九宫格素材的原透明度，分段背景优先按行的 flexibleHeight 分配剩余高度。游戏上方的好友导航属于外层 FriendTabCtrl。底栏的放大预览使用当前草稿，分享复制当前主题链接。稀有奖章 Glitch 材质、SSS 特效、部分装饰动画、离场轨道及 TextMeshPro 排版仍需适配。
