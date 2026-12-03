// "Generate a title" in an agent's details: starts the daemon's title job and polls it until the
// proposal is ready or fails. Applying and undoing are explicit, separate operations.
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { applyTitle, startTitle, titleStatus, undoTitle } from "../../shared/agent-titles";
import { Text, View } from "react-native";
import { Button, type Tokens } from "../ui/kit";

const POLL_MS = 1500;

export function GenerateTitleButton({ t, client, agentId }: { t: Tokens; client: PluginClientContext; agentId: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [proposal, setProposal] = useState<{ agentId: string; jobId: string; title: string; applied: boolean } | null>(null);
  const operation = useRef(false);
  const generation = useRef(0);
  const latestAgent = useRef(agentId);
  latestAgent.current = agentId;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The job this button is following; replies for any other (an earlier agent's, or after the pane closed) are dropped.
  const following = useRef<string | null>(null);
  useEffect(
    () => () => {
      following.current = null;
      generation.current++;
      latestAgent.current = "";
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  useEffect(() => {
    generation.current++;
    following.current = null;
    if (timer.current) clearTimeout(timer.current);
    setBusy(false);
    setProposal(null);
    setDraft("");
    operation.current = false;
  }, [agentId]);
  const poll = (jobId: string) => {
    following.current = jobId;
    timer.current = setTimeout(() => {
      client.rpc(titleStatus, { jobId }).then(
        (job) => {
          if (following.current !== jobId) return;
          if (job.state === "running") { setDraft(job.draft ?? ""); return poll(jobId); }
          setDraft("");
          setBusy(false);
          operation.current = false;
          if (job.state === "done") {
            if (job.preview) setProposal({ agentId: latestAgent.current, jobId, title: job.title, applied: !!job.applied });
            else toast.show(`Titled “${job.title}”`);
          }
          else toast.error(`No title: ${job.error}`);
        },
        (error: unknown) => {
          if (following.current !== jobId) return;
          setBusy(false);
          operation.current = false;
          toast.error(`No title: ${error instanceof Error ? error.message : String(error)}`);
        },
      );
    }, POLL_MS);
  };
  const start = () => {
    if (operation.current || busy) return;
    setBusy(true);
    operation.current = true;
    setProposal(null);
    setDraft("");
    const forAgent = agentId;
    const started = generation.current;
    client.rpc(startTitle, { agentId, preview: true, stream: true }).then(
      // The pane may have moved to another agent while the job started; the job still runs on the daemon.
      ({ jobId }) => (forAgent === latestAgent.current && started === generation.current ? poll(jobId) : undefined),
      (error: unknown) => {
        if (forAgent !== latestAgent.current || started !== generation.current) return;
        operation.current = false;
        setBusy(false);
        toast.error(`No title: ${error instanceof Error ? error.message : String(error)}`);
      },
    );
  };
  const change = async (undo: boolean) => {
    if (!proposal || operation.current || proposal.agentId !== agentId) return;
    const selected = proposal;
    const started = generation.current;
    operation.current = true;
    setBusy(true);
    try {
      const result = await client.rpc(undo ? undoTitle : applyTitle, { jobId: selected.jobId });
      if (latestAgent.current !== selected.agentId || started !== generation.current) return;
      if (result.state === "done") setProposal({ ...selected, applied: !!result.applied });
      else throw new Error(result.state === "failed" ? result.error : "The title proposal is not ready");
    } catch (error) {
      if (latestAgent.current === selected.agentId && started === generation.current) toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      if (latestAgent.current === selected.agentId && started === generation.current) { operation.current = false; setBusy(false); }
    }
  };
  const selected = proposal?.agentId === agentId ? proposal : null;
  return <View style={{ gap: 8 }}><Button t={t} variant="ghost" icon="Sparkles" label={busy ? "Working on title…" : "Preview a title"} accessibilityLabel="Preview a title with a short background agent (uses tokens); does not rename until Apply" disabled={busy} onPress={start} />
    {busy && draft ? <Text selectable style={t.text.meta}>Provisional title: {draft}</Text> : null}
    {selected ? <><Text selectable style={t.text.body}>{selected.title}</Text><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}><Button t={t} label={selected.applied ? "Undo title" : "Apply title"} disabled={busy} onPress={() => void change(selected.applied)} /><Button t={t} label="Dismiss title preview" variant="ghost" disabled={busy} onPress={() => setProposal(null)} /></View><Text style={t.text.meta}>Checks the current title before changing it. Avoid renaming elsewhere during Apply or Undo. Preview expires after 10 minutes or a plugin restart.</Text></> : null}
  </View>;
}
