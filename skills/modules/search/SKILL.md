---
name: search
description: 维护 AKEDatabase 的全站搜索、TableCfg 文本反向索引、浏览器检索与业务归属。
---

# 全站搜索

search.js 管输入与结果视图，search-index.js 声明模块可能使用的表，search-data.js 将浏览器匹配到的文本关联到具体业务条目。

## 从哪里开始

- 注册入口 `/?plugin=search`。桌面侧栏全站搜索与 Ctrl / Cmd + K 由 App.vue 分派，首页聚焦正文搜索框，其他页面打开搜索模块并聚焦 globalSearchQuery。页面在[SearchPage.vue](../../../apps/web/src/pages/SearchPage.vue)。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[life-catalog.js](../../../apps/web/src/runtime/life-catalog.js)、[search-index.js](../../../apps/web/src/runtime/search-index.js)、[search-data.js](../../../apps/web/src/runtime/search-data.js)、[search.js](../../../apps/web/src/runtime/search.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 文本 ID 与一对多路径 | [search_index.py](../../../tools/ake-data-tool/ake_tool/search_index.py) · `build_references`，[search-data.js](../../../apps/web/src/runtime/search-data.js) · `collectHits` |
| 索引读取与关键词匹配 | [search-local.js](../../../apps/web/src/runtime/search-local.js) · `matchText`，[search-worker.js](../../../apps/web/src/runtime/search-worker.js) |
| 记录归属 | [search-data.js](../../../apps/web/src/runtime/search-data.js) · `targetsFor` |
| 结果分组 | [search.js](../../../apps/web/src/runtime/search.js) · `groupedResults` |
| 模块筛选与分页 | [SearchPage.vue](../../../apps/web/src/pages/SearchPage.vue) · `searchFilterControl`，[search.js](../../../apps/web/src/runtime/search.js) · `renderResults` |

## 修改与排查

设置中「预加载全部数据」通过 `AKESearchData.prepare` 复用 [search-local.js](../../../apps/web/src/runtime/search-local.js) 的 `prepareSearch`。读取资产索引、文本映射与搜索引用索引，收到 Worker 的初始化回执后才计为成功。预加载不发送查询，不读取 Json 目录。首次查询复用同一 Worker，清缓存仍调用 `AKESearchData.clear`。

活动阶段、解锁任务和启用的推送标题按所属活动归入详情，牌局使用的预告标题可定位开放时间页。通行证赛季名称通过主题外键定位名片。纯日期字段没有本地化文本 ID，无需为 TimeRangeTable 的每个键建立搜索条目。

任务模块可见时，`MissionExtraInfoTable.extraInfoDesc` 按任务 ID、SNS 内容按 `relatedMissionId` 和 `dialogContentData[].linkMissionId` 关联任务。只为当前 `MissionRuntimeAsset` 清单中存在且可读取标题的条目提供跳转。

现金商品名称和提示文本共用商店的渠道可见性，并且只按商品在所选版本 TimeRangeTable 中的国服截止时间判断下架。普通模式在截止时自动更新已打开的搜索结果，开启「显示隐藏内容」可查历史商品。

`GachaWeaponPoolTable.name` 命中按武库池键进入[寻访](../gacha/SKILL.md)，并通过每次查询共用的 `arsenalShopIndex` 关联[商店](../shop/SKILL.md)实际收录的各个 `goods:<商品键>`。商品与池的对应关系使用 `ShopGoodsTable.weaponGachaPoolId`。

查不到先区分索引或语言表加载失败、字面匹配无命中、来源不符、候选模块不可见和命中未归属。精确跳转应同时满足文本 ID、源记录路径和业务外键。

搜索从统一清单读取可见业务模块，菜单位置不参与搜索筛选。结果按清单优先级升序分节，同优先级沿用清单顺序。模块内按条目 ID 合并文本命中并保留首次出现顺序，每个条目默认预览前两条命中，其余通过通用折叠栏展开。归属未确认的命中统一放在末尾并保留候选提示。搜索栏旁的下拉选项来自当前结果中已确认归属的模块。选择模块后在当前结果上筛选并回到第一页，更换关键词后恢复全部结果。通过侧栏搜索按钮返回时，空查询可恢复会话中的筛选、页码、展开状态和滚动位置。

反向索引的生成和发布见[搜索索引维护](../../akedatabase-development/references/search.md)。浏览器通过资产清单读唯一一份最新索引，按文件 MD5 和文本映射对象复用 Worker。匹配当前语言的文本，缺译沿用中文。条目 ID 使用字符串，找不到路径的文本保留为未归属。选择旧数据时仍使用最新索引，不保证能定位旧路径。模块内拼音筛选由 ake-module-search.js 单独处理。

每次查询按可见模块构建表名到候选模块的映射。四个搜索任务通过 `once` 共用本次查询的表、敌人掉落、淤积点、档案阅读和地图对白索引。保持一对多归属和源表顺序，不能因一个外键已命中而忽略其他外键。新增关联时同步审阅 `targetsFor` 与 `energyPointIndex` 等对应索引。查表传 `strict: true`，必需表请求失败归入 `loadFailed` 并允许下一次搜索重试；可选表 404 仍按缺省处理。

[模块索引](../index.md) · [项目记忆](../../memory.md)
