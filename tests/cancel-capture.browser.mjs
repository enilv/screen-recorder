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
  browser=await chromium.launch({headless:true});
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
        Object.defineProperty(window,"localStorage",{value:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}}});
        const failures=['NotAllowedError','OverconstrainedError','NotAllowedError'];
        Object.defineProperty(navigator,'mediaDevices',{value:{
          enumerateDevices:async()=>[],
          getDisplayMedia:async options=>{
            window.requests.push(typeof options.video);
            const failure=failures.shift();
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
      await start.click();
      await start.waitFor({timeout:3000});
      assert.deepEqual(await page.evaluate(()=>window.requests),['object']);
      const alert=page.getByRole('alert');
      assert.equal(await alert.textContent(),messages.Hero.capture_cancelled);

      await start.click();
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
