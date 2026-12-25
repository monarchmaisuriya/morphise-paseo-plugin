// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): client/composer.tsx
import {
  type PluginHostProps,
  type ProjectRef,
  usePaseo,
  useProject,
  useProjects,
  useActionHandler,
  useActionScope,
  useRpc,
  useWorkspace,
  useWorkspaces,
} from "@getpaseo/plugin/client";
import { ProjectIcon, ProviderIcon, ScrollView, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { Icon } from "../ui/kit";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, type LayoutChangeEvent, Pressable, type PressableStateCallbackType, Text, View } from "react-native";
import { MAX_ATTACHMENT_BYTES, saveAttachmentRpc } from "../../shared/islands/attachments";
import { branchesRpc } from "../../shared/islands/git";
import { getNewWorkspaceDefaults } from "../../shared/new-workspace-defaults";
import { openSettingsPage } from "../settings-navigation";
import { attachmentsSupported, chooseFiles, type DraftAttachment, formatSize, listenForFiles } from "./attachments";
import { getClient, getDraft, getDraftAttachments, setDraft, setDraftAttachments, setEscapeHandler } from "./store";
import { ModelPicker } from "./model-picker";
import { openWorkspace } from "./open-workspace";
import { activeWorkspaceIdFromRoute } from "./web";

type Theme = PluginHostProps["theme"];
type MenuId = "project" | "branch" | "more" | "model" | "thinking" | "mode";
type PressState = PressableStateCallbackType & { hovered?: boolean };

interface ModelOption {
  id: string;
  label: string;
  description: string | null;
  legacy: boolean;
  isDefault: boolean;
  thinking: { id: string; label: string }[];
  defaultThinking: string | null;
}
interface ModeOption {
  id: string;
  label: string;
  description: string | null;
  icon: string | null;
}
interface ProviderOption {
  id: string;
  label: string;
  models: ModelOption[];
  modes: ModeOption[];
  defaultMode: string | null;
}

export interface NewWorkspaceComposerProps {
  theme: Theme;
  host: { id: string; label: string };
  compact: boolean;
  /** Preselected project id; otherwise the workspace on screen, then the most recent one. */
  projectId: string | null;
  /** Paseo's sidebar project rows only tell us the project's display name. */
  projectName?: string | null;
  onClose?(): void;
  onCreated(): void;
}

const MODES_KEY = "@morphise-islands:modes";
type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void };
const storage = () => (globalThis as { localStorage?: Storage }).localStorage;
function readModes(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(storage()?.getItem(MODES_KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}
function rememberMode(provider: string, mode: string) {
  LAST.modes[provider] = mode;
  try {
    storage()?.setItem(MODES_KEY, JSON.stringify(LAST.modes));
  } catch {}
}

/** Choices persist for the session, like Paseo's own composer remembering the last model. */
const LAST = {
  provider: null as string | null,
  model: null as string | null,
  thinking: null as string | null,
  /** Mode per provider: modes belong to a provider. Kept across restarts, see rememberMode. */
  modes: readModes(),
  worktree: true,
};

interface PaseoProviderPrefs {
  model?: string;
  mode?: string;
  thinkingByModel?: Record<string, string>;
}
/**
 * What Paseo's own New workspace screen last used, so the dialog starts from the same provider,
 * model, mode and thinking level. Read only; Paseo owns this record.
 */
function paseoPreferences(): { provider?: string; providerPreferences?: Record<string, PaseoProviderPrefs> } {
  try {
    const raw = storage()?.getItem("@paseo:create-agent-preferences");
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? (parsed as ReturnType<typeof paseoPreferences>) : {};
  } catch {
    return {};
  }
}

function uuid(): string {
  // Hermes has no crypto.randomUUID; the daemon only needs a well-formed v4 UUID.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

const LAST_PROJECT_KEY = "@morphise-islands:last-project";
function readLastProject(hostId: string): string | null {
  try {
    const parsed: unknown = JSON.parse(storage()?.getItem(LAST_PROJECT_KEY) ?? "{}");
    const id = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>)[hostId] : null;
    return typeof id === "string" ? id : null;
  } catch {
    return null;
  }
}
function rememberLastProject(hostId: string, projectId: string) {
  try {
    const parsed: unknown = JSON.parse(storage()?.getItem(LAST_PROJECT_KEY) ?? "{}");
    const all = parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
    storage()?.setItem(LAST_PROJECT_KEY, JSON.stringify({ ...all, [hostId]: projectId }));
  } catch {}
}

/** The project of the last workspace made here, then the workspace on screen, then the most recent. */
function useDefaultProjectId(hostId: string): string | null {
  const [onScreen] = useState(activeWorkspaceIdFromRoute);
  const [lastCreated] = useState(() => readLastProject(hostId));
  const recent = useWorkspaces({ hosts: [hostId], orderBy: ["lastPromptAt", "desc"] });
  const current = useWorkspace(onScreen ?? "", (w) => w.projectId);
  const latest = useWorkspace(recent[0] ?? "", (w) => w.projectId);
  return lastCreated ?? current ?? latest ?? null;
}

const shortBranch = (ref: string) => ref.replace(/^origin\//, "");

export function NewWorkspaceComposer({ theme, host, compact, projectId, projectName = null, onClose, onCreated }: NewWorkspaceComposerProps) {
  const paseo = usePaseo();
  const toast = useToast();
  const listBranches = useRpc(branchesRpc);
  const loadDefaults = useRpc(getNewWorkspaceDefaults);
  const saveAttachment = useRpc(saveAttachmentRpc);
  const c = theme.colors;
  const s = useStyles(theme, compact);

  // --- selection ---
  const projects = useProjects({ hosts: [host.id] });
  const fallbackProjectId = useDefaultProjectId(host.id);
  const [selectedId, setSelectedId] = useState<string | null>(projectId);
  const byName = useMemo(() => ({ hosts: [host.id], where: (p: { displayName: string }) => p.displayName === projectName }), [host.id, projectName]);
  const named = useProjects(byName)[0] ?? null;
  const wanted = selectedId ?? named?.id ?? fallbackProjectId;
  const selectedRef: ProjectRef | null =
    projects.find((r) => r.id === wanted) ?? projects.find((r) => r.key === wanted) ?? projects[0] ?? null;
  const project = useProject(selectedRef ?? { kind: "project", key: "", hostId: host.id, id: "" });
  const canWorktree = project?.kind === "git";
  // A project starts from its saved New workspace choice (Settings, General, New workspace); what is picked here goes first.
  const defaults = useQuery({
    queryKey: ["morphise-islands", "defaults", host.id, selectedRef?.id],
    enabled: !!selectedRef && canWorktree,
    staleTime: 0,
    retry: false,
    queryFn: () => loadDefaults({ projectId: selectedRef!.id }),
  });
  const [pickedWorktree, setWorktree] = useState<boolean | null>(null);
  const worktree = pickedWorktree ?? (defaults.data ? defaults.data.isolation === "worktree" : LAST.worktree);
  const useWorktree = canWorktree && worktree;
  // `null` picks the default branch; `undefined` means nothing is picked yet.
  const [pickedBranch, setBaseBranch] = useState<string | null | undefined>(undefined);
  const savedBranch = defaults.data && defaults.data.baseRef !== defaults.data.primaryRef ? defaults.data.baseRef : null;
  const baseBranch = pickedBranch === undefined ? savedBranch : pickedBranch;
  const [newBranch, setNewBranch] = useState("");
  const [prompt, setPromptState] = useState(getDraft);
  const setPrompt = useCallback((text: string) => {
    setPromptState(text);
    setDraft(text);
  }, []);

  // --- attachments: the + button, a pasted screenshot, or files dropped on the window ---
  const [attachments, setAttachmentsState] = useState<DraftAttachment[]>(getDraftAttachments);
  const setAttachments = useCallback((update: (list: DraftAttachment[]) => DraftAttachment[]) => {
    setAttachmentsState((list) => {
      const next = update(list);
      setDraftAttachments(next);
      return next;
    });
  }, []);
  const addFiles = useCallback(
    (files: DraftAttachment[]) => {
      const tooBig = files.filter((f) => f.size > MAX_ATTACHMENT_BYTES);
      if (tooBig.length > 0) toast.error(`${tooBig.map((f) => f.name).join(", ")}: larger than 10 MB`);
      const fitting = files.filter((f) => f.size <= MAX_ATTACHMENT_BYTES);
      if (fitting.length > 0) setAttachments((list) => [...list, ...fitting]);
    },
    [setAttachments, toast],
  );
  const onFileError = useCallback((message: string) => toast.error(message), [toast]);
  useEffect(() => listenForFiles(addFiles, onFileError), [addFiles, onFileError]);
  const [prefs] = useState(paseoPreferences);
  const [provider, setProvider] = useState(LAST.provider ?? prefs.provider ?? null);
  const [model, setModel] = useState(LAST.model);
  const [thinking, setThinking] = useState(LAST.thinking);
  const [mode, setMode] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // A different project has different branches and its own saved choice.
  useEffect(() => { setBaseBranch(undefined); setWorktree(null); }, [selectedRef?.id]);

  // --- menus ---
  const [menu, setMenu] = useState<MenuId | null>(null);
  const [anchors, setAnchors] = useState<Partial<Record<MenuId, number>>>({});
  const anchor = (id: MenuId) => (e: LayoutChangeEvent) => {
    const x = e.nativeEvent.layout.x;
    setAnchors((a) => (a[id] === x ? a : { ...a, [id]: x }));
  };
  const toggle = (id: MenuId) => setMenu((m) => (m === id ? null : id));

  // Cmd+P picks the project, as on Paseo's New workspace screen. The keybinding is scoped to this
  // dialog, and a scoped binding ranks above Paseo's global Cmd+P (Search files).
  const dialogScope = useActionScope("new-workspace");
  useActionHandler("workspace.pick-project", () => toggle("project"), { scope: dialogScope });
  useEffect(() => {
    setEscapeHandler(() => {
      if (!menu) return false;
      setMenu(null);
      return true;
    });
    return () => setEscapeHandler(null);
  }, [menu]);

  // --- data ---
  const providers = useQuery({
    queryKey: ["morphise-islands", "providers", host.id],
    staleTime: 60_000,
    queryFn: async (): Promise<ProviderOption[]> => {
      const snapshot = await paseo.providers.snapshot();
      return snapshot.entries
        .filter((e) => e.enabled !== false && e.status === "ready")
        .map((e) => ({
          id: e.provider,
          label: e.label ?? e.provider,
          models: (e.models ?? [])
            .filter((m) => m.isSelectable !== false)
            .map((m) => ({
              id: m.id,
              label: m.label,
              description: m.description ?? null,
              legacy: m.legacy === true,
              isDefault: m.isDefault === true,
              thinking: (m.thinkingOptions ?? []).map((t) => ({ id: t.id, label: t.label })),
              defaultThinking: m.defaultThinkingOptionId ?? null,
            })),
          modes: (e.modes ?? []).map((m) => ({ id: m.id, label: m.label, description: m.description ?? null, icon: m.icon ?? null })),
          defaultMode: e.defaultModeId ?? null,
        }));
    },
  });
  const branches = useQuery({
    queryKey: ["morphise-islands", "branches", host.id, project?.rootPath],
    enabled: !!project?.rootPath && canWorktree && menu === "branch",
    staleTime: 30_000,
    queryFn: () => listBranches({ cwd: project!.rootPath }),
  });

  const providerOption = providers.data?.find((p) => p.id === provider) ?? providers.data?.[0] ?? null;
  const providerPrefs = providerOption ? prefs.providerPreferences?.[providerOption.id] : undefined;
  const modelOption =
    providerOption?.models.find((m) => m.id === model) ??
    providerOption?.models.find((m) => m.id === providerPrefs?.model) ??
    providerOption?.models.find((m) => m.isDefault) ??
    providerOption?.models.find((m) => !m.legacy) ??
    providerOption?.models[0] ??
    null;
  const thinkingOption =
    modelOption?.thinking.find((t) => t.id === thinking) ??
    modelOption?.thinking.find((t) => t.id === providerPrefs?.thinkingByModel?.[modelOption.id]) ??
    modelOption?.thinking.find((t) => t.id === modelOption.defaultThinking) ??
    null;
  // Without a mode the provider falls back to its own first mode, which for some is a read-only
  // or ask-first mode. Pick what the user last chose, here or on Paseo's own screen.
  const modeOption = providerOption
    ? (providerOption.modes.find((m) => m.id === mode) ??
      providerOption.modes.find((m) => m.id === LAST.modes[providerOption.id]) ??
      providerOption.modes.find((m) => m.id === providerPrefs?.mode) ??
      providerOption.modes.find((m) => m.id === providerOption.defaultMode) ??
      providerOption.modes[0] ??
      null)
    : null;

  // --- create ---
  const ready = !defaults.isLoading && !!selectedRef && !!project && !!providerOption && prompt.trim().length > 0 && !submitting;
  // Open the new workspace as soon as the app knows it, like Paseo's own screen does, instead of
  // waiting until the worktree is set up, the agent runs and its first prompt has started.
  const [pendingWorkspace, setPendingWorkspace] = useState<string | null>(null);
  const finishRef = useRef<(() => void) | null>(null);
  const openedRef = useRef(false);
  const openPending = useCallback(
    (workspaceId: string) => {
      if (openedRef.current) return;
      openedRef.current = true;
      finishRef.current?.();
      openWorkspace(host.id, workspaceId);
    },
    [host.id],
  );
  const pendingKnown = useWorkspace(pendingWorkspace ?? "", (w) => w.id);
  useEffect(() => {
    if (pendingWorkspace && pendingKnown) openPending(pendingWorkspace);
  }, [pendingKnown, pendingWorkspace, openPending]);

  const submit = useCallback(async () => {
    if (!ready || !selectedRef || !project || !providerOption) return;
    setSubmitting(true);
    setMenu(null);
    const agentId = uuid();
    try {
      const branchName = newBranch.trim();
      const images = attachments.filter((a) => a.isImage).map((a) => ({ data: a.base64, mimeType: a.mimeType }));
      const files = await Promise.all(
        attachments
          .filter((a) => !a.isImage)
          .map(async (a) => {
            const saved = await saveAttachment({ fileName: a.name, mimeType: a.mimeType, base64: a.base64 });
            return { type: "uploaded_file" as const, id: saved.id, fileName: a.name, mimeType: a.mimeType, size: saved.size, path: saved.path };
          }),
      );
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        Object.assign(LAST, {
          provider: providerOption.id,
          model: modelOption?.id ?? null,
          thinking: thinkingOption?.id ?? null,
          worktree,
        });
        if (modeOption) rememberMode(providerOption.id, modeOption.id);
        rememberLastProject(host.id, selectedRef.id);
        setDraft("");
        setDraftAttachments([]);
        onCreated();
      };
      finishRef.current = finish;
      const created = await paseo.projects.ref(selectedRef).createWorkspace({
        onEvent: (snapshot) => {
          // "accepted" carries an id the app does not know yet; opening it then shows
          // "Workspace unavailable". From workspace_ready on, the effect below waits for the app.
          if (snapshot.phase === "accepted" || snapshot.phase === "failed") return;
          const id = snapshot.workspaceId ?? snapshot.workspace?.id;
          if (id) setPendingWorkspace(id);
        },
        ...(useWorktree
          ? {
              source: {
                kind: "worktree" as const,
                cwd: project.rootPath,
                projectId: selectedRef.id,
                ...(baseBranch ? { baseBranch } : {}),
                ...(branchName ? { action: "branch-off" as const, branchName } : {}),
              },
            }
          : {}),
        agent: {
          agentId,
          // The daemon re-bases this into the new worktree, relative to the source directory.
          cwd: project.rootPath,
          prompt: prompt.trim(),
          ...(images.length > 0 ? { images } : {}),
          ...(files.length > 0 ? { attachments: files } : {}),
          config: {
            provider: modelOption ? `${providerOption.id}/${modelOption.id}` : providerOption.id,
            ...(thinkingOption ? { thinkingOptionId: thinkingOption.id } : {}),
            ...(modeOption ? { modeId: modeOption.id } : {}),
          },
        },
      });
      setPendingWorkspace(created.id);
      // Should the app's workspace list lag behind, open it anyway after a short wait.
      setTimeout(() => openPending(created.id), 4000);
      void focusAgent(agentId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create the workspace");
      // Stays "submitting" on success until the dialog closes on the new workspace.
      setSubmitting(false);
    }
  }, [attachments, saveAttachment, baseBranch, modelOption, newBranch, onCreated, paseo, project, prompt, providerOption, ready, selectedRef, thinkingOption, modeOption, toast, useWorktree, worktree, host.id, openPending]);

  // Enter creates, Shift+Enter is a newline. Escape is the dialog's onRequestClose (see store).
  const onKeyPress = (e: { nativeEvent: { key: string; shiftKey?: boolean; isComposing?: boolean }; preventDefault?: () => void }) => {
    const { key, shiftKey, isComposing } = e.nativeEvent;
    if (isComposing || key !== "Enter" || shiftKey) return;
    e.preventDefault?.();
    void submit();
  };

  const branchLabel = !useWorktree ? "Current checkout" : baseBranch ? shortBranch(baseBranch) : "Default branch";
  const modelLabel = modelOption?.label ?? providerOption?.label ?? "Model";

  return (
    <View style={s.card}>
      <View style={s.header}>
        <Trigger theme={theme} onLayout={anchor("project")} onPress={() => toggle("project")} active={menu === "project"} label="Project">
          {selectedRef ? <ProjectIcon project={selectedRef} size={18} /> : <Icon name="Folder" size={16} color={c.foregroundMuted} />}
          <Text style={s.strong} numberOfLines={1}>{project?.displayName ?? "Choose project"}</Text>
          <Icon name="ChevronDown" size={13} color={c.foregroundMuted} />
        </Trigger>
        <Trigger theme={theme} onLayout={anchor("branch")} onPress={() => toggle("branch")} active={menu === "branch"} disabled={!useWorktree} label="Base branch">
          <Icon name="GitBranch" size={14} color={c.foregroundMuted} />
          <Text style={s.muted} numberOfLines={1}>{branchLabel}{useWorktree && newBranch.trim() ? ` → ${newBranch.trim()}` : ""}</Text>
          {useWorktree ? <Icon name="ChevronDown" size={13} color={c.foregroundMuted} /> : null}
        </Trigger>
        <Trigger theme={theme} onLayout={anchor("more")} onPress={() => toggle("more")} active={menu === "more"} label="More options">
          <Icon name="Ellipsis" size={16} color={c.foregroundMuted} />
        </Trigger>
        <View style={{ flex: 1 }} />
        <View style={s.hostPill}>
          <Icon name="Monitor" size={13} color={c.foregroundMuted} />
          <Text style={s.mutedSmall} numberOfLines={1}>{host.label}</Text>
        </View>
        {onClose ? (
          <Trigger theme={theme} onPress={onClose} label="Close">
            <Icon name="X" size={16} color={c.foregroundMuted} />
          </Trigger>
        ) : null}
      </View>

      <TextInput
        autoFocus
        multiline
        value={prompt}
        onChangeText={setPrompt}
        onKeyPress={onKeyPress as never}
        placeholder="What do you want to work on?"
        placeholderTextColor={c.foregroundMuted}
        style={s.prompt}
        accessibilityLabel="What do you want to work on?"
      />

      {attachments.length > 0 ? (
        <ScrollView horizontal style={s.attachments} contentContainerStyle={s.attachmentsContent} keyboardShouldPersistTaps="handled">
          {attachments.map((a) => (
            <View key={a.id} style={s.chip}>
              {a.isImage ? (
                <Image source={{ uri: `data:${a.mimeType};base64,${a.base64}` }} style={s.thumb} accessibilityLabel={a.name} />
              ) : (
                <View style={s.fileIcon}><Icon name="FileText" size={14} color={c.foregroundMuted} /></View>
              )}
              <View style={{ maxWidth: 140 }}>
                <Text style={s.chipName} numberOfLines={1}>{a.name}</Text>
                <Text style={s.chipSize}>{formatSize(a.size)}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${a.name}`} hitSlop={6}
                onPress={() => setAttachments((list) => list.filter((x) => x.id !== a.id))} style={s.chipRemove}>
                <Icon name="X" size={12} color={c.foregroundMuted} />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : null}

      <View style={s.footer}>
        {attachmentsSupported() ? (
          <Trigger theme={theme} onPress={() => chooseFiles(addFiles, onFileError)} label="Add images or files">
            <Icon name="Paperclip" size={14} color={c.foregroundMuted} />
          </Trigger>
        ) : null}
        <Trigger theme={theme} onLayout={anchor("model")} onPress={() => toggle("model")} active={menu === "model"} label="Model" shrink>
          {providerOption ? <View style={s.fixed}><ProviderIcon provider={providerOption.id} size={14} color={c.foreground} /></View> : null}
          <Text style={s.body} numberOfLines={1}>{modelLabel}</Text>
          <View style={s.fixed}><Icon name="ChevronDown" size={13} color={c.foregroundMuted} /></View>
        </Trigger>
        {/* Thinking is its own control, like next to Paseo's model picker. */}
        {thinkingOption ? (
          <Trigger theme={theme} onLayout={anchor("thinking")} onPress={() => toggle("thinking")} active={menu === "thinking"} label="Thinking">
            <Icon name="Brain" size={14} color={c.foregroundMuted} />
            <Text style={s.muted}>{thinkingOption.label}</Text>
            <Icon name="ChevronDown" size={13} color={c.foregroundMuted} />
          </Trigger>
        ) : null}
        {modeOption ? (
          <Trigger theme={theme} onLayout={anchor("mode")} onPress={() => toggle("mode")} active={menu === "mode"} label="Mode">
            <Icon name={modeOption.icon ?? "Shield"} size={14} color={c.foregroundMuted} />
            <Text style={s.muted} numberOfLines={1}>{modeOption.label}</Text>
            <Icon name="ChevronDown" size={13} color={c.foregroundMuted} />
          </Trigger>
        ) : null}
        <Trigger
          theme={theme}
          disabled={!canWorktree}
          onPress={() => setWorktree(!worktree)}
          label={useWorktree ? "Worktree, press for project folder" : "Project folder, press for worktree"}
        >
          <Icon name={useWorktree ? "GitBranch" : "Folder"} size={14} color={c.foregroundMuted} />
          <Text style={s.muted}>{useWorktree ? "Worktree" : "Local"}</Text>
        </Trigger>
        <View style={{ flex: 1 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Create workspace"
          disabled={!ready}
          onPress={() => void submit()}
          style={({ pressed }) => [s.create, !ready && { opacity: 0.45 }, pressed && { opacity: 0.8 }]}
        >
          {submitting ? <ActivityIndicator size="small" color={c.surface0} /> : <Text style={s.createText}>Create</Text>}
          <Icon name="CornerDownLeft" size={13} color={c.surface0} />
        </Pressable>
      </View>

      {/* Menus float over the card, anchored under (or above) their trigger. */}
      {menu === "project" ? (
        <Menu theme={theme} left={anchors.project ?? 12} top={48} searchPlaceholder="Search projects"
          items={projects.map((ref) => ({ key: ref.key, ref }))}
          render={(item, q) => (
            <ProjectItem projectRef={item.ref!} query={q} theme={theme} active={item.ref!.id === selectedRef?.id}
              onPress={() => { setSelectedId(item.ref!.id); setMenu(null); }} />
          )}
        />
      ) : null}
      {menu === "branch" ? (
        <Menu theme={theme} left={anchors.branch ?? 120} top={48} searchPlaceholder="Search branches"
          loading={branches.isLoading} error={branches.error ? "Could not read branches" : null}
          items={[
            { key: "__default", label: `Default branch${branches.data?.defaultBranch ? ` (${shortBranch(branches.data.defaultBranch)})` : ""}` },
            ...(branches.data?.branches ?? []).map((b) => ({ key: b, label: b })),
          ]}
          render={(item, q) =>
            q && item.key !== "__default" && !item.label!.toLowerCase().includes(q) ? null : (
              <MenuRow theme={theme} active={item.key === "__default" ? !baseBranch : item.key === baseBranch}
                onPress={() => { setBaseBranch(item.key === "__default" ? null : item.key); setMenu(null); }}>
                <Icon name="GitBranch" size={13} color={c.foregroundMuted} />
                <Text style={s.body} numberOfLines={1}>{item.label}</Text>
              </MenuRow>
            )
          }
          footer={
            <TextInput
              value={newBranch}
              onChangeText={setNewBranch}
              placeholder="New branch name (optional)"
              placeholderTextColor={c.foregroundMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={s.menuInput}
              accessibilityLabel="New branch name"
            />
          }
        />
      ) : null}
      {menu === "more" ? (
        <Menu theme={theme} left={anchors.more ?? 200} top={48}
          items={[{ key: "settings", label: "Dialog settings" }, { key: "clear", label: "Clear prompt" }]}
          render={(item) => (
            <MenuRow theme={theme} onPress={() => {
              setMenu(null);
              if (item.key === "clear") setPrompt("");
              else {
                onClose?.();
                const client = getClient();
                if (client) openSettingsPage(client, "islands");
              }
            }}>
              <Icon name={item.key === "clear" ? "Eraser" : "Settings"} size={13} color={c.foregroundMuted} />
              <Text style={s.body}>{item.label}</Text>
            </MenuRow>
          )}
        />
      ) : null}
      {menu === "model" ? (
        <View style={{ position: "absolute", left: Math.max(8, Math.min(anchors.model ?? 12, 70)), bottom: 52, zIndex: 10 }}>
          {providers.isLoading ? (
            <View style={s.thinkingRow}><ActivityIndicator size="small" color={c.foregroundMuted} /></View>
          ) : (
            <ModelPicker
              theme={theme}
              providers={providers.data ?? []}
              selected={providerOption && modelOption ? { provider: providerOption.id, model: modelOption.id } : null}
              onSelect={(p, m) => {
                setProvider(p);
                setModel(m);
                setThinking(null);
                setMode(null);
                setMenu(null);
              }}
            />
          )}
        </View>
      ) : null}
      {menu === "thinking" && modelOption ? (
        <Menu theme={theme} left={anchors.thinking ?? 120} bottom={52}
          items={modelOption.thinking.map((t) => ({ key: t.id, label: t.label }))}
          render={(item) => (
            <MenuRow theme={theme} active={item.key === thinkingOption?.id} onPress={() => { setThinking(item.key); setMenu(null); }}>
              <Text style={s.body}>{item.label}</Text>
            </MenuRow>
          )}
        />
      ) : null}
      {menu === "mode" && providerOption ? (
        <Menu theme={theme} left={anchors.mode ?? 160} bottom={52}
          items={providerOption.modes.map((m) => ({ key: m.id, label: m.label }))}
          render={(item) => {
            const option = providerOption.modes.find((m) => m.id === item.key);
            return (
              <MenuRow theme={theme} active={item.key === modeOption?.id} onPress={() => { setMode(item.key); setMenu(null); }}>
                <Icon name={option?.icon ?? "Shield"} size={13} color={c.foregroundMuted} />
                <View style={{ flexShrink: 1 }}>
                  <Text style={s.body}>{item.label}</Text>
                  {option?.description ? <Text style={s.mutedSmall} numberOfLines={2}>{option.description}</Text> : null}
                </View>
              </MenuRow>
            );
          }}
        />
      ) : null}
    </View>
  );
}

/** The new agent appears in client state shortly after creation; focusing it opens its workspace. */
async function focusAgent(agentId: string) {
  const client = getClient();
  for (let attempt = 0; client && attempt < 25; attempt++) {
    const composer = client.composers({ agentId })[0];
    if (composer) {
      try {
        await composer.focus();
        return;
      } catch {
        /* not routable yet */
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

// ---------- building blocks ----------

function Trigger({ theme, children, onPress, onLayout, active, disabled, label, shrink }: {
  theme: Theme; children: ReactNode; onPress(): void; onLayout?(e: LayoutChangeEvent): void;
  active?: boolean; disabled?: boolean; label?: string;
  /** Gives way first when the row is too narrow (long model names); the label truncates. */
  shrink?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      onLayout={onLayout}
      style={(state: PressState) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        height: 30,
        paddingHorizontal: 8,
        borderRadius: 8,
        maxWidth: 260,
        flexShrink: shrink ? 1 : 0,
        minWidth: shrink ? 0 : undefined,
        backgroundColor: active || state.hovered || state.pressed ? theme.colors.surface2 : "transparent",
        opacity: disabled ? 0.6 : 1,
      })}
    >
      {children}
    </Pressable>
  );
}

function MenuRow({ theme, children, onPress, active }: { theme: Theme; children: ReactNode; onPress(): void; active?: boolean }) {
  return (
    <Pressable
      accessibilityRole="menuitem"
      onPress={onPress}
      style={(state: PressState) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 7,
        backgroundColor: state.hovered || state.pressed ? theme.colors.surface2 : "transparent",
      })}
    >
      {children}
      <View style={{ flex: 1 }} />
      {active ? <Icon name="Check" size={13} color={theme.colors.foreground} /> : null}
    </Pressable>
  );
}

interface MenuItem {
  key: string;
  label?: string;
  header?: string;
  ref?: ProjectRef;
  provider?: string;
  model?: string;
}

/** A dropdown over the card. `render` gets the lowercased query and returns null to hide a row. */
function Menu({ theme, left, top, bottom, items, render, searchPlaceholder, footer, loading, error }: {
  theme: Theme; left: number; top?: number; bottom?: number; items: MenuItem[];
  render(item: MenuItem, query: string): ReactNode; searchPlaceholder?: string; footer?: ReactNode;
  loading?: boolean; error?: string | null;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const c = theme.colors;
  return (
    <View
      style={{
        position: "absolute",
        left: Math.max(8, left),
        ...(top !== undefined ? { top } : {}),
        ...(bottom !== undefined ? { bottom } : {}),
        width: 300,
        maxHeight: 340,
        padding: 6,
        gap: 4,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface0,
        shadowColor: "#000",
        shadowOpacity: 0.18,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 8 },
        elevation: 12,
        zIndex: 10,
      }}
    >
      {searchPlaceholder ? (
        <TextInput
          autoFocus
          value={query}
          onChangeText={setQuery}
          placeholder={searchPlaceholder}
          placeholderTextColor={c.foregroundMuted}
          autoCapitalize="none"
          autoCorrect={false}
          style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: c.surface1, color: c.foreground, fontSize: theme.fontSize?.sm ?? 13 }}
          accessibilityLabel={searchPlaceholder}
        />
      ) : null}
      {loading ? <ActivityIndicator style={{ padding: 8 }} color={c.foregroundMuted} /> : null}
      {error ? <Text style={{ color: c.statusDanger, padding: 8, fontSize: theme.fontSize?.sm ?? 13 }}>{error}</Text> : null}
      <ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled">
        {items.map((item) => <View key={item.key}>{render(item, q)}</View>)}
      </ScrollView>
      {footer}
    </View>
  );
}

function ProjectItem({ projectRef, query, theme, active, onPress }: {
  projectRef: ProjectRef; query: string; theme: Theme; active: boolean; onPress(): void;
}) {
  const name = useProject(projectRef, (p) => p.displayName) ?? projectRef.id;
  if (query && !name.toLowerCase().includes(query)) return null;
  return (
    <MenuRow theme={theme} active={active} onPress={onPress}>
      <ProjectIcon project={projectRef} size={16} />
      <Text style={{ color: theme.colors.foreground, fontSize: theme.fontSize?.base ?? 14 }} numberOfLines={1}>{name}</Text>
    </MenuRow>
  );
}

function useStyles(theme: Theme, compact: boolean) {
  return useMemo(() => {
    const c = theme.colors;
    const base = theme.fontSize?.base ?? 14;
    const sm = theme.fontSize?.sm ?? 12;
    return {
      card: { width: "100%" as const, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface1 },
      header: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 2,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: c.border,
      },
      hostPill: { flexDirection: "row" as const, alignItems: "center" as const, gap: 5, paddingHorizontal: 8, maxWidth: 180 },
      prompt: {
        minHeight: compact ? 140 : 190,
        maxHeight: 420,
        paddingHorizontal: 20,
        paddingVertical: 16,
        color: c.foreground,
        fontSize: theme.fontSize?.content ?? base + 1,
        textAlignVertical: "top",
        borderWidth: 0,
        outlineStyle: "none", // web: the borderless prompt needs no focus ring
      } as never,
      attachments: { flexGrow: 0, marginHorizontal: 12 },
      attachmentsContent: { gap: 8, paddingVertical: 6 },
      chip: { flexDirection: "row" as const, alignItems: "center" as const, gap: 8, paddingLeft: 6, paddingRight: 4, paddingVertical: 5, borderRadius: 10, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface1 },
      thumb: { width: 32, height: 32, borderRadius: 6 },
      fileIcon: { width: 32, height: 32, borderRadius: 6, alignItems: "center" as const, justifyContent: "center" as const, backgroundColor: c.surface2 },
      chipName: { color: c.foreground, fontSize: theme.fontSize?.sm ?? 12 },
      chipSize: { color: c.foregroundMuted, fontSize: (theme.fontSize?.sm ?? 12) - 1 },
      chipRemove: { padding: 4, borderRadius: 6 },
      footer: { flexDirection: "row" as const, alignItems: "center" as const, gap: 4, paddingHorizontal: 12, paddingBottom: 12, paddingTop: 4 },
      strong: { color: c.foreground, fontSize: base, fontWeight: "500" as const, flexShrink: 1 },
      body: { color: c.foreground, fontSize: base - 1, flexShrink: 1 },
      fixed: { flexShrink: 0 },
      muted: { color: c.foregroundMuted, fontSize: base - 1, flexShrink: 1 },
      mutedSmall: { color: c.foregroundMuted, fontSize: sm, flexShrink: 1 },
      create: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 8,
        height: 32,
        paddingHorizontal: 14,
        borderRadius: 8,
        backgroundColor: c.foreground,
        flexShrink: 0,
      },
      createText: { color: c.surface0, fontWeight: "600" as const, fontSize: base - 1 },
      menuInput: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: c.border, color: c.foreground, fontSize: sm + 1 },
      menuHeader: { flexDirection: "row" as const, alignItems: "center" as const, gap: 6, paddingHorizontal: 10, paddingTop: 8, paddingBottom: 2 },
      thinkingRow: { flexDirection: "row" as const, flexWrap: "wrap" as const, alignItems: "center" as const, gap: 4, padding: 6, borderTopWidth: 1, borderTopColor: c.border },
      thinkingChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: c.surface2 },
    };
  }, [theme, compact]);
}
