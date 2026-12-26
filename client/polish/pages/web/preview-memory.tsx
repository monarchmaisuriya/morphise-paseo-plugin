import { useLayoutEffect, useRef, useState } from "react";
import { Pressable, Text } from "react-native";
import type { HtmlColors } from "../../../../shared/polish/page";
import { forgetChoices, loadChoices, saveChoices } from "../choice-store";
import type { PreviewChannel } from "./preview-channel";

// Runs inside the sandbox. Only numeric values and a control layout fingerprint leave it.
// The fingerprint detects reordered fields, not authorization. The host owns the storage key.
export const memoryScript = `
function fields() {
  const controls = Array.from(document.querySelectorAll('input[name][type="range"],input[name][type="checkbox"],select[name]:not([multiple])'))
    .filter(el => el.name.trim() && !el.disabled);
  if (!controls.length || controls.length > 32 || new Set(controls.map(el=>el.name)).size !== controls.length) return;
  if (controls.some(el => el.name.length > 128 || (el.options && (el.options.length > 256 || el.selectedIndex < 0)))) return;
  return controls;
}
function snapshot(controls) {
  const schema = JSON.stringify(controls.map(el => [el.name,el.type,el.min,el.max,el.step,
    el.options && Array.from(el.options,o=>[o.value,o.label,o.disabled])]));
  let a=0, b=0;
  for (let i=0;i<schema.length;i++) {
    a=(Math.imul(a,31)+schema.charCodeAt(i))>>>0;
    b=(Math.imul(b,37)+schema.charCodeAt(i))>>>0;
  }
  return [a,b,...controls.map(el => el.options ? el.selectedIndex : el.type==='checkbox' ? Number(el.checked) : el.valueAsNumber)];
}
function scan(changed) {
  const controls = fields();
  send({type:'memory-state', values:controls ? snapshot(controls) : [], changed});
}
listen(message => {
  if (document.readyState === 'loading') return;
  if (message.type === 'memory-scan') return scan(false);
  if (message.type !== 'memory-restore') return;
  const controls = fields(), values = message.values;
  if (!controls || !Array.isArray(values)) return;
  const now = snapshot(controls);
  if (now.length!==values.length || now[0]!==values[0] || now[1]!==values[1]) return;
  const valid = controls.every((el,i)=>{
    const v = values[i+2];
    if (!Number.isFinite(v)) return false;
    if (el.options) return Number.isInteger(v) && !!el.options[v] && !el.options[v].disabled;
    if (el.type==='checkbox') return v===0 || v===1;
    const probe=el.cloneNode(false);
    probe.valueAsNumber=v;
    return probe.valueAsNumber===v && probe.validity.valid;
  });
  if (!valid) return;
  controls.forEach((el,i)=>{
    const v=values[i+2];
    if (el.options) el.selectedIndex=v;
    else if (el.type==='checkbox') el.checked=!!v;
    else el.valueAsNumber=v;
  });
  controls.forEach((el,i)=>{
    if (values[i+2]===now[i+2]) return;
    el.dispatchEvent(new Event('input',{bubbles:true}));
    el.dispatchEvent(new Event('change',{bubbles:true}));
  });
  scan(false);
});
addEventListener('load',()=>scan(false));
document.addEventListener('change',e=>{
  if (e.isTrusted && fields()?.includes(e.target)) scan(true);
},true);
`;

function snapshotValues(value: unknown): value is number[] {
  return Array.isArray(value) && value.length >= 3 && value.length <= 34 &&
    Array.from(value).every(Number.isFinite) && Number.isSafeInteger(value[0]) && Number.isSafeInteger(value[1]);
}

function matches(a: number[], b: number[]) {
  return a.length === b.length && a[0] === b[0] && a[1] === b[1];
}

export function PreviewMemory({ channel, scope, colors }: { channel: PreviewChannel; scope: string; colors: HtmlColors }) {
  const current = useRef<number[] | null>(null);
  const saved = useRef<number[] | null>(null);
  const [mode, setMode] = useState<"hidden" | "off" | "on">("hidden");
  const [error, setError] = useState("");

  useLayoutEffect(() => {
    current.current = saved.current = null;
    setMode("hidden");
    setError("");
    const stop = channel.listen(({ type, values, changed }) => {
      if (type !== "memory-state" || !snapshotValues(values)) return;
      const initial = !current.current;
      current.current = values;
      try {
        if (initial) {
          const record = loadChoices(scope);
          if (record && matches(record, values)) {
            saved.current = record;
            setMode("on");
            if (!changed) channel.post({ type: "memory-restore", values: record });
          } else setMode("off");
        }
        if (changed === true && saved.current) {
          const latest = loadChoices(scope);
          if (!latest || !matches(latest, values)) {
            saved.current = null;
            setMode("off");
            return;
          }
          saveChoices(scope, values);
          saved.current = values;
          setError("");
        }
      } catch {
        if (initial) setMode("off");
        setError("Device storage unavailable. Changes are not saved.");
      }
    });
    channel.post({ type: "memory-scan" });
    return stop;
  }, [scope, channel]);

  const toggle = () => {
    const values = current.current;
    if (!values) return;
    try {
      if (saved.current) {
        forgetChoices(scope);
        saved.current = null;
        setMode("off");
      } else {
        saveChoices(scope, values);
        saved.current = values;
        setMode("on");
      }
      setError("");
    } catch {
      setError(saved.current ? "Could not forget choices. Try again." : "Could not save choices. Try again.");
    }
  };

  if (mode === "hidden") return null;
  const label = mode === "on" ? "Forget choices" : "Remember choices";
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={toggle}
      style={{ minHeight: 32, justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 8, backgroundColor: colors.surface1 }}>
      <Text style={{ fontSize: 13, color: colors.foreground }}>{label}</Text>
    </Pressable>
    <Text style={{ flexShrink: 1, fontSize: 12, color: colors.foregroundMuted }}>If saved, choices stay on this device for 30 days. This page can read them.</Text>
    {error ? <Text accessibilityRole="alert" style={{ flexShrink: 1, fontSize: 12, color: colors.statusDanger }}>{error}</Text> : null}
  </>;
}
