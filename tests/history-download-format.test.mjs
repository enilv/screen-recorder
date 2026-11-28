import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const app = readFileSync(new URL('../src/components/ScreenRecorderApp.tsx', import.meta.url), 'utf8');
const js = ts.transpileModule(app, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
} }).outputText;
const effect = js.match(/\(0, react_1\.useEffect\)\(\(\) => \{(?=\s*if \(mediaBlobUrl\) \{\s*const newSession:?)\s*([\s\S]*?)\n    \}, \[mediaBlobUrl[^\]]*\]\);/)?.[1];
const downloadExpression = js.match(/download: (`recording-\$\{session\.id\}\.[^`]+`)/)?.[1];
assert.ok(effect && downloadExpression, 'actual history capture effect and download attribute');

test('a later MP4 recording must not change the filename of an earlier WebM recording', () => {
    let history = [];
    const context = {
        Date: class extends Date { static now() { return context.id; } },
        id: 100,
        mediaBlobUrl: 'blob:synthetic-webm',
        fileExtension: 'webm',
        setHistory: patch => { history = patch(history); },
    };
    vm.runInNewContext(effect, context);
    Object.assign(context, { id: 200, mediaBlobUrl: 'blob:synthetic-mp4', fileExtension: 'mp4' });
    vm.runInNewContext(effect, context);
    const names = Array.from(history, session => vm.runInNewContext(downloadExpression, { session, fileExtension: context.fileExtension }));
    assert.deepEqual(names, ['recording-200.mp4', 'recording-100.webm']);
    vm.runInNewContext(effect, context);
    assert.equal(history.length, 2);
});
