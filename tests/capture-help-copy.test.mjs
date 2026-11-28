import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const expectations = {
    ko: ['데스크톱', '화면 공유', '브라우저 탭', '녹화 영상과 녹음'],
    en: ['desktop', 'screen sharing', 'browser tab', 'Recorded video and audio'],
    ja: ['パソコン', '画面共有', 'ブラウザーのタブ', '録画した映像と音声'],
    zh: ['桌面', '屏幕共享', '浏览器标签页', '录制的视频和音频'],
};
for (const [language, [desktop, sharing, tab, recorded]] of Object.entries(expectations)) {
    test(`${language} guide states the supported capture scope without promising every browser`, () => {
        const { SEO } = JSON.parse(readFileSync(new URL(`../src/messages/${language}.json`, import.meta.url), 'utf8'));
        assert.ok(SEO.features.no_install_desc.includes(desktop));
        assert.ok(SEO.features.no_install_desc.includes(sharing));
        assert.ok(SEO.faq.q2.answer.includes(tab));
        assert.ok(SEO.features.privacy_desc.includes(recorded));
    });
}
