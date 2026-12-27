import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { beforeAll, describe, expect, it } from "vitest";
import type { GoalSnapshot } from "../../shared/team/goal";

const source = {
  id: "source", title: "Review source changes", actor: "source-reviewer",
  criteria: "Source changes pass review and automated checks.", resources: [], dependencies: [],
  state: "accepted" as const, reason: "", acceptance: "Source review and automated checks passed.", history: [],
  attempt: { id: "source-attempt", actor: "source-reviewer", number: 1, claimed: true, delivery: "sent" as const, messageId: "source-message", result: "Source checks passed.", evidence: "Source test report: passed.", turnEnded: true, turnId: "source-turn" },
};
const nativeInstall = {
  id: "native-install", title: "Test native installation", actor: "native-tester",
  criteria: "Install the native build and launch it on a test device.", resources: ["build/native"], dependencies: ["source"],
  state: "blocked" as const, reason: "A signed native build is unavailable. Supply the build before retrying.", acceptance: "",
  history: [{ ...source.attempt, id: "native-previous", actor: "native-tester", result: "Previous installation attempt failed.", evidence: "Earlier device report." }],
  attempt: { id: "native-attempt", actor: "native-tester", number: 2, claimed: true, delivery: "sent" as const, messageId: "native-message", result: "Installation could not start.", evidence: "No signed build was provided.", turnEnded: true, turnId: "native-turn" },
};
const blocked: GoalSnapshot = {
  version: 1, revision: 4, goal: "Verify source and native installation before release",
  criteria: "Source review passes and the native build installs and launches on a test device.",
  stopped: false, accepted: false, evidence: "", transitions: 4, paused: [],
  tasks: [source, nativeInstall], events: [], notice: null, nudges: 0, turns: {},
};
const accepted: GoalSnapshot = {
  ...blocked, revision: 5, accepted: true, evidence: "Source review and native installation both verified.",
  tasks: [source, { ...nativeInstall, state: "accepted", reason: "", acceptance: "Installed and launched on the test device.", attempt: { ...nativeInstall.attempt, result: "Native installation and launch passed.", evidence: "Test-device installation report: passed." } }],
};
const ordered: GoalSnapshot = {
  ...blocked,
  tasks: [source, { ...source, id: "queued", state: "queued" }, { ...source, id: "running", state: "running" }, { ...source, id: "submitted", state: "submitted" }, { ...nativeInstall, id: "paused", state: "paused" }, { ...nativeInstall, id: "unknown", state: "unknown" }, nativeInstall],
};
const palettes = {
  dark: { surface0: "#141414", surface1: "#222222", surface2: "#2d2d2d", foreground: "#ededed", foregroundMuted: "#aaaaaa", accent: "#82dabb", accentForeground: "#121212", statusSuccess: "#8dc990", statusDanger: "#fa857f", statusWarning: "#e5bc85", border: "#777777" },
  light: { surface0: "#ffffff", surface1: "#f5f5f5", surface2: "#e8e8e8", foreground: "#202020", foregroundMuted: "#595959", accent: "#166a50", accentForeground: "#ffffff", statusSuccess: "#276c30", statusDanger: "#b42318", statusWarning: "#765000", border: "#777777" },
};
const entry = `
import {createRoot} from "react-dom/client";
import {GoalWorkView,GoalWorkPanel} from "./client/team/GoalWork";
const root=createRoot(document.getElementById("root"));
window.render=()=>root.render(window.fixture.panel
  ? <GoalWorkPanel agentId={window.fixture.agentId??"coordinator-chat"} theme={window.theme} layout={{compact:innerWidth<480}}/>
  : <GoalWorkView {...window.fixture} theme={window.theme} compact={innerWidth<480}/>);
window.render();
`;

describe.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("Goal work in React Native Web", () => {
  let bundle: string;
  beforeAll(async () => {
    const runtime = process.env.MORPHISE_UI_RUNTIME!;
    const result = await build({
      stdin: { contents: entry, resolveDir: resolve(__dirname, "../.."), loader: "tsx" }, bundle: true, write: false, jsx: "automatic",
      define: { "process.env.NODE_ENV": '"development"', __DEV__: "true", global: "globalThis" },
      plugins: [{ name: "host", setup(b) {
        b.onResolve({ filter: /^(react|react-dom|lucide-react)(\/.*)?$/ }, a => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
        b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
        b.onResolve({ filter: /^@getpaseo\/plugin(\/client(\/ui)?)?$/ }, a => ({ path: a.path, namespace: "host" }));
        b.onLoad({ filter: /.*/, namespace: "host" }, a => ({ contents: a.path.endsWith("/ui")
          ? 'import React from "react"; import {icons} from "lucide-react"; export {ScrollView,TextInput} from "react-native"; export const Icon=({name,size,color})=>React.createElement(icons[name],{size,color});'
          : `import React from "react";
export const defineSettings=definition=>definition; export const defineRpc=contract=>contract;
export const useAgent=(id,select)=>window.fixture.metadata===null?null:select({metadata:window.fixture.metadata??{}});
export const useRpc=contract=>React.useCallback(async input=>{
  window.calls.push({name:contract.name,input});
  if(contract.name==="team.goal-summary") {
    if(window.fixture.holdRead) return new Promise(resolve=>window.pendingReads.push(resolve));
    if(window.fixture.readError) throw Error(window.fixture.readError);
    return window.fixture.reply;
  }
  if(window.fixture.holdAction) await new Promise(resolve=>window.releaseAction=resolve);
  if(window.fixture.actionError) throw Error(window.fixture.actionError);
  return {stopped:true,resumed:true};
},[contract.name]);` }));
      } }],
    });
    bundle = result.outputFiles[0].text.replaceAll("</script", "<\\/script");
  });

  async function checkView(width: number, mode: keyof typeof palettes, name: string, fixture: object, assertions: string) {
    const colors = palettes[mode];
    const html = `<!doctype html><style>body{margin:0;background:${colors.surface0};color:${colors.foreground};color-scheme:${mode}}#root{width:100%;min-height:100vh}</style><div id="root"></div><script>window.calls=[];window.pendingReads=[];window.theme=${JSON.stringify({ colors })};window.fixture=${JSON.stringify(fixture)};${bundle}</script>`;
    const script = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require("node:assert/strict");
(async()=>{const browser=await chromium.launch();try{
const page=await browser.newPage({viewport:{width:${width},height:900}});
page.setDefaultTimeout(3500);
const pageErrors=[];
page.on("pageerror",error=>pageErrors.push(error.message));
await page.route("**/*",route=>route.abort());
await page.setContent(require("node:fs").readFileSync(0,"utf8"));
async function capture(suffix="") {
  if(!process.env.MORPHISE_GOAL_SCREENSHOTS)return;
  const path=require("node:path").join(process.env.MORPHISE_GOAL_SCREENSHOTS,"${name}-${mode}-${width}"+suffix+".png");
  await page.screenshot({path,fullPage:true}); console.log("SCREENSHOT "+path);
}
${assertions}
const overflow=await page.locator("#root").evaluate(root=>({
  document:document.documentElement.scrollWidth>innerWidth,
  elements:Array.from(root.querySelectorAll("*")).filter(el=>{
    const rect=el.getBoundingClientRect();
    return rect.width>0 && (rect.left<0 || rect.right>innerWidth || el.scrollWidth>el.clientWidth);
  }).map(el=>({text:el.textContent,left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth}))
}));
assert.deepEqual(overflow,{document:false,elements:[]},"no horizontal overflow at ${width}px");
await capture();
assert.deepEqual(pageErrors,[],"no unexpected pageerror at ${width}px");
console.log("PASS goal work ${width}px ${mode}");
}finally{await browser.close()}})().catch(error=>{console.error(error);process.exitCode=1});`;
    const output = await new Promise<string>((done, reject) => {
      const child = execFile(process.execPath, ["-e", script], { timeout: 40000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out));
      child.stdin!.end(html);
    });
    expect(output).toContain(`PASS goal work ${width}px ${mode}`);
    if (process.env.MORPHISE_GOAL_SCREENSHOTS) console.log(output.trim());
  }

  const sizes = [[320, "dark"], [700, "dark"], [320, "light"], [700, "light"]] as const;

  it.each(sizes)("prioritizes blockers and collapses accepted tasks and details at %ipx %s", { timeout: 60000 }, async (width, mode) => {
    await checkView(width, mode, "blocked", { goal: ordered }, `
await page.getByTestId("goal-work-status").waitFor();
assert.equal(await page.getByTestId("goal-task-source").count(),0,"accepted tasks start collapsed");
assert.equal(await page.getByText("Result: Installation could not start.",{exact:true}).count(),0,"task details start collapsed");
assert.equal(await page.getByTestId("goal-work-status").innerText(),"Needs attention");
await page.getByText("1 of 7 tasks accepted",{exact:true}).waitFor();
await page.getByTestId("goal-next-action").getByText(/A signed native build is unavailable/).waitFor();
assert.deepEqual(await page.locator('[data-testid^="goal-task-"]').evaluateAll(tasks=>tasks.map(task=>task.dataset.testid)),["goal-task-native-install","goal-task-unknown","goal-task-paused","goal-task-submitted","goal-task-running","goal-task-queued"]);
assert.equal(await page.getByText("Goal accepted",{exact:true}).count(),0,"source acceptance is not goal acceptance");
await capture("-collapsed");
const native=page.getByTestId("goal-task-native-install");
await native.getByText(/Supply the build before retrying/).waitFor();
const details=native.getByRole("button",{name:"Task details: Test native installation",exact:true});
assert.equal(await details.getAttribute("aria-expanded"),"false");
await details.focus(); await page.keyboard.press("Enter");
assert.equal(await details.getAttribute("aria-expanded"),"true");
await native.getByText("Criteria: Install the native build and launch it on a test device.",{exact:true}).waitFor();
await native.getByText("Result: Installation could not start.",{exact:true}).waitFor();
await native.getByText("Evidence: No signed build was provided.",{exact:true}).waitFor();
await native.getByText("Check: Not yet accepted.",{exact:true}).waitFor();
await native.getByText(/Attempt 2 of 3/).waitFor();
assert.equal(await native.getByText("Result: Previous installation attempt failed.",{exact:true}).count(),0);
const history=native.getByRole("button",{name:"Previous attempts (1)",exact:true});
await history.focus(); await page.keyboard.press("Space");
await native.getByText("Result: Previous installation attempt failed.",{exact:true}).waitFor();
await native.getByText("Evidence: Earlier device report.",{exact:true}).waitFor();
const completed=page.getByRole("button",{name:"Accepted tasks (1)",exact:true});
await completed.focus(); await page.keyboard.press("Enter");
assert.equal(await completed.getAttribute("aria-expanded"),"true");
const source=page.getByTestId("goal-task-source");
await source.getByRole("button",{name:"Task details: Review source changes",exact:true}).click();
await source.getByText("Check: Source review and automated checks passed.",{exact:true}).waitFor();
await source.getByText("Evidence: Source test report: passed.",{exact:true}).waitFor();
await page.getByText("Accepted work covers its task criteria only. Release and installation need their own evidence.",{exact:true}).waitFor();
await details.focus(); await page.keyboard.press("Enter");
assert.equal(await native.getByText("Result: Installation could not start.",{exact:true}).count(),0);
`);
  });

  it.each(sizes)("shows accepted goal evidence without expanding completed work at %ipx %s", { timeout: 60000 }, async (width, mode) => {
    await checkView(width, mode, "accepted", { goal: accepted }, `
await page.getByText("Goal accepted",{exact:true}).waitFor();
await page.getByText("2 of 2 tasks accepted",{exact:true}).waitFor();
await page.getByText("Goal evidence: Source review and native installation both verified.",{exact:true}).waitFor();
assert.equal(await page.locator('[data-testid^="goal-task-"]').count(),0);
await page.getByTestId("goal-next-action").getByText(/Review the goal evidence/).waitFor();
await capture("-collapsed");
await page.getByRole("button",{name:"Accepted tasks (2)",exact:true}).click();
const native=page.getByTestId("goal-task-native-install");
await native.getByRole("button",{name:"Task details: Test native installation",exact:true}).click();
await native.getByText("Check: Installed and launched on the test device.",{exact:true}).waitFor();
await native.getByText("Evidence: Test-device installation report: passed.",{exact:true}).waitFor();
assert.equal(await page.getByText(/Supply the build before retrying/).count(),0);
`);
  });

  it.each(sizes)("hides stale success and distinguishes loading from absence at %ipx %s", { timeout: 60000 }, async (width, mode) => {
    await checkView(width, mode, "read-states", { goal: accepted, error: "Coordinator status could not be read" }, `
await page.getByRole("alert").waitFor();
assert.equal(await page.getByText("Goal accepted",{exact:true}).count(),0);
assert.equal(await page.getByTestId("morphise-goal-work").count(),0);
assert.equal(await page.getByText(/No swarm work yet/).count(),0);
await page.evaluate(()=>{window.fixture={goal:null,loading:true};window.render()});
await page.getByText("Loading goal work…",{exact:true}).waitFor();
assert.equal(await page.getByText(/No swarm work yet/).count(),0);
await page.evaluate(()=>{window.fixture={goal:null};window.render()});
await page.getByText(/No swarm work yet/).waitFor();
assert.equal(await page.getByText("Loading goal work…",{exact:true}).count(),0);
`);
  });

  it.each(sizes)("limits controls to coordinator and prevents repeated stop or resume at %ipx %s", { timeout: 60000 }, async (width, mode) => {
    await checkView(width, mode, "coordinator", { panel: true, metadata: { "morphise.goal.member": "coordinator", "morphise.goal.id": "coordinator-chat" }, reply: { status: "ready", error: "", goal: blocked }, holdAction: true }, `
const stop=page.getByRole("button",{name:"Stop goal",exact:true});
await stop.waitFor();
await stop.evaluate(button=>{button.click();button.click()});
await page.getByRole("button",{name:"Stopping…",exact:true}).waitFor();
assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.name==="team.goal-stop").length),1,"duplicate stop is blocked");
await page.evaluate(()=>{window.fixture.reply={...window.fixture.reply,goal:{...window.fixture.reply.goal,stopped:true}};window.releaseAction()});
const resume=page.getByRole("button",{name:"Resume goal",exact:true});
await resume.waitFor();
assert.equal(await page.getByRole("button",{name:"Stop goal",exact:true}).count(),0);
await resume.evaluate(button=>{button.click();button.click()});
await page.getByRole("button",{name:"Resuming…",exact:true}).waitFor();
assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.name==="team.goal-resume").length),1,"duplicate resume is blocked");
await page.evaluate(()=>window.releaseAction());
await resume.waitFor();
await page.evaluate(()=>{window.fixture.metadata={"morphise.goal.member":"native-tester","morphise.goal.id":"coordinator-chat"};window.render()});
await page.getByText("Goal controls are available in the coordinator chat.",{exact:true}).waitFor();
assert.equal(await page.getByRole("button",{name:"Resume goal",exact:true}).count(),0,"workers cannot resume");
assert.equal(await page.getByRole("button",{name:"Stop goal",exact:true}).count(),0,"workers cannot stop");
`);
  });

  it.each(sizes)("keeps incomplete enrollment recoverable without showing stale success at %ipx %s", { timeout: 60000 }, async (width, mode) => {
    await checkView(width, mode, "recovery", { panel: true, metadata: {}, reply: { status: "error", error: "Goal enrollment is incomplete. Resume restores goal tools and authorizes reconciliation; it does not replay work.", goal: accepted } }, `
await page.getByRole("alert").waitFor();
assert.equal(await page.getByText("Goal accepted",{exact:true}).count(),0);
assert.equal(await page.getByTestId("morphise-goal-work").count(),0);
const resume=page.getByRole("button",{name:"Resume goal",exact:true});
await resume.waitFor();
await capture("-before-resume");
await page.evaluate(()=>{window.fixture.reply={status:"ready",error:"",goal:{...window.fixture.reply.goal,accepted:false}};window.fixture.metadata={"morphise.goal.member":"coordinator","morphise.goal.id":"coordinator-chat"}});
await resume.click();
await page.getByTestId("morphise-goal-work").waitFor();
assert.equal(await page.getByRole("alert").count(),0);
assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.name==="team.goal-resume").length),1);
`);
  });

  it.each(sizes)("does not expose controls or absence while initial panel read is pending at %ipx %s", { timeout: 60000 }, async (width, mode) => {
    await checkView(width, mode, "loading", { panel: true, metadata: null, holdRead: true }, `
await page.getByText("Loading goal work…",{exact:true}).waitFor();
assert.equal(await page.getByText(/No swarm work yet/).count(),0);
assert.equal(await page.getByRole("button",{name:"Stop goal",exact:true}).count(),0);
assert.equal(await page.getByRole("button",{name:"Resume goal",exact:true}).count(),0);
await capture("-pending");
await page.evaluate(()=>{window.fixture.holdRead=false;window.fixture.reply={status:"absent",error:"",goal:null};window.pendingReads[0](window.fixture.reply)});
await page.getByText(/No swarm work yet/).waitFor();
`);
  });

  it.each(sizes)("shows action failure instead of stale accepted work at %ipx %s", { timeout: 60000 }, async (width, mode) => {
    await checkView(width, mode, "action-error", { panel: true, metadata: { "morphise.goal.member": "coordinator" }, reply: { status: "ready", error: "", goal: blocked }, actionError: "Stop request failed" }, `
await page.getByRole("button",{name:"Stop goal",exact:true}).click();
await page.getByRole("alert").getByText(/Stop request failed/).waitFor();
assert.equal(await page.getByTestId("morphise-goal-work").count(),0,"action failure hides stale work");
await page.getByRole("button",{name:"Refresh goal",exact:true}).waitFor();
await page.getByRole("button",{name:"Resume goal",exact:true}).waitFor();
`);
  });

  it.each(sizes)("keeps long task names and evidence readable without overflow at %ipx %s", { timeout: 60000 }, async (width, mode) => {
    const long = "artifact".repeat(100);
    await checkView(width, mode, "long-text", { goal: { ...blocked, goal: long, criteria: long, tasks: [{ ...nativeInstall, title: long, criteria: long, reason: long, resources: [long], attempt: { ...nativeInstall.attempt, result: long, evidence: long } }] } }, `
await page.getByTestId("goal-work-status").waitFor();
await page.getByTestId("goal-task-native-install").getByRole("button").click();
await page.getByText(/^Evidence: artifact/).waitFor();
`);
  });

  it.each(sizes)("offers recovery after automatic continuation reaches its limit at %ipx %s", { timeout: 60000 }, async (width, mode) => {
    await checkView(width, mode, "continuation-limit", { panel: true, metadata: { "morphise.goal.member": "coordinator" }, reply: { status: "ready", error: "", goal: { ...blocked, nudges: 3 } } }, `
await page.getByTestId("goal-next-action").getByText(/automatic continuation reached its limit/).waitFor();
await page.getByRole("button",{name:"Resume goal",exact:true}).waitFor();
`);
  });

  it.each(sizes)("rejects late reads after an action error and clears old work on chat changes at %ipx %s", { timeout: 60000 }, async (width, mode) => {
    await checkView(width, mode, "late-read", { panel: true, metadata: { "morphise.goal.member": "coordinator" }, reply: { status: "ready", error: "", goal: blocked }, actionError: "Stop request failed" }, `
await page.getByRole("button",{name:"Stop goal",exact:true}).waitFor();
await page.evaluate(()=>window.fixture.holdRead=true);
await page.getByRole("button",{name:"Refresh goal",exact:true}).click();
await page.waitForFunction(()=>window.pendingReads.length===1);
await page.getByRole("button",{name:"Stop goal",exact:true}).click();
await page.getByRole("alert").getByText(/Stop request failed/).waitFor();
await page.evaluate(()=>window.pendingReads[0]({status:"ready",error:"",goal:{...window.fixture.reply.goal,accepted:true}}));
await page.getByRole("alert").getByText(/Stop request failed/).waitFor();
assert.equal(await page.getByText("Goal accepted",{exact:true}).count(),0,"late success cannot erase action error");
await page.evaluate(()=>{window.fixture.agentId="other-chat";window.render()});
await page.getByText("Loading goal work…",{exact:true}).waitFor();
assert.equal(await page.getByRole("alert").count(),0,"old chat error does not leak into another chat");
assert.equal(await page.getByTestId("morphise-goal-work").count(),0,"old chat work does not leak into another chat");
`);
  });
});
