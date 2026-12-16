import assert from 'node:assert/strict';
import {after,before,test} from 'node:test';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const useTool=createRequire(import.meta.url);
const {build}=useTool('esbuild');
const {chromium}=useTool('playwright');
const postcss=useTool('postcss');
const tailwind=useTool('tailwindcss');
const root=fileURLToPath(new URL('../',import.meta.url));
let browser, script, css;
before(async()=>{
  const result=await build({
    stdin:{resolveDir:root,loader:'tsx',contents:`
      import React from 'react';
      import {createRoot} from 'react-dom/client';
      import {NextIntlClientProvider} from 'next-intl';
      import App from './src/components/ScreenRecorderApp';
      createRoot(document.querySelector('#fixture')).render(
        <NextIntlClientProvider locale={window.fixture.locale} messages={window.fixture.messages} timeZone="UTC"><App /></NextIntlClientProvider>);
    `},
    jsx:'automatic',platform:'browser',bundle:true,minify:true,write:false,
    define:{'process.env.NODE_ENV':'"production"'}
  });
  script=result.outputFiles[0].text;
  const from=fileURLToPath(new URL('../src/app/globals.css',import.meta.url));
  css=(await postcss([tailwind(fileURLToPath(new URL('../tailwind.config.ts',import.meta.url)))]).process(readFileSync(from,'utf8'),{from})).css;
  browser=await chromium.launch({headless:true,channel:process.env.RECORDER_BROWSER_CHANNEL || undefined});
});
after(async()=>{await browser?.close();});

for (const [locale,width] of [['ko',320],['en',390],['ja',320],['zh',390]]) {
  test(`${locale} at ${width}: cancellation stops capture requests; each retry needs a click`,async()=>{
    const messages=JSON.parse(readFileSync(new URL(`../src/messages/${locale}.json`,import.meta.url),'utf8'));
    const context=await browser.newContext({locale,viewport:{width,height:820},offline:true,reducedMotion:'reduce'});
    try {
      const page=await context.newPage();
      page.setDefaultTimeout(4000);
      await page.setContent('<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="fixture"></div></body></html>');
      await page.evaluate(data=>{
        window.fixture=data;
        window.requests=[];
        Object.defineProperty(window,"localStorage",{value:{getItem:key=>key==='recorder_countdown_duration'?'10':null,setItem:()=>{},removeItem:()=>{}}});
        const failures=['NotAllowedError','OverconstrainedError','NotAllowedError'];
        Object.defineProperty(navigator,'mediaDevices',{value:{
          enumerateDevices:async()=>[],
          getDisplayMedia:async options=>{
            window.requests.push(typeof options.video);
            const failure=failures.shift();
            if (window.requests.length===1) await new Promise(resolve=>{window.finishFirstCapture=resolve;});
            if (failure) throw new DOMException('synthetic boundary',failure);
            const canvas=document.createElement('canvas');
            canvas.width=64; canvas.height=48;
            const frame=canvas.getContext('2d');
            frame.fillRect(0,0,64,48);
            const stream=canvas.captureStream(0);
            window.testTrack=stream.getVideoTracks()[0];
            const timer=setInterval(()=>{if(window.testTrack.readyState==='ended'){clearInterval(timer);return;}frame.fillRect(0,0,32,24);window.testTrack.requestFrame();},40);
            return stream;
          },
          getUserMedia:async()=>{throw new Error('No microphone or camera requested by the fixture');}
        }});
      },{locale,messages});
      await page.addStyleTag({content:css});
      await page.addScriptTag({content:script});
      const start=page.getByRole('button',{name:messages.Hero.start_recording,exact:true});
      await start.focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction(()=>typeof window.finishFirstCapture==='function');
      const pending=page.locator('button[aria-busy="true"]');
      assert.equal(await pending.getAttribute('aria-disabled'),'true');
      assert.equal(await pending.evaluate(button=>button===document.activeElement),true);
      await page.keyboard.press('Enter');
      assert.deepEqual(await page.evaluate(()=>window.requests),['object']);
      await page.evaluate(()=>window.finishFirstCapture());
      await start.waitFor({timeout:3000});
      const alert=page.getByRole('alert');
      assert.equal(await alert.textContent(),messages.Hero.capture_cancelled);
      assert.equal(await start.evaluate(button=>button===document.activeElement),true);

      await page.keyboard.press('Enter');
      await start.waitFor({timeout:3000});
      assert.equal(await alert.textContent(),messages.Hero.capture_basic_retry);
      assert.deepEqual(await page.evaluate(()=>window.requests),['object','object']);
      await start.click();
      await start.waitFor({timeout:3000});
      assert.equal(await alert.textContent(),messages.Hero.capture_cancelled);
      assert.deepEqual(await page.evaluate(()=>window.requests),['object','object','boolean']);

      await start.click();
      const cancel=page.getByRole('button',{name:'Cancel',exact:true});
      await cancel.waitFor({timeout:5000});
      assert.equal(await alert.count(),0);
      await cancel.click();
      await start.waitFor();
      assert.equal(await page.evaluate(()=>window.testTrack.readyState),'ended');
      assert.deepEqual(await page.evaluate(()=>window.requests),['object','object','boolean','boolean']);
    } finally {await context.close();}
  });
}

for (const locale of ['en','ko','ja','zh']) test(`${locale}: offline recording can pause, stop and produce a downloadable video`,async()=>{
  const messages=JSON.parse(readFileSync(new URL(`../src/messages/${locale}.json`,import.meta.url),'utf8'));
  const context=await browser.newContext({offline:true,viewport:{width:768,height:820}});
  try {
    const page=await context.newPage();
    await page.setContent('<div id="fixture"></div>');
    await page.evaluate(({locale,messages})=>{
      window.fixture={locale,messages};
      Object.defineProperty(window,'localStorage',{value:{
        getItem:key=>key==='recorder_countdown_duration'?'1':null,setItem:()=>{},removeItem:()=>{}
      }});
      Object.defineProperty(navigator,'mediaDevices',{value:{
        enumerateDevices:async()=>[],
        getDisplayMedia:async()=>{
          const canvas=document.createElement('canvas');
          canvas.width=80; canvas.height=60;
          const paint=canvas.getContext('2d');
          const stream=canvas.captureStream(0);
          const [track]=stream.getVideoTracks();
          window.testTrack=track;
          let n=0;
          const timer=setInterval(()=>{
            if(track.readyState==='ended'){clearInterval(timer);return;}
            paint.fillStyle=n++%2?'red':'blue';
            paint.fillRect(0,0,80,60);
            track.requestFrame();
          },40);
          return stream;
        }
      }});
    },{locale,messages});
    await page.addStyleTag({content:css});
    await page.addScriptTag({content:script});
    const start=page.getByRole('button',{name:messages.Hero.start_recording,exact:true});
    await start.click();
    const action=name=>page.getByRole('button',{name,exact:true});
    const stop=action(messages.Hero.stop_recording);
    await stop.waitFor({timeout:6500});
    const recording=page.getByText(messages.Hero.recording_in_progress,{exact:true});
    await recording.waitFor();
    await action(messages.Hero.pause_recording).click();
    await page.getByText(messages.Hero.recording_paused,{exact:true}).waitFor();
    await action(messages.Hero.resume_recording).click();
    await recording.waitFor();
    // Allow enough frames for the actual browser encoder, not a stub recorder.
    await page.waitForTimeout(400);
    await stop.click();
    const saved=page.getByRole('link',{name:messages.Hero.download_video,exact:true});
    await saved.waitFor({timeout:5000});
    const file=await saved.evaluate(async link=>{
      const blob=await (await fetch(link.href)).blob();
      return {type:blob.type,size:blob.size,name:link.download};
    });
    assert.ok(file.size>0);
    assert.match(file.type,/^video\/(mp4|webm)/);
    assert.ok(file.name.endsWith(file.type.includes('mp4')?'.mp4':'.webm'));
    assert.equal(await page.evaluate(()=>window.testTrack.readyState),'ended');
    const recordNew=page.getByRole('button',{name:messages.Hero.record_new,exact:true});
    const focused=locator=>locator.evaluate(el=>el===document.activeElement);
    await recordNew.press('Enter');
    const confirm=page.getByRole('alertdialog');
    await confirm.waitFor();
    assert.equal(await focused(confirm.getByRole('button').first()),true);
    await page.keyboard.press('Escape');
    await confirm.waitFor({state:'hidden'});
    assert.equal(await focused(recordNew),true);
    assert.equal(await saved.isVisible(),true);
    await recordNew.press('Enter');
    await page.keyboard.press('Enter');
    assert.equal(await focused(recordNew),true);
    assert.equal(await saved.isVisible(),true);
    await recordNew.press('Enter');
    await page.keyboard.press('Tab');
    assert.equal(await focused(confirm.getByRole('button').last()),true);
    await page.keyboard.press('Enter');
    await start.waitFor();
    assert.equal(await focused(start),true);
    assert.equal(await saved.count(),0);
  } finally {await context.close();}
});
