---
name: akedatabase-ui-style
description: 在 AKEDatabase 新建模块或调整页面布局时统一目录、详情、分节、筛选、卡片、状态与移动端的呈现，依据现有 AKEUI 组件和四种主题选择结构。用于模块界面实现及风格审阅；不替代数据适配与模块注册规范。
---

# AKEDatabase 页面风格统一

开始前读 [项目开发规范](../akedatabase-development/SKILL.md)，新模块同时读 [模块创建规范](../akedatabase-module-creation/SKILL.md)。权限、CSS、版本和验证边界以项目开发规范及当前用户要求为准。本 skill 负责选择和组合已有界面结构，新功能可按项目开发规范补充样式。

## 视觉基础

| 要素 | 公共做法 |
| --- | --- |
| 颜色和层次 | 页面、卡片和次级区域使用共享表面与主题变量。正文、次要说明和操作分别使用文字色、说明色和强调色。稀有度和状态色保留业务含义。 |
| 字号和密度 | 详情标题、分节、正文和辅助说明沿用 AKEUI 的字号层级。标准表单控件沿用 36 px 高度。新做的移动端主要操作和关闭按钮采用至少 44 px 的点击高度。 |
| 间距和边框 | 使用 `--ake-ui-space-*`、`--ake-ui-radius*`、`--ake-ui-border`。相邻区域用留白或分隔线，独立信息单元用卡片。 |
| 状态和动效 | 焦点沿用主题描边，悬停和展开沿用 `--ake-ui-motion`，遵循减少动态效果设置。 |

## 先选页面结构

读取相近 Vue 页面的模板、实际导入的 JS、`apps/web/src/runtime/ake-ui.js` 和相关主题选择器。不要只复制类名；确认父子结构、属性、事件绑定与移动端结构。按需读 [现有实现与样式来源](references/existing-patterns.md)，其中数值是审阅快照，当前源码优先。

| 页面用途 | 优先选择 | 参考入口 |
| --- | --- | --- |
| 条目目录、搜索与详情 | `ake-ui-directory` 包含 `DirectoryDrawer` 与 `__content` | `apps/web/src/DungeonDirectoryPage.vue` |
| 目录包含分类选择 | 同一目录骨架，按业务增加共享筛选控件 | `apps/web/src/pages/FactoryPage.vue` 的分类下拉、`apps/web/src/pages/ItemPage.vue` 的多条件筛选 |
| 搜索结果页 | `ake-ui-detail`，按需组合工具栏、结果区、分页与状态 | `apps/web/src/pages/SearchPage.vue` |
| 预览和工具页 | `ake-ui-tool`，组合表单、预览和操作区，复杂画布独立处理滚动与触控 | `apps/web/src/pages/CharacterIconGeneratorPage.vue` |
| 已有实体的另一种展示 | 复用该实体当前渲染器与详情头结构 | `apps/web/src/pages/ItemPage.vue` → `apps/web/src/runtime/item.js` |

风格统一不要求每页都有侧栏、统计、巨幅图片或筛选器。左侧优先保留搜索、必要筛选和条目；标题、计数、说明仅在有实际用途时加入，用户要求精简时不补回。不得为了套模板添加无关控件。

## 信息层次与布局

- 目录外壳使用 `ake-ui-directory`，保留 `__sidebar`、`__search`、`__list`、`__content` 的层次。列表项优先用 `AKEUI.directoryItem`，选择态用 `setDirectoryItemActive`；业务 ID 用于选择与路由，不直接作为可见标题。
- 详情优先用 `AKEUI.detailHeader` 组织名称、图标、副标题和必要元信息。普通小图标与 `showcase` 大图布局按内容选择，不照搬角色立绘比例给所有实体。
- 物品及其关联实体可复用 `ake-ui-detail-media--item` 的方形图标底板和 `ake-ui-detail-description` 的说明框。工业设施图鉴仅在有唯一关联物品且有图标时使用其主图，多个关联物品在正文列出。
- 普通分节使用 `AKEUI.section` 或同结构的 `ake-ui-section`，其内部为 `ake-ui-section__header`（含 `h3.ake-ui-section__title` 和可选 `ake-ui-section__meta`）和 `ake-ui-section__body`。在 `ake-ui-detail` 内，这一结构提供强调色竖线、分隔线和标题层级。
- 嵌套分节需要次级标题时用已有 `ake-ui-section__header--nested`。可折叠内容使用 `details.ake-ui-details`、含 `AKEUI.icon('disclosure')` 的 `summary` 和 `ake-ui-details__body`，目录页可沿用 `AKECatalog` 的 `section` 渲染。
- 使用 `ake-ui-meta-grid` 展示短属性，`ake-ui-table-shell > table.ake-ui-table` 展示行列关系，`ake-ui-card` 展示独立条目。避免给每段文字都套卡片；是否需要 surface 分节取决于信息分组。
- 详情操作放在相应标题／操作区域。展开入口复用 `AKEUI.disclosureButton`，同步 expanded 状态；只有接入既有高级链接功能时才沿用其 `v2e-toggle-btn` 等绑定约定，不把业务类名变成所有新按钮的要求。
- 先检查容器已有 padding 和滚动责任，再组合详情与目录。当前目录 content 和 detail 都有内边距，不为追求局部紧凑而随意叠加或内联抵消；参考实际相近模块的完整结构。

## 控件与内容组件

| 需求 | 复用入口 | 注意点 |
| --- | --- | --- |
| 搜索、输入、操作 | `ake-ui-input`、`ake-ui-control`、`ake-ui-button`、`ake-ui-toolbar` | 沿用所在骨架的控件类型和密度 |
| 分类按钮与折叠筛选 | `AKEUI.filterButton`、`updateFilterPanel`、`ake-ui-filter__*` | 展开状态、筛选集合和选中态同时更新 |
| 单选下拉 | `select.ake-ui-control--select`、`AKEUI.refreshSelect` | 用 `aria-labelledby` 关联可见标签；动态替换选项后刷新。抽屉中按 Escape 先关闭已展开的下拉 |
| 标签与简短属性 | `AKEUI.badge`、`metaGrid` | 技术 ID 不混进普通标签或副标题 |
| 表格与卡片 | `AKEUI.dataTable`、`card` | 读取当前签名，使用现有包装及内容槽位 |
| 物品、数量、关联跳转 | `materialItem`、`materialPopover`、`entryLink` / `entryLinkHtml` | 用真实目标 ID；复用资源处理与路由 |
| 加载、空内容、失败 | `stateView` / `setState`、`ake-ui-state` | 区分加载失败、合法空数据及筛选无匹配 |

筛选形式先服从用户要求。按钮适合需要直接比较的分类，下拉适合压缩单选空间；不要将帝江号的舱室按钮或教程的下拉写成全站唯一形式。业务脚本负责实际筛选和排序，组件只提供呈现与交互基础。

物品展示采用“图标在前、名称在后”，数量紧随物品，成本、奖励、材料与关联物品均遵循此规则。使用 `AKECatalog` 的模块启用 `itemIcons: true`，让 `c.item`、`c.items` 和 `c.reward` 复用已有物品图标与跳转；其他渲染器复用 `AKEUI.materialItem` 等公共组件。图标从实际物品字段和现有资产处理取得，缺图仍保留名称、数量与链接，不用猜测设施 ID 代替物品 ID。

名称和普通字段转义，描述富文本复用 `parseText` 或当前适配器的 rich 入口，数值提示复用 `renderRawValueTip`。界面标签与状态使用现有 i18n 键；缺名提供本地化安全回退。`AKEUI` 的 `id` 参数会直接显示内容，调用方必须在 `showHidden === true` 时才传入游戏 ID，不能假定组件自动隐藏。

## 主题、图标与密度

新版与旧版亮色共用 light.css。基础变量保留旧版灰蓝色，`:root[data-ake-theme="light"]` 定义新版暖灰和红橙色。首页沿用对应亮色的强调色、选中底色和边框。新版的悬停背景使用 `--ake-ui-surface-hover`，选中背景使用 `--active-bg`，保留稀有度与状态标记。主题入口见[全局设置](../modules/settings/SKILL.md)。

默认继承组件的字体、行高、间距、边框和圆角。优先使用主题已有的 `--ake-ui-space-*`、`--ake-ui-radius*`、`--ake-ui-border`、`--ake-ui-surface*`、`--text-color`、`--desc-color`、`--accent-color`，不从某个主题截图提取固定色值或另建设计 token。

图标使用真实素材关联及现有图标／材料组件。保留原有容器的缩放、缺图回退和加载处理，不强制所有图片裁成同一种比例。稀有度、类别色和详情强调色只在有明确业务语义时使用；帝江号的图标底色、滤镜和填充比例不是全站默认值。

已有组件无法表达新功能时可补充 CSS。共享结构写入 `apps/web/public/theme/light.css`，模块特有规则限定作用域。审阅 dark 和 yellow 并补齐相应主题变量，按[版本规则](../akedatabase-development/references/versions.md)更新网站版本。不能在模块 HTML 内放 `<style>`、加载独立 CSS，或用内联布局／颜色绕开 CSS 边界。共享组件既有的数据驱动变量接口可按其原有语义使用。

## 移动端与交互状态

- 全站模块列表、页面目录、全局设置与网站公告共用 [MobileDrawer.vue](../../apps/web/src/MobileDrawer.vue)。窄屏抽屉贴屏幕底部与两侧，只保留顶部圆角，底部为系统安全区留位，抽屉从底边滑入。调用时传入 `title-key`、`trigger-id` 和布尔型打开状态，当前层级的返回按钮可放在 `leading` 插槽。需要在宽屏居中显示时使用 `desktop-modal`。如果关闭前需校验并保存，父组件处理 `update:model-value` 后再更新打开状态。关闭入口复用无边框的 `ake-ui-icon-button[data-variant="quiet"]`，点击区域为 44 px。
- 模块列表使用通用目录行和控件。关闭、返回、搜索等路径型 SVG 可用 [AkeIcon.vue](../../apps/web/src/AkeIcon.vue)，与 `AKEUI.icon` 共用路径。模块业务图标沿用对应的游戏素材。
- Vue 条目目录使用 [DirectoryDrawer.vue](../../apps/web/src/DirectoryDrawer.vue)。传入 `title-key`，默认插槽放搜索、可选筛选和列表。组件在移动底栏提供「页面目录」入口，桌面直接显示同一份侧栏内容。按需用 `button-key` 指定入口文案，页面主动控制展开时绑定布尔型 `v-model`。页面内的快捷入口可用 `getDirectoryDrawerTrigger(element)` 找到对应按钮。`AKECatalog` 页继续使用 `data-catalog-search`、`data-catalog-list` 和 `data-catalog-detail` 绑定业务。
- 页面负责搜索条件、筛选条件和当前选中项。输入与筛选保持抽屉打开，确认条目或收到条目深链时关闭。关闭按钮、遮罩和 Escape 关闭后回焦入口。切换到桌面时关闭抽屉，保留搜索和列表状态。
- 使用 DOM 控制器的页面在确认条目后可调用 `closeDirectoryDrawer(element)`。若下一步主动聚焦详情，传入 `{ restoreFocus: false }`。全站模块菜单在 `App.vue`，通过 ModuleMenu.vue 共享常用区和折叠分类。
- 桌面侧栏和移动抽屉使用站点的 1000 px 分界。列表独立滚动，限制长筛选区的高度，确保打开筛选后还能浏览条目。
- 表格由 table-shell 承担横向溢出；长标题、英文文案和富文本使用公共换行结构。不要靠固定整页宽度或隐藏正文解决溢出。
- 使用 button、input、select、summary 等正确元素；保留 label、键盘焦点样式、`aria-expanded`、`aria-hidden` 与控件实际状态的一致性。图标操作要有可读名称，不能仅依赖颜色表达选择。
- 状态放在对应区域：整页加载使用已有 page 布局，分节无内容使用 compact；失败不可伪装为空列表。动态内容和详情切换遵循公共控制器的挂载与清理生命周期。

## 静态审阅与交付

带目录的页面以 360 px 和 390 px 检查「打开目录 → 搜索和可选筛选 → 选中条目 → 再次打开」的完整路径，再用宽屏检查侧栏和详情。测试表格、流程图等内容时，确认横向滚动局限在组件自身。

读取修改内容和 Git 差异，核对所用 API、类名、DOM 层次及主题作用域确实存在。说明选择了哪个参考模块、复用了哪些组件、哪些业务差异需要保留。不要为了统一新模块顺带重写旧页面。

默认不运行测试、构建、lint、语法检查、Node、浏览器、截图或 skill 验证脚本。列出本次相关的用户验收点，包括新版亮色、旧版亮色、护眼、暗色、桌面／窄屏、长文本、缺图、加载／空／失败、筛选与选择、折叠／弹层、隐藏信息开关。明确这是静态审阅，不宣称已经验证视觉效果。

仅维护本 skill 及其入口不更新网站资源版本；实际页面变更遵循项目开发规范。
