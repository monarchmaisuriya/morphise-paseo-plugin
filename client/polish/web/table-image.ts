import { Platform } from "react-native";
import { imageGrid, type CellRange, type Grid } from "./table-copy";

interface Drawing {
  font: string; fillStyle: string; strokeStyle: string; textBaseline: string;
  measureText(text: string): { width: number };
  fillRect(x: number, y: number, width: number, height: number): void;
  strokeRect(x: number, y: number, width: number, height: number): void;
  fillText(text: string, x: number, y: number): void;
}
interface Canvas { width: number; height: number; getContext(type: "2d"): Drawing | null; toBlob(callback: (blob: Blob | null) => void, type: string): void }
declare const document: { createElement(tag: "canvas"): Canvas };
declare const navigator: { clipboard?: { write(items: unknown[]): Promise<void> } };
declare const ClipboardItem: { new (data: Record<string, Promise<Blob>>): unknown; supports?(type: string): boolean };

export const canCopyTableImage = () => Platform.OS === "web" && typeof navigator !== "undefined" && !!navigator.clipboard?.write && typeof ClipboardItem !== "undefined" && (!ClipboardItem.supports || ClipboardItem.supports("image/png"));

export async function tableImage(grid: Grid, ranges?: readonly CellRange[], colors = { foreground: "#eeeeee", background: "#181818", header: "#303030", border: "#777777" }): Promise<Blob> {
  const rows = imageGrid(grid, ranges);
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser could not create a table image");
  ctx.font = "14px sans-serif";
  const widths = rows[0]!.map((_, column) => Math.ceil(Math.max(60, ...rows.map((row) => row[column]!.split(/\r?\n/).reduce((width, line) => Math.max(width, ctx.measureText(line).width), 0))) + 24));
  const heights = rows.map((row) => Math.max(...row.map((text) => text.split(/\r?\n/).length)) * 20 + 16);
  const width = widths.reduce((sum, value) => sum + value, 0), height = heights.reduce((sum, value) => sum + value, 0);
  if (width > 8192 || height > 8192 || width * height > 8000000) throw new Error("Table image exceeds the 8-million-pixel limit; copy fewer cells");
  canvas.width = width; canvas.height = height;
  ctx.font = "14px sans-serif"; ctx.textBaseline = "top";
  ctx.fillStyle = colors.background; ctx.fillRect(0, 0, width, height);
  let y = 0;
  rows.forEach((row, index) => {
    let x = 0;
    if (!index) { ctx.fillStyle = colors.header; ctx.fillRect(0, 0, width, heights[0]!); }
    row.forEach((text, column) => {
      ctx.strokeStyle = colors.border; ctx.strokeRect(x + 0.5, y + 0.5, widths[column]! - 1, heights[index]! - 1);
      ctx.fillStyle = colors.foreground;
      text.split(/\r?\n/).forEach((line, lineIndex) => ctx.fillText(line, x + 12, y + 8 + lineIndex * 20));
      x += widths[column]!;
    });
    y += heights[index]!;
  });
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("PNG encoding failed; table was not copied")), "image/png"));
}

export function copyTableImage(grid: Grid, ranges?: readonly CellRange[], colors?: Parameters<typeof tableImage>[2]): Promise<void> {
  if (!canCopyTableImage()) return Promise.reject(new Error("Image clipboard is unavailable in this browser; use Markdown copy"));
  return navigator.clipboard!.write([new ClipboardItem({ "image/png": tableImage(grid, ranges, colors) })]);
}
