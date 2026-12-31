import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

// The checks the page runs, in the browser; `p` is the Playwright page.
const checks = String.raw`
const cardColor=(title)=>p.getByText(title,{exact:true}).evaluate((node)=>{for(let at=node;at;at=at.parentElement){const color=getComputedStyle(at).backgroundColor;if(color!=='rgba(0, 0, 0, 0)')return color;}});
const render=async(name,compact,scheme='dark',artifacts='none')=>{await p.evaluate(([n,c,s,a])=>{document.body.style.background=s==='light'?'#ffffff':'#141414';document.body.style.color=s==='light'?'#18181b':'#eeeeee';window.render(n,c,s,a);},[name,compact,scheme,artifacts]);};
const noOverflow=async(label)=>{
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'No sideways overflow: '+label);
  const crowded=await p.getByTestId('activities-card-header').evaluateAll(headers=>headers.flatMap(header=>{
    const frame=header.getBoundingClientRect();
    const pieces=[...header.querySelectorAll('[dir="auto"], [role="button"], [role="radio"]')].filter(node=>!node.querySelector('[dir="auto"], [role="button"], [role="radio"]')&&node.getBoundingClientRect().width>0);
    return pieces.some((node,index)=>{
      const a=node.getBoundingClientRect();
      return a.left<frame.left-1||a.right>frame.right+1||pieces.slice(index+1).some(peer=>{
        const b=peer.getBoundingClientRect();
        return Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
      });
    })?[header.innerText]:[];
  }));
  assert.deepEqual(crowded,[],'Card header items stay within their bounds and do not overlap: '+label);
};
for(const [width,compact] of [[390,true],[300,false],[1280,false]]){
  await p.setViewportSize({width,height:1100});
  await render('longHeader',compact);
  const fullCommand='cd /workspace/project && /opt/local/python3 -I -B licence-container.py';
  await p.waitForFunction(()=>!!window.fixture.emit);
  await p.evaluate(command=>window.fixture.emit({event:{type:'timeline',item:{type:'tool_call',name:'shell',status:'running',detail:{type:'shell',command}}}}),fullCommand);
  await p.getByTestId('activities-current-action').waitFor();
  assert.equal(await p.getByTestId('activities-full-action').count(),0);
  const disclosure=p.getByRole('button',{name:/^Show full title and activity:/});
  await disclosure.focus();await p.keyboard.press('Enter');
  assert.equal(await p.getByTestId('activities-full-action').innerText(),fullCommand,'full command retained beyond compact summary');
  assert.equal(await p.getByTestId('activities-current-action').count(),0,'the full command replaces its summary');
  assert.equal(await p.getByText('Finish the release: fix native tests, verify, commit, rebuild and sign, install with rollback, and publish after verification',{exact:true}).count(),1,'expanding does not repeat the title');
  await p.getByRole('button',{name:/^Hide activity details:/}).click();
  await disclosure.click();
  await p.evaluate(()=>window.fixture.emit({event:{type:'timeline',item:{type:'user_message',text:'again'}}}));
  await p.evaluate(command=>window.fixture.emit({event:{type:'timeline',item:{type:'tool_call',name:'shell',status:'running',detail:{type:'shell',command}}}}),fullCommand);
  await disclosure.waitFor();assert.equal(await p.getByTestId('activities-full-action').count(),0,'same command in a new request does not reopen details');
  const largeCommand=Array.from({length:80},(_,i)=>'echo line-'+i).join('\n');
  await p.evaluate(command=>window.fixture.emit({event:{type:'timeline',item:{type:'tool_call',name:'shell',status:'running',detail:{type:'shell',command}}}}),largeCommand);
  await disclosure.click();
  assert.equal(await p.getByTestId('activities-full-action').innerText(),largeCommand);
  assert.ok((await p.getByTestId('activities-header').boundingBox()).height<220,'expanded details do not enlarge the fixed header');
  await noOverflow('expanded long command '+width);
  await p.getByRole('button',{name:/^Hide activity details:/}).click();
  await noOverflow('clean header '+width);
  await render('crowdedHeaders',compact);
  const prsHeader=p.getByRole('button',{name:/^Hide Pull requests, 17 of 17 merged/});
  await prsHeader.waitFor();
  assert.equal(await prsHeader.evaluate(header=>{
    const [title,summary]=header.querySelectorAll('div[dir="auto"]');
    const a=title.getBoundingClientRect(),b=summary.parentElement.getBoundingClientRect();
    return (b.top>=a.bottom-1||b.left>=a.right+2)&&summary.scrollWidth<=summary.clientWidth+1;
  }),true,'PR title and full summary fit without overlap at '+width+' px');
  await noOverflow('crowded headers '+width);
  await render('shortHeader',compact);
  await p.getByRole('heading',{name:'Morphise',exact:true}).waitFor();
  assert.equal(await disclosure.count(),0,'a short title without more activity has nothing to expand');
  await render('oldsteps',compact);
  await p.getByText('No current steps',{exact:true}).waitFor();
  const recorded=p.getByRole('button',{name:'View previous steps',exact:true});
  await recorded.waitFor();
  assert.ok(await recorded.evaluate(node=>parseFloat(getComputedStyle(node.querySelector('[dir="auto"]')).fontSize)<16),'disclosure uses secondary text size');
  if(compact){const target=await recorded.boundingBox();assert.ok(target.height>=44&&target.width>=44,'history touch target is 44px');}
  assert.equal(await p.getByRole('progressbar').count(),0,'no previous progress in the default view');
  assert.equal(await p.getByText('Earlier project port',{exact:true}).count(),0,'source prompt is hidden by default');
  if(process.env.MORPHISE_SCREENSHOTS)await p.screenshot({path:process.env.MORPHISE_SCREENSHOTS+'/steps-previous-'+width+'.png'});
  assert.equal(await p.getByText('Earlier project port (not finished)',{exact:true}).count(),0,'old steps start collapsed');
  await recorded.focus();await p.keyboard.press('Enter');
  await p.getByText('Earlier project port (not finished)',{exact:true}).waitFor();
  assert.equal(await p.getByRole('progressbar').count(),0,'old progress is not current progress');
  assert.equal(await p.getByText(/Recorded 2026-/).count(),0,'no raw timestamp');
  await p.getByRole('button',{name:'Task list details',exact:true}).click();
  await p.getByText('Earlier project port',{exact:true}).waitFor();
  if(compact){const target=await p.getByRole('button',{name:'Hide task list details',exact:true}).boundingBox();assert.ok(target.height>=44&&target.width>=44,'details touch target is 44px');}
  await p.evaluate(()=>{window.replaceStepContent();window.fixture.emit({event:{type:'rewind'}})});
  await p.getByRole('button',{name:'View previous steps',exact:true}).waitFor();
  await p.getByRole('button',{name:'View previous steps',exact:true}).click();
  await p.getByRole('button',{name:'Task list details',exact:true}).waitFor();
  await p.getByRole('button',{name:'Task list details',exact:true}).click();
  assert.equal(await p.getByText(/2026-12-25T/).count(),0,'date is human-readable');
  await p.evaluate(()=>{window.replacePreviousSteps('replacement-source');window.fixture.emit({event:{type:'rewind'}})});
  await p.getByRole('button',{name:'View previous steps',exact:true}).waitFor();
  assert.equal(await p.getByText('Earlier project port (not finished)',{exact:true}).count(),0,'replacement list resets expansion in place');
  await p.getByRole('button',{name:'View previous steps',exact:true}).click();
  await p.getByRole('button',{name:'Task list details',exact:true}).waitFor();
  assert.equal(await p.getByText('Earlier project port',{exact:true}).count(),0,'replacement source details reset in place');
  await p.evaluate(()=>window.replacePreviousSteps('old-request'));
  await p.getByText('Dropped branch (cancelled)',{exact:true}).waitFor();
  assert.equal(await p.getByText(/Earlier project port \(running\)/).count(),0,'chat activity cannot mark an old task running');
  await noOverflow('recorded steps '+width);
  await p.evaluate(()=>{window.fixture.stepsSupport={status:'unavailable',reason:'Steps updates are blocked by this provider tool policy.'}});await render('slack',compact);await p.getByText('Steps updates are blocked by this provider tool policy.',{exact:true}).waitFor();await p.evaluate(()=>{window.fixture.stepsSupport=null});
  await render('unknownsteps',compact);await p.getByText('Saved steps',{exact:true}).waitFor();assert.equal(await p.getByText('No current steps',{exact:true}).count(),0);await p.getByRole('button',{name:'View saved steps',exact:true}).click();await p.getByText('Saved task',{exact:true}).waitFor();
  await render('partialsteps',compact);await p.getByText('Step history incomplete',{exact:true}).waitFor();assert.equal(await p.getByText('No current steps',{exact:true}).count(),0);
  await render('chat',compact,'dark','mixed');await p.getByRole('button',{name:'Open artifact Workspace report',exact:true}).waitFor();
  assert.equal(await p.getByRole('button',{name:'Open artifact Other workspace report',exact:true}).count(),0);
  assert.equal(await p.getByRole('button',{name:'Open artifact Unknown workspace report',exact:true}).count(),0);
  await render('native',compact);
  await p.waitForFunction(()=>window.fixture.history && window.fixture.emit);
  await p.evaluate(()=>{
    const call=(callId,subAgentType,status)=>({type:'tool_call',callId,status,name:'Sub-agent',detail:{type:'sub_agent',subAgentType,description:'private worker instructions'}});
    window.fixture.emit({event:{type:'timeline',item:call('a','Voicechat','completed')}});
    window.fixture.history({entries:[{item:call('b','Bench','running')},{item:call('a','Voicechat','running')}]});
    window.fixture.history=null;
  });
  await p.getByText('Voicechat',{exact:true}).waitFor();
  await p.getByText('Bench',{exact:true}).waitFor();
  assert.equal(await p.getByText('Voicechat',{exact:true}).count(),1);
  assert.equal(await p.getByText('Subagent calls',{exact:true}).count(),1);
  await p.getByText('Completed',{exact:true}).first().waitFor();
  await p.getByText('Last reported running',{exact:true}).waitFor();
  assert.equal(await p.getByText('Swarm',{exact:true}).count(),0);
  assert.equal(await p.getByText('private worker instructions',{exact:true}).count(),0);
  assert.equal(await p.getByRole('button',{name:'Open board'}).count(),0);
  await noOverflow('provider activity '+width);
  await render('successCalls',compact,'light');
  const summary=p.getByRole('button',{name:'Show Subagent calls, 3 completed'});
  await summary.waitFor();
  assert.equal(await p.getByText('Reviewprefer',{exact:true}).count(),0);
  await summary.focus();await p.keyboard.press('Enter');
  await p.getByText('Reviewprefer',{exact:true}).waitFor();
  assert.equal(await p.getByText('Completed',{exact:true}).count(),0);
  await p.keyboard.press('Space');await summary.waitFor();
  await p.evaluate(()=>window.fixture.emit({event:{type:'timeline',item:{type:'tool_call',callId:'fail',status:'failed',detail:{type:'sub_agent',subAgentType:'Check'}}}}));
  await p.getByRole('button',{name:'Show Subagent calls, 1 failed · 3 more'}).waitFor();
  assert.equal(await p.getByText('Check',{exact:true}).count(),0);
  await noOverflow('history '+width);
  await render('offlineCalls',compact);
  await p.getByText('Stopped',{exact:true}).first().waitFor();
  assert.equal(await p.getByText('Subagent calls',{exact:true}).count(),0,'no invented history after a failed read');
  assert.equal(await p.getByRole('button',{name:'Open Offline chat'}).count(),0);
  await p.getByText('Offline chat',{exact:true}).waitFor();
  await render('longPr',compact);
  const longPr=p.getByRole('button',{name:/^Open acme\/morphise-paseo-plugin-with-a-long-name pull request 12345/});
  await longPr.waitFor();
  assert.equal(await longPr.getByText('#12345',{exact:true}).count(),1,'the number is outside the truncating title');
  const title=longPr.getByText('morphise-paseo-plugin-with-a-long-name',{exact:true});
  const nameBox=await title.boundingBox(),numberBox=await longPr.getByText('#12345',{exact:true}).boundingBox();
  assert.ok(numberBox.x>=nameBox.x+nameBox.width-1&&numberBox.x-nameBox.x-nameBox.width<=6&&numberBox.x+numberBox.width<=width,'number stays beside the title');
  assert.equal(await title.evaluate(el=>el.scrollWidth>el.clientWidth&&getComputedStyle(el).textOverflow==='ellipsis'),width<400);
  assert.ok(await longPr.getByText('#12345',{exact:true}).evaluate(el=>el.scrollWidth<=el.clientWidth),'number is fully visible');
  await render('merged',compact);await p.getByRole('button',{name:/^Open acme\/web pull request/}).first().waitFor();
  assert.equal(await p.getByText('Merged',{exact:true}).count(),0,'all merged is stated once in the header');
  assert.ok(await p.getByText('6 of 6 merged',{exact:true}).evaluate(el=>parseFloat(getComputedStyle(el.parentElement).borderRadius)>0),'merged count stays in the header pill');
  await p.getByRole('button',{name:'Show all 6 pull requests'}).click();
  assert.equal(await p.getByRole('button',{name:/^Open acme\/web pull request/}).count(),6);
  await noOverflow('merged '+width);
  await render('slack',compact);await p.getByText('Remove worktrees after merge?',{exact:true}).waitFor();
  const replyInChat=p.getByRole('button',{name:'Go to question in chat',exact:true});
  const beforeReply=await p.evaluate(()=>({sent:window.fixture.sent,dismissed:window.fixture.dismissed}));
  await p.evaluate(()=>{
    const timeline=id=>'<div data-testid="workspace-pane-'+id+'"><div data-testid="agent-chat-scroll" style="height:150px;overflow:auto"><div style="height:400px"></div><div data-history-row-id="a1" data-message-id="a1">Original agent reply</div><div style="height:300px"></div></div></div>';
    document.body.insertAdjacentHTML('beforeend','<div id="jump-fixture" style="position:fixed;left:0;bottom:0;width:150px;pointer-events:none">'+timeline('other')+timeline('target')+'</div>');
  });
  await replyInChat.focus();await p.keyboard.press('Enter');
  await p.locator('[data-testid="workspace-pane-target"] [data-morphise-question-source]').waitFor();
  assert.deepEqual(await p.evaluate(()=>({agent:window.fixture.opened.at(-1),otherScroll:document.querySelector('[data-testid="workspace-pane-other"] [data-testid="agent-chat-scroll"]').scrollTop})),{agent:'chat',otherScroll:0});
  assert.ok(await p.locator('[data-testid="workspace-pane-target"] [data-testid="agent-chat-scroll"]').evaluate(el=>el.scrollTop>300));
  await p.locator('[data-testid="workspace-pane-target"] [data-testid="agent-chat-scroll"]').evaluate(el=>{
    const row=el.querySelector('[data-message-id="a1"]');row.removeAttribute('data-morphise-question-source');row.removeAttribute('data-message-id');
    el.scrollTop=0;
    const mountAtTail=()=>{if(el.scrollTop>450){row.setAttribute('data-message-id','a1:segment:latest');el.removeEventListener('scroll',mountAtTail)}};
    el.addEventListener('scroll',mountAtTail);
  });
  await replyInChat.click();await p.locator('[data-testid="workspace-pane-target"] [data-morphise-question-source]').waitFor();
  assert.deepEqual(await p.evaluate(()=>({sent:window.fixture.sent,dismissed:window.fixture.dismissed})),beforeReply);
  await p.evaluate(()=>{document.getElementById('jump-fixture').remove();window.fixture.opened=[]});
  for(const text of ['Needs you · 1','Steps','1 of 3 done','Pull requests','Ready to paste','Started from','History','1 turn','Artifacts','Fixed it','Fix (reported in progress)','web','#42','Slack reply','Fix login']) await p.getByText(text,{exact:true}).first().waitFor();
  assert.equal(await p.getByText(/acme\.slack\.com/).count(),0,'Started from starts folded');await p.getByRole('button',{name:/^Show Started from/}).click();await p.getByText(/acme\.slack\.com/).first().waitFor();
  await p.getByRole('button',{name:/^Open acme\/web pull request 42/}).click();assert.deepEqual(await p.evaluate(()=>window.fixture.links.slice(-1)),['https://github.com/acme/web/pull/42']);
  assert.equal(await p.getByText('Failed commands',{exact:false}).count(),0,'no Failed commands block without failures');
  await noOverflow('slack '+width);
  await render('prompt',compact);await p.getByText(/^Pull requests/).waitFor({state:'detached'});await p.getByText('Started from',{exact:true}).waitFor();assert.equal(await p.getByText(/^Needs you/).count(),0,'no Needs you block when nothing needs you');assert.equal(await replyInChat.count(),0);await noOverflow('prompt '+width);
  await render('readonly',compact);await p.getByText(/Read only/).waitFor();await p.getByText('RCA',{exact:true}).waitFor();assert.equal(await p.getByText(/^Pull requests/).count(),0);
  await render('quickfix',compact);await p.getByText('npm run lint',{exact:true}).waitFor();await p.getByText('exit 2',{exact:true}).waitFor();assert.equal(await p.getByRole('button',{name:'Copy command',exact:true}).count(),0,'a failure is one line until it is pressed');assert.equal(await p.getByRole('button',{name:/^(Hide|Show) Steps/}).count(),0);await p.getByRole('button',{name:/^Hide Failed commands/}).waitFor();assert.equal(await p.getByRole('button',{name:/^Hide Failed commands/}).evaluate((node)=>getComputedStyle(node).outlineOffset),'-2px','a card cuts off a focus ring drawn outside its header');await noOverflow('quickfix '+width);
  await render('question',compact);await p.getByText('Want a write-up?',{exact:true}).waitFor();assert.equal(await p.getByRole('button',{name:/^(Hide|Show) Steps/}).count(),0);for(const gone of [/^Pull requests/,/^Failed commands/,/^Ready to paste/]) assert.equal(await p.getByText(gone).count(),0,String(gone));
  await render('working',compact);await p.getByTestId('activities-header').getByText(/^Working( · |$)/).waitFor();await p.getByText('Build (reported in progress)',{exact:true}).waitFor();assert.equal(await p.getByText(/^Needs you/).count(),0);
  const info=p.getByRole('button',{name:'Task list details',exact:true});await info.waitFor();
  assert.equal(await info.innerText(),'','details is an icon, not another text row');
  {const a=await info.boundingBox(),b=await p.getByRole('button',{name:/^Hide Steps/}).boundingBox();assert.ok(Math.abs(a.y+a.height/2-b.y-b.height/2)<=2,'info shares the Steps header');if(compact)assert.ok(a.width>=44&&a.height>=44,'info keeps a touch-sized target');}
  await info.focus();await p.keyboard.press('Enter');await p.getByText('From this request',{exact:true}).waitFor();await p.getByText('Build (reported in progress)',{exact:true}).waitFor();
  await p.evaluate(()=>window.replaceCurrentSteps(true));await p.getByText('No current steps',{exact:true}).waitFor();
  await p.evaluate(()=>window.replaceCurrentSteps(false));await info.waitFor();assert.equal(await p.getByText('From this request',{exact:true}).count(),0,'clearing and restoring a list does not reopen its details');
  await info.click();await p.getByText('From this request',{exact:true}).waitFor();
  await p.getByRole('button',{name:'Hide task list details',exact:true}).click();
  await p.getByRole('button',{name:/^Hide Steps/}).click();await p.getByText('Build (reported in progress)',{exact:true}).waitFor({state:'detached'});
  await info.click();await p.getByText('From this request',{exact:true}).waitFor();assert.equal(await p.getByText('Build (reported in progress)',{exact:true}).count(),0,'details do not reopen the list');
  await p.getByRole('button',{name:'Hide task list details',exact:true}).click();await noOverflow('minimal step details '+width);
  {const box=await info.boundingBox();await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.mouse.move(box.x+box.width/2,box.y+120,{steps:6});assert.equal(await p.getByTestId('activities-drop-line').count(),0,'info is not a drag handle');await p.mouse.up();}
  await render('stages',compact);for(const text of ['10 of 12 done','1 cancelled · 1 failed',/ · Last tests passed · 3 file changes$/,'1 of 2 merged · 2 repos','Merged','Changes requested','Not merged','Evidence','Queue depth before and after the fix','Failed commands']) await p.getByText(text,{exact:true}).waitFor();
  const taskHeader=p.getByRole('button',{name:/^Hide Tasks, 10 of 12 done/});
  const headerLayout=button=>{const [title,badgeText]=button.querySelectorAll('div[dir="auto"]');const badge=badgeText.parentElement;const center=e=>{const r=e.getBoundingClientRect();return r.top+r.height/2};const style=getComputedStyle(badge);return {aligned:Math.abs(center(title)-center(badge))<=1,height:badge.getBoundingClientRect().height,background:style.backgroundColor,radius:style.borderRadius}};
  const tasksBadge=await taskHeader.evaluate(headerLayout),evidenceBadge=await p.getByRole('button',{name:'Hide Evidence, 2',exact:true}).evaluate(headerLayout);
  assert.deepEqual(tasksBadge,evidenceBadge,'Tasks and Evidence use the same inline badge layout');assert.equal(tasksBadge.aligned,true);
  await taskHeader.click();await p.getByText('1 cancelled · 1 failed',{exact:true}).waitFor({state:'detached'});await p.getByRole('button',{name:/^Show Tasks, 10 of 12 done/}).click();await p.getByText('1 cancelled · 1 failed',{exact:true}).waitFor();
  assert.equal(await p.getByText('CI failed',{exact:true}).count(),2,'where it stands, and its stage');assert.equal(await p.getByText('Approved',{exact:true}).count(),0,'a merged pull request is one line');await p.getByRole('button',{name:'Show stages of web #42',exact:true}).click();await p.getByText('Approved',{exact:true}).waitFor();await p.getByRole('button',{name:'Hide stages of web #42',exact:true}).click();
  await p.getByRole('button',{name:'Show failed command npm run migrate, exit 1',exact:true}).click();await p.getByText('Error: registry not loaded',{exact:true}).waitFor();
  assert.equal(await p.getByText('Stage step 3',{exact:true}).count(),0,'the list stays folded');const step=await p.getByText('Stage step 2',{exact:true}).boundingBox(),next=await p.getByText('Stage step 7',{exact:true}).boundingBox(),fail=await p.getByText('npm run migrate',{exact:true}).boundingBox();assert.ok(fail.y>step.y&&fail.y<next.y,'the failure sits under the step it happened in');
  await p.getByRole('button',{name:'Open acme/api pull request 9: Open, CI failed, Changes requested, Not merged',exact:true}).waitFor();await p.getByRole('button',{name:'Open Queue depth before and after the fix',exact:true}).click();assert.deepEqual(await p.evaluate(()=>window.fixture.links.slice(-1)),['https://app.datadoghq.com/logs?query=x']);
  await noOverflow('stages '+width);if(process.env.MORPHISE_SCREENSHOTS)await p.screenshot({path:process.env.MORPHISE_SCREENSHOTS+'/activities-stages-'+width+'.png',fullPage:true});
  await render('busy',compact);await p.getByText('3 of 5 merged · 3 repos',{exact:true}).waitFor();await p.getByRole('heading',{name:/Failed commands/}).getByRole('button',{name:'Show Failed commands, 4',exact:true}).waitFor();assert.equal(await p.getByText('npx tsc --noEmit',{exact:true}).count(),0,'failures of earlier turns start folded');
  const prsInOrder=await p.getByRole('button',{name:/^Open .* pull request/}).evaluateAll((nodes)=>nodes.map((node)=>node.getAttribute('aria-label').match(/request (\d+)/)[1]));assert.equal(prsInOrder[0],'6870','the open one comes first');for(const button of await p.getByRole('button').all()){const box=await button.boundingBox();assert.ok(box.height>=(compact?28:24),'a target big enough to press');}
  await noOverflow('busy '+width);if(process.env.MORPHISE_SCREENSHOTS)await p.screenshot({path:process.env.MORPHISE_SCREENSHOTS+'/activities-busy-'+width+'.png',fullPage:true});
  await render('markdown',compact);await p.getByText('grep -n colour craft.md',{exact:true}).waitFor();for(const text of ['git merge --ff-only origin/main','rmdir …/worktrees','fatal: Not possible to fast-forward, aborting.','Merge #244 and run npm test?','Make the Activities panel readable']) await p.getByText(text,{exact:true}).waitFor();
  await p.getByText('Bottom line: All six items are done, and 0.209.0 is released. Nothing else needs you unless the revi…',{exact:true}).waitFor();await p.getByText('Implementation: a calmer panel Bottom line: the new layout is built',{exact:true}).waitFor();await p.getByRole('button',{name:/^Show Started from/}).click();
  assert.doesNotMatch(await p.evaluate(()=>document.body.innerText.replace('no raw ** marks','')),/\*\*|##|\]\(/,'no Markdown marks are shown');assert.equal(await p.getByRole('button',{name:/^Show turn: Implementation/}).count(),0,'a turn without a stored reply does not open');
  if(process.env.MORPHISE_SCREENSHOTS){await p.screenshot({path:process.env.MORPHISE_SCREENSHOTS+'/activities-markdown-'+width+'.png',fullPage:true});}
  await p.getByRole('button',{name:/^Show turn: Bottom line/}).click();await p.getByRole('heading',{name:'What changed',exact:true}).waitFor();assert.equal(await p.locator('[data-markdown] table').count(),1,'an opened reply is drawn as in the chat');assert.equal(await p.getByText(/commands? failed/).count(),0,'the header does not repeat what a card says');assert.equal(await p.getByText(/exit 2/).count(),0,'a folded failure shows its error line, not its exit code');await p.getByRole('button',{name:/^Show failed command grep/}).click();await p.getByText(/^cd \/Users\/me\/\.claude\/skills\/orchestrator\s+grep/).waitFor();await noOverflow('markdown '+width);
  if(process.env.MORPHISE_SCREENSHOTS)await p.screenshot({path:process.env.MORPHISE_SCREENSHOTS+'/activities-markdown-open-'+width+'.png',fullPage:true});
  await render('uncommitted',compact);const remove=p.getByRole('button',{name:/^Remove worktree/});await remove.waitFor();assert.equal(await remove.getAttribute('aria-disabled'),'true');await p.getByText(/^It has uncommitted files/).waitFor();await noOverflow('uncommitted '+width);
  await render('questions',compact);await p.getByRole('button',{name:'Name this chat',exact:true}).waitFor();await p.getByRole('radio',{name:'Answer 1.0',exact:true}).click();await p.getByText('1 of 2 picked',{exact:true}).waitFor();await noOverflow('questions '+width);if(process.env.MORPHISE_SCREENSHOTS)await p.screenshot({path:process.env.MORPHISE_SCREENSHOTS+'/activities-questions-'+width+'.png',fullPage:true});
  await render('finished',compact);await p.getByText('Review cleanup?',{exact:true}).waitFor();await noOverflow('cleanup prompt '+width);if(process.env.MORPHISE_SCREENSHOTS)await p.screenshot({path:process.env.MORPHISE_SCREENSHOTS+'/cleanup-prompt-'+width+'.png'});await p.getByRole('button',{name:'Review',exact:true}).click();await p.getByText('Close out',{exact:true}).waitFor();for(const text of [/2 commits are not pushed/,/Files git ignores/,/1 other chat in it closes too/]) await p.getByText(text).waitFor();await noOverflow('finished '+width);if(process.env.MORPHISE_SCREENSHOTS)await p.screenshot({path:process.env.MORPHISE_SCREENSHOTS+'/activities-finished-'+width+'.png',fullPage:true});
  await render('leftovers',compact);for(const text of [/^Branch feature\/export stays/,/^It has uncommitted files, .*src\/export\.ts/,'feature/export-first-try',/^Its main is 7 commits behind/]) await p.getByText(text,{exact:typeof text==='string'}).waitFor();
  const [keepBox,removeBox,warningBox]=await Promise.all([p.getByRole('button',{name:'Keep export-draft',exact:true}).boundingBox(),p.getByRole('button',{name:'Remove worktree: export-draft',exact:true}).boundingBox(),p.getByText(/^It has uncommitted files, .*src\/export\.ts/).boundingBox()]);
  assert.equal(keepBox.y,removeBox.y,'Keep and Remove worktree share an action row at '+width+' px');
  assert.ok(warningBox.y>=removeBox.y+removeBox.height,'The removal warning stays below the actions');
  await noOverflow('leftovers '+width);if(process.env.MORPHISE_SCREENSHOTS)await p.screenshot({path:process.env.MORPHISE_SCREENSHOTS+'/activities-leftovers-'+width+'.png',fullPage:true});
  for(const text of ['Session stats','92.1M tokens','Cache hit','99.1%','Model 27m 28s','Tools 14m 00s']) await p.getByText(text,{exact:true}).waitFor();{const title=await p.getByText('Session stats',{exact:true}).boundingBox(),total=await p.getByText('92.1M tokens',{exact:true}).boundingBox();assert.ok(Math.abs(title.y+title.height/2-total.y-total.height/2)<=2&&total.x>=title.x+title.width,'the token total shares the header row: '+JSON.stringify({title,total}))}for(const label of ['Turns 15','Steps 245','First token 5.0 s','Speed 86 t/s']) await p.getByLabel(label,{exact:true}).waitFor();{const [first,last]=await Promise.all(['Turns 15','Speed 86 t/s'].map(l=>p.getByLabel(l,{exact:true}).boundingBox()));assert.equal(last.y,first.y,'the four readings share one row')}await p.getByRole('button',{name:'Open the Stats panel',exact:true}).click();assert.deepEqual(await p.evaluate(()=>window.fixture.panels.at(-1)),['stats',{workspaceId:'w1',agentId:'chat'}]);
  await p.evaluate(()=>{window.fixture.delayActivity=true});
  await render('chat',compact,'dark','some');assert.equal(await p.getByText('Now',{exact:true}).count(),0);assert.equal(await p.getByText('Now release it',{exact:true}).count(),0);await p.getByText('8 turns · 1 decision',{exact:true}).waitFor();
  await p.waitForFunction(()=>!!window.fixture.activityHistory);
  await p.evaluate(()=>{window.fixture.emit({event:{type:'timeline',item:{type:'assistant_message',text:'Working'}}});window.fixture.activityHistory({entries:[{item:{type:'tool_call',name:'Bash',status:'running',detail:{type:'shell',command:'npm run build'}}}]});window.fixture.delayActivity=false;window.fixture.activityHistory=null});
  await p.getByTestId('activities-current-action').waitFor();
  assert.equal(await p.getByText('Next',{exact:true}).count(),0);
  assert.equal(await p.getByText('Nothing needed. The agent is working.',{exact:true}).count(),0);
  assert.equal(await p.getByText('Working',{exact:true}).first().evaluate(el=>getComputedStyle(el.parentElement).backgroundColor),'rgba(0, 0, 0, 0)','status has no pill');
   for(const text of ['Timeline','Files changed','2 · 1 new','export.ts','page.tsx',/^New · /,/^Edited · /,'Asked Should I release it now?','Answered Now release it']) await p.getByText(text,{exact:true}).waitFor();
   for(const label of [/^Working \d+m$/,'Waiting on you 18m','Idle 25m']) await p.getByLabel(label,{exact:true}).waitFor();
   const totals=p.getByTestId('activities-timeline-totals');
   const rows=await totals.locator(':scope > [aria-label]').evaluateAll(elements=>elements.map(row=>({right:row.lastElementChild.getBoundingClientRect().right,top:row.getBoundingClientRect().top})));
   assert.equal(rows.length,4,'all four timeline totals stay visible');
   assert.ok(rows.every((row,index)=>Math.abs(row.right-rows[0].right)<1&&(!index||row.top>rows[index-1].top)),'durations share one right edge in distinct rows');
   const range=p.getByRole('radiogroup',{name:'Timeline range',exact:true});assert.equal(await range.getByRole('radio',{name:'24h',exact:true}).isChecked(),true);await range.getByRole('radio',{name:'1h',exact:true}).click();await p.getByRole('img',{name:/^Last 1 hour:/}).waitFor();await p.getByRole('button',{name:'Show timeline details',exact:true}).click();await p.getByTestId('activities-timeline-details').getByText(/local time/).waitFor();await p.getByRole('button',{name:'Hide timeline details',exact:true}).click();assert.equal(await p.getByTestId('activities-timeline-details').count(),0);await range.getByRole('radio',{name:'24h',exact:true}).click();
  {const made=await p.getByText('export.ts',{exact:true}).boundingBox(),edited=await p.getByText('page.tsx',{exact:true}).boundingBox();assert.ok(made.y<edited.y,'the latest change is listed first');}
  if(process.env.MORPHISE_SCREENSHOTS)await p.screenshot({path:process.env.MORPHISE_SCREENSHOTS+'/activities-timeline-'+width+'.png'});
  await p.getByRole('button',{name:'Show only the 1 decision',exact:true}).click();assert.equal(await p.getByText('Try the other library',{exact:true}).count(),0,'only turns that ended on a question stay');await p.getByRole('button',{name:/^Show turn: Add an export/}).waitFor();await p.getByRole('button',{name:'Show every turn',exact:true}).click();await p.getByText('Try the other library',{exact:true}).waitFor();if(process.env.MORPHISE_SCREENSHOTS)await p.screenshot({path:process.env.MORPHISE_SCREENSHOTS+'/activities-insights-'+width+'.png',fullPage:true});
  await p.getByText('Running npm run build',{exact:true}).waitFor();
  assert.equal(await p.getByTestId('activities-current-action').innerText(),'Running npm run build');
  await p.evaluate(()=>{window.fixture.activityEntries=[];window.fixture.emit({event:{type:'rewind'}})});
  await p.getByTestId('activities-current-action').waitFor({state:'detached'});
  await p.evaluate(()=>{window.fixture.activityEntries=null;window.fixture.emit({event:{type:'subscription_restored'}})});
  await p.getByText('Running npm run build',{exact:true}).waitFor();
  await p.evaluate(()=>window.fixture.emit({event:{type:'timeline',item:{type:'tool_call',name:'paseo_morphise_steps_update',status:'running',detail:{type:'unknown'}}}}));
  await p.getByTestId('activities-current-action').waitFor({state:'detached'});
  assert.equal(await p.getByRole('button',{name:/^Show turn: Now release/}).count(),0,'the running turn is not in the history');await p.evaluate(()=>window.fixture.emit({event:{type:'timeline',item:{type:'tool_call',name:'Bash',status:'running',detail:{type:'shell',command:'cd /w && npm test'}}}}));await p.getByText('Running npm test',{exact:true}).waitFor();await p.evaluate(()=>window.fixture.emit({event:{type:'timeline',item:{type:'tool_call',name:'Bash',status:'completed',detail:{type:'shell',command:'cd /w && npm test'}}}}));await p.getByText('Ran npm test',{exact:true}).waitFor();
  await p.getByText('3 file changes · 1 step finished',{exact:true}).waitFor();await p.getByText('35m',{exact:true}).first().waitFor();await p.getByText('Stopped',{exact:true}).waitFor();assert.equal(await p.getByText('Write the export',{exact:true}).count(),1);await p.getByRole('button',{name:/^Show turn: Add an export/}).click();assert.equal(await p.getByText('Write the export',{exact:true}).count(),2,'an opened turn lists the steps it finished');
  assert.equal(await p.getByText('Question 3',{exact:true}).count(),0);await p.getByRole('button',{name:'Show all 8 turns',exact:true}).click();await p.getByRole('button',{name:/^Show turn: Question 5/}).click();await p.getByRole('heading',{name:'Reply of 2026-12-24T07:00:00Z',exact:true}).waitFor();
  await p.getByRole('button',{name:/^Show turn: Question 1/}).click();await p.getByText(/^The reply is no longer kept here/).waitFor();await p.evaluate(()=>{window.fixture.replyFails=true});await p.getByRole('button',{name:/^Show turn: Question 2/}).click();await p.getByText('The reply could not be read.',{exact:true}).waitFor();await p.evaluate(()=>{window.fixture.replyFails=false});await p.getByRole('button',{name:'Try again',exact:true}).click();await p.getByRole('heading',{name:'Reply of 2026-12-24T04:00:00Z',exact:true}).waitFor();
  const numbers=()=>p.getByRole('button',{name:/^Open acme\/web pull request/}).evaluateAll((nodes)=>nodes.map((node)=>Number(node.getAttribute('aria-label').match(/request (\d+)/)[1])));assert.deepEqual(await numbers(),[5,9,8,7,6,4],'open first, then the newest finished');await p.getByRole('button',{name:'Show all 9 pull requests',exact:true}).click();assert.equal((await numbers()).length,9);
  const artifacts=()=>p.getByRole('button',{name:/^Open artifact/}).evaluateAll((nodes)=>nodes.map((node)=>node.getAttribute('aria-label')));assert.deepEqual(await artifacts(),['Open artifact Export report'],"this chat's artifacts come alone");assert.deepEqual(await p.evaluate(()=>window.fixture.artifactsRequest),{workspaceId:'w1',scope:'workspace'});await p.getByRole('button',{name:'Refresh artifacts',exact:true}).waitFor();await p.getByRole('button',{name:'Copy output instructions for agents',exact:true}).waitFor();await p.getByRole('button',{name:'Show all 7 artifacts',exact:true}).click();assert.deepEqual((await artifacts()).slice(0,2),['Open artifact Export report','Open artifact Queue notes'],"this chat's artifacts come first");assert.equal((await artifacts()).length,7);await p.getByText('Other chats in this workspace',{exact:true}).waitFor();await p.getByText('Look into the queue · queue',{exact:true}).waitFor();await p.getByText('1 of 7',{exact:true}).waitFor();
  await noOverflow('chat '+width);if(process.env.MORPHISE_SCREENSHOTS)await p.screenshot({path:process.env.MORPHISE_SCREENSHOTS+'/activities-chat-'+width+'.png',fullPage:true});
  await p.getByRole('button',{name:'Open artifact Export report',exact:true}).click();await p.getByRole('heading',{name:'Export numbers',exact:true}).waitFor();for(const name of ['Open','Show in folder','Copy','Add to chat','Delete']) await p.getByRole('button',{name,exact:true}).waitFor();assert.equal(await p.getByText('Now release it',{exact:true}).isVisible(),false,'an artifact takes the place of the panel');await noOverflow('artifact '+width);if(process.env.MORPHISE_SCREENSHOTS)await p.screenshot({path:process.env.MORPHISE_SCREENSHOTS+'/activities-artifact-'+width+'.png',fullPage:true});
  await p.getByRole('button',{name:'Back to Activities',exact:true}).click();await p.getByText('Timeline',{exact:true}).waitFor();await p.getByRole('heading',{name:'Reply of 2026-12-24T07:00:00Z',exact:true}).waitFor();
  await render('prompt',compact);await p.getByRole('button',{name:'Show Artifacts',exact:false}).click();await p.getByText(/^No artifacts in this workspace yet/).waitFor();await p.getByRole('button',{name:'Copy output instructions for agents',exact:true}).click();await p.waitForFunction(()=>/artifacts_save/.test(window.fixture.copied));
  await render('prompt',compact,'dark','broken');await p.getByText('Artifacts could not load: The store is locked.',{exact:true}).waitFor();await render('prompt',compact,'dark','off');await p.getByText('Started from',{exact:true}).waitFor();assert.equal(await p.getByText('Artifacts',{exact:true}).count(),0,'no artifacts while they are switched off');
  await render('closed',compact,'dark','some');await p.getByText(/^Open a chat in this workspace/).waitFor();await p.getByRole('button',{name:'Open artifact Queue notes',exact:true}).waitFor();await noOverflow('closed '+width);
  await render('empty',compact);await p.getByText('No messages yet. This fills in after the first turn.',{exact:true}).waitFor();
  assert.equal(await p.getByRole('button',{name:'Open board'}).count(),0);
  await render('team',compact);
  await p.getByText('Release checks',{exact:true}).waitFor();
  const worker=p.getByRole('button',{name:/^Open verify/});
  await worker.waitFor();
  assert.equal(await p.getByText('Board · 4 working · 2 waiting',{exact:true}).count(),1,'counts describe the board separately from linked chats');
  assert.equal(await p.getByRole('button',{name:'Open memory, Done'}).count(),1);
  assert.equal(await worker.getByText('Working',{exact:true}).evaluate(el=>el.getBoundingClientRect().left>el.closest('[role=button]').getBoundingClientRect().left+el.closest('[role=button]').clientWidth/2),true);
  assert.equal(await p.getByText(/Your brief from coordinator/).count(),0);
  const positions=await Promise.all(['verify','Working'].map(text=>worker.getByText(text,{exact:true}).evaluate(el=>{const r=el.getBoundingClientRect();return r.y+r.height/2})));
  assert.ok(Math.abs(positions[0]-positions[1])<3,'worker and status share a row');
  await p.getByText('Swarm',{exact:true}).waitFor();
  await p.getByRole('button',{name:'Show Subagent calls, 3 completed'}).click();
  await p.getByText('Checkbrief',{exact:true}).waitFor();
  await p.evaluate(()=>window.fixture.emit({event:{type:'timeline',item:{type:'tool_call',callId:'older',status:'failed',detail:{type:'sub_agent',subAgentType:'ReviewWithoutAnySpaces'.repeat(6)}}}}));
  const failed=p.getByText('Failed',{exact:true}).first();
  await failed.waitFor();
  assert.ok(await failed.evaluate(el=>el.getBoundingClientRect().right<=el.parentElement.getBoundingClientRect().right+1),'long call names keep the failure inside the row');
  await p.getByRole('button',{name:'Hide Swarm, 1 call failed'}).click();
  await p.getByRole('button',{name:'Show Swarm, 1 call failed'}).click();
  await p.getByRole('button',{name:'Open board'}).click();
  assert.deepEqual(await p.evaluate(()=>window.fixture.teamOpened),{workspaceId:'w1',agentId:'chat'});
  await noOverflow('team '+width);
  await render('lead',compact);await p.getByText('Proposed goal · 2 outcomes',{exact:true}).waitFor();await p.getByText(/^Overlap: server\/api\.ts is in API and UI\./).waitFor();await p.getByText('Linked chats',{exact:true}).waitFor();await p.getByRole('button',{name:'Start Swarm',exact:true}).waitFor();await p.getByText('1 needs input',{exact:true}).waitFor();await p.getByRole('button',{name:/^Open UI part/}).getByText('Waiting on you',{exact:true}).waitFor();await p.getByText(/on claude\/opus-4 in bypassPermissions mode/).waitFor();await p.getByText(/runs tools without asking. Workers can inherit that permission/).waitFor();assert.equal(await p.getByRole('checkbox').count(),0);await p.getByText(/One coordinator owns these outcomes/).waitFor();await noOverflow('lead '+width);
  await render('sidebar',compact);await p.getByText('Fix leftover failed job rows (reported in progress)',{exact:true}).waitFor();assert.equal(await p.getByText('Step 3',{exact:true}).count(),0,'a long plan shows the steps around the one under way');await p.getByText('115 of 118 done',{exact:true}).waitFor();assert.equal(await p.getByText('1-a, 2-a, 3-a, 4-b',{exact:true}).count(),0,'the first message is not shown as the goal');await noOverflow('sidebar '+width);
  assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('#root > *')).backgroundColor),'rgba(0, 0, 0, 0)','the panel shows the background of the sidebar or tab it sits in');
  assert.match(await cardColor('History'),/^rgba\(238, 238, 238, 0\.0\d+\)$/,'a card is a tint of the text colour, so it shows on any background');
  if(process.env.MORPHISE_SCREENSHOTS)await p.screenshot({path:process.env.MORPHISE_SCREENSHOTS+'/activities-'+width+'.png',fullPage:true});
}
await p.setViewportSize({width:390,height:1100});await render('markdown',false,'light');await p.getByText('rmdir …/worktrees',{exact:true}).waitFor();if(process.env.MORPHISE_SCREENSHOTS)await p.screenshot({path:process.env.MORPHISE_SCREENSHOTS+'/activities-light.png',fullPage:true});await p.setViewportSize({width:1280,height:1100});
await render('chat',false,'dark','some');await p.getByRole('button',{name:'Open artifact Export report',exact:true}).click();await p.getByRole('button',{name:'Show in folder',exact:true}).click();await p.waitForFunction(()=>window.fixture.shown?.action==='reveal'&&window.fixture.shown.id==='report');await p.getByRole('button',{name:'Delete',exact:true}).click();await p.getByRole('button',{name:'Confirm delete',exact:true}).click();await p.getByText('Timeline',{exact:true}).waitFor();await p.getByRole('button',{name:'Open artifact Export report',exact:true}).waitFor({state:'detached'});
await render('permission',false);await p.getByRole('button',{name:'Open chat',exact:true}).click();
assert.deepEqual(await p.evaluate(()=>window.fixture.opened),['chat']);
await p.evaluate(()=>{window.fixture.opened=[]});
await render('slack',false);await p.waitForFunction(()=>window.fixture.title==='Activities · 1');const settled=()=>p.waitForFunction(()=>document.querySelector('[aria-label="Dismiss"]')?.getAttribute('aria-disabled')!=='true');
// An answer that could not be sent leaves the question; one that was sent takes it away.
await p.evaluate(()=>{window.fixture.sendFails=true});await p.getByRole('button',{name:'Answer Yes',exact:true}).click();await settled();await p.waitForTimeout(50);await p.getByText('Remove worktrees after merge?',{exact:true}).waitFor();assert.deepEqual(await p.evaluate(()=>window.fixture.dismissed),[]);await p.evaluate(()=>{window.fixture.sendFails=false});
await p.getByRole('button',{name:'Answer Yes',exact:true}).click();await p.getByText('Remove worktrees after merge?',{exact:true}).waitFor({state:'detached'});assert.deepEqual(await p.evaluate(()=>window.fixture.sent),['Yes']);assert.deepEqual(await p.evaluate(()=>window.fixture.dismissed),['q1']);await p.waitForFunction(()=>window.fixture.title===null);
// Several questions go in one message, once picked; what the chat is for heads it while its title is only a cut message.
await render('questions',false);await p.getByRole('heading',{name:'Fix the export of large reports',exact:true}).waitFor();assert.equal(await p.getByText('Fix the export of large reports',{exact:true}).count(),1,'the goal is said once');
assert.equal(await p.getByRole('button',{name:'Send answers',exact:true}).isDisabled(),true);await p.getByRole('radio',{name:'Answer Yes',exact:true}).click();await p.getByRole('radio',{name:'Answer 0.9',exact:true}).click();await p.getByRole('radio',{name:'Answer 1.0',exact:true}).click();await p.getByText('2 of 2 picked',{exact:true}).waitFor();
assert.equal(await p.getByRole('radio',{name:'Answer 0.9',exact:true}).getAttribute('aria-checked'),'false');await p.getByRole('button',{name:'Send answers',exact:true}).click();await p.getByText(/^Needs you/).waitFor({state:'detached'});assert.equal(await p.evaluate(()=>window.fixture.sent.at(-1)),'Merge #42?\nYes\n\nWhich release should it go in?\n1.0');
const nameIt=p.getByRole('button',{name:'Name this chat',exact:true});await p.evaluate(()=>{window.fixture.nameFails=true});await nameIt.click();await p.getByRole('button',{name:'Naming this chat',exact:true}).waitFor();await p.clock.runFor(1600);await nameIt.waitFor();await p.evaluate(()=>{window.fixture.nameFails=false;});
await nameIt.click();await p.clock.runFor(1600);await p.getByRole('button',{name:'Naming this chat',exact:true}).waitFor();await p.evaluate(()=>{window.fixture.nameReady=true});await p.clock.runFor(1600);await p.getByRole('heading',{name:'Export hangs',exact:true}).waitFor();assert.equal(await nameIt.count(),0);await p.getByText('Fix the export of large reports',{exact:true}).waitFor();
await p.evaluate(()=>{window.fixture.named=null;window.fixture.dismissed=[];window.fixture.sent=['Yes'];});await render('slack',false);
await p.getByRole('button',{name:'Dismiss',exact:true}).first().click();await p.waitForFunction(()=>window.fixture.dismissed.includes('q1'));await p.getByText('Remove worktrees after merge?',{exact:true}).waitFor({state:'detached'});await p.waitForFunction(()=>window.fixture.title===null);
await render('quickfix',false);await p.getByRole('button',{name:/^Show failed command/}).click();await p.getByRole('button',{name:'Ask the agent to fix',exact:true}).click();await p.waitForFunction(()=>window.fixture.sent.length===2);assert.match(await p.evaluate(()=>window.fixture.sent[1]),/npm run lint/);
await p.getByRole('button',{name:'Copy command',exact:true}).click();await p.waitForFunction(()=>window.fixture.copied==='npm run lint');
await p.getByRole('button',{name:'Rebuild from the chat',exact:true}).click();await p.waitForFunction(()=>window.fixture.fresh.at(-1)===true);
await render('stages',false);await p.getByText('1 cancelled · 1 failed',{exact:true}).waitFor();await p.getByRole('button',{name:/^Show failed command npm run migrate/}).click();await p.getByText('exit 1 · 5m ago',{exact:true}).waitFor();await p.getByRole('button',{name:'Dismiss',exact:true}).first().click();await p.getByText('1 cancelled',{exact:true}).waitFor();
await render('busy',false);await p.getByRole('button',{name:/^Show Failed commands/}).click();await p.getByText('npx tsc --noEmit',{exact:true}).waitFor();await p.getByRole('button',{name:'Dismiss all failed commands',exact:true}).click();await p.getByText('Failed commands',{exact:true}).waitFor({state:'detached'});assert.equal(await p.evaluate(()=>window.fixture.dismissed.filter((id)=>id.startsWith('old')).length),4);
await render('detached',false);await p.getByText(/^No branch is checked out/).waitFor();assert.equal(await p.getByRole('button',{name:/^Remove worktree/}).getAttribute('aria-disabled'),'true');
await render('leftovers',false);const press=(name)=>p.getByRole('button',{name,exact:true}).click();
assert.equal(await p.getByRole('button',{name:'Remove worktree: export-draft',exact:true}).getAttribute('aria-disabled'),'true','one with uncommitted files cannot be removed');
await press('Remove worktree: export');assert.deepEqual(await p.evaluate(()=>window.fixture.closed),[],'one press does nothing');await p.clock.runFor(600);await press('Press again to remove: export');await p.waitForFunction(()=>window.fixture.closed.includes('wt-export'));await p.getByRole('button',{name:'Remove worktree: export',exact:true}).waitFor({state:'detached'});
await press('Keep feature/export-first-try');await p.waitForFunction(()=>window.fixture.dismissed.includes('br-old'));await p.getByText('feature/export-first-try',{exact:true}).waitFor({state:'detached'});
await p.evaluate(()=>{window.fixture.closeOutError='Your local changes would be overwritten.'});await press('Fast-forward: web');await p.clock.runFor(600);await press('Press again to fast-forward: web');await p.waitForFunction(()=>window.fixture.toasts?.some((text)=>/would be overwritten/.test(text)));
await p.evaluate(()=>{window.fixture.closeOutError=null;window.fixture.toasts=[];window.fixture.slowNext=true});await press('Fast-forward: web');await p.clock.runFor(600);await press('Press again to fast-forward: web');await p.getByText('Fast-forwarding it.',{exact:true}).waitFor();assert.equal(await p.getByRole('button',{name:'Fast-forward: web',exact:true}).getAttribute('aria-disabled'),'true');
await p.evaluate(()=>{window.fixture.closeOutFails=true});await render('detached',false);await p.getByText('What is left in git could not be read: Paseo is not connected yet',{exact:true}).waitFor();await p.evaluate(()=>{window.fixture.closeOutFails=false});
await render('unread',false);await p.getByText(/^No branch is checked out/).waitFor({state:'detached'});await p.getByText('Started from',{exact:true}).waitFor();await p.clock.runFor(50);assert.equal(await p.getByRole('button',{name:/^Remove worktree/}).count(),0,'an unknown folder is not offered');
await p.setViewportSize({width:390,height:500});await render('chat',true,'dark','some');const name=p.getByText('Release the export',{exact:true}).first();await name.waitFor();const top=(await name.boundingBox()).y;
await p.getByText('Session stats',{exact:true}).evaluate((node)=>{let at=node;while(at&&at.scrollHeight<=at.clientHeight+1)at=at.parentElement;at.scrollTop=at.scrollHeight;});await p.clock.runFor(100);assert.ok((await p.getByText('Session stats',{exact:true}).boundingBox()).y<0,'the cards scrolled');assert.equal((await name.boundingBox()).y,top,'the header stays');await p.setViewportSize({width:1280,height:1100});
for(const [stats,label] of [[{status:'unavailable',reason:'No log'},null],[{status:'error',error:'Bad line'},/^This chat's log could not be read: Bad line/]]){await p.evaluate((given)=>{window.fixture.stats=given},stats);await p.clock.runFor(5000);await render(label?'question':'prompt',false);await p.getByText('Started from',{exact:true}).waitFor();if(label)await p.getByText(label).waitFor();else await p.getByText('Session stats',{exact:true}).waitFor({state:'detached'});}
await p.evaluate(()=>{window.fixture.stats=window.fixture.statsReady});
for(const kind of ['checkout','child','slack','working','question']){await render(kind,false);await p.getByText('Started from',{exact:true}).waitFor();await p.clock.runFor(50);assert.equal(await p.getByText('Close out',{exact:true}).count(),0,'no close-out for '+kind);}
await render('finished',false);await press('Not now');assert.deepEqual(await p.evaluate(()=>window.fixture.trashed),[]);await p.getByText('Review cleanup?',{exact:true}).waitFor({state:'detached'});await press('Review cleanup');const trash=()=>p.getByRole('button',{name:'Move to Trash',exact:true});await trash().dblclick();assert.deepEqual(await p.evaluate(()=>window.fixture.trashed),[],'a double click is one press');await p.clock.runFor(600);await p.getByRole('button',{name:'Press again to move it',exact:true}).click();await p.waitForFunction(()=>window.fixture.trashed[0]==='file:/w/docs/export_plan.md');await p.getByText('export_plan.md',{exact:true}).waitFor({state:'detached'});
const removeIt=()=>p.getByRole('button',{name:'Remove worktree',exact:true}),again=()=>p.getByRole('button',{name:'Press again to remove',exact:true});await removeIt().click();await again().waitFor();assert.equal(await p.evaluate(()=>window.fixture.archives.length),0,'one press archives nothing');await p.clock.runFor(4100);await removeIt().click();await p.clock.runFor(600);await again().click();await p.waitForFunction(()=>window.fixture.archives.length===1);assert.deepEqual(await p.evaluate(()=>window.fixture.archives),[['w1',null]],'archived without force');
await p.evaluate(()=>{window.fixture.answer={archivedAt:null,error:null,warnings:[{message:'An agent is still running.'}]}});await removeIt().click();await p.clock.runFor(600);await again().click();await p.waitForFunction(()=>window.fixture.toasts.some(text=>/kept fix-login open: An agent is still running/.test(text)));
await render('lead',false);
const sharedStart=p.getByRole('button',{name:'Start Swarm',exact:true});
await sharedStart.focus();await p.keyboard.press('Enter');
await p.waitForFunction(()=>window.fixture.approved?.summary==='Add CSV export');
assert.equal(await p.evaluate(()=>window.fixture.started.length),0);
await p.waitForFunction(()=>window.fixture.title==='Activities · 1');assert.equal(await p.getByRole('button',{name:'Start 2 agents',exact:true}).count(),0);
// Historical fixed splits remain readable and finishable, but no longer have a new-start button.
await render('empty',false);await p.evaluate(()=>{window.fixture.legacyRunning=true});await render('lead',false);
await p.getByText('1 of 2 parts reported. Results go to this chat when all have.',{exact:true}).waitFor();await p.getByText('Working',{exact:true}).first().waitFor();
await p.getByText('Waiting on you · 1 needs you · Reported',{exact:true}).waitFor();
assert.equal(await p.getByRole('button',{name:'Open API part',exact:true}).count(),1,'the split lists each child once');await p.getByRole('button',{name:'Open API part',exact:true}).first().click();assert.deepEqual(await p.evaluate(()=>window.fixture.opened),['kid-1']);await p.getByRole('button',{name:/^Finish now/}).click();await p.waitForFunction(()=>window.fixture.finished===true);await p.getByText('Results were sent to this chat.',{exact:true}).waitFor();assert.equal(await p.getByRole('button',{name:/^Finish now/}).count(),0);
await p.getByText('No report',{exact:true}).waitFor();
assert.equal(await p.getByText('Working',{exact:true}).count(),0);
// Dragging a card by its header: the drop line, the new order, and that order in another chat and after a remount.
const drawn=()=>p.getByRole('header').or(p.getByRole('heading')).evaluateAll((nodes)=>nodes.map((node)=>node.textContent.replace(/\d.*$/,'').replace(/ ·.*$/,'').trim()).slice(1));
const spot=async(title)=>{const box=await p.getByText(title,{exact:true}).first().boundingBox();return{x:box.x+8,y:box.y+box.height/2};};
const lift=async(title)=>{const from=await spot(title);await p.mouse.move(from.x,from.y);await p.mouse.down();await p.mouse.move(from.x+2,from.y+10,{steps:3});await p.clock.runFor(50);};
const over=async(title,below=-14)=>{const to=await spot(title);await p.mouse.move(to.x,to.y+below,{steps:6});await p.clock.runFor(50);};
const drop=async()=>{await p.mouse.up();await p.clock.runFor(50);};
const line=p.getByTestId('activities-drop-line');
const shot=async(name)=>{if(process.env.MORPHISE_SCREENSHOTS)await p.screenshot({path:process.env.MORPHISE_SCREENSHOTS+'/activities-'+name+'.png'});};await p.evaluate(()=>{window.fixture.dismissed=[]});await p.setViewportSize({width:390,height:1200});
await render('slack',false,'dark','some');await p.getByText('Session stats',{exact:true}).waitFor();
assert.deepEqual(await drawn(),['Needs you','Steps','Session stats','Pull requests','Ready to paste','Artifacts','History','Started from']);
await lift('History');await over('Steps');await line.waitFor();const lineAt=(await line.boundingBox()).y,stepsAt=(await spot('Steps')).y;assert.ok(lineAt<stepsAt&&stepsAt-lineAt<30,'the line is just above Steps');assert.equal(await p.getByText('History',{exact:true}).count(),2,'a copy follows the pointer');assert.equal(await p.evaluate(()=>String(getSelection())),'','a drag selects no text');await shot('dragging');await drop();
const moved=['Needs you','History','Steps','Session stats','Pull requests','Ready to paste','Artifacts','Started from'];assert.deepEqual(await drawn(),moved);assert.equal(await line.count(),0);
await p.getByText('1 turn',{exact:true}).waitFor();await p.getByText('Fixed it',{exact:true}).waitFor();await p.clock.runFor(600);
await p.getByRole('button',{name:/^Hide History/}).click();await p.getByText('Fixed it',{exact:true}).waitFor({state:'detached'});
await lift('Session stats');await over('Started from',14);await line.waitFor();await drop();assert.deepEqual(await drawn(),['Needs you','History','Steps','Pull requests','Ready to paste','Artifacts','Started from','Session stats']);
const beforeDrop=await drawn();await lift('Steps');await over('Steps',12);await drop();assert.deepEqual(await drawn(),beforeDrop,'dropped in its own place');
// What another chat does not show keeps its place: Close out is last there, and Steps are absent.
await render('leftovers',false);await p.getByText('Close out',{exact:true}).waitFor();const other=await drawn();assert.ok(other.indexOf('History')<other.indexOf('Started from')&&other.indexOf('Started from')<other.indexOf('Session stats'),other.join());
await render('slack',false,'light');await p.getByText('Session stats',{exact:true}).waitFor();assert.deepEqual((await drawn()).slice(0,3),['Needs you','History','Steps'],'remembered');
// Arrange: headers only, with arrows for the keyboard, and the default order.
await p.getByRole('button',{name:'Arrange cards',exact:true}).click();await p.getByText('Fixed it',{exact:true}).waitFor({state:'hidden'});assert.equal(await p.getByRole('button',{name:'Move Needs you · 1 up',exact:true}).getAttribute('aria-disabled'),'true');assert.equal(await p.getByRole('button',{name:'Move Session stats down',exact:true}).getAttribute('aria-disabled'),'true');
await p.getByRole('button',{name:'Move Steps up',exact:true}).focus();await p.keyboard.press('Enter');await p.clock.runFor(50);assert.deepEqual((await drawn()).slice(0,3),['Needs you','Steps','History']);
await p.getByRole('button',{name:'Move Steps down',exact:true}).focus();await p.keyboard.press('Enter');await p.clock.runFor(50);assert.deepEqual((await drawn()).slice(0,3),['Needs you','History','Steps']);assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Move Steps down','the arrow keeps the focus');
await shot('arrange');await lift('Artifacts');await over('History');await drop();assert.deepEqual((await drawn()).slice(0,3),['Needs you','Artifacts','History']);
await p.getByRole('button',{name:'Default order',exact:true}).click();await p.clock.runFor(50);assert.deepEqual((await drawn()).slice(0,4),['Needs you','Steps','Session stats','Pull requests']);assert.deepEqual(await p.evaluate(()=>window.fixture.settings),{order:[],colorAndMotion:true});
await p.getByRole('button',{name:'Done',exact:true}).click();await p.getByText('Fixed it',{exact:true}).waitFor();assert.equal(await p.getByRole('button',{name:/^Move /}).count(),0);
await p.evaluate(()=>{window.fixture.settingsFail='The disk is full.'});await lift('History');await over('Steps');await drop();await p.getByText('The order of the cards was not saved: The disk is full.',{exact:true}).waitFor();await p.evaluate(()=>{window.fixture.settingsFail=null;window.fixture.settings=undefined});
// A quick mouse is past the header at its first move, over another card: the pressed one is still lifted. A press on an arrow lifts none.
await render('slack',false,'dark','some');await p.getByText('Session stats',{exact:true}).waitFor();{const from=await spot('History');await p.mouse.move(from.x,from.y);await p.mouse.down();const to=await spot('Steps');await p.mouse.move(to.x,to.y-14);await p.clock.runFor(50);await p.mouse.move(to.x,to.y-13);await p.clock.runFor(50);await drop();assert.deepEqual((await drawn()).slice(0,3),['Needs you','History','Steps'],'a quick drag');}
await p.getByRole('button',{name:'Arrange cards',exact:true}).click();{const box=await p.getByRole('button',{name:'Move History down',exact:true}).boundingBox();await p.mouse.move(box.x+8,box.y+8);await p.mouse.down();await p.mouse.move(box.x+8,box.y+120,{steps:6});await p.clock.runFor(50);assert.equal(await line.count(),0);await drop();assert.deepEqual((await drawn()).slice(0,3),['Needs you','History','Steps']);}await p.evaluate(()=>{window.fixture.settings=undefined});
// Near an edge the list scrolls under a held card.
await p.setViewportSize({width:320,height:420});await render('busy',true);await p.getByText('Session stats',{exact:true}).waitFor();await p.getByRole('button',{name:'Arrange cards',exact:true}).click();await noOverflow('arrange 320');await p.setViewportSize({width:320,height:300});
{const from=(await drawn())[0],first=p.getByRole('button',{name:/^Move .* up$/}).first();await first.waitFor();const box=await first.boundingBox();assert.ok(box,'first arranged card is visible');await p.mouse.move(64,box.y+box.height/2);await p.mouse.down();await p.mouse.move(64,290,{steps:5});await p.clock.runFor(3000);await drop();assert.equal((await drawn()).at(-1),from,'dragged past the fold to the end');}
// After scrolling to the end by hand, a drag to the top scrolls back from there. Drawn afresh, so no earlier drag has set the place.
await render('slack',true);await render('busy',true);await p.getByRole('button',{name:'Arrange cards',exact:true}).click();
{const all=await drawn(),last=p.getByRole('button',{name:/^Move .* down$/}).last();await last.evaluate((node)=>{let at=node;while(at.scrollHeight<=at.clientHeight+1||getComputedStyle(at).overflowY==='visible')at=at.parentElement;if(at.scrollTop+at.clientHeight>=at.scrollHeight-1)return;return new Promise((done)=>{at.addEventListener('scroll',()=>done(),{once:true});at.scrollTop=at.scrollHeight;});});await p.clock.runFor(100);const arrow=await last.boundingBox(),box={x:24,y:arrow.y+arrow.height/2-8};assert.ok(box.y<300,'scrolled to the end');await p.mouse.move(box.x+8,box.y+8);await p.mouse.down();await p.mouse.move(box.x+8,75,{steps:5});await p.clock.runFor(3000);await drop();assert.equal((await drawn())[0],all.at(-1),'dragged back to the start');}
// A card that goes, here an answered question, no longer counts.
await p.evaluate(()=>{window.fixture.settings=undefined});await p.setViewportSize({width:1280,height:1100});
await render('slack',false);await p.getByRole('button',{name:'Dismiss',exact:true}).first().click();await p.getByText('Remove worktrees after merge?',{exact:true}).waitFor({state:'detached'});await p.getByRole('button',{name:'Arrange cards',exact:true}).click();assert.equal(await p.getByRole('button',{name:'Move Steps up',exact:true}).getAttribute('aria-disabled'),'true','nothing is above Steps');
await render('working',false);await p.getByText('Build (reported in progress)',{exact:true}).waitFor();await p.evaluate(()=>{window.fixture.rebuilds=0;window.fixture.emit({event:{type:'timeline',item:{type:'assistant_message'}}});window.fixture.emit({event:{type:'timeline',item:{type:'user_message'}}});window.fixture.emit({event:{type:'timeline',item:{type:'todo',items:[]}}});window.fixture.emit({event:{type:'timeline',item:{type:'tool_call',status:'failed'}}})});await p.clock.runFor(3100);await p.waitForFunction(()=>window.fixture.rebuilds===1);assert.deepEqual(errors,[]);assert.equal(await p.evaluate(()=>(window.fixture.toasts??[]).length),1,'only the blocked archive reports an error');
await p.evaluate(()=>{window.fixture.rebuilds=0;window.fixture.emit({event:{type:'timeline',item:{type:'tool_call',name:'todowrite',status:'completed',detail:{type:'unknown',input:{todos:[]}}}}})});await p.clock.runFor(3100);await p.waitForFunction(()=>window.fixture.rebuilds===1);
await p.evaluate(()=>{window.fixture.rebuilds=0;window.fixture.emit({event:{type:'rewind'}})});await p.waitForFunction(()=>window.fixture.rebuilds===1&&window.fixture.lastRebuild.reset===true);
// Colour and motion: gray icons on card headers, a turning ring for work under way, and none of either with the setting off.
const iconColor=(name)=>p.getByRole('button',{name}).first().locator('svg').first().evaluate((node)=>node.getAttribute('stroke'));const rings=()=>p.locator('[data-status-spin]').count();const turned=(name)=>p.getByRole('button',{name}).first().locator('svg').last().evaluate((node)=>{let at=node;while(at&&!/rotate/.test(at.style?.transform??''))at=at.parentElement;return at?.style.transform});
await render('stages',false);await p.getByRole('button',{name:/^Hide Pull requests/}).waitFor();assert.equal(await iconColor(/^Hide Pull requests/),await p.getByRole('button',{name:/^Hide Pull requests/}).locator('svg').last().evaluate((node)=>node.getAttribute('stroke')),'a gray icon');assert.equal(await iconColor(/^Open acme\/api pull request/),'#60b080');assert.equal(await turned(/^Hide Pull requests/),'rotate(90deg)');
await p.getByRole('button',{name:/^Hide Pull requests/}).click();await p.waitForFunction(()=>[...document.querySelectorAll('[aria-label^="Show Pull requests"] div')].some((node)=>node.style.transform==='rotate(0deg)'));
await render('working',false);await p.getByText('Build (reported in progress)',{exact:true}).waitFor();assert.equal(await rings(),1,'only actual chat activity turns; task status is reported');
await p.evaluate(()=>{window.fixture.settings={order:[],colorAndMotion:false}});await render('slack',false);await render('working',false);await p.getByText('Build (reported in progress)',{exact:true}).waitFor();assert.equal(await rings(),0,'nothing turns');
await p.getByRole('button',{name:/^Hide Steps/}).click();await p.getByText('Build (reported in progress)',{exact:true}).waitFor({state:'detached'});await p.getByRole('button',{name:/^Show Steps/}).click();await p.getByText('Build (reported in progress)',{exact:true}).waitFor();await p.evaluate(()=>{window.fixture.settings=undefined});assert.deepEqual(errors,[]);
await render('slack',false);const historySearch=p.getByRole('textbox',{name:'Search turns',exact:true});await p.getByRole('button',{name:'Search history',exact:true}).waitFor();assert.equal(await historySearch.count(),0);await p.getByRole('button',{name:/^Hide History/}).click();await p.getByRole('button',{name:'Search history',exact:true}).click();await historySearch.fill('missing');await historySearch.press('Enter');await p.getByText('No matching turns.',{exact:true}).waitFor();await historySearch.fill('Fixed');await historySearch.press('Enter');await p.getByText('Fixed it',{exact:true}).first().waitFor();await p.getByRole('button',{name:'Close history search',exact:true}).click();assert.equal(await historySearch.count(),0);
await render('finder',false);await p.getByRole('button',{name:'Read prompt in This chat',exact:true}).click();await p.getByText('Matching chat prompt',{exact:true}).waitFor();await p.getByText(/Earlier message/).waitFor();await p.getByRole('button',{name:'Back to results',exact:true}).click();await p.getByRole('textbox',{name:'Search chat messages'}).waitFor();
await render('sessions',true);await p.getByRole('button',{name:'Archived',exact:true}).click();await p.getByRole('button',{name:'Open Old session',exact:true}).waitFor();assert.equal(await p.getByRole('button',{name:'Open Current session',exact:true}).count(),0);
console.log('PASS activities panel');`
  .replace(/\bSteps\b(?! updates| support| \d)/g, "Tasks")
  .replaceAll("Step history incomplete", "Task history incomplete")
  .replace(/\b(No current|View previous|Hide previous|View saved|Saved|Show fewer|Show all \d+) steps\b/g, "$1 tasks");

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("draws each Activities situation at phone and desktop width, and its buttons send, dismiss and start", { timeout: 90000 }, async () => {
  const runtime = process.env.MORPHISE_UI_RUNTIME!, root = resolve(__dirname, "..");
  const bundle = await build({ entryPoints: [resolve(root, "client/activities-panel.fixture.tsx")], bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true", global: "globalThis" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom|@tanstack\/react-query)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^(lucide-react|markdown-it)$/, namespace: "fixture" }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "ui"
      ? "import React from'react';export{TextInput,ScrollView}from'react-native';export const ComposerPill=()=>null;export const copyText=async(text)=>{window.fixture.copied=text};export const useToast=()=>({show:()=>{},error:(m)=>{(window.fixture.toasts??=[]).push(m)}});import{icons}from'lucide-react';import MarkdownIt from'markdown-it';const md=new MarkdownIt({html:false,linkify:true});export const Markdown=({children})=>React.createElement('div',{'data-markdown':'',style:{fontFamily:'system-ui',fontSize:15,lineHeight:'22px'},dangerouslySetInnerHTML:{__html:md.render(children)}});export const Icon=({name,size=16,color})=>{if(!icons[name])throw new Error('No icon '+name);return React.createElement(icons[name],{size,color})};"
      : "export const useSubscription=()=>({status:'live'});export const useRpc=(contract)=>(input)=>window.host.rpc(contract.name,input);export const useAgent=()=>null;export const useComposers=()=>[];import{useState}from'react';export const useTabState=(tab,schema,initial)=>useState(initial);export const openExternalUrl=async(url)=>{window.fixture.links.push(url)};export const useWorkspaceLayout=()=>null;export const useSettings=({schema})=>{const[stored,set]=useState({values:window.fixture.settings??schema.parse({}),revision:1});return{status:'ready',saving:false,...stored,save:async(values)=>{if(window.fixture.settingsFail)return false;window.fixture.settings=values;set({values,revision:stored.revision+1});return true},saveError:window.fixture.settingsFail??null}};export const useAgents=({where})=>window.host.agents.filter((agent)=>where({...agent,hostId:'local'}));const none={list:async()=>({subscription:{subscribe:(o)=>{o.snapshot({entries:[]});return()=>{}},release:async()=>{}}})};export const getPaseoClient=()=>({agents:none,workspaces:{list:async()=>({subscription:{subscribe:(o)=>{o.snapshot({entries:window.host.workspaces()});return()=>{}},release:async()=>{}}})}});", loader: "tsx", resolveDir: root }));
  } }] });
  const script = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage({viewport:{width:390,height:1100}});p.setDefaultTimeout(5000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.clock.install({time:new Date('2026-12-25T09:05:00Z')});await p.setContent('<style>body{margin:0;background:#0e0e0e}#root{height:100vh;display:flex}*{box-sizing:border-box}</style><div id="root"></div>');await p.addScriptTag({content:fs.readFileSync(0,'utf8')});${checks}}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", script], { timeout: 80000, env: process.env }, (error, out, err) => (error ? reject(new Error(out + err)) : done(out))); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS activities panel");
});
