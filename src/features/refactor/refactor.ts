/**
 * Refactoring tools.
 *   renameSymbol  → token-accurate rename across every .dunma file
 *                   (comments and unrelated words are never touched)
 *   formatSource  → re-indent by brace depth, normalise spacing
 *   extractAbility→ move selected effect lines of a unit into a new ability
 */
import { scanDunMa } from "../../core";
import type { FileMap } from "../explorer/vfs";

export interface RenameEdit {
  file: string;
  line: number;
  column: number;
  before: string;
  after: string;
}

const lineStarts = (src: string) => {
  const starts = [0];
  for (let i = 0; i < src.length; i++) if (src[i] === "\n") starts.push(i + 1);
  return starts;
};

export function findRenameEdits(files: FileMap, oldName: string, newName: string): RenameEdit[] {
  const edits: RenameEdit[] = [];
  for (const file of Object.keys(files).filter((p) => p.endsWith(".dunma") || p.endsWith(".dtest"))) {
    const src = files[file];
    const lines = src.split("\n");
    if (file.endsWith(".dtest")) {
      lines.forEach((l, i) => {
        const re = new RegExp(`\\b${oldName}\\b`, "g");
        if (!l.trim().startsWith("#") && re.test(l)) edits.push({ file, line: i + 1, column: l.search(new RegExp(`\\b${oldName}\\b`)) + 1, before: l, after: l.replace(re, newName) });
      });
      continue;
    }
    for (const t of scanDunMa(src).tokens) {
      if ((t.kind === "identifier" || t.kind === "word") && t.value === oldName) {
        const l = lines[t.line - 1];
        edits.push({ file, line: t.line, column: t.column, before: l, after: l.slice(0, t.column - 1) + newName + l.slice(t.column - 1 + oldName.length) });
      }
    }
  }
  return edits;
}

export function applyRename(files: FileMap, oldName: string, newName: string): FileMap {
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(newName)) throw new Error(`“${newName}” is not a valid DunMa identifier.`);
  const next = { ...files };
  const byFile = new Map<string, RenameEdit[]>();
  for (const e of findRenameEdits(files, oldName, newName)) byFile.set(e.file, [...(byFile.get(e.file) ?? []), e]);
  for (const [file, edits] of byFile) {
    if (file.endsWith(".dtest")) {
      next[file] = files[file].split("\n").map((l) => (l.trim().startsWith("#") ? l : l.replace(new RegExp(`\\b${oldName}\\b`, "g"), newName))).join("\n");
      continue;
    }
    const starts = lineStarts(files[file]);
    let src = files[file];
    for (const e of [...edits].sort((a, b) => b.line - a.line || b.column - a.column)) {
      const at = starts[e.line - 1] + e.column - 1;
      src = src.slice(0, at) + newName + src.slice(at + oldName.length);
    }
    next[file] = src;
  }
  return next;
}

export function formatSource(src: string, indent = "    "): string {
  let depth = 0;
  let inBlock = false;
  return src
    .split("\n")
    .map((raw) => {
      const line = raw.trim();
      if (inBlock) { if (line.includes("*/")) inBlock = false; return indent.repeat(depth) + line; }
      if (line.startsWith("/*") && !line.includes("*/")) inBlock = true;
      const code = line.replace(/\/\/.*$/, "").replace(/"(?:\\.|[^"\\])*"/g, "");
      const opens = (code.match(/{/g) ?? []).length;
      const closes = (code.match(/}/g) ?? []).length;
      const leadingClose = code.startsWith("}") ? 1 : 0;
      const current = Math.max(0, depth - leadingClose);
      depth = Math.max(0, depth + opens - closes);
      return line ? indent.repeat(current) + line.replace(/\s+;/g, ";").replace(/,(?=\S)/g, ", ").replace(/[ \t]+$/g, "") : "";
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}

/** Wrap the selected statement lines (inside a unit) into a new ability. */
export function extractAbility(src: string, fromLine: number, toLine: number, name: string): string {
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) throw new Error(`“${name}” is not a valid ability name.`);
  const lines = src.split("\n");
  const picked = lines.slice(fromLine - 1, toLine).map((l) => l.trim()).filter(Boolean);
  if (!picked.length || !picked.every((l) => /^(deal|heal|modify)\b.*;$/.test(l))) throw new Error("Select one or more effect statements (deal / heal / modify).");
  // find enclosing unit and its closing brace
  let unitStart = -1;
  for (let i = fromLine - 1; i >= 0; i--) if (/^\s*unit\s+\w+/.test(lines[i])) { unitStart = i; break; }
  if (unitStart < 0) throw new Error("Selection is not inside a unit.");
  let depth = 0;
  let unitEnd = -1;
  for (let i = unitStart; i < lines.length; i++) {
    depth += (lines[i].match(/{/g) ?? []).length - (lines[i].match(/}/g) ?? []).length;
    if (depth === 0 && i > unitStart) { unitEnd = i; break; }
  }
  if (unitEnd < 0) throw new Error("Unit block is not closed.");
  const block = [`    ability ${name} priority 0 {`, ...picked.map((l) => `        ${l}`), "    }"];
  const result = [...lines];
  result.splice(unitEnd, 0, ...block);
  result.splice(fromLine - 1, toLine - fromLine + 1);
  return result.join("\n");
}
