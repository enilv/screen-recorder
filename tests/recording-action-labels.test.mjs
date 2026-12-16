import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const app = read('../src/components/ScreenRecorderApp.tsx');
const expected = {
  en: ['Pause', 'Resume', 'Stop Recording', 'Recording Paused', 'Recording in progress...', 'Download video', 'Record New'],
  ko: ['일시 정지', '녹화 계속', '녹화 종료', '녹화 일시 정지', '녹화 중…', '영상 다운로드', '새로 녹화'],
  ja: ['一時停止', '録画を再開', '録画を終了', '録画を一時停止中', '録画中…', '動画をダウンロード', '新しく録画'],
  zh: ['暂停', '继续录制', '结束录制', '录制已暂停', '正在录制…', '下载视频', '重新录制'],
};
const keys = ['pause_recording', 'resume_recording', 'stop_recording', 'recording_paused', 'recording_in_progress', 'download_video', 'record_new'];
for (const [locale, labels] of Object.entries(expected)) {
  test(`${locale} provides localized recording, pause and follow-up actions`, () => {
    const { Hero } = JSON.parse(read(`../src/messages/${locale}.json`));
    assert.deepEqual(keys.map(key => Hero[key]), labels);
  });
}
test('active actions, visible status and result controls actually bind those translations', () => {
  for (const key of keys) assert.ok(app.includes(`t('${key}')`), key);
  assert.match(app, /aria-label=\{isPaused \? t\('resume_recording'\) : t\('pause_recording'\)\}/);
  assert.match(app, /aria-label=\{t\('stop_recording'\)\}/);
});
