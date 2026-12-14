import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const app = readFileSync(new URL('../src/components/ScreenRecorderApp.tsx', import.meta.url), 'utf8');
const hookSource = readFileSync(new URL('../src/hooks/useScreenRecorder.ts', import.meta.url), 'utf8');
const hookCode = ts.transpileModule(hookSource, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS
} }).outputText;
// The hook builds on the extracted package; load its TypeScript source into the same sandbox.
const packageDir = new URL('../packages/screen-recorder/src/', import.meta.url);
function loadRecorderPackage(context) {
    const modules = new Map();
    const load = file => {
        if (modules.has(file)) return modules.get(file).exports;
        const module = { exports: {} };
        modules.set(file, module);
        const { outputText } = ts.transpileModule(readFileSync(new URL(file, packageDir), 'utf8'), { compilerOptions: {
            target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS
        } });
        const factory = vm.runInContext(`(function (exports, require, module) {${outputText}\n})`, context);
        factory(module.exports, name => load(name.replace(/^\.\//, '').replace(/\.js$/, '.ts')), module);
        return module.exports;
    };
    return load('index.ts');
}
const start = app.match(/const handleStartRecording = async \(\) => \{([\s\S]+?)\n    \};/)?.[1];
const countdownSection = app.split('// Countdown effect - when it hits 0, begin actual recording', 2)[1];
const countdown = countdownSection?.match(/useEffect\(\(\) => \{([\s\S]*?)\}, \[countdown, beginRecording, previewStream\]\);/)?.[1];
assert.ok(start && countdown && app.includes('onClick={handleStartRecording}') && app.includes('onClick={stopRecording}'));
assert.ok(app.includes("t('start_recording')") && app.includes('role="alert"') && app.includes('href={mediaBlobUrl}'));

function makeHost(locale, fault, getUserMedia = async () => assert.fail("unexpected private microphone/camera request"), deferStop = false, waitForDisplay = async () => {}) {
    const { Hero } = JSON.parse(readFileSync(new URL(`../src/messages/${locale}.json`, import.meta.url), 'utf8'));
    const slots = [], displays = [], processed = [], attempts = [], outputs = [];
    let cursor = 0, count = 0, faultMode = fault, cleanup;
    const track = () => ({
        readyState:'live', stops:0, getSettings:()=>({width:96,height:64,frameRate:25}),
        stop(){ this.readyState='ended'; this.stops++; }
    });
    const stream = item => ({
        item, getVideoTracks:()=>[item], getAudioTracks:()=>[], getTracks:()=>[item], addTrack(){ assert.fail('no synthetic audio expected'); }
    });
    class Canvas {
        setWebcamStream(){}
        async startProcessing() { const value=track(); processed.push(value); return stream(value); }
        stopProcessing(){}
    }
    class Recorder {
        static isTypeSupported(type){ return type === 'video/mp4'; }
        constructor(source){ this.source=source; this.state='inactive'; }
        start() {
            attempts.push(this);
            if(faultMode) { faultMode=null; throw new DOMException('synthetic start failure','NotSupportedError'); }
            this.state='recording';
        }
        stop() {
            this.state='inactive';
            if (!deferStop) this.deliverStop();
        }
        deliverStop() {
            this.ondataavailable({ data:new Blob([new Uint8Array([1,2,3,4])],{type:'video/mp4'}) });
            this.onstop();
        }
    }
    const react = {
        useRef(initial){ const id=cursor++; return slots[id] ??= {current:initial}; },
        useState(initial){ const id=cursor++; if(!(id in slots)) slots[id]=initial;
            return [slots[id],value=>{ slots[id]=typeof value==='function' ? value(slots[id]) : value; }]; },
        useCallback(fn){ return fn; },
        useEffect(fn){ cleanup ??= fn(); },
    };
    const context = {
        exports:{}, console:{log(){},warn(){},error(){}}, Blob, DOMException, MediaRecorder:Recorder,
        navigator:{userAgent:'QA Test Chromium',mediaDevices:{
            async getDisplayMedia(){ const value=track(); displays.push(value); await waitForDisplay(); return stream(value); },
            getUserMedia,
        }},
        URL:{createObjectURL(blob){ outputs.push(blob); return `blob:synthetic-${outputs.length}`; }},
        require(name){
            if(name==='react') return react;
            if(name==='next-intl') return {useTranslations:()=>key=>Hero[key]};
            if(name.endsWith('CanvasProcessor')) return {CanvasProcessor:Canvas};
            if(name.includes('packages/screen-recorder/src')) return loadRecorderPackage(context);
            assert.fail(`Unexpected import ${name}`);
        },
    };
    vm.runInNewContext(hookCode, context);
    function render(){ cursor=0; return context.exports.useScreenRecorder(); }
    async function clickStart(selectedMic = 'none') {
        const state=render();
        const button={...state,selectedMic,recordingQuality:'low',customBitrate:0,
            prepareRequestRef:{current:false}};
        count++;
        await vm.runInNewContext(`(async()=>{${start}})()`,button);
    }
    function finishCountdown(){
        const state=render();
        vm.runInNewContext(`(function(){${countdown}})()`,{
            ...state,countdown:0,setCountdown(value){ assert.equal(value,null); }
        });
    }
    return {
        Hero,displays,processed,attempts,outputs,render,clickStart,finishCountdown,
        stop:()=>render().stopRecording(), clickCount:()=>count, unmount:()=>cleanup?.(),
    };
}

for (const locale of ['ko','en','ja','zh']) {
    test(`${locale}: rejected start closes the prepared streams and enables exactly one manual retry`,async()=>{
        const h=makeHost(locale,'rejected');
        await h.clickStart();
        assert.equal(h.attempts.length,0);
        assert.ok(h.render().previewStream && !h.render().isRecording && h.displays[0].readyState==='live');
        assert.doesNotThrow(()=>h.finishCountdown(),'the real countdown action must not throw out of React');
        assert.equal(h.attempts.length,1);
        assert.equal(h.render().error,h.Hero.capture_failed);
        assert.deepEqual([h.displays[0].stops,h.processed[0].stops],[1,1]);
        assert.ok(!h.render().previewStream && !h.render().isPreparing && !h.render().isRecording &&
            !h.render().mediaBlobUrl && h.outputs.length===0);
        h.finishCountdown(); // A late countdown for the released preview cannot request another capture.
        assert.equal(h.displays.length,1);
        assert.equal(h.attempts.length,1);
        await h.clickStart();
        assert.equal(h.clickCount(),2);
        h.finishCountdown();
        assert.equal(h.attempts.length,2);
        assert.equal(h.render().error,null);
        assert.equal(h.render().isRecording,true);
        h.stop();
        assert.equal(h.render().fileExtension,'mp4');
        assert.equal(h.render().mediaBlobUrl,'blob:synthetic-1');
        assert.equal(h.outputs[0].size,4);
        assert.deepEqual([h.displays[1].stops,h.processed[1].stops],[1,1]);
    });
}

test('if sharing silently ends before count zero, identify the ended source and release the preview',async()=>{
    const h=makeHost('en','ended');
    await h.clickStart();
    h.displays[0].readyState='ended'; // DOM ended callback has not reached React yet.
    assert.doesNotThrow(()=>h.finishCountdown());
    assert.equal(h.render().error,h.Hero.capture_ended);
    assert.equal(h.attempts.length,0,'an ended screen is never handed to the recorder');
    assert.ok(!h.render().previewStream && !h.render().mediaBlobUrl);
    assert.equal(h.processed[0].stops,1);
    assert.equal(h.displays.length,1);
});

for (const [kind, method, state] of [
    ['microphone', 'toggleMic', 'isMicEnabled'],
    ['camera', 'toggleFaceCam', 'isFaceCamEnabled'],
]) {
    test(`a late ${kind} grant after Stop releases only its own stream`, async () => {
        const pending = [];
        const h = makeHost('en', null, () => new Promise(resolve => pending.push(resolve)));
        await h.clickStart();
        const late = h.render()[method]();
        h.stop();
        await h.clickStart();
        const fresh = h.render()[method]();
        const signal = () => ({stops:0, stop(){ this.stops++; }});
        const current = signal(), stale = signal();
        pending[1]({getTracks:()=>[current]});
        await fresh;
        assert.equal(h.render()[state],true);
        pending[0]({getTracks:()=>[stale]});
        await late;
        assert.equal(stale.stops,1);
        assert.equal(current.stops,0);
        assert.equal(h.render()[state],true);
        h.stop();
        assert.equal(current.stops,1);
    });
    test(`a late ${kind} denial cannot put an error into the next preview`, async () => {
        let deny;
        const h = makeHost('en', null, () => new Promise((_, reject) => { deny = reject; }));
        await h.clickStart();
        const late = h.render()[method]();
        h.stop();
        await h.clickStart();
        deny(new DOMException('synthetic permission denied','NotAllowedError'));
        await late;
        assert.equal(h.render().error,null);
        assert.equal(h.render()[state],false);
        assert.ok(h.render().previewStream);
        h.stop();
    });

}

test('browser ending capture during recorder finalization leaves the video and no spurious error', async () => {
    const h = makeHost('en', null, undefined, true);
    await h.clickStart();
    h.finishCountdown();
    const stopSharing = h.displays[0].onended;
    h.stop();
    stopSharing();
    h.attempts[0].deliverStop();
    assert.equal(h.outputs.length, 1);
    assert.equal(h.render().error, null);
    assert.equal(h.render().mediaBlobUrl, 'blob:synthetic-1');
});

test('a queued event for the retired display does not stop the next recording', async () => {
    const h = makeHost('en', null);
    await h.clickStart();
    h.finishCountdown();
    const staleStopSharing = h.displays[0].onended;
    h.stop();
    h.render().resetRecording();
    await h.clickStart();
    h.finishCountdown();
    staleStopSharing();
    assert.equal(h.attempts[1].state, 'recording');
    assert.equal(h.render().error, null);
    assert.equal(h.outputs.length, 1);
    h.stop();
    assert.equal(h.outputs.length, 2);
});

for (const locale of ['ko','en','ja','zh']) {
    for (const hasData of [false, true]) {
        test(`${locale}: a recorder interruption with ${hasData ? 'partial data' : 'no data'} ends cleanly and offers a fresh start`, async () => {
            const h = makeHost(locale, null);
            await h.clickStart();
            h.finishCountdown();
            const first = h.attempts[0];
            assert.equal(h.render().isRecording, true);
            first.state = 'inactive';
            const lateError = first.onerror;
            first.onerror?.({ error: new DOMException('synthetic internal failure', 'UnknownError') });
            if (hasData) first.deliverStop();
            else first.onstop();
            const reason = hasData ? 'capture_interrupted_partial' : 'capture_interrupted_empty';
            assert.equal(typeof h.render().error, 'string');
            assert.equal(h.render().error, h.Hero[reason]);
            assert.equal(h.render().isRecording, false);
            assert.equal(h.outputs.length, Number(hasData));
            if (hasData) assert.equal(h.render().mediaBlobUrl, 'blob:synthetic-1');
            assert.deepEqual([h.displays[0].stops, h.processed[0].stops], [1, 1]);
            assert.equal(h.clickCount(), 1, 'never retry permissions without an explicit click');

            h.render().resetRecording();
            await h.clickStart();
            h.finishCountdown();
            lateError?.({ error: new DOMException('stale failure', 'UnknownError') });
            assert.equal(h.render().error, null);
            assert.equal(h.render().isRecording, true);
            h.stop();
            assert.equal(h.outputs.length, Number(hasData) + 1);
        });
    }
}

test('browser isolation errors never publish prior or late recording data', async () => {
    const h = makeHost('en', null);
    await h.clickStart();
    h.finishCountdown();
    const recorder = h.attempts[0];
    recorder.ondataavailable({data: new Blob(['prior synthetic bytes'])});
    recorder.state = 'inactive';
    recorder.onerror({error: new DOMException('isolation changed', 'SecurityError')});
    recorder.deliverStop();
    assert.equal(h.outputs.length, 0);
    assert.equal(h.render().mediaBlobUrl, null);
    assert.equal(h.render().error, h.Hero.capture_interrupted_empty);
    assert.deepEqual([h.displays[0].stops,h.processed[0].stops],[1,1]);
});

test('a denied preselected microphone stays off and can be retried without stopping the screen preview', async () => {
    let attempts = 0;
    const denied = async () => {
        attempts++;
        throw new DOMException('microphone was not granted','NotAllowedError');
    };
    const h = makeHost('ko', null, denied);
    await h.clickStart('fixture-mic');
    assert.equal(attempts, 1);
    assert.ok(h.render().previewStream);
    assert.equal(h.render().isMicEnabled, false, 'requested mic does not mean an enabled mic');
    await h.render().toggleMic();
    assert.equal(attempts, 2, 'first tap retries permission instead of muting a missing mic');
    assert.equal(h.render().isMicEnabled, false);
    assert.ok(h.render().previewStream);
    h.finishCountdown();
    h.stop();
    assert.equal(h.outputs.length, 1);
});

for (const [chunkType, recorderType, expectedType, extension] of [
    ['video/webm;codecs=vp8', 'video/mp4', 'video/webm;codecs=vp8', 'webm'],
    ['', 'video/webm;codecs=vp9', 'video/webm;codecs=vp9', 'webm'],
    ['application/octet-stream', '', 'video/mp4', 'mp4'],
]) {
    test(`download extension follows the recording output: ${chunkType || recorderType || 'default'}`, async () => {
        const h = makeHost('en', null, undefined, true);
        await h.clickStart();
        h.finishCountdown();
        const recorder = h.attempts[0];
        recorder.mimeType = recorderType;
        h.stop();
        recorder.ondataavailable({data: new Blob([], {type: 'video/mp4'})});
        recorder.ondataavailable({data: new Blob(['video'], {type: chunkType})});
        recorder.onstop();
        assert.equal(h.outputs.length, 1);
        assert.equal(h.outputs[0].type, expectedType);
        assert.equal(h.render().fileExtension, extension);
    });
}

test('unmount stops an active capture without publishing a result from its late stop callback', async () => {
    const h=makeHost('en', null, undefined, true);
    await h.clickStart();
    h.finishCountdown();
    h.unmount();
    assert.deepEqual([h.displays[0].stops,h.processed[0].stops],[1,1]);
    assert.equal(h.attempts[0].state,'inactive');
    h.attempts[0].deliverStop();
    assert.equal(h.outputs.length,0);
});

test('unmount while choosing a display stops permission granted later without preparing a preview', async () => {
    let resolve;
    const waiting = new Promise(done=>{resolve=done;});
    const h=makeHost('en',null,undefined,true,()=>waiting);
    const preparing=h.clickStart();
    assert.equal(h.displays.length,1);
    h.unmount();
    resolve();
    await preparing;
    assert.equal(h.displays[0].stops,1);
    assert.equal(h.processed.length,0);
    assert.equal(h.outputs.length,0);
    assert.equal(h.render().previewStream,null);
});

test('unmount closes the prepared screen and a preselected microphone arriving later', async () => {
    let grant;
    const requested = new Promise(resolve => {
        grant = resolve;
    });
    let observed;
    const micPrompt = new Promise(resolve => { observed = resolve; });
    const h=makeHost('en',null,()=>{observed();return requested;},true);
    const preparing=h.clickStart('mic-fixture');
    await micPrompt;
    h.unmount();
    assert.deepEqual([h.displays[0].stops,h.processed[0].stops],[1,1]);
    const mic={stops:0,stop(){this.stops++;}};
    grant({getTracks:()=>[mic],getAudioTracks:()=>[mic]});
    await preparing;
    assert.equal(mic.stops,1);
    assert.equal(h.render().previewStream,null);
    assert.equal(h.outputs.length,0);
});

test('stopping sharing while the microphone prompt waits releases the preview and lets the start call finish', {timeout:1000}, async () => {
    let finishMic;
    let entered;
    const asking = new Promise(resolve => { entered = resolve; });
    const h = makeHost('en', null, () => {
        entered();
        return new Promise(resolve => { finishMic = resolve; });
    });
    const pending = h.clickStart('synthetic-mic');
    await asking;
    const display = h.displays[0];
    assert.equal(typeof display.onended, 'function', 'the selected display is already watched');
    display.onended();
    await pending;
    assert.equal(h.render().isPreparing, false);
    assert.equal(h.render().previewStream, null);
    assert.equal(h.render().error, h.Hero.capture_ended);
    assert.equal(h.processed[0].stops, 1);
    const microphone = { stops: 0, stop() { this.stops += 1; } };
    finishMic({ getTracks: () => [microphone] });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(microphone.stops, 1);
    assert.equal(h.render().isMicEnabled, false);
    await h.clickStart();
    assert.ok(h.render().previewStream);
    h.stop();
});

for (const action of ["stopRecording", "resetRecording"]) {
    test(`a synchronous browser stop failure still releases tracks on ${action}`, async () => {
        const h = makeHost("en", null);
        await h.clickStart();
        h.finishCountdown();
        const old = h.attempts[0];
        old.stop = () => { throw new DOMException("synthetic stop failure", "InvalidStateError"); };
        assert.doesNotThrow(() => h.render()[action]());
        assert.deepEqual([h.displays[0].stops, h.processed[0].stops], [1, 1]);
        assert.equal(h.render().previewStream, null);
        assert.equal(h.render().isRecording, false);
        assert.equal(h.render().error, action === "stopRecording" ? h.Hero.capture_interrupted_empty : null);
        old.deliverStop();
        assert.equal(h.outputs.length, 0);
        await h.clickStart();
        h.finishCountdown();
        h.stop();
        assert.equal(h.outputs.length, 1);
    });
}
