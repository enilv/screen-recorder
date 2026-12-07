import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const app = readFileSync(new URL('../src/components/ScreenRecorderApp.tsx', import.meta.url), 'utf8');
const source = app.match(/const getDevices = async \(\) => \{[\s\S]+?\n    \};/)?.[0];
assert.ok(source);

const device = id => ({ kind: 'audioinput', deviceId: id });
function fixture(savedMic) {
    let complete;
    let current = '';
    let visible = [];
    const pending = new Promise(resolve => { complete = resolve; });
    const refresh = vm.runInNewContext(source + '\ngetDevices', {
        navigator: { mediaDevices: { enumerateDevices: () => pending } },
        readPreference: () => savedMic,
        setAudioDevices: value => { visible = value; },
        setSelectedMic: choice => { current = typeof choice === 'function' ? choice(current) : choice; },
        selectedMic: current,
    });
    return { refresh, complete, select: value => { current = value; }, current: () => current, visible: () => visible };
}

test('late microphone discovery cannot overwrite a selection made while waiting', async () => {
    for (const choice of ['none', 'usb']) {
        const f = fixture('internal');
        const result = f.refresh();
        f.select(choice);
        f.complete([device('internal'), device('usb')]);
        await result;
        assert.equal(f.current(), choice);
        assert.equal(f.visible().length, 2);
    }
});

test('initial discovery restores a present saved microphone only', async () => {
    for (const [saved, expected] of [['internal', 'internal'], ['missing', 'none'], [null, 'none']]) {
        const f = fixture(saved);
        const result = f.refresh();
        f.complete([device('internal')]);
        await result;
        assert.equal(f.current(), expected);
    }
});
