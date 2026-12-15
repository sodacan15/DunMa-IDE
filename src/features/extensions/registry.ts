/**
 * Extensions / plugins.
 * Each extension is a plain object that contributes optional capabilities:
 *   snippets  → extra completions in the editor
 *   lint      → extra diagnostics (run after the core validator)
 *   theme     → CSS variable overrides for the whole IDE
 *   editor    → flags consumed by the editor (wordWrap, formatOnSave, minimap)
 * To add a plugin: append an entry to BUILTIN_EXTENSIONS. No other file changes needed.
 */
import { parseDunMa } from "../../core";
import type { DunMaDiagnostic } from "../../core";

export interface Snippet { label: string; detail: string; body: string }

export interface Extension {
  id: string;
  name: string;
  version: string;
  author: string;
  category: "Language" | "Linter" | "Theme" | "Editor";
  description: string;
  defaultEnabled: boolean;
  snippets?: Snippet[];
  lint?: (source: string) => DunMaDiagnostic[];
  theme?: Record<string, string>;
  editor?: { wordWrap?: boolean; formatOnSave?: boolean };
}

export const BUILTIN_EXTENSIONS: Extension[] = [
  {
    id: "dunma.snippets",
    name: "DunMa Snippets",
    version: "1.2.0",
    author: "DunMa Team",
    category: "Language",
    description: "Templates for units, passives, abilities and battles (type the prefix, press Enter).",
    defaultEnabled: true,
    snippets: [
      { label: "unit", detail: "unit block", body: "unit ${Name} {\n    stat hp = 30;\n    stat atk = 8;\n    stat def = 3;\n    stat spd = 5;\n}" },
      { label: "passive", detail: "passive trigger", body: "passive ${Name} on damaged limit 1 per turn {\n    deal 2 to source;\n}" },
      { label: "ability", detail: "ability with priority", body: "ability ${Name} priority 1 {\n    deal self.atk - target.def to target;\n}" },
      { label: "battle", detail: "battle declaration", body: "battle ${Name} {\n    team A: Knight;\n    team B: Goblin;\n    seed 42;\n}" },
      { label: "engine", detail: "engine roles", body: "engine { vital: hp; initiative: spd; attack: atk; }" },
      { label: "policy", detail: "conflict policy", body: "policy { order: priority, specific, declared; }" },
    ],
  },
  {
    id: "dunma.balance-linter",
    name: "Balance Linter",
    version: "0.9.1",
    author: "DunMa Team",
    category: "Linter",
    description: "Warns about units without abilities, zero-speed units and extreme stat values.",
    defaultEnabled: true,
    lint: (source) => {
      const out: DunMaDiagnostic[] = [];
      for (const unit of parseDunMa(source).units) {
        if (!unit.abilities.length) out.push({ severity: "info", code: "BAL-001", message: `Unit ${unit.name} has no abilities; it will only use the basic attack.`, line: unit.line, column: unit.column });
        for (const s of unit.stats) {
          if (s.value > 999) out.push({ severity: "warning", code: "BAL-002", message: `Stat ${s.name} = ${s.value} is unusually large.`, line: s.line, column: s.column });
          if (s.name === "spd" && s.value <= 0) out.push({ severity: "warning", code: "BAL-003", message: `${unit.name} has no speed and may never act.`, line: s.line, column: s.column });
        }
      }
      return out;
    },
  },
  { id: "editor.format-on-save", name: "Format on Save", version: "1.0.0", author: "DunMa Team", category: "Editor", description: "Re-indents the document every time you save (Ctrl+S).", defaultEnabled: false, editor: { formatOnSave: true } },
  { id: "editor.word-wrap", name: "Word Wrap", version: "1.0.0", author: "DunMa Team", category: "Editor", description: "Soft-wraps long lines in the editor.", defaultEnabled: false, editor: { wordWrap: true } },
  {
    id: "theme.netbeans-light", name: "NetBeans Light Theme", version: "1.0.0", author: "DunMa Team", category: "Theme",
    description: "Classic light NetBeans look for the IDE chrome (editor stays dark for contrast).", defaultEnabled: false,
    theme: { "--nb-bg": "#f2f2f2", "--nb-panel": "#ffffff", "--nb-panel-2": "#e9e9ec", "--nb-border": "#c9c9cf", "--nb-text": "#1f2328", "--nb-text-dim": "#5c6370", "--nb-hover": "#dfe6f1", "--nb-select": "#c7d7f0", "--nb-accent": "#2f6fd6" },
  },
  {
    id: "theme.high-contrast", name: "High Contrast Theme", version: "1.0.0", author: "DunMa Team", category: "Theme",
    description: "Black background with bright borders for accessibility.", defaultEnabled: false,
    theme: { "--nb-bg": "#000000", "--nb-panel": "#050505", "--nb-panel-2": "#111111", "--nb-border": "#8a8a8a", "--nb-text": "#ffffff", "--nb-text-dim": "#d0d0d0", "--nb-hover": "#1d2b44", "--nb-select": "#264f78", "--nb-accent": "#ffd400" },
  },
];

export const activeExtensions = (enabled: string[]) => BUILTIN_EXTENSIONS.filter((e) => enabled.includes(e.id));
export const defaultEnabledExtensions = () => BUILTIN_EXTENSIONS.filter((e) => e.defaultEnabled).map((e) => e.id);
