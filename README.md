# AKEData · 明日方舟：终末地数据库

AKEData 是《明日方舟：终末地》的非官方数据查询与研究站。可以按名称查找干员、武器、物品和敌人，也可以查看副本的刷怪配置、追踪材料配方，或阅读机制研究。游戏数据由独立数据域提供，随游戏更新。

**在线入口**　[正式站](https://www.akedata.wiki/) · [测试站](https://beta.akedata.wiki/) · [1.3 旧版站](https://v1d3.akedata.wiki/)

## 1.4.5 更新

- 一级与二级模块列表支持自定义排序和拖动调整，可将条目快捷链接加入一级菜单，并分别保存导航位置与已读状态。
- 全站搜索支持展开结果，并在返回时恢复筛选、页码、展开项和滚动位置。资产页分批构建索引、分页加载列表、按需加载缩略图，并支持在独立面板预览图片与 JSON。
- 「游戏研究」「工业科技树」「武库」「帝江号」和「缘缘庄」统一部分布局与交互。研究文章支持章节高亮、深链和图片预览，科技树保留浏览位置并支持连续定位搜索结果。
- 淤积点支持组合筛选基质属性和技能，并可从手册材料反查掉落敌人。两个角色生成器统一选角、技能、搜索和导出控件。开启隐藏模块不再弹出确认框，「关于」更新赞助名单。

[完整更新日志](./apps/web/public/public/CH/tip.md) · [AKE Data Tool 使用说明](./tools/ake-data-tool/README.md)

## 本地运行与部署

安装 Node.js 24 和 pnpm 后，在仓库根目录运行以下命令。Windows 用户也可双击 [start-preview.cmd](./start-preview.cmd) 启动本地预览。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

页面组件位于 `apps/web/src/pages/`，主导航与杂项入口由 `apps/web/public/plugin/` 下的两份清单注册。运行 `pnpm build` 会生成静态站点 `apps/web/dist/`。推送到 `main` 或 `beta` 后，Cloudflare 分别构建正式站和测试站，EdgeOne 提供加速。[部署说明](./skills/akedatabase-development/references/vue-deploy.md)

## 个人开发者数据调用

数据站的版本清单、Json 与图片索引、调用示例及使用注意事项，请参阅 [数据调用指南](./DATA_API.md)。

## 数据合作

AKEData 同时为以下工具和网站提供数据支持：

- [Perlica Bot](https://bot.perlica.tech/)：QQ 机器人与《终末地》游戏助手
- [终末地地图集](https://opendfieldmap.cn/)：地图工具
- [CEP 终末地基质规划器](https://end.canmoe.com/)：基质、精锻和养成规划工具
- [排轴终端 - Endaxis](https://www.end-axis.com/)：排轴模拟器
- [终末地战斗日志](https://zmdlogs.com/)：战斗数据记录和竞速排行
- [终末地一图流](https://ef.yituliu.cn/)：材料价值、性价比、攒抽计算等实用工具

*如果你的项目使用的AKEData的数据，可以通过Pull Request的方式将你的项目添加到这里*

## 赞助支持

赞助将用于服务器维护、功能开发和内容创作。支付宝渠道无法稳定获取赞助者信息，如需署名或添加备注，请通过任意联系方式补充赞助截图。

| 支付宝                                                                    | 微信赞赏码                                                              |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| ![支付宝赞赏码](https://data.akedata.wiki/public/images/about/alipay.png) | ![微信赞赏码](https://data.akedata.wiki/public/images/about/wechat.png) |

赞助名单会在网站“关于”页面中手动更新。

## 联系方式

- Bilibili：[@渚汐奏梦](https://space.bilibili.com/694452100)
- 用户反馈群：1091817282
- 邮箱：[contact@akedata.wiki](mailto:contact@akedata.wiki)
- 项目地址：[nagiyume/AKEDatabase](https://github.com/nagiyume/AKEDatabase)

## 致谢

本项目的建立与完善离不开以下用户/组织的参与：

- [@MoeYinLo](https://github.com/moeyinlo/)：数据解析与运维
- [@ZianTT](https://github.com/ZianTT/)：网站部署及token支持
- [@Lieyuan621](https://github.com/Lieyuan621/)：网站前端UI美化
- [@逻辑元LogicalByte](https://space.bilibili.com/688411531)：宣发支持
- [@ZeroAsh](https://github.com/Deliay)：网站语音数据/反向索引数据支持

项目由[CloudFlare](https://www.cloudflare.com/)提供部署支持，并由[EdgeOne](https://cloud.tencent.com/product/teo)提供免费的国内CDN支持

项目使用的AI工具有（按照使用先后顺序排序）：

- [Deepseek](https://www.deepseek.com/): v4-pro, v4.1-flash
- [Xiaomi-Mimo](https://mimo.mi.com/): v2.5
- [ChatGPT](https://chatgpt.com/)：5.6-luna, 5.6-sol, 6-astra, 6.1-sol, 6.1-terra, 6.2-sol, 6.2-astra

## 免责声明

本项目是玩家同好项目，与鹰角网络、Gryphline 官方无关。所有商标归各自权利方所有。

项目中的游戏配置、运行数据和相关图片版权归鹰角网络及相关权利方所有。本项目仅供学习、交流和研究，不得用于侵犯权利方权益或其他非法用途。

项目开发中使用了 AI 工具辅助编程，数据和实现可能存在错误，请以游戏内实际表现为准。

项目代码采用 [GNU Affero General Public License v3.0](./LICENSE)。
