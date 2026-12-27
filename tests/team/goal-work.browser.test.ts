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
  criteria: "Install the native build and launch it on a test device.", resources: [], dependencies: ["source"],
  state: "blocked" as const, reason: "A signed native build is unavailable. Supply the build before retrying.", acceptance: "", history: [],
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

const entry = `
import {createRoot} from "react-dom/client";
import {GoalWorkView} from "./client/team/GoalWork";
const colors={surface0:"#141414",surface1:"#222222",surface2:"#2d2d2d",foreground:"#ededed",foregroundMuted:"#aaaaaa",accent:"#82dabb",accentForeground:"#121212",statusSuccess:"#8dc990",statusDanger:"#fa857f",statusWarning:"#e5bc85",border:"#444"};
createRoot(document.getElementById("root")).render(<GoalWorkView {...window.fixture} theme={{colors}} compact={innerWidth<480}/>);
`;

describe.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("GoalWorkView in React Native Web", () => {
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
          : 'export const defineSettings=definition=>definition; export const defineRpc=contract=>contract; export const useRpc=()=>{throw Error("GoalWorkView must not call host RPC")};' }));
      } }],
    });
    bundle = result.outputFiles[0].text.replaceAll("</script", "<\\/script");
  });

  async function checkView(width: number, fixture: { goal: GoalSnapshot | null; error?: string }, assertions: string) {
    const html = `<!doctype html><style>body{margin:0;background:#141414;color:white}#root{width:100%;min-height:100vh}</style><div id="root"></div><script>window.fixture=${JSON.stringify(fixture)};${bundle}</script>`;
    const script = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require("node:assert/strict");
(async()=>{const browser=await chromium.launch();try{
const page=await browser.newPage({viewport:{width:${width},height:900}});
page.setDefaultTimeout(3500);
const pageErrors=[];
page.on("pageerror",error=>pageErrors.push(error.message));
await page.route("**/*",route=>route.abort());
await page.setContent(require("node:fs").readFileSync(0,"utf8"));
${assertions}
const overflow=await page.locator("#root").evaluate(root=>({
  document:document.documentElement.scrollWidth>innerWidth,
  elements:Array.from(root.querySelectorAll("*")).filter(el=>{
    const rect=el.getBoundingClientRect();
    return rect.width>0 && (rect.left<0 || rect.right>innerWidth || el.scrollWidth>el.clientWidth);
  }).map(el=>({text:el.textContent,left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth}))
}));
assert.deepEqual(overflow,{document:false,elements:[]},"no horizontal overflow at ${width}px");
if(process.env.MORPHISE_GOAL_SCREENSHOTS){
  const path=require("node:path").join(process.env.MORPHISE_GOAL_SCREENSHOTS,${JSON.stringify(fixture.error ? "unknown" : fixture.goal?.accepted ? "accepted" : "blocked")}+"-${width}.png");
  await page.screenshot({path,fullPage:true});
  console.log("SCREENSHOT "+path);
}
await page.close();
assert.deepEqual(pageErrors,[],"no unexpected pageerror at ${width}px");
console.log("PASS goal work ${width}px");
}finally{await browser.close()}})().catch(error=>{console.error(error);process.exitCode=1});`;
    const output = await new Promise<string>((done, reject) => {
      const child = execFile(process.execPath, ["-e", script], { timeout: 40000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out));
      child.stdin!.end(html);
    });
    expect(output).toContain(`PASS goal work ${width}px`);
    if (process.env.MORPHISE_GOAL_SCREENSHOTS) console.log(output.trim());
  }

  it.each([320, 700])("keeps blocked native installation distinct from accepted source work at %ipx", { timeout: 60000 }, async width => {
    await checkView(width, { goal: blocked }, `
await page.getByText("Blocked outcomes; independent work can continue",{exact:true}).waitFor();
assert.equal(await page.getByTestId("goal-work-status").innerText(),"Blocked outcomes; independent work can continue");
await page.getByText("Acceptance: Source review passes and the native build installs and launches on a test device.",{exact:true}).waitFor();
await page.getByText("1 of 2 tasks accepted. Turn completion is not goal completion.",{exact:true}).waitFor();
const native=page.getByTestId("goal-task-native-install");
await native.getByText("Test native installation · blocked",{exact:true}).waitFor();
await native.getByText("Owner: native-tester · attempt 2 of 3",{exact:true}).waitFor();
await native.getByText("Install the native build and launch it on a test device.",{exact:true}).waitFor();
await native.getByText("Next action / blocker: A signed native build is unavailable. Supply the build before retrying.",{exact:true}).waitFor();
await native.getByText("Result: Installation could not start.",{exact:true}).waitFor();
await native.getByText("Evidence: No signed build was provided.",{exact:true}).waitFor();
const source=page.getByTestId("goal-task-source");
await source.getByText("Review source changes · accepted",{exact:true}).waitFor();
await source.getByText("Owner: source-reviewer · attempt 1 of 3",{exact:true}).waitFor();
await source.getByText("Source changes pass review and automated checks.",{exact:true}).waitFor();
await source.getByText("Checked: Source review and automated checks passed.",{exact:true}).waitFor();
assert.deepEqual(await page.locator('[data-testid^="goal-task-"]').evaluateAll(tasks=>tasks.map(task=>task.dataset.testid)),["goal-task-native-install","goal-task-source"],"unresolved native task precedes accepted source work");
assert.equal(await page.getByText("Goal accepted",{exact:true}).count(),0,"source acceptance must not imply goal acceptance");
await page.getByText("Source acceptance does not imply release or installation. Verify those outcomes only when this goal requires them. History and worker transcripts remain in their chats.",{exact:true}).waitFor();
`);
  });

  it.each([320, 700])("shows goal acceptance and verification evidence at %ipx", { timeout: 60000 }, async width => {
    await checkView(width, { goal: accepted }, `
await page.getByText("Goal accepted",{exact:true}).waitFor();
assert.equal(await page.getByTestId("goal-work-status").innerText(),"Goal accepted");
await page.getByText("2 of 2 tasks accepted. Turn completion is not goal completion.",{exact:true}).waitFor();
await page.getByText("Acceptance: Source review passes and the native build installs and launches on a test device.",{exact:true}).waitFor();
const native=page.getByTestId("goal-task-native-install");
await native.getByText("Test native installation · accepted",{exact:true}).waitFor();
await native.getByText("Owner: native-tester · attempt 2 of 3",{exact:true}).waitFor();
await native.getByText("Checked: Installed and launched on the test device.",{exact:true}).waitFor();
await native.getByText("Evidence: Test-device installation report: passed.",{exact:true}).waitFor();
await page.getByText("Goal evidence: Source review and native installation both verified.",{exact:true}).waitFor();
assert.equal(await page.getByText("Blocked outcomes; independent work can continue",{exact:true}).count(),0,"accepted goal has no blocked status");
assert.equal(await page.getByText("Next action / blocker:").count(),0,"accepted tasks have no stale blockers");
`);
  });

  it.each([320, 700])("shows unknown status instead of stale acceptance when reading fails at %ipx", { timeout: 60000 }, async width => {
    await checkView(width, { goal: accepted, error: "Coordinator status could not be read" }, `
const alert=page.getByRole("alert");
await alert.waitFor();
assert.equal(await alert.innerText(),"Goal status unknown: Coordinator status could not be read. No success or absence is inferred.");
assert.equal(await page.getByText("Goal accepted",{exact:true}).count(),0,"read failure must hide stale goal acceptance");
assert.equal(await page.getByTestId("morphise-goal-work").count(),0,"read failure must hide stale task details");
assert.equal(await page.getByText(/No goal-driven run/).count(),0,"read failure must not imply absence");
`);
  });
});
