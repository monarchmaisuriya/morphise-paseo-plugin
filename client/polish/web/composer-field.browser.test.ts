import { execFile } from "node:child_process";
import { build } from "esbuild";
import { expect, it } from "vitest";

// The message box as Paseo 0.23.2 draws it (composer/input/presentation.tsx, input.tsx and rich-text/engine).
const composer = '<div data-testid="message-input-root"><div><div><div id="box"><div><div id="row"><div><div data-prompt-editor contenteditable="true"><p></p></div></div><div id="hint">to focus</div></div></div><div id="toolbar"><button>Send</button></div></div></div></div></div>';

it.skipIf(!process.env.PLAYWRIGHT_MODULE)("styles and reads Paseo's rich-text message box, and adds image names at the caret", { timeout: 30000 }, async () => {
  const bundle = await build({ stdin: { resolveDir: __dirname, contents: `
    import { composerBox, composerField, fieldText, isLocked, COMPOSER_FIELD, COMPOSER_ROOT } from "./composer-field";
    import { tweaksCss } from "./tweaks";
    import { bindImageNames } from "./image-paste";
    import { polishPrefs } from "../../../shared/polish/prefs";
    import { setPrefs } from "../prefs";
    Object.assign(window, { composerBox, composerField, fieldText, isLocked, tweaksCss, COMPOSER_FIELD, COMPOSER_ROOT, bindImageNames, names: () => setPrefs(polishPrefs({ polish: { pasteImageNames: true } })) });
  ` }, bundle: true, write: false, plugins: [{ name: "rn", setup(b) {
    b.onResolve({ filter: /^react(-native)?$/ }, (a) => ({ path: a.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: 'module.exports={Platform:{OS:"web"},useSyncExternalStore(){},createContext(){}}', loader: "js" }));
  } }] });
  const runner = `const {chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch();try{const p=await browser.newPage();
await p.setContent(${JSON.stringify(composer)});
await p.addScriptTag({content:require('node:fs').readFileSync(0,'utf8')});
const result=await p.evaluate(()=>{
  const field=document.querySelector(COMPOSER_ROOT+' '+COMPOSER_FIELD),text=html=>{field.innerHTML=html;return fieldText(field)};
  const out={box:composerBox(field).id,row:field.parentElement.parentElement.id,inner:composerField(field.firstChild)===field,other:composerField(document.querySelector('#toolbar'))};
  out.empty=text('<p><br class="ProseMirror-trailingBreak"></p>');
  out.lines=text('<p>one</p><p><br class="ProseMirror-trailingBreak"></p><p>three<br>four</p>');
  out.pill=text('<p>see <span data-token-source="@a b.ts" contenteditable="false"><i>a b.ts</i></span> now</p>');
  const style=document.createElement('style');style.textContent=tweaksCss({composerContrast:true,composerDarkFill:'#010203',composerLightFill:'#010203'});document.head.append(style);
  out.fill=getComputedStyle(document.querySelector('#box')).backgroundColor;out.rowFill=getComputedStyle(document.querySelector('#row')).backgroundColor;
  out.open=isLocked(field);field.setAttribute('contenteditable','false');out.locked=isLocked(field);field.setAttribute('contenteditable','true');
  return out;
});
assert.deepEqual(result,{box:'box',row:'row',inner:true,other:null,empty:'',lines:'one\\n\\nthree\\nfour',pill:'see @a b.ts now',fill:'rgb(1, 2, 3)',rowFill:'rgba(0, 0, 0, 0)',open:false,locked:true});
// A real, trusted paste of an image from the clipboard.
await p.evaluate(()=>{window.inserted=[];names();const field=document.querySelector(COMPOSER_FIELD);field.innerHTML='<p>Look here</p>';bindImageNames(field,text=>inserted.push(text));field.addEventListener('paste',e=>e.preventDefault());
  field.focus();getSelection().collapse(field.firstChild.firstChild,4);
  // Playwright cannot put a file on the clipboard, so the handler gets the file list a picture's paste carries.
  Object.defineProperty(ClipboardEvent.prototype,'clipboardData',{get:()=>({files:[{type:'image/png',name:'shot.png'}]})});});
const paste=process.platform==='darwin'?'Meta+V':'Control+V';
await p.keyboard.press(paste);await p.waitForFunction(()=>inserted.length===1);
await p.evaluate(()=>{const f=document.querySelector(COMPOSER_FIELD);f.addEventListener('paste',()=>{f.firstChild.firstChild.data='Changed'},{once:true})});
await p.keyboard.press(paste);await p.waitForTimeout(100);
assert.deepEqual(await p.evaluate(()=>inserted),[' [shot.png] '],'a draft that changed meanwhile is left alone');
console.log('PASS composer field')}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 24000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS composer field");
});
