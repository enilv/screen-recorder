import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const built = (file) => readFileSync(new URL('../.next/server/app/' + file, import.meta.url), 'utf8');
const routes = JSON.parse(readFileSync(new URL('../.next/routes-manifest.json', import.meta.url), 'utf8'));
assert.equal(routes.basePath, '/web-screen-recorder');
for (const lang of ['ko', 'en', 'ja', 'zh']) {
    const body = built(lang + '.html');
    assert.match(body, new RegExp('<html[^>]+lang="' + lang + '"'));
    const canonical = 'https://www.1daytools.com/' + (lang === 'en' ? '' : lang + '/') + 'web-screen-recorder';
    assert.ok(body.includes('<link rel="canonical" href="' + canonical + '"'), lang);
    const locales = JSON.parse(readFileSync(new URL('../src/messages/' + lang + '.json', import.meta.url), 'utf8'));
    const note = body.match(/<p id="capture-scope-note"[^>]*>([^<]+)<\/p>/)?.[1];
    assert.equal(note, locales.Usage.step2_desc, lang);
    assert.match(body, /aria-describedby="capture-scope-note"/);
    const faq = [...body.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
        .map(result => JSON.parse(result[1])).find(result => result['@type'] === 'FAQPage');
    const question = locales.SEO.faq.q4;
    assert.equal(faq.mainEntity.find(entry => entry.name === question.question).acceptedAnswer.text, question.answer, lang);
}
assert.ok(built('index.html').includes('NEXT_REDIRECT;replace;/en;307;'));
console.log('4 localized document languages, canonical URLs, capture notes and FAQ answers; default redirect and basePath retained');
