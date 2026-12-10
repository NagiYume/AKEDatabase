# 现有实现与样式来源

以下路径相对仓库根目录。采用参考页面的组件与布局约定，具体参数从当前源码查证。

## 参考模块的适用范围

| 入口 | 已确认结构 | 借鉴范围与边界 |
| --- | --- | --- |
| `apps/web/src/pages/V3ItemPage.vue` | `DirectoryDrawer` 包含搜索、稀有度、分类及条目列表；详情复用 `AKEUI.detailHeader` 和配方行 | 带多条件筛选的目录详情 |
| `apps/web/src/DungeonDirectoryPage.vue` | 副本和影拓丰碑共用页面外壳。抽屉内是搜索和列表，条目由运行时生成 | 搜索型目录、已有 DOM 控制器的迁移示例 |
| `apps/web/src/pages/SearchPage.vue` | 表单、结果区、状态与分页 | 无侧栏的结果页 |
| `apps/web/src/pages/CharacterIconGeneratorPage.vue` | 工具表单、预览和导出操作 | 预览和生成器类工具 |
| `apps/web/src/pages/SpaceshipPage.vue` | `AKECatalog` 把搜索、列表、详情接入 `DirectoryDrawer` | 使用通用数据目录控制器的页面 |

## 结构与 API 的维护源

- `apps/web/src/runtime/ake-ui.js` 的 `Object.freeze` 列出公开 API。`card`、`detailHeader`、`directoryItem` 会显示传入的 ID，调用方负责按可见性规则传值。
- `apps/web/src/DirectoryDrawer.vue` 通过 `title-key` 和目录插槽接入。条目确认时用 `v-model` 或 `closeDirectoryDrawer(element)` 关闭抽屉。列表内容、路由和筛选保留在页面。
- `apps/web/src/MobileDrawer.vue` 供 `App.vue` 和 `DirectoryDrawer.vue` 共用。两者使用同一标题栏、关闭按钮、间距和动效。返回模块列表放在 `leading` 插槽。模块页的「返回起始页」放在抽屉底部，与「二级菜单」并排。
- `apps/web/public/theme/light.css` 维护公共变量、组件结构和响应式。组件在 dark.css、yellow.css 中继承对应主题变量。

## 用来识别风格的当前值

| 内容 | 共享实现快照 | 实施方式 |
| --- | --- | --- |
| 间距与圆角 | space 1–5 为 4/8/12/16/20px；radius sm/默认/lg 为 3/6/8px | 继承组件，不写一份相同 CSS |
| 目录结构 | `minmax(255px, 282px) minmax(0, 1fr)`；侧栏有右边界，content 自身纵向滚动 | 保留 directory 层级，不把整个页面包成大卡片 |
| 移动目录 | 999px 以下隐藏桌面侧栏；1000px 起隐藏移动按钮和 overlay | 复用主题及移动列表结构 |
| 内容留白 | directory content 与 detail 各有 20px；窄屏 content 为 14px 10px 76px | 留意嵌套的累积留白及底部按钮占位 |
| 主标题 | detail-title 为 1.5rem、650 字重、1.25 行高；窄屏有缩小规则 | 用 detailHeader，不自行拼另一套字号 |
| 详情分节 | header 左侧 3px 强调线、底部分隔；nested 为更细线与次级文字色 | 必须匹配 detail + section header 层级 |
| 表面与边框 | surface 来自 module-bg，muted 来自 sidebar-bg；1px 主题边框 | 不固定白底黑字；保留主题继承 |

这些数值只解释现有外观，样式扩展遵循项目开发规范，并尊重用户提供的精确设计要求。页面中特定宽度、图标比例、分类颜色以及角色／武器等 scoped 规则不自动成为通用规范。
