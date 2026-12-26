import { useEffect, useRef, useState } from "react";
import type { HtmlColors } from "../../../../shared/polish/page";
import type { PreviewChannel } from "./preview-channel";

// Runs inside the sandbox. Keep draft text in the host. Only the marker numbers go back to the page.
export const reviewScript = String.raw`
(function(){
  let layer, canvas, mode, id, number, start, press, point;
  const marks = new Map();
  const label = el => (el.getAttribute("data-part") || el.getAttribute("aria-label") ||
    el.tagName.toLowerCase() + (el.id ? "#" + el.id : "")).slice(0,80);
  const tint = "#1558c7";
  function shape(css,text) {
    const node = document.createElement("div");
    node.style.cssText = "position:absolute;pointer-events:none;box-sizing:border-box;" + css;
    node.textContent = text || "";
    canvas.appendChild(node);
    return node;
  }
  function rect(x,y,w,h) {
    return shape("border:2px solid " + tint + ";background:#408bff33;box-shadow:0 0 0 1px white;border-radius:4px;left:"+x+"px;top:"+y+"px;width:"+w+"px;height:"+h+"px");
  }
  function invalidateBoxes(){
    for(const [number,m] of marks){
      if(m.kind!=="box" || m.stale) continue;
      m.stale=true;
      send({type:"review-stale",number});
    }
  }
  function paint(){
    if(!layer || !layer.isConnected) return;
    canvas.replaceChildren();
    layer.style.pointerEvents="none";
    for (const [number,m] of marks) {
      let x=m.x, y=m.y;
      if(m.kind==="pin"){
        if(!m.el.isConnected || label(m.el)!==m.target) continue;
        const r=m.el.getBoundingClientRect();
        x=r.left+r.width*m.fx;
        y=r.top+r.height*m.fy;
        if(!m.el.contains(document.elementFromPoint(x,y))) continue;
      }else{
        // A box is tied to a particular viewport. Never retarget it after reflow.
        if(m.width!==innerWidth || m.height!==innerHeight || m.stale) continue;
        x+=m.scrollX-scrollX;
        y+=m.scrollY-scrollY;
        rect(x,y,m.w,m.h);
      }
      if(x>=0 && y>=0 && x<innerWidth && y<innerHeight)
        shape("width:22px;height:22px;left:"+Math.min(innerWidth-22,x)+"px;top:"+Math.min(innerHeight-22,y)+"px;background:"+tint+";color:white;border-radius:50%;box-shadow:0 0 0 2px white;text-align:center;font:600 13px/22px system-ui",number);
    }
    if(mode==="interact") return;
    layer.style.pointerEvents="auto";
    if(start) rect(Math.min(start.x,point.x),Math.min(start.y,point.y),Math.abs(point.x-start.x),Math.abs(point.y-start.y));
    shape("width:14px;height:14px;border:2px solid "+tint+";box-shadow:0 0 0 1px white;border-radius:50%;left:"+(point.x-7)+"px;top:"+(point.y-7)+"px");
  }
  function place(){
    if(mode==="interact") return;
    layer.style.pointerEvents='none';
    const el=document.elementFromPoint(point.x,point.y);
    layer.style.pointerEvents='auto';
    if(!el) return;
    const box=mode==="box";
    if(box && !start){ start=point; paint(); return; }
    const w=box?Math.abs(point.x-start.x):0, h=box?Math.abs(point.y-start.y):0;
    if(box && (!w || !h)) return;
    const x=box?Math.min(point.x,start.x):point.x, y=box?Math.min(point.y,start.y):point.y;
    const m={id,kind:mode,target:box?"Region":label(el),width:innerWidth,height:innerHeight,x,y,w,h,scrollX,scrollY};
    const r=el.getBoundingClientRect();
    marks.set(number,{...m,el,fx:(x-r.left)/(r.width||1),fy:(y-r.top)/(r.height||1)});
    send({type:"review-target",...m});
    setMode("interact");
  }
  function setMode(next){
    mode=next; start=press=null;
    layer.dataset.reviewMode=mode;
    layer.style.pointerEvents=mode==="interact"?"none":"auto";
    if(mode!=="interact"){
      point={x:Math.floor(innerWidth/2),y:Math.floor(innerHeight/2)};
      layer.focus({preventScroll:true});
    }
    paint();
  }
  function setup(){
    layer=document.createElement("div");
    layer.tabIndex=-1;
    layer.setAttribute("aria-label","Review target. Arrow keys move, Enter selects, Escape cancels.");
    layer.style.cssText="all:initial;display:block;position:fixed;inset:0;z-index:2147483647;cursor:crosshair;touch-action:none;pointer-events:none;overflow:hidden";
    canvas=layer.attachShadow({mode:"closed"});
    const redraw = new MutationObserver(() => {
      if(!layer.isConnected || !marks.size) return;
      invalidateBoxes();
      paint();
    });
    if(document.body) redraw.observe(document.body,{subtree:true,childList:true,characterData:true});
    document.documentElement.appendChild(layer);
    const at=e=>({x:e.clientX,y:e.clientY});
    layer.onpointerdown=e=>{
      if(e.button!==0 || !e.isPrimary) return;
      e.preventDefault();
      layer.setPointerCapture(e.pointerId);
      point=press=at(e);
      if(mode==="box" && !start) start=point;
      paint();
    };
    layer.onpointermove=e=>{if(e.isPrimary){point=at(e);paint()}};
    layer.onpointerup=e=>{
      if(!press || !e.isPrimary) return;
      point=at(e);press=null;
      if(mode==="box" && Math.abs(point.x-start.x)<4 && Math.abs(point.y-start.y)<4){paint();return}
      place();
    };
    layer.onpointercancel=()=>{press=start=null;paint()};
    layer.onkeydown=e=>{
      if(mode==="interact" || !["Enter"," ","Escape","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key)) return;
      e.preventDefault();e.stopPropagation();
      if(e.key==="Escape"){setMode("interact");send({type:"review-cancel",id});return}
      if(e.key==="Enter" || e.key===" "){place();return}
      const step=e.shiftKey?1:8;
      point={x:Math.max(0,Math.min(innerWidth-1,point.x+step*((e.key==="ArrowRight")-(e.key==="ArrowLeft")))),
        y:Math.max(0,Math.min(innerHeight-1,point.y+step*((e.key==="ArrowDown")-(e.key==="ArrowUp"))))};
      paint();
    };
  }
  addEventListener("scroll",e=>{
    if(!layer || !layer.isConnected) return;
    if(e.target!==document) invalidateBoxes();
    paint();
  },true);
  addEventListener("resize",()=>{
    start=press=null;
    invalidateBoxes();
    paint();
  });
  listen(p=>{
    if(p.type==="review-mode" && (p.mode!=="interact" || layer)){
      if(!layer) setup();
      if(!layer.isConnected) document.documentElement.appendChild(layer);
      id=p.id;number=p.number;setMode(p.mode);
    }
    if(p.type==="review-markers"){
      for(const key of marks.keys()) if(!p.ids.includes(key)) marks.delete(key);
      if(!p.visible) layer?.remove();
      paint();
    }
  });
})();`;

type Mode = "pin" | "box" | "interact";
type Note = { id: number; context: string; text: string; drafted?: string; stale?: boolean };
const MAX_NOTES = 12;
const clean = (s: string) => s.replace(/[\x00-\x1f\x7f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, " ").trim().slice(0, 80);

// Treat every field as untrusted even when the frame is the expected one.
function target(p: Record<string, unknown>): string | null {
  const fields = [p.x,p.y,p.w,p.h,p.width,p.height,p.scrollX,p.scrollY];
  if (!fields.every(n => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 1e7)) return null;
  const [x,y,w,h,width,height,sx,sy] = fields as number[];
  if (x < 0 || y < 0 || x >= width || y >= height || w < 0 || h < 0 || x + w > width || y + h > height) return null;
  if (p.kind === "box" ? !(w && h) : p.kind !== "pin" || w || h) return null;
  if (typeof p.target !== "string" || p.target.length > 80) return null;
  const percent = (n: number, total: number) => (n * 100 / total).toFixed(1) + "%";
  const size = w ? ` · ${percent(w,width)} × ${percent(h,height)}` : "";
  return `${clean(p.target)} at ${percent(x,width)}, ${percent(y,height)}${size} · ${Math.round(width)} × ${Math.round(height)} px · scroll ${Math.round(sx)}, ${Math.round(sy)}`;
}

export function PreviewReview({ channel, title, revision, colors: c, append }: {
  channel: PreviewChannel;
  title: string;
  revision: string;
  colors: HtmlColors;
  append(text: string): Promise<void>;
}) {
  const [open,setOpen] = useState(false);
  const [mode,setMode] = useState<Mode>("interact");
  const [notes,setNotes] = useState<Note[]>([]);
  const [active,setActive] = useState(0);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const requests = useRef(0);
  const counter = useRef(0);
  const pending = useRef<{ id: number; mode: Mode } | null>(null);
  const current = notes.find(n => n.id === active);
  const changes = notes.filter(n => n.text.trim() && n.text.trim() !== n.drafted);
  const select = (next: Mode) => {
    const id = ++requests.current;
    pending.current = next === "interact" ? null : { id, mode: next };
    setMode(next);
    setError("");
    channel.post({type:"review-mode", mode:next, id, number:counter.current+1});
  };
  useEffect(() => channel.listen(p => {
    if (p.type === "review-stale") {
      setNotes(prev => prev.some(n => n.id === p.number && !n.stale)
        ? prev.map(n => n.id === p.number ? { ...n, stale: true } : n) : prev);
      return;
    }
    const request = pending.current;
    if (!request || request.id !== p.id) return;
    if (p.type === "review-target" && p.kind === request.mode) {
      const context = target(p);
      if (!context) return;
      const id = ++counter.current;
      setNotes(prev => [...prev, { id, context, text:"" }]);
      setActive(id);
    } else if (p.type !== "review-cancel") return;
    pending.current = null;
    setMode("interact");
  }), [channel]);
  // Keep typing in the host. Update the frame only when the set of markers changes.
  const markers = notes.map(n => n.id).join(",");
  useEffect(() => {
    channel.post({type:"review-markers", visible:open, ids:markers ? markers.split(",").map(Number) : []});
  }, [channel,open,markers]);
  const add = async () => {
    if (busy || !changes.length) return;
    setBusy(true);
    setError("");
    const lines = changes.map(n => `#${n.id} ${n.context}\n${n.text.trim()}`);
    try {
      await append([`Preview feedback · ${clean(title)} · ${clean(revision)}`,...lines].join("\n\n"));
      setNotes(prev => prev.map(n => {
        const included = changes.find(change => change.id === n.id);
        return included ? {...n,drafted:included.text.trim()} : n;
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add notes. Please retry.");
    } finally { setBusy(false); }
  };
  const button = (text: string, action: () => void, selected?: boolean, disabled = false) =>
    <button key={text} type="button" className="morphise-review-action" aria-pressed={selected} disabled={disabled} onClick={action}
      style={{ color:selected?c.accentForeground:c.foreground, background:selected?c.accent:c.surface1, opacity:disabled?0.6:1,
        border:"1px solid "+c.border, borderRadius:8, minWidth:32, minHeight:32, font:"inherit", padding:"4px 8px", cursor:disabled?"default":"pointer" }}>{text}</button>;
  const row = { display:"flex", flexWrap:"wrap", alignItems:"center", gap:6, color:c.foreground, font:"13px/1.45 system-ui", minWidth:0 } as const;
  const styles = <style>{`
    .morphise-review-action:hover:not(:disabled) { border-color: currentColor !important; }
    .morphise-review-action:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
    @media (any-pointer:coarse) { .morphise-review-action { min-height:44px !important; min-width:44px !important; } }
  `}</style>;
  if (!open) return <div style={row}>{styles}{button(notes.length ? `Review (${notes.length})` : "Review", () => {
    setOpen(true);
    select(notes.length ? "interact" : "pin");
  })}</div>;
  return <div style={{...row,width:"100%",paddingBlock:4}}>
    {styles}
    {button("Pin",()=>select("pin"),mode==="pin",notes.length>=MAX_NOTES)}
    {button("Box",()=>select("box"),mode==="box",notes.length>=MAX_NOTES)}
    {button("Interact",()=>select("interact"),mode==="interact")}
    {button("Done",()=>{select("interact");setOpen(false)})}
    {mode !== "interact" && <div role="status" style={{width:"100%",color:c.foregroundMuted}}>
      {mode === "pin" ? "Choose an element." : "Drag or tap two corners."} Arrow keys move, Enter selects, Escape cancels.
    </div>}
    {notes.length>1 && <div style={{...row,width:"100%"}}>{notes.map(n=>button("#"+n.id,()=>setActive(n.id),n.id===active))}</div>}
    {current && <label style={{width:"100%",overflowWrap:"anywhere"}}>
      <strong>Note {current.id}</strong> · {current.context}
      {current.stale && <div role="status" style={{color:c.foregroundMuted}}>The view changed. The box is hidden and its original coordinates are kept.</div>}
      <textarea key={current.id} autoFocus aria-label={"Note "+current.id} rows={2} maxLength={500}
        value={current.text} onChange={e=>{
          const text=(e.currentTarget as unknown as {value:string}).value;
          setNotes(prev=>prev.map(n=>n.id===active?{...n,text}:n));
        }} style={{display:"block",marginTop:4,width:"100%",boxSizing:"border-box",padding:8,background:c.surface0,color:c.foreground,border:"1px solid "+c.foregroundMuted,borderRadius:8,font:"14px/1.45 system-ui"}}/>
    </label>}
    {current && <>
      {button("Add to draft",add,undefined,busy || !changes.length)}
      {button("Delete",()=>{const next=notes.filter(n=>n!==current);setNotes(next);setActive(next.at(-1)?.id??0)},undefined,busy)}
      <span role="status" style={{color:c.foregroundMuted}}>{changes.length ? `${changes.length} changed` : current.drafted ? "Added to draft" : "Write a note"}</span>
    </>}
    {error && <div role="alert" style={{color:c.statusDanger,overflowWrap:"anywhere"}}>{error}</div>}
  </div>;
}
