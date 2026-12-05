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

const usageExpectations = {
    ko: ['탭', '창', '전체 화면', '필요하다면', '옵션이 보일 때만'],
    en: ['tab', 'window', 'whole screen', 'To include system audio', 'if the picker offers it'],
    ja: ['タブ', 'ウィンドウ', '画面全体', '必要な場合', '表示されたとき'],
    zh: ['标签页', '窗口', '整个屏幕', '如果也要录制', '有音频共享选项时'],
};
for (const [language, terms] of Object.entries(usageExpectations)) {
    test(language + ' visible steps do not require exposing the whole screen or sharing audio', () => {
        const { Usage } = JSON.parse(readFileSync(new URL('../src/messages/' + language + '.json', import.meta.url), 'utf8'));
        for (const term of terms) assert.ok(Usage.step2_desc.includes(term), term);
    });
}
