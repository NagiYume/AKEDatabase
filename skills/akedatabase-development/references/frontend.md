# 公共能力与界面

- 新建 Vue 目录按[页面风格规范](../../akedatabase-ui-style/SKILL.md)接入 `DirectoryDrawer.vue`，侧栏与移动抽屉共用一份目录内容。含筛选参考物品页，仅搜索及 DOM 控制器接入参考副本与影拓丰碑。
- 优先复用 `AKEV3.table`、`akeDataLoader`、`akeFetch`、`AKEUI`、`parseText`、`renderRawValueTip`、`AKEVoicePlayer` 和 `__akeRouter`，先查看现有调用方式。
- 游戏文本展示使用 `gameTextHtml` 或支持富文本的 AKEUI 内容槽，属性、搜索和原生选项的纯文本回退使用 `gamePlainText`。原始文本保留在数据适配层。项目已有含原始值提示的 HTML 插值沿用 `parseText`。
- 条目可筛选标签使用 `AKEUI.filterBadge(筛选容器 ID, 选项值, 徽章配置)`。按钮组为对应按钮提供 `data-ake-filter-value`；下拉使用原生选项值。标签触发原控件和模块的筛选回调。
- 相同业务转换共用实现；页面只组织展示。避免另建取数、语音播放、配方解析或富文本管线。
- `AKEUI.materialItem` 的 `variant: 'square'` 提供方形物品图块，可传图标、名称、数量及 `rarity`。配方树省略名称与数量，通过 `iconPlaceholder` 处理缺图。调用方通过 `element` 与 `attributes` 提供链接或按钮行为。
- `variant: 'compact'` 复用方形图标底板，名称与数量横排。组件按 `ItemTable.rarity` 映射到当前主题的 `--ake-rarity-1` 至 `--ake-rarity-6`。缺少有效档位时使用中性底板。
- 紧凑物品底板用于奖励、掉落和养成消耗，调用方保留物品路由、数量及概率标签。`renderTaskRewards` 服务复用任务奖励的模块，敌人掉落通过 `renderDropEntry` 为物品链接传入稀有度。
- 详情页通用章节标题的色带居中于内容区。`--ake-ui-section-header-padding-end` 同时控制标题的下内边距和色带定位，一级与二级标题各自设定。
- 主导航图标保留 22 px 图标位。`plugin/manifest.json` 的 `navIconScale` 按素材透明边距校准，让可见图形的长边约为 16 px。
- 通用过渡为 160 ms ease。原生 `details` 及筛选面板复用主题 CSS 的展开和收起过渡，目录树重绘复用 `AKEUI.animateTreeToggle`。切换内容使用 `role="tabpanel"` 或 `data-ake-tab-panel` 淡入。支持减少动态效果设置，缺少 CSS 动画能力的浏览器继续使用原生显隐。
- 通用键盘焦点使用 2 px 的主题强调色轮廓。折叠栏和分段按钮等会裁切外部轮廓的容器使用内描边。在强调色底的选中按钮上改用主题底色描边，选中后仍能辨认焦点。
- 有折叠区的页面由实际承担纵向滚动的容器预留滚动条槽位。普通页面由 `.main-content` 预留，目录页由 `.ake-ui-directory__content` 预留，避免两层重复预留。
- 带外框的折叠区如果只放一张表，可为 `.ake-ui-table-shell` 指定 `data-variant="embedded"`，沿用表格滚动区域，由折叠区提供外框。
- 优先复用已有 `ake-ui-*` 组件。为适配新功能，可以自行新增或调整 CSS，保持页面整体风格一致。结构和共享组件规则写入 `apps/web/public/theme/light.css`，不得在模块 HTML、内联 `<style>` 或独立样式表中添加规则。每次样式改动同步审阅 light、dark、yellow 三份公共主题文件。light 维护共享结构，dark 和 yellow 维护各自的作用域变量。公共主题资源使用单一的 `appversion`，见[版本规则](versions.md)。维护模块挂载/销毁、事件和异步请求生命周期。
- 界面文案遵循现有 i18n 结构、占位符和键名，默认补齐简体中文与英文，其他语言不擅自推测翻译。游戏文本从文本表本地化，缺失时保留 ID 或明确缺失状态。
- Vite 开发预览加载界面语言包时绕过浏览器缓存，便于在同一网站版本核对新文案。正式构建继续按网站版本加载语言包。
- 游戏内 ID 属于隐藏技术信息：只有“隐藏模块”开关开启（`showHidden === true`）时才展示；开关关闭时不得显示地区、关卡、任务、奖励、物品、芯片、词缀、组合或其他游戏内 ID。缺失名称应使用本地化的“未命名/不可用”等安全文案，除非用户明确要求展示原始 ID。
