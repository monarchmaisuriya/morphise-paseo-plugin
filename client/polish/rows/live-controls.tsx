import { createElement, useEffect, useState } from "react";
import type { HtmlColors } from "../../../shared/polish/page";
import { choiceDigest, forgetChoices, loadChoices, saveChoices } from "../pages/choice-store";
import { type Control, type LiveRow, validChoice } from "./live-block";

// Paseo may replace the streaming row with a fresh history mount. Only carry explicitly
// changed controls, matched by their entire definition, through that handoff.
type Edits = Map<string, number>;
const pending = new Map<string, Edits>();
const keyOf = (input: Control) => JSON.stringify(input);

type Props = { rows: LiveRow[]; identity?: string; revision?: string; colors: HtmlColors };

function initial(inputs: Control[], scope?: string) {
  const edits: Edits = new Map();
  if (scope) {
    try {
      const saved = loadChoices(scope);
      if (saved && saved.length === inputs.length && inputs.every((row, index) => validChoice(row, saved[index]!))) {
        inputs.forEach((row, index) => edits.set(keyOf(row), saved[index]!));
        return { edits, remembered: true, error: "" };
      }
    } catch {
      return { edits, remembered: false, error: "Could not read saved choices on this device." };
    }
  }
  return { edits, remembered: false, error: "" };
}

export function LiveControls({ rows, identity, revision, colors: c }: Props) {
  const inputs = rows.filter((row): row is Control => row.type !== "bars");
  const scope = identity && revision ? JSON.stringify(["live", identity, choiceDigest(revision)]) : undefined;
  const [state, setState] = useState(() => {
    const restored = initial(inputs, scope);
    if (identity) pending.get(identity)?.forEach((value, key) => restored.edits.set(key, value));
    return restored;
  });
  useEffect(() => {
    if (identity && revision) pending.delete(identity);
  }, [identity, revision]);
  const valueOf = (row: Control, edits = state.edits) => edits.get(keyOf(row)) ?? row.value;
  const values = new Map(inputs.map(row => [row.id, valueOf(row)]));

  function update(edits: Edits, remember: boolean) {
    if (identity && !revision) {
      pending.delete(identity);
      pending.set(identity, edits);
      if (pending.size > 50) pending.delete(pending.keys().next().value!);
    }
    try {
      if (scope && remember) {
        // A different view may have forgotten the entry since this one mounted.
        if (state.remembered && !loadChoices(scope)) remember = false;
        else saveChoices(scope, inputs.map(row => valueOf(row, edits)));
      } else if (scope && state.remembered) forgetChoices(scope);
      setState({ edits, remembered: remember, error: "" });
    } catch {
      setState({ edits, remembered: state.remembered, error: remember ? "Could not save choices. Try again." : "Could not forget choices. Try again." });
    }
  }
  function change(row: Control, raw: string) {
    const value = Number(raw);
    if (validChoice(row, value)) update(new Map(state.edits).set(keyOf(row), value), state.remembered);
  }
  const button = { border: "none", background: "transparent", padding: "5px 0", minHeight: 32, color: c.foregroundMuted, font: "inherit", fontSize: 12, cursor: "pointer" };
  return <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 14, borderRadius: 12, background: c.surface1, color: c.foreground, padding: 16, fontSize: 14, overflowWrap: "anywhere" }}>
    {rows.map(row => {
      if (row.type === "bars") {
        const amounts = row.series.map(series => series.base + series.rate * values.get(row.input)!);
        const max = Math.max(...amounts.map(Math.abs), 1);
        return <div key={row.id} style={{ display: "grid", gap: 8 }}>
          <strong>{row.label}</strong>
          {row.series.map((series, index) => <div key={index}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
              <span>{series.label}</span>{" "}<span style={{ fontVariantNumeric: "tabular-nums" }}>{Number(amounts[index]!.toFixed(6)).toLocaleString(undefined, { maximumFractionDigits: 6 })}</span>
            </div>
            <div style={{ background: c.surface2, marginTop: 4, borderRadius: 4 }}>
              <div style={{ background: amounts[index]! < 0 ? c.statusDanger : c.accent, height: 6, width: Math.abs(amounts[index]!) / max * 100 + "%", borderRadius: 4 }} />
            </div>
          </div>)}
        </div>;
      }
      const props = { "aria-label": row.label, value: valueOf(row), onChange: (event: { currentTarget: { value: string } }) => change(row, event.currentTarget.value) };
      return <label key={row.id} style={{ display: "grid", gap: 6, minWidth: 0 }}>
        <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>{row.label}{row.type === "range" && <strong>{valueOf(row)}</strong>}</span>
        {row.type === "range"
          ? createElement("input", { ...props, type: "range", min: row.min, max: row.max, step: row.step, style: { width: "100%", margin: 0, height: 28, accentColor: c.accent } })
          : createElement("select", { ...props, style: { minWidth: 0, width: "100%", padding: 8, font: "inherit", background: c.surface2, color: c.foreground, border: 0, borderRadius: 6 } }, row.options.map((label, i) => <option key={i} value={i}>{label}</option>))}
      </label>;
    })}
    <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
      {scope && <button type="button" style={button} onClick={() => update(state.edits, !state.remembered)}>{state.remembered ? "Forget choices" : "Remember choices"}</button>}
      <button type="button" style={button} onClick={() => update(new Map(), state.remembered)}>Reset</button>
    </div>
    {state.error && <div role="alert" style={{ color: c.statusDanger }}>{state.error}</div>}
  </div>;
}
