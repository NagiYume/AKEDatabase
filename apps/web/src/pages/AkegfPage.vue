<script>
import { loadLibrary } from '../libraries.js'

export async function prepare() {
  await loadLibrary("/plugin/js/vendor/ajv-dist-8.17.1/ajv2020.min.js")
}
</script>

<script setup>
import { onMounted } from 'vue'

import initAkegf from '../runtime/akegf.js'

onMounted(() => {
  initAkegf()
})
</script>

<template>
<div class="ake-ui-directory" data-ake-module="akegf">
    <aside class="ake-ui-directory__sidebar">
        <nav class="ake-ui-directory__list" data-pages data-i18n-aria-label="modules.akegf.sections" aria-label="页面目录"></nav>
    </aside>
    <main class="ake-ui-directory__content">
        <article class="research-article">
            <form class="ake-ui-section akegf-validator" data-variant="surface" aria-labelledby="akegf-validator-title" hidden>
                <header class="ake-ui-section__header">
                    <h2 id="akegf-validator-title" class="ake-ui-section__title" data-i18n="modules.akegf.validator"></h2>
                </header>
                <div class="ake-ui-toolbar akegf-validator__controls">
                    <input type="file" accept=".json,application/json" hidden>
                    <button class="ake-ui-button ake-ui-button--secondary" type="button" data-choose-file
                        data-i18n="modules.akegf.fileInput"></button>
                    <label><span data-i18n="modules.akegf.importMode"></span>
                        <select class="ake-ui-control ake-ui-control--select" name="import-version">
                            <option value="" data-i18n="modules.akegf.diagnostics"></option>
                            <option value="v1.1">v1.1</option>
                            <option value="v1.2">v1.2</option>
                        </select>
                    </label>
                </div>
                <label class="akegf-validator__input">
                    <span data-i18n="modules.akegf.input"></span>
                    <textarea class="ake-ui-control" rows="8" spellcheck="false"></textarea>
                </label>
                <button class="ake-ui-button ake-ui-button--primary" type="submit" data-i18n="modules.akegf.check"></button>
                <div class="akegf-validator__result" data-validation-result aria-live="polite"></div>
            </form>
            <div class="article-content" data-document></div>
            <section class="article-content" data-key-directory hidden aria-labelledby="akegf-key-directory-title">
                <h2 id="akegf-key-directory-title" data-i18n="modules.akegf.keyDirectory.title"></h2>
                <div data-key-directory-content></div>
            </section>
            <div data-downloads hidden>
                <a class="ake-ui-button" download data-download="akegf-v1.2.schema.json" data-i18n="modules.akegf.schema"></a>
                <a class="ake-ui-button" download data-download="akegf-v1.1.schema.json" data-i18n="modules.akegf.unsignedSchema"></a>
                <a class="ake-ui-button" download data-download="example.json" data-i18n="modules.akegf.example"></a>
                <a class="ake-ui-button" download data-download="example-signed.json" data-i18n="modules.akegf.exampleSigned"></a>
            </div>
        </article>
    </main>
    <button type="button" class="ake-ui-directory__mobile-button" aria-expanded="false" aria-controls="akegf-pages" data-i18n="modules.akegf.sections"></button>
    <div id="akegf-pages" class="ake-ui-directory__mobile-overlay" aria-hidden="true" inert>
        <section class="ake-ui-directory__mobile-panel" role="dialog" aria-modal="true" aria-labelledby="akegf-mobile-directory-title">
            <header class="ake-ui-directory__mobile-header">
                <strong id="akegf-mobile-directory-title" data-i18n="modules.akegf.sections">页面目录</strong>
                <button class="ake-ui-icon-button" type="button" data-close
                    data-i18n-aria-label="modules.akegf.close" aria-label="关闭目录">&times;</button>
            </header>
            <nav class="ake-ui-directory__mobile-list" data-pages aria-labelledby="akegf-mobile-directory-title"></nav>
        </section>
    </div>
</div>
</template>
