import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const file = new URL('../src/app/[locale]/page.tsx', import.meta.url);
const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    fileName: file.pathname,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const fragments = {
    ko: ['최근 녹화 최대 3개', '탭을 새로고침하거나 닫으면', '이미 다운로드한 파일은'],
    en: ['up to three recent recordings', 'Refreshing or closing the tab', 'does not delete files you already downloaded'],
    ja: ['直近3件まで', 'タブを再読み込みしたり閉じたりすると', 'ダウンロード済みのファイルは'],
    zh: ['最多保留最近三段录制', '刷新或关闭标签页', '不会删除已经下载的文件'],
};

for (const [locale, expected] of Object.entries(fragments)) {
    test(`${locale} rendered FAQ and JSON-LD explain what is lost on refresh and what remains a file`, async () => {
        const { SEO } = JSON.parse(readFileSync(new URL(`../src/messages/${locale}.json`, import.meta.url), 'utf8'));
        const translate = key => key.split('.').reduce((object, part) => object[part], SEO);
        const exported = {};
        runInNewContext(outputText, {
            exports: exported,
            require(id) {
                if (id === '../../components/ScreenRecorderApp') return { default: () => null };
                if (id === 'next-intl/server') return {
                    getTranslations: async ({ locale: actual }) => {
                        assert.equal(actual, locale);
                        return Object.assign(translate, { raw: translate });
                    },
                    setRequestLocale: actual => assert.equal(actual, locale),
                };
                return require(id);
            },
        });
        const html = renderToStaticMarkup(await exported.default({ params: Promise.resolve({ locale }) }));
        const [tag, encoded] = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
        const schema = JSON.parse(encoded);
        assert.equal(schema.inLanguage, locale);
        const relevant = schema.mainEntity.find(item => item.name === SEO.faq.q4.question);
        assert.ok(relevant);
        assert.equal(relevant.acceptedAnswer.text, SEO.faq.q4.answer);
        const visible = html.replace(tag, '');
        for (const text of expected) {
            assert.ok(visible.includes(text), text);
            assert.ok(relevant.acceptedAnswer.text.includes(text), text);
        }
    });
}
