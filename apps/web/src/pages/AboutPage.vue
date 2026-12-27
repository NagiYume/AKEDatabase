<script setup>
import { ref, computed, onMounted } from "vue";
import BrandArtwork from "../BrandArtwork.vue";
import DevelopmentTimeline from "../about/DevelopmentTimeline.vue";

const t = window.akeI18n.scope("modules.about.sponsor");
const language = window.akeI18n.getLanguage();
const changelogLanguage = ["CH", "TC"].includes(language) ? "CH" : "EN";
const version = window.__akeBootstrapVersion?.appversion;
const versionLabel = window.akeI18n.t("modules.about.introduction.version", {
    version,
});
const sponsors = ref([]);
const status = ref("loading");
const statusText = computed(() =>
    t(status.value === "error" ? "loadFailed" : status.value),
);
onMounted(async () => {
    try {
        const response = await window.akeFetch(
            "/public/CH/about/sponsors.json",
        );
        if (!response.ok) throw new Error("HTTP " + response.status);
        sponsors.value = (await response.json())
            .filter(
                (sponsor) =>
                    !Array.isArray(sponsor.languages) ||
                    sponsor.languages.includes(language),
            )
            .sort(
                (a, b) =>
                    Number(b.money.replace(/^CNY\s+/, "")) -
                        Number(a.money.replace(/^CNY\s+/, "")) ||
                    (b.time || "").localeCompare(a.time || ""),
            );
        status.value = sponsors.value.length ? "" : "empty";
    } catch (error) {
        console.error(error);
        status.value = "error";
    }
});
</script>
<template>
    <div class="ake-ui-page ake-about" data-ake-module="about">
        <article class="ake-ui-page__content">
            <header
                class="ake-ui-section ake-about__hero"
                data-variant="surface"
            >
                <h1><BrandArtwork variant="horizontal" /></h1>
                <p
                    class="ake-about__tagline"
                    data-i18n="modules.about.introduction.tagline"
                >
                    《明日方舟：终末地》非官方数据查询与研究站
                </p>
                <p
                    class="ake-ui-page__summary"
                    data-i18n="modules.about.introduction.overview"
                >
                    查阅角色、武器、敌人、装备、物品、活动、副本、商店与档案，也可浏览游戏机制研究和实用工具。
                </p>
                <div class="ake-about__links">
                    <a
                        class="ake-ui-button"
                        href="https://github.com/NagiYume/AKEDatabase"
                        target="_blank"
                        rel="noopener"
                        data-i18n="modules.about.introduction.source"
                        >项目源码</a
                    >
                    <a
                        id="aboutChangelog"
                        class="ake-ui-button"
                        :href="
                            'https://github.com/NagiYume/AKEDatabase/blob/main/apps/web/public/public/' +
                            changelogLanguage +
                            '/tip.md'
                        "
                        target="_blank"
                        rel="noopener"
                        data-i18n="modules.about.introduction.changelog"
                        >更新日志</a
                    >
                    <span
                        id="aboutVersion"
                        class="ake-ui-muted"
                        :hidden="!version"
                        >{{ versionLabel }}</span
                    >
                </div>
            </header>

            <DevelopmentTimeline />

            <section class="ake-ui-section" data-variant="surface">
                <header class="ake-ui-section__header">
                    <h2
                        class="ake-ui-section__title"
                        data-i18n="modules.about.dataAccess.title"
                    >
                        数据调用
                    </h2>
                </header>
                <div class="ake-ui-section__body">
                    <p data-i18n="modules.about.dataAccess.description">
                        网站由静态 HTML、CSS 和 JavaScript
                        构建，游戏数据由独立数据域提供并随游戏更新。开发者可以查阅版本清单、JSON
                        与图片索引及调用示例。
                    </p>
                    <div class="ake-about__links">
                        <a
                            class="ake-ui-button"
                            href="https://github.com/NagiYume/AKEDatabase/blob/main/DATA_API.md"
                            target="_blank"
                            rel="noopener"
                            data-i18n="modules.about.dataAccess.guide"
                            >数据调用指南</a
                        >
                        <a
                            class="ake-ui-button"
                            href="https://data.akedata.wiki/"
                            target="_blank"
                            rel="noopener"
                            >data.akedata.wiki</a
                        >
                    </div>
                </div>
            </section>

            <section class="ake-ui-section" data-variant="surface">
                <header class="ake-ui-section__header">
                    <h2
                        class="ake-ui-section__title"
                        data-i18n="modules.about.partners.title"
                    >
                        数据合作
                    </h2>
                </header>
                <div class="ake-ui-section__body">
                    <p data-i18n="modules.about.partners.introduction">
                        AKEData 为以下工具和网站提供数据支持。
                    </p>
                    <ul
                        class="ake-ui-card-grid ake-about__list"
                        data-size="narrow"
                    >
                        <li class="ake-ui-card">
                            <a
                                href="https://bot.perlica.tech/"
                                target="_blank"
                                rel="noopener"
                                >Perlica Bot</a
                            >
                            <p data-i18n="modules.about.partners.perlicaBot">
                                QQ 机器人与《终末地》游戏助手。
                            </p>
                        </li>
                        <li class="ake-ui-card">
                            <a
                                href="https://github.com/Billtranscend/Priestess-QQbot"
                                target="_blank"
                                rel="noopener"
                                >Priestess QQbot<br />普瑞赛斯机器人</a
                            >
                            <p data-i18n="modules.about.partners.priestessQqbot">
                                面向《明日方舟：终末地》玩家群的开源 QQ 官方机器人。
                            </p>
                        </li>
                        <li class="ake-ui-card">
                            <a
                                href="https://opendfieldmap.cn/"
                                target="_blank"
                                rel="noopener"
                                data-i18n="modules.about.partners.atlasName"
                                >终末地地图集</a
                            >
                            <p data-i18n="modules.about.partners.endfieldAtlas">
                                《终末地》地图工具。
                            </p>
                        </li>
                        <li class="ake-ui-card">
                            <a
                                href="https://end.canmoe.com/"
                                target="_blank"
                                rel="noopener"
                                data-i18n="modules.about.partners.cepName"
                                >CEP 终末地基质规划器</a
                            >
                            <p data-i18n="modules.about.partners.cepPlanner">
                                基质、精锻和养成规划工具。
                            </p>
                        </li>
                        <li class="ake-ui-card">
                            <a
                                href="https://www.end-axis.com/"
                                target="_blank"
                                rel="noopener"
                                data-i18n="modules.about.partners.endaxisName"
                                >排轴终端 · Endaxis</a
                            >
                            <p data-i18n="modules.about.partners.endaxis">
                                排轴模拟器。
                            </p>
                        </li>
                        <li class="ake-ui-card">
                            <a
                                href="https://zmdlogs.com/"
                                target="_blank"
                                rel="noopener"
                                data-i18n="modules.about.partners.combatLogsName"
                                >终末地战斗日志</a
                            >
                            <p data-i18n="modules.about.partners.combatLogs">
                                战斗数据记录和竞速排行。
                            </p>
                        </li>
                        <li class="ake-ui-card">
                            <a
                                href="https://ef.yituliu.cn/"
                                target="_blank"
                                rel="noopener"
                                data-i18n="modules.about.partners.yituliuName"
                                >终末地一图流</a
                            >
                            <p data-i18n="modules.about.partners.yituliu">
                                材料价值、性价比和攒抽计算工具。
                            </p>
                        </li>
                    </ul>
                </div>
            </section>

            <section class="ake-ui-section" data-variant="surface">
                <header class="ake-ui-section__header">
                    <h2
                        class="ake-ui-section__title"
                        data-i18n="modules.about.sponsor.title"
                    >
                        赞助支持
                    </h2>
                </header>
                <div class="ake-ui-section__body">
                    <div class="ake-about__support">
                        <div>
                            <p data-i18n="modules.about.sponsor.purpose">
                                赞助将用于服务器维护、功能开发和内容创作。赞助名单由站点手动更新，如希望匿名，请在赞助时注明。
                            </p>
                            <p data-i18n="modules.about.sponsor.receiptNotice">
                                支付宝渠道无法稳定获取赞助者信息，如需署名或添加备注，请通过下方联系方式补充赞助截图。
                            </p>
                        </div>
                        <div class="ake-about__payments">
                            <figure>
                                <img
                                    src="/public/images/about/alipay.png"
                                    alt="支付宝赞赏码"
                                    data-i18n-alt="modules.about.sponsor.payment.alipayAlt"
                                    loading="lazy"
                                    decoding="async"
                                />
                                <figcaption
                                    data-i18n="modules.about.sponsor.payment.alipay"
                                >
                                    支付宝
                                </figcaption>
                            </figure>
                            <figure>
                                <img
                                    src="/public/images/about/wechat.png"
                                    alt="微信赞赏码"
                                    data-i18n-alt="modules.about.sponsor.payment.wechatAlt"
                                    loading="lazy"
                                    decoding="async"
                                />
                                <figcaption
                                    data-i18n="modules.about.sponsor.payment.wechat"
                                >
                                    微信
                                </figcaption>
                            </figure>
                        </div>
                    </div>
                    <div class="ake-about__sponsor-heading">
                        <h3 data-i18n="modules.about.sponsor.thanks">
                            感谢支持
                        </h3>
                        <small data-i18n="modules.about.sponsor.chargingNotice"
                            >b站充电以实际贝壳收益为准</small
                        >
                    </div>
                    <div
                        id="sponsorGrid"
                        class="ake-ui-card-grid ake-about__sponsor-grid"
                        data-size="narrow"
                    >
                        <div
                            v-if="status"
                            class="ake-ui-state"
                            :data-state="status"
                            data-density="compact"
                        >
                            {{ statusText }}
                        </div>
                        <article
                            v-for="(sponsor, i) in sponsors"
                            :key="i"
                            class="ake-ui-card ake-about__sponsor"
                        >
                            <header>
                                <h4 class="ake-about__sponsor-name">
                                    {{ sponsor.name }}
                                </h4>
                                <span
                                    class="ake-about__sponsor-amount"
                                    :data-rarity="sponsor.rarity || 1"
                                    >{{ sponsor.money }}</span
                                >
                            </header>
                            <small
                                v-if="sponsor.time || sponsor.method"
                                class="ake-about__sponsor-meta"
                            >
                                <time
                                    v-if="sponsor.time"
                                    :datetime="sponsor.time"
                                    >{{ sponsor.time }}</time
                                >
                                <span
                                    v-if="sponsor.method"
                                    >{{
                                        t(
                                            "payment." + sponsor.method,
                                            null,
                                            sponsor.method,
                                        )
                                    }}</span
                                >
                            </small>
                            <p class="ake-about__sponsor-remark">
                                {{ sponsor.content || t("noRemarks") }}
                            </p>
                        </article>
                    </div>
                </div>
            </section>

            <div class="ake-about__details">
                <section class="ake-ui-section" data-variant="surface">
                    <header class="ake-ui-section__header">
                        <h2
                            class="ake-ui-section__title"
                            data-i18n="modules.about.credits.title"
                        >
                            致谢
                        </h2>
                    </header>
                    <div class="ake-ui-section__body">
                        <dl class="ake-about__facts">
                            <dt>
                                <a
                                    href="https://github.com/moeyinlo/"
                                    target="_blank"
                                    rel="noopener"
                                    >@MoeYinLo</a
                                >
                            </dt>
                            <dd data-i18n="modules.about.credits.dataOps">
                                数据解析与运维
                            </dd>
                            <dt>
                                <a
                                    href="https://github.com/ZianTT/"
                                    target="_blank"
                                    rel="noopener"
                                    >@ZianTT</a
                                >
                            </dt>
                            <dd data-i18n="modules.about.credits.deployment">
                                网站部署及 Token 支持
                            </dd>
                            <dt>
                                <a
                                    href="https://github.com/Lieyuan621/"
                                    target="_blank"
                                    rel="noopener"
                                    >@Lieyuan621</a
                                >
                            </dt>
                            <dd data-i18n="modules.about.credits.frontend">
                                网站前端界面美化
                            </dd>
                            <dt>
                                <a
                                    href="https://space.bilibili.com/688411531"
                                    target="_blank"
                                    rel="noopener"
                                    >@逻辑元LogicalByte</a
                                >
                            </dt>
                            <dd data-i18n="modules.about.credits.outreach">
                                宣发支持
                            </dd>
                            <dt>
                                <a
                                    href="https://github.com/Deliay"
                                    target="_blank"
                                    rel="noopener"
                                    >@ZeroAsh</a
                                >
                            </dt>
                            <dd data-i18n="modules.about.credits.audio">
                                语音数据与反向索引数据支持
                            </dd>
                            <dt>
                                <a
                                    href="https://www.cloudflare.com/"
                                    target="_blank"
                                    rel="noopener"
                                    >Cloudflare</a
                                >
                            </dt>
                            <dd data-i18n="modules.about.credits.hosting">
                                部署支持
                            </dd>
                            <dt>
                                <a
                                    href="https://cloud.tencent.com/product/teo"
                                    target="_blank"
                                    rel="noopener"
                                    >EdgeOne</a
                                >
                            </dt>
                            <dd data-i18n="modules.about.credits.cdn">
                                国内 CDN 支持
                            </dd>
                        </dl>
                    </div>
                </section>

                <section class="ake-ui-section" data-variant="surface">
                    <header class="ake-ui-section__header">
                        <h2
                            class="ake-ui-section__title"
                            data-i18n="modules.about.contact.title"
                        >
                            联系方式
                        </h2>
                    </header>
                    <div class="ake-ui-section__body">
                        <p data-i18n="modules.about.contact.purpose">
                            欢迎反馈问题、提出功能建议或联系数据合作。
                        </p>
                        <dl class="ake-about__facts">
                            <dt>Bilibili</dt>
                            <dd>
                                <a
                                    href="https://space.bilibili.com/694452100"
                                    target="_blank"
                                    rel="noopener"
                                    >@渚汐奏梦</a
                                >
                            </dd>
                            <dt data-i18n="modules.about.contact.feedbackGroup">
                                用户反馈群
                            </dt>
                            <dd>1091817282</dd>
                            <dt data-i18n="modules.about.contact.email">邮箱</dt>
                            <dd>
                                <a href="mailto:contact@akedata.wiki"
                                    >contact@akedata.wiki</a
                                >
                            </dd>
                            <dt>GitHub</dt>
                            <dd>
                                <a
                                    href="https://github.com/NagiYume/AKEDatabase"
                                    target="_blank"
                                    rel="noopener"
                                    >NagiYume/AKEDatabase</a
                                >
                            </dd>
                        </dl>
                    </div>
                </section>
            </div>

            <section
                class="ake-ui-section ake-about__disclaimer"
                data-variant="surface"
            >
                <header class="ake-ui-section__header">
                    <h2
                        class="ake-ui-section__title"
                        data-i18n="modules.about.disclaimer.title"
                    >
                        免责声明
                    </h2>
                </header>
                <div class="ake-ui-section__body">
                    <p data-i18n="modules.about.disclaimer.affiliation">
                        本项目由玩家维护，与鹰角网络及 Gryphline
                        官方无关。游戏配置、运行数据、图片和商标归各自权利方所有，仅供学习、交流和研究。
                    </p>
                    <p data-i18n="modules.about.disclaimer.accuracy">
                        项目开发中使用了 AI
                        工具辅助编程，数据及实现可能存在错误，请以游戏内实际表现为准。
                    </p>
                    <a
                        href="https://github.com/NagiYume/AKEDatabase/blob/main/LICENSE"
                        target="_blank"
                        rel="noopener"
                        data-i18n="modules.about.disclaimer.license"
                        >项目代码采用 GNU AGPL v3.0</a
                    >
                </div>
            </section>
        </article>
    </div>
</template>
