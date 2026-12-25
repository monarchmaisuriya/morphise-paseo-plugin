// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): client/store.ts
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { useSyncExternalStore } from "react";

/**
 * The dialog is opened by an action `run`, which cannot render. A mounted host component
 * (the sidebar row) subscribes here and draws the Modal over whatever screen is showing.
 */
export interface ModalState {
  open: boolean;
  /** Project id to preselect, e.g. from "New workspace in this project". */
  projectId: string | null;
  /** Project display name to preselect when only that is known (Paseo's sidebar project rows). */
  projectName: string | null;
  /** Bumps on every open so the form resets to fresh defaults. */
  session: number;
}

let state: ModalState = { open: false, projectId: null, projectName: null, session: 0 };
let client: PluginClientContext | null = null;
const listeners = new Set<() => void>();

function set(next: ModalState) {
  state = next;
  for (const listener of listeners) listener();
}

export function bindClient(value: PluginClientContext | null) {
  client = value;
}

export function getClient(): PluginClientContext | null {
  return client;
}

/** Opens the floating dialog, or the full-screen form when no host is mounted to draw it. */
export function openNewWorkspace(projectId: string | null = null, projectName: string | null = null) {
  if (hostList.length > 0) {
    set({ open: true, projectId, projectName, session: state.session + 1 });
    return;
  }
  client?.openScreen({ screenId: "new", params: projectId ? { projectId } : {} });
}

export function closeNewWorkspace() {
  if (state.open) set({ ...state, open: false });
}

/**
 * Hosts register from an effect, so a host hidden by React Activity (a collapsed sidebar) drops
 * out and re-registers when shown again. The oldest live host draws the Modal.
 */
const hostList: ((primary: boolean) => void)[] = [];

/** Whether a mounted host can draw the dialog right now. */
export const hasHost = () => hostList.length > 0;

function electPrimary() {
  hostList.forEach((setPrimary, index) => setPrimary(index === 0));
}

export function registerHost(setPrimary: (primary: boolean) => void): () => void {
  hostList.push(setPrimary);
  electPrimary();
  return () => {
    const index = hostList.indexOf(setPrimary);
    if (index !== -1) hostList.splice(index, 1);
    setPrimary(false);
    electPrimary();
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useModalState(): ModalState {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

/** Whether the dialog's action is registered right now: Paseo's Shortcut throws for an action that is not. */
let dialogAdded = false;
export function setDialogAdded(added: boolean) {
  dialogAdded = added;
  for (const listener of listeners) listener();
}
export function useDialogAdded(): boolean {
  return useSyncExternalStore(subscribe, () => dialogAdded, () => dialogAdded);
}

/** Files added to the dialog survive closing it too, like the prompt. */
let draftAttachments: import("./attachments").DraftAttachment[] = [];
export const getDraftAttachments = () => draftAttachments;
export const setDraftAttachments = (list: import("./attachments").DraftAttachment[]) => {
  draftAttachments = list;
};

/** The unsent prompt survives closing the dialog; it is cleared once a workspace is created. */
let draft = "";
export const getDraft = () => draft;
export const setDraft = (text: string) => {
  draft = text;
};

/**
 * Escape reaches the dialog's onRequestClose wherever focus is (a menu's search field too).
 * The composer registers what Escape should close first; returning true consumes it.
 */
let escapeHandler: (() => boolean) | null = null;
export function setEscapeHandler(handler: (() => boolean) | null) {
  escapeHandler = handler;
}
export function requestCloseNewWorkspace() {
  if (escapeHandler?.()) return;
  closeNewWorkspace();
}
