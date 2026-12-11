import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("adds projects from each tab of Morphise's Add project dialog, Independent included", { timeout: 60000 }, async () => {
  const root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import{AddProjectDialog}from'${root}/client/add-project-dialog';
const colors={surface0:'#181818',surface1:'#212121',surface2:'#2c2c2c',foreground:'#eeeeee',foregroundMuted:'#9a9a9a',border:'#333333',accent:'#4ade80',accentForeground:'#0b0b0b',statusWarning:'#ffcc66',statusDanger:'#ff8888'};
window.fixture={calls:[],opened:[],closed:0,projects:[],picked:'/Users/me/Picked'};window.paseoDesktop={dialog:{open:async()=>window.fixture.picked}};
function App(){const[open,setOpen]=React.useState(true);const[,force]=React.useState(0);window.fixture.rerender=()=>force(v=>v+1);return open?<AddProjectDialog theme={{appearance:'dark',colors}} compact={false} initialTab={window.fixture.tab} onClose={()=>{window.fixture.closed++;setOpen(false)}} openProject={ref=>window.fixture.opened.push(ref.id)}/>:null}
window.fixture.mount=(tab)=>{window.fixture.tab=tab;window.fixture.root?.unmount();window.fixture.root=createRoot(document.getElementById('root'));window.fixture.root.render(<App/>)};`;
  // The daemon and the project list as the dialog sees them. A registered project appears in the list a moment later.
  const client = `import React from'react';export const useSettings=()=>({status:'ready',values:{replaceDialog:true,defaultTab:'independent',location:''},revision:'1',saving:false,save:async()=>true});
export const useProjects=()=>{const[,f]=React.useState(0);React.useEffect(()=>{window.fixture.bump=()=>f(v=>v+1)},[]);return window.fixture.projects};
export const useRpc=c=>async input=>{const f=window.fixture;f.calls.push([c.name.split('.').pop(),input]);await new Promise(r=>setTimeout(r,20));
const later=id=>{setTimeout(()=>{f.projects=[...f.projects,{kind:'project',id,key:'local:'+id,hostId:'local'}];f.bump()},30);return id};
if(c.name.endsWith('.suggest'))return{home:'/Users/me',folders:input.query.startsWith('/')?[{path:'/Users/me/typed',name:'typed',added:false,repo:false}]:[{path:'/Users/me/Develop/pushowl-backend',name:'pushowl-backend',added:true,repo:true},{path:'/Users/me/Develop',name:'Develop',added:false,repo:false},{path:'/Users/me/Debug',name:'Debug',added:false,repo:true}].filter(x=>x.name.toLowerCase().includes(input.query.toLowerCase()))};
if(c.name.endsWith('.open')){if(input.path.includes('missing'))return{ok:false,error:'Directory not found.'};return{ok:true,projectId:later('prj_open'),path:input.path}}
if(c.name.endsWith('.clone'))return{ok:true,projectId:later('prj_clone'),path:'/x/web'};
if(c.name.endsWith('.new-folder'))return{ok:true,projectId:later('prj_folder'),path:'/x/'+input.name};
if(c.name.endsWith('independent-projects.create'))return{ok:true,project:{id:'a1b2c3d4e5f6',name:input.name,anchor:'/x/anchor',projectId:later('prj_independent'),members:[]}};
if(c.name.endsWith('add-member'))return input.source.includes('broken')?{ok:false,error:'not a Git repository'}:{ok:true,project:{}};
throw new Error('unexpected '+c.name)};`;
  const ui = `import React from'react';import{View,Text,TextInput,Pressable}from'react-native';export{TextInput};export const Icon=()=>null;
export const Modal=({title,open,onOpenChange,children})=>open?<View accessibilityRole="dialog" style={{width:640,borderRadius:16,borderWidth:1,borderColor:'#333',backgroundColor:'#181818'}}><View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:24,paddingVertical:18,borderBottomWidth:1,borderColor:'#333'}}><Text style={{color:'#eee',fontSize:16,fontWeight:'600'}}>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={()=>onOpenChange(false)}><Text style={{color:'#999'}}>X</Text></Pressable></View>{children}</View>:null;
Modal.Content=({children})=><View>{children}</View>;`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "client" ? client : ui, loader: "tsx", resolveDir: root }));
  } }] });
  const shots = process.env.MORPHISE_SCREENSHOTS ?? "";
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage({viewport:{width:760,height:720}});p.setDefaultTimeout(5000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setContent('<body style="margin:0;background:#0b0b0b;padding:40px"><div id="root"></div></body>');await p.addScriptTag({content:fs.readFileSync(0,'utf8')});
const f=()=>p.evaluate(()=>({calls:window.fixture.calls.filter(c=>c[0]!=='suggest'),opened:window.fixture.opened,closed:window.fixture.closed}));
const reset=async (tab='existing')=>{await p.evaluate(t=>{window.fixture.calls=[];window.fixture.opened=[];window.fixture.closed=0;window.fixture.projects=[];window.fixture.mount(t)},tab)};
await p.evaluate(()=>window.fixture.mount(undefined));await p.getByLabel('Project name',{exact:true}).waitFor();assert.equal(await p.getByRole('tab',{name:'Independent'}).getAttribute('aria-selected'),'true','The dialog opens on Independent by default');
await reset();
// Existing: the same tabs and order as Paseo's, folder rows, the first one active, Open project opens it.
assert.deepEqual(await p.getByRole('tab').allTextContents(),['Independent','Existing','Clone','New folder'],'Independent comes first');
await p.getByText('pushowl-backend',{exact:true}).waitFor();
assert.equal(await p.getByText('~/Develop/pushowl-backend',{exact:true}).count(),1,'Paths under home read with ~');assert.equal(await p.getByText('Added',{exact:true}).count(),1,'A folder that is already a project is tagged');assert.equal(await p.getByText('Projects',{exact:true}).count(),1);assert.equal(await p.getByText('Not added yet',{exact:true}).count(),1,'Projects and other folders are grouped');assert.equal(await p.getByRole('button',{name:'Go to project'}).count(),1,'The active added project reads Go to project');
${shots ? `await p.screenshot({path:'${shots}/add-project-existing.png'});` : ""}
await p.getByPlaceholder('Search folders, or type a path like ~/code').fill('deb');await p.waitForFunction(()=>!document.body.innerText.includes('pushowl-backend'));
await p.getByRole('button',{name:'Open project'}).click();await p.waitForFunction(()=>window.fixture.opened.length===1);
assert.deepEqual((await f()).calls,[['open',{path:'/Users/me/Debug'}]]);assert.deepEqual((await f()).opened,['prj_open']);assert.equal((await f()).closed,1,'The dialog closes once the project opens');
// A typed missing path shows Paseo's error in the footer and keeps the dialog open.
await reset();await p.getByPlaceholder('Search folders, or type a path like ~/code').fill('/Users/me/missing');await p.getByText('typed',{exact:true}).waitFor();
await p.getByRole('button',{name:'typed, ~/typed'}).click();await p.waitForFunction(()=>window.fixture.opened.length===1);
assert.deepEqual((await f()).calls,[['open',{path:'/Users/me/typed'}]],'A typed path lists its folders to open');
// Browse uses the desktop folder picker and opens what was picked.
await reset();await p.getByRole('button',{name:'Browse'}).first().click();await p.waitForFunction(()=>window.fixture.opened.length===1);
assert.deepEqual((await f()).calls,[['open',{path:'/Users/me/Picked'}]]);
// Clone: owner/repo enables Clone project; it clones into the location.
await reset();await p.getByRole('tab',{name:'Clone'}).click();
assert.equal(await p.getByRole('button',{name:'Clone project'}).isDisabled(),true);
await p.getByLabel('Repository',{exact:true}).fill('not a repo');await p.getByText('Use owner/repo, https://..., or git@host:owner/repo',{exact:true}).waitFor();await p.getByLabel('Repository',{exact:true}).fill('acme/web');await p.getByText('~/Develop/web',{exact:true}).waitFor().catch(()=>{});await p.getByLabel('Location').fill('~/Develop');await p.getByText('~/Develop/web',{exact:true}).waitFor();
await p.getByRole('button',{name:'Clone project'}).click();await p.waitForFunction(()=>window.fixture.opened.length===1);
assert.deepEqual((await f()).calls,[['clone',{repo:'acme/web',location:'~/Develop'}]]);
// New folder.
await reset();await p.getByPlaceholder('Search folders, or type a path like ~/code').focus();await p.keyboard.press((await p.evaluate(()=>/Mac/i.test(navigator.platform)))?'Meta+4':'Control+4');await p.getByLabel('Folder name').waitFor();
await p.getByLabel('Folder name').fill('a/b');await p.getByText('Use a plain folder name',{exact:true}).waitFor();assert.equal(await p.getByRole('button',{name:'Create project'}).isDisabled(),true);await p.getByLabel('Folder name').fill('fresh');await p.getByText('~/fresh',{exact:true}).waitFor();await p.getByRole('button',{name:'Create project'}).click();await p.waitForFunction(()=>window.fixture.opened.length===1);
assert.deepEqual((await f()).calls,[['new-folder',{name:'fresh',location:''}]]);
// Independent: a name and repositories by URL and by Browse; it creates the project, adds each, and opens it.
await reset('independent');await p.getByLabel('Project name',{exact:true}).waitFor();
await p.getByRole('checkbox',{name:'pushowl-backend, ~/Develop/pushowl-backend'}).waitFor();
assert.equal(await p.getByText('Add from your projects',{exact:true}).count(),1);
await p.getByRole('checkbox',{name:'pushowl-backend, ~/Develop/pushowl-backend'}).click();
assert.equal(await p.getByLabel('Repository 1',{exact:true}).inputValue(),'~/Develop/pushowl-backend','Picking a project fills the first empty repository, as ~/...');
assert.equal(await p.getByRole('checkbox',{name:'pushowl-backend, ~/Develop/pushowl-backend'}).getAttribute('aria-checked'),'true');
await p.getByRole('checkbox',{name:'Debug, ~/Debug'}).click();
assert.equal(await p.getByLabel('Repository 2',{exact:true}).inputValue(),'~/Debug','Picking another adds a row');
await p.getByRole('checkbox',{name:'pushowl-backend, ~/Develop/pushowl-backend'}).click();
assert.equal(await p.getByLabel('Repository 1',{exact:true}).inputValue(),'~/Debug','Unpicking removes it again');
await p.getByLabel('Filter your projects',{exact:true}).fill('deb');await p.waitForFunction(()=>!document.body.innerText.includes('pushowl-backend'));
await p.getByLabel('Filter your projects',{exact:true}).fill('');
await reset('independent');await p.getByLabel('Project name',{exact:true}).waitFor();
assert.equal(await p.getByRole('button',{name:'Create project'}).isDisabled(),true,'Needs a name and a repository');
await p.getByLabel('Project name',{exact:true}).fill('Checkout');await p.getByLabel('Repository 1',{exact:true}).fill('git@github.com:acme/api.git');
await p.getByRole('button',{name:'Add repository'}).click();await p.getByRole('button',{name:'Browse for repository 2'}).click();await p.waitForFunction(()=>document.querySelector('[aria-label="Repository 2"]').value==='/Users/me/Picked');
${shots ? `await p.screenshot({path:'${shots}/add-project-independent.png'});` : ""}
await p.getByLabel('Folder name for repository 2',{exact:true}).fill('api');await p.getByText('api is used twice',{exact:true}).waitFor();assert.equal(await p.getByRole('button',{name:'Create with 2 repositories'}).isDisabled(),true,'Two repositories cannot share a folder');await p.getByLabel('Folder name for repository 2',{exact:true}).fill('storefront');
await p.getByRole('button',{name:'Create with 2 repositories'}).click();await p.waitForFunction(()=>window.fixture.opened.length===1);
assert.deepEqual((await f()).calls.map(c=>c[0]),['create','add-member','add-member']);assert.deepEqual((await f()).calls.slice(1).map(c=>c[1].name),['api','storefront'],'Folder names are sent, defaulted from the source or as typed');assert.deepEqual((await f()).opened,['prj_independent']);
// A repository that fails stops there and says so, and the dialog stays open.
await reset('independent');await p.getByLabel('Project name',{exact:true}).fill('Broken');await p.getByLabel('Repository 1',{exact:true}).fill('/Users/me/broken');
await p.getByRole('button',{name:'Create project'}).click();await p.getByRole('alert').waitFor();
assert.match(await p.getByRole('alert').innerText(),/broken: not a Git repository/);assert.equal((await f()).closed,0);
assert.deepEqual(errors,[]);console.log('PASS add project dialog')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 55000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS add project dialog");
});
