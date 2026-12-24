---
name: about
description: 维护 AKEDatabase 的关于模块（about）。页面展示项目说明和赞助等内容。
---

# 关于

页面包含项目介绍、开发时间轴、数据调用、合作、赞助、致谢、联系方式和免责声明。页面内容由 AboutPage.vue 管理，四种主题沿用公共组件与关于页作用域。

## 从哪里开始

- 注册入口 `/?plugin=about`，普通入口。页面在[AboutPage.vue](../../../apps/web/src/pages/AboutPage.vue)。
- 相关脚本包括 [AboutPage.vue](../../../apps/web/src/pages/AboutPage.vue)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 页首标识 | [BrandArtwork.vue](../../../apps/web/src/BrandArtwork.vue) 的 `horizontal` 组合取自[原版 B](../../../apps/web/brand/B-Vector)，由公共主题控制深浅配色。保留标题的 AKEData 替代文本。 |
| 开发时间轴 | [DevelopmentTimeline.vue](../../../apps/web/src/about/DevelopmentTimeline.vue) 位于项目介绍与数据调用之间，复用 `bindTimelinePan`。样式在 light.css 的 `@scope (.ake-about__history)`。 |
| 读取与排序 | [AboutPage.vue](../../../apps/web/src/pages/AboutPage.vue) · `sponsors.value` |
| 名单来源 | [sponsors.json](../../../apps/web/public/public/CH/about/sponsors.json) |
| 显示名单 | [AboutPage.vue](../../../apps/web/src/pages/AboutPage.vue) · `sponsorGrid` |
| 联系方式 | [AboutPage.vue](../../../apps/web/src/pages/AboutPage.vue) · `ake-about__facts` |
| 语言文案 | [i18n.json](../../../apps/web/public/public/CH/i18n.json) · `messages` |
| 页面样式 | [light.css](../../../apps/web/public/theme/light.css) · `@scope (.ake-about)` |

## 修改与排查

### 开发时间轴

仅在网站正式发版时按[发版规则](../../akedatabase-development/references/versions.md#正式版开发时间轴)更新 [history.json](../../../apps/web/src/about/history.json)。日常开发与预发布期间不修改时间轴记录。正式发版时补齐该版更新，按独立里程碑择要补录上一正式版以来的预发布进展，可补多条，也可以一条都不补。同一功能的连续调整合并描述。

记录随关于页由 Vite 打包。日期用北京时间，`date`、`title`、`summary` 必填。同一天可有多个节点，文件内的先后顺序决定当天的展示顺序。参考 Git 和当版更新日志，区分试作、回滚和主线发布。

```json
{
    "date": "2026-03-12",
    "version": "v1.0.0",
    "title": "正式上线",
    "summary": "补齐副本资料，查询结果可以导成长图。",
    "image": "/icon_AKEData_background.png",
    "commit": "f7605926",
    "en": { "title": "First release", "summary": "Stage details and long image exports went live." }
}
```

- `version`、`commit`、`en` 可省略。提交短哈希用于追溯历史。缺少英文标题或摘要时，该字段回退到中文。
- `image` 填素材库路径（`/public/images/...`）、站内图片路径或图片 URL。优先从该节点新增或修改的模块中选择具体条目的现有素材，避开 [manifest.json](../../../apps/web/public/plugin/manifest.json) 的主侧栏 `navIcon` 和生成的 SVG 插图。`wordmark`、`gilberta` 和 `gilberta-stars` 分别引用项目字标、洁尔佩塔笑脸和星星眼 PNG。发版时拿不准配图或找不到合适素材，必须询问用户，不能自行留空。缺图或加载失败时卡片自动改用纯文字。
- 默认完整显示图片。活动横图用 `"imageStyle": "banner"`，右对齐并裁掉左侧渐隐部分。干员头像用 `cover` 裁切，浅色技能图标用 `icon` 加深色底。换图时按需修改或删除这个字段。
- [history.js](../../../apps/web/src/about/history.js) 负责日期、排序与语言回退。日期无效或缺少中文标题、简介的记录会在控制台提示。控件文案位于 CH、EN 的 `modules.about.history`。时间轴运行时不读取游戏表。
- 底栏只列有记录的月份。每年第一格只显示年份，仍跳到该年第一个开发月的首条记录，提示与无障碍名称保留完整年月。每行最多可见十格，更多月份横向滚动查看。点按时平滑跳转，保留目标月份高亮。主轴与月份栏分别复用 `bindTimelinePan`。
- 横轴从左到右按时间正序排列，首次打开定位到最右侧的最新节点。向左回看，点“最新”返回末尾。卡片上下交错，[TimelineGuide.vue](../../../apps/web/src/about/TimelineGuide.vue) 复用 `src/gilberta/` 的分层素材，固定在横轴右侧。原图朝左，往更新节点移动时用 `is-forward` 镜像朝右。
- 每张卡片占两格，末端留出一格和向导宽度。卡片中点越过向导左边界后随滚动展开，节点移出左边界时收起，反向时沿原路径还原。`DevelopmentTimeline.vue` 的 `layout` 在尺寸变化时测量间距和边界，`syncPosition` 按位置更新 `--reveal`。减少动态效果时直接切换显隐。

### 赞助与页面布局

金额使用 `CNY 30.00` 格式。页面按金额数值降序排列，同金额按日期从新到旧。`time` 使用 `YYYY-MM-DD`，日期未知可省略。B 站充电记录填写实际贝壳收益，`method` 为 `bilibiliCharging`。按需填写 `languages`（如 `CH` 和 `TC`），缺省为各语言可见。界面文案和图片替代文本核对中英文 i18n 的 `modules.about`。

800 px 及以下，入口按钮并排，版本号单列。合作卡片按可用宽度排列，赞助码保持双列，赞助卡片的名称可折行、金额完整显示。致谢与联系方式沿用双栏字段布局。

页面卡片、站外链接和根 README 有各自维护位置。一次名单数据变更以实际来源文件为准。

[模块索引](../index.md) · [项目记忆](../../memory.md)
