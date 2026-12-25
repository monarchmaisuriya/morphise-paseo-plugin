// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): client/attachments.ts
import { Platform } from "react-native";

/** A file added to the New workspace dialog, read into memory until the workspace is created. */
export interface DraftAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  /** Base64 contents without a data: prefix. */
  base64: string;
  isImage: boolean;
}

// This plugin typechecks without the DOM library. Declare only what this module uses.
interface DomFile {
  name: string;
  type: string;
  size: number;
}
interface DomFileList {
  length: number;
  [index: number]: DomFile;
}
interface DomInput {
  type: string;
  multiple: boolean;
  files: DomFileList | null;
  style: { display: string };
  onchange: (() => void) | null;
  click(): void;
  remove(): void;
}
interface DomTransferEvent {
  clipboardData?: { files: DomFileList } | null;
  dataTransfer?: { files: DomFileList; types: ArrayLike<string>; dropEffect: string } | null;
  preventDefault(): void;
  stopPropagation(): void;
}
declare const document: {
  createElement(tag: "input"): DomInput;
  body: { appendChild(node: DomInput): void };
  addEventListener(type: string, fn: (event: DomTransferEvent) => void, capture?: boolean): void;
  removeEventListener(type: string, fn: (event: DomTransferEvent) => void, capture?: boolean): void;
};
declare class FileReader {
  result: string | null;
  onload: (() => void) | null;
  onerror: (() => void) | null;
  readAsDataURL(file: DomFile): void;
}

export const attachmentsSupported = () => Platform.OS === "web" && typeof document !== "undefined";

let counter = 0;

function read(file: DomFile): Promise<DraftAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.onload = () => {
      const url = reader.result ?? "";
      const comma = url.indexOf(",");
      const mimeType = file.type || "application/octet-stream";
      counter += 1;
      resolve({
        id: `att-${Date.now()}-${counter}`,
        name: file.name || "pasted-image.png",
        mimeType,
        size: file.size,
        base64: comma === -1 ? "" : url.slice(comma + 1),
        isImage: mimeType.startsWith("image/"),
      });
    };
    reader.readAsDataURL(file);
  });
}

function readAll(files: DomFileList | null | undefined): Promise<DraftAttachment[]> {
  const list: DomFile[] = [];
  for (let i = 0; files && i < files.length; i += 1) list.push(files[i]);
  return Promise.all(list.map(read));
}

/** Opens the system file chooser. */
export function chooseFiles(onFiles: (files: DraftAttachment[]) => void, onError: (message: string) => void) {
  if (!attachmentsSupported()) return;
  const input = document.createElement("input");
  input.type = "file";
  input.multiple = true;
  input.style.display = "none";
  input.onchange = () => {
    readAll(input.files)
      .then(onFiles, (error: Error) => onError(error.message))
      .finally(() => input.remove());
  };
  document.body.appendChild(input);
  input.click();
}

/**
 * While the dialog is open: files pasted (screenshots from the clipboard) or dropped anywhere on the
 * window are added to it. Text pastes are left alone.
 */
export function listenForFiles(onFiles: (files: DraftAttachment[]) => void, onError: (message: string) => void): () => void {
  if (!attachmentsSupported()) return () => {};
  const add = (files: DomFileList | null | undefined) => readAll(files).then(onFiles, (error: Error) => onError(error.message));
  const onPaste = (event: DomTransferEvent) => {
    const files = event.clipboardData?.files;
    if (!files || files.length === 0) return;
    event.preventDefault();
    event.stopPropagation();
    void add(files);
  };
  const hasFiles = (event: DomTransferEvent) => Array.from(event.dataTransfer?.types ?? []).includes("Files");
  const onDragOver = (event: DomTransferEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  };
  const onDrop = (event: DomTransferEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    void add(event.dataTransfer?.files);
  };
  // Capture, so Paseo's own drop targets under the dialog do not take the files first.
  document.addEventListener("paste", onPaste, true);
  document.addEventListener("dragover", onDragOver, true);
  document.addEventListener("drop", onDrop, true);
  return () => {
    document.removeEventListener("paste", onPaste, true);
    document.removeEventListener("dragover", onDragOver, true);
    document.removeEventListener("drop", onDrop, true);
  };
}

export const formatSize = (bytes: number) =>
  bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
