import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, it, vi } from "vitest";
vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
import { installQuestionAdvance } from "./question-advance";
import { installQuestionLayout } from "./question-layout";
import { QUICK, SINGLE_CHOICE, NATIVE_CSS, QUICK_REPLIES_CSS } from "./restyle-css";

// Paseo 0.22.4 QuestionFormCard: two nested flex:1 Views inside each Pressable,
// with the optional FormTextInput frame beside the radiogroup.
const option = (text: string) => `<div role="radio" tabindex="0" aria-checked="false">
  <div style="flex:1;flex-direction:row;gap:8px"><div style="width:18px;height:18px;border:1px solid gray;border-radius:50%"></div>
    <div style="flex:1"><div><div class="enrm-text"><p>${text}</p></div></div></div>
  </div></div>`;

const form = `<!doctype html><meta charset="utf-8"><style>
:root { --colors-foreground:#eee; --colors-foreground-muted:#aaa; --colors-accent:#85debd; --colors-surface1:#222; --colors-surface2:#292929 }
body { background:#141414; color:var(--colors-foreground); font:14px/20px system-ui; margin:16px }
div { display:flex; flex-direction:column; flex-shrink:0; min-width:0; box-sizing:border-box }
button,input { font:inherit; background:#222; color:inherit; border:0; height:32px }
p { margin:0; color:var(--colors-foreground-muted) }
[role=radio] { padding:8px 12px; cursor:pointer }
${QUICK_REPLIES_CSS}
</style>
<div data-testid="question-form-card" style="background:#222;padding:12px;gap:12px">
  <div data-testid="question-form-question-nav"><button role="tab" aria-label="Question 1 of 2"><span>Question 1</span></button><button role="tab" aria-label="Question 2 of 2"><span>Question 2</span></button></div>
  <div data-testid="question-form-body"><div style="gap:12px">
    <div style="padding:0 12px 4px"><div data-testid="question-form-current-question"><div class="enrm-text"><p>How should Misa process dictation?</p></div></div></div>
    <div style="gap:8px">
      <div role="radiogroup">${option("Allow opt-in external text processing")}${option("Keep everything local")}</div>
      <div style="background:#222;padding:0 10px"><input placeholder="Other…" aria-label="Other"></div>
    </div>
  </div></div>
  <div style="flex-direction:row"><button data-testid="question-form-dismiss">Dismiss</button><button data-testid="question-form-primary-action" aria-disabled="true">Next</button></div>
</div>`;

it.skipIf(!process.env.PLAYWRIGHT_MODULE)("lays out simple choices inline, wraps long answers and leaves detailed options stacked", { timeout: 30000 }, async () => {
  const runner = `
const {chromium} = require(process.env.PLAYWRIGHT_MODULE);
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:700,height:600}});
    await page.setContent(require("node:fs").readFileSync(0, "utf8"));
    const answers = page.getByRole("radio"), first = answers.first(), last = answers.last();
    const other = page.getByRole("textbox");
    const box = el => el.boundingBox();
    assert.ok((await box(last)).y > (await box(first)).y, "opt-out keeps the host layout");
    await page.evaluate(()=>document.documentElement.setAttribute("data-cp-rt-replies","on"));
    const tabs = page.getByRole("tab");
    const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(()=>resolve(null))));
    await page.evaluate(() => {
      const tabs = [...document.querySelectorAll('[role=tab]')];
      window.submissions = 0;
      document.querySelector('[data-testid=question-form-primary-action]').onclick = () => window.submissions++;
      tabs.forEach(tab => tab.onclick = () => {
        tabs.forEach(t => t.setAttribute('aria-selected',String(t===tab)));
        document.querySelectorAll('[role=radio]').forEach(r=>r.setAttribute('aria-checked','false'));
      });
      tabs[0].click();
      for(const radio of document.querySelectorAll('[role=radio]')) {
        radio.onclick = () => radio.setAttribute('aria-checked',String(radio.getAttribute('aria-checked')!=='true'));
        radio.onkeyup = e => { if(e.key==='Enter') radio.onclick(); };
      }
    });
    await page.evaluate(() => {window.stopReplies=(${installQuestionAdvance.toString()})(${JSON.stringify(SINGLE_CHOICE)});});
    await page.evaluate(() => {window.stopLayout=(${installQuestionLayout.toString()})(${JSON.stringify(QUICK)});});
    const heading = () => page.locator('[role=tab][aria-selected=true]').evaluate(el=>getComputedStyle(el,"::before").content);
    const card = page.getByTestId("question-form-card");
    assert.equal(await card.evaluate(el=>getComputedStyle(el).borderInlineStartWidth),"0px");
    assert.match(await heading(),/Question 1 of 2/);
    assert.ok(await tabs.first().evaluate(el=>el.clientWidth>=24 && el.clientHeight>=24 && getComputedStyle(el,"::after").height==="5px"));
    const active = () => tabs.first().getAttribute('aria-selected');
    await first.click();
    await settle();
    assert.equal(await active(),'false','choosing an option advances to the next tab');
    assert.match(await heading(),/Question 2 of 2/);
    await page.getByTestId('question-form-primary-action').evaluate(el=>{el.textContent='Submit';el.setAttribute('aria-disabled','false')});
    await last.click();
    await settle();
    assert.equal(await active(),'false');
    assert.equal(await page.evaluate(()=>window.submissions),0,'last choice never invokes the primary action');
    await tabs.first().click();
    await first.evaluate(el=>el.setAttribute('aria-checked','true'));
    await first.click();
    await settle();
    assert.equal(await active(),'true','clearing a choice stays put');
    await first.press("Enter");
    await settle();
    assert.equal(await active(),'false','keyboard selection advances');
    await tabs.first().click();
    assert.match(await heading(),/Question 1 of 2/);
    assert.equal((await box(first)).y, (await box(last)).y, "short replies share a row");
    assert.ok((await box(other)).x > (await box(last)).x, "custom answer sits beside short replies");
    await page.getByRole("tab").last().focus();
    await page.keyboard.press("Tab");
    assert.ok(await first.evaluate(el => el.matches(":focus-visible") && getComputedStyle(el).outlineStyle !== "none"));
    const before = await box(last);
    await first.evaluate(el => el.setAttribute("aria-checked","true"));
    assert.notEqual(await first.evaluate(el => getComputedStyle(el).backgroundColor), await last.evaluate(el => getComputedStyle(el).backgroundColor));
    assert.deepEqual(await box(last),before,"selection keeps neighbouring targets still");
    await page.emulateMedia({forcedColors:"active"});
    const marker = option => option.evaluate(el => {
      const style = getComputedStyle(el.firstElementChild.firstElementChild);
      return style.display === "none" ? 0 : parseFloat(style.borderTopWidth);
    });
    assert.ok(await marker(last) > 0, "forced colors preserves the radio indicator");
    assert.ok(await marker(first) > await marker(last), "selection has a distinct shape without fills or shadows");
    assert.ok(await first.evaluate(el => getComputedStyle(el).outlineStyle !== "none"), "focus remains independent of selection");
    await page.emulateMedia({forcedColors:"none"});
    await other.fill("A custom answer");
    await other.press("Tab");
    await settle();
    assert.equal(await active(),'true','typing does not advance');
    assert.ok((await box(other)).width > 400,"typed answer stays expanded after blur");
    await page.setViewportSize({width:360,height:600});
    await first.locator("p").evaluate(el => el.textContent = "Long".repeat(40));
    await page.waitForFunction(()=>document.querySelector('[role=radiogroup]').hasAttribute('data-cp-question-rows'));
    assert.ok((await box(first)).height > 60, "unbroken answer wraps");
    assert.equal(Math.round((await box(first)).width),Math.round((await box(last)).width),"overflow puts every answer on a whole row");
    assert.ok((await box(last)).y > (await box(first)).y, "no mixed inline and wrapped answers");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),360);
    await page.setViewportSize({width:700,height:600});
    await first.locator("p").evaluate(el => el.textContent = "Local");
    await page.waitForFunction(()=>!document.querySelector('[role=radiogroup]').hasAttribute('data-cp-question-rows'));
    await page.getByRole('radiogroup').evaluate(el=>{el.style.fontSize='80px';el.style.letterSpacing='3px'});
    await page.waitForFunction(()=>document.querySelector('[role=radiogroup]').hasAttribute('data-cp-question-rows'));
    await page.getByRole('radiogroup').evaluate(el=>{el.style.fontSize='';el.style.letterSpacing=''});
    await page.waitForFunction(()=>!document.querySelector('[role=radiogroup]').hasAttribute('data-cp-question-rows'));
    await last.evaluate(el => el.lastElementChild.lastElementChild.insertAdjacentHTML("beforeend",'<div data-testid="question-form-option-description">Details</div>'));
    assert.ok((await box(last)).y > (await box(first)).y, "descriptions keep the whole list vertical");
    assert.equal(await card.evaluate(el=>getComputedStyle(el).borderRadius),"14px","descriptions retain the redesigned question surface");
    assert.equal(await last.evaluate(el=>getComputedStyle(el).borderRadius),"9px","detailed options retain the redesigned choice surface");
    assert.equal(await page.getByTestId('question-form-primary-action').evaluate(el=>getComputedStyle(el).backgroundColor),"rgba(0, 0, 0, 0)","detailed questions retain quiet actions");
    await tabs.first().click();await last.click();await settle();
    assert.equal(await active(),'false','detailed single choices advance like plain choices');
    assert.equal(await page.evaluate(()=>window.submissions),0,'detailed choice never submits');
    await page.getByTestId("question-form-option-description").evaluate(el => el.dataset.testid="question-form-option-preview");
    assert.ok((await box(last)).y > (await box(first)).y, "previews keep the whole list vertical");
    await tabs.first().click();await first.click();await settle();
    assert.equal(await active(),'false','preview single choices advance');
    await tabs.first().click();
    await tabs.last().evaluate(el=>el.setAttribute('aria-disabled','true'));
    await last.click();await settle();
    assert.equal(await active(),'true','disabled next question is not activated');
    await tabs.last().evaluate(el=>el.removeAttribute('aria-disabled'));
    await tabs.first().click();
    await first.locator('p').evaluate(el=>el.insertAdjacentHTML('beforeend','<a href="#details">Details link</a>'));
    await page.getByRole('link',{name:'Details link'}).click();await settle();
    assert.equal(await active(),'true','links within an option do not navigate questions');
    await page.getByRole('link',{name:'Details link'}).evaluate(el=>el.remove());
    await tabs.first().click();
    await page.getByTestId("question-form-option-preview").evaluate(el => el.remove());
    await page.addStyleTag({ content: ":root { --colors-surface2:#eee; --colors-foreground:#222; --colors-accent:#075 } body { background:white }" });
    assert.equal(await last.locator("p").evaluate(el => getComputedStyle(el).color),"rgb(34, 34, 34)","light theme uses the foreground for unselected labels");
    await page.getByRole("radiogroup").evaluate(el => {
      el.removeAttribute("role");
      el.querySelectorAll("[role=radio]").forEach(option => option.setAttribute("role","checkbox"));
    });
    const checks = page.getByRole("checkbox");
    assert.ok((await box(checks.last())).y > (await box(checks.first())).y, "multiple choice remains stacked");
    await checks.first().click();await checks.last().click();await settle();
    assert.equal(await active(),'true','multiple choices wait for manual Next');
    assert.deepEqual(await checks.evaluateAll(es=>es.map(e=>e.getAttribute('aria-checked'))),['true','true'],'multiple choices remain selected together');
    assert.equal(await page.evaluate(()=>window.submissions),0,'checkbox selection never submits');
    await page.getByRole("checkbox").first().evaluate(el=>{
      el.parentElement.setAttribute("role","radiogroup");
      el.parentElement.querySelectorAll("[role=checkbox]").forEach(o=>o.setAttribute("role","radio"));
    });
    await page.addStyleTag({content:${JSON.stringify(NATIVE_CSS)}});
    assert.equal((await box(first)).y,(await box(last)).y,"reply layout also works with restyle");
    await page.evaluate(()=>document.documentElement.removeAttribute("data-cp-rt-replies"));
    assert.ok((await box(last)).y > (await box(first)).y,"restyle alone does not force quick replies");
    await first.click();
    await settle();
    assert.equal(await active(),'true','opt-out leaves navigation manual');
    await page.evaluate(()=>{window.stopReplies();document.documentElement.setAttribute("data-cp-rt-replies","on")});
    await tabs.first().click();
    await first.click();
    await settle();
    assert.equal(await active(),'true','unmount removes the handler');
    await page.getByTestId('question-form-question-nav').evaluate(el=>el.remove());
    assert.match(await card.evaluate(el=>getComputedStyle(el,"::before").content),/Question for you/);
    console.log("PASS quick replies");
  } finally { await browser.close(); }
})()`;
  const processResult = promisify(execFile)(process.execPath, ["-e", runner], { timeout: 25000 });
  processResult.child.stdin!.end(form);
  const { stdout } = await processResult;
  expect(stdout).toContain("PASS quick replies");
});
