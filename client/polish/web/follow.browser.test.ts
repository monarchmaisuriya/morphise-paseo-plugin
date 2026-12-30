import { execFile } from "node:child_process";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.PLAYWRIGHT_MODULE)("follows streaming per chat and mutes only inactive desktop guests", { timeout: 30000 }, async () => {
  const bundle = await build({ stdin: { resolveDir: __dirname, contents: `
    import { startSmoothScroll } from "./smooth-scroll";
    import { browserAudio } from "./browser-audio";
    Object.assign(window,{ startSmoothScroll, browserAudio });
  ` }, bundle: true, write: false });
  const runner = `const {chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch();
  try {
    const p=await browser.newPage();
    await p.setContent('<main></main>');
    await p.addScriptTag({content:require('node:fs').readFileSync(0,'utf8')});
    const result=await p.evaluate(async()=>{
      const main=document.querySelector("main");
      main.innerHTML=('<section><div data-testid="agent-chat-scroll" style="height:200px;overflow:auto"><div style="height:900px"></div></div><div data-testid="message-input-root"><div><div data-prompt-editor contenteditable="true"><p>message</p></div></div></div><button data-testid="scroll-to-bottom-button"></button></section>').repeat(2);
      const [first,second]=document.querySelectorAll('[data-testid=agent-chat-scroll]');
      const original=first.scrollTo;
      const stop=startSmoothScroll();
      const frame=()=>new Promise(r=>requestAnimationFrame(r));
      const enter=(i,opts={})=>document.querySelectorAll('[data-prompt-editor]')[i].dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,...opts}));
      const bottom=el=>el.scrollTo({top:el.scrollHeight,behavior:'auto'});
      first.scrollTop=600;bottom(first);await frame();
      const glides=first.scrollTop>600&&first.scrollTop<700;
      first.dispatchEvent(new WheelEvent('wheel'));first.scrollTop=80;await frame();
      const interrupted=first.scrollTop===80;
      enter(0);bottom(first);bottom(first);
      const held=first.scrollTop===80;
      document.querySelectorAll('button')[1].click();bottom(first);
      const independent=first.scrollTop===80;
      document.querySelector('[data-prompt-editor]').innerHTML='<p><br class="ProseMirror-trailingBreak"></p>';enter(0);
      const released=first.scrollTop===700;
      second.scrollTop=50;enter(1,{shiftKey:true});bottom(second);
      const modified=second.scrollTop===700;
      second.scrollTop=40;enter(1,{isComposing:true});bottom(second);
      const composing=second.scrollTop===700;
      second.scrollTop=20;enter(1);bottom(second);document.querySelectorAll('button')[1].click();bottom(second);
      const jump=second.scrollTop===700;
      stop();
      return {glides,interrupted,held,independent,released,modified,composing,jump,restored:first.scrollTo===original};
    });
    for(const [k,v] of Object.entries(result))assert.ok(v,k);
    await p.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await p.evaluate(()=>{const stop=startSmoothScroll(),el=document.querySelector('[data-testid=agent-chat-scroll]');el.scrollTop=600;el.scrollTo({top:900});stop();return el.scrollTop}),700);
    const audio=await p.evaluate(async()=>{
      const main=document.querySelector("main");
      main.innerHTML='<div data-testid="workspace-deck-entry-host:w"></div><div data-testid="workspace-deck-entry-host:x" style="display:none"></div>';
      const proto=Object.getPrototypeOf(document.createElement('webview'));
      proto.getWebContentsId=function(){return this.guest};
      proto.isAudioMuted=function(){return this.muted};
      proto.setAudioMuted=function(m){this.muted=m};
      const guests=[1,2,3,4,5].map(guest=>{const el=document.createElement('webview');Object.assign(el,{guest,muted:guest===3});el.dataset.paseoBrowserId=String(guest);main.append(el);return el});
      const states=()=>guests.map(e=>Number(e.muted)).join('');
      const listeners=new Set(),frames=[];
      let selected='1';
      const controller=browserAudio({paseo:{hosts:{list:async()=>({self:{serverId:"host"}})}},workspaceLayout:id=>({
        subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn)},
        get:()=>({panes:[{activeTabId:selected},{activeTabId:"4"}],tabs:(id==="w"?["1","2","3","4"]:["5"]).map(id=>({id,panelId:"paseo/browser",params:{browserId:id}}))})
      })});
      controller.setMode("workspaces-and-tabs");
      const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
      await tick();frames.push(states());
      selected="2";listeners.forEach(f=>f());await tick();frames.push(states());
      controller.setMode("workspaces");await tick();frames.push(states());
      main.children[0].style.display='none';main.children[1].style.display='block';await tick();frames.push(states());
      controller.setMode("never");frames.push(states(),listeners.size);
      controller.setMode("workspaces-and-tabs");await tick();guests[0].guest=100;
      controller.dispose();frames.push(states(),listeners.size);
      return frames;
    });
    assert.deepEqual(audio,['01101','10101','00101','11110','00100',0,'10100',0]);
    console.log("PASS");
  } finally {await browser.close()}
})()`;
  const result = await new Promise<string>((resolve,reject)=>{
    const child=execFile(process.execPath,["-e",runner],{timeout:25000},(err,out,stderr)=>err?reject(new Error(out+stderr)):resolve(out));
    child.stdin!.end(bundle.outputFiles[0].text);
  });
  expect(result).toContain("PASS");
});
