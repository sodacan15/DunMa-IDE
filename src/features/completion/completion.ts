/**
 * Code completion & intelligent assistance.
 *  - keyword / snippet / symbol completion (units, abilities, battles, stats)
 *  - member completion after `self.` `target.` `source.`
 *  - hover tooltips with quick documentation
 *  - real-time linting through the core validator + lint extensions
 */
import { autocompletion, snippetCompletion, type Completion, type CompletionContext } from "@codemirror/autocomplete";
import { linter, type Diagnostic } from "@codemirror/lint";
import { hoverTooltip, type EditorView } from "@codemirror/view";
import { parseDunMa, validateProgram } from "../../core";
import type { DunMaDiagnostic } from "../../core";
import type { Snippet } from "../extensions/registry";
import { KEYWORD_DOCS, STAT_NAMES } from "./languageDocs";

function symbols(source: string) {
  const program = parseDunMa(source);
  const stats = new Set(STAT_NAMES);
  program.units.forEach((u) => u.stats.forEach((s) => stats.add(s.name)));
  return {
    units: program.units.map((u) => u.name),
    rules: program.units.flatMap((u) => [...u.abilities.map((a) => a.name), ...u.passives.map((p) => p.name)]),
    battles: program.battles.map((b) => b.name),
    stats: [...stats],
  };
}

export function dunmaCompletion(getSnippets: () => Snippet[]) {
  return autocompletion({
    activateOnTyping: true,
    override: [
      (ctx: CompletionContext) => {
        const member = ctx.matchBefore(/\b(self|target|source|it)\.\w*/);
        const source = ctx.state.doc.toString();
        if (member) {
          const dot = member.text.indexOf(".");
          return { from: member.from + dot + 1, options: symbols(source).stats.map((s) => ({ label: s, type: "property", detail: "stat" })) };
        }
        const word = ctx.matchBefore(/[A-Za-z_]\w*/);
        if (!word && !ctx.explicit) return null;
        const sym = symbols(source);
        const options: Completion[] = [
          ...Object.entries(KEYWORD_DOCS).map(([label, info]) => ({ label, type: "keyword", info, boost: -1 })),
          ...sym.units.map((label) => ({ label, type: "class", detail: "unit" })),
          ...sym.rules.map((label) => ({ label, type: "function", detail: "rule" })),
          ...sym.battles.map((label) => ({ label, type: "namespace", detail: "battle" })),
          ...sym.stats.map((label) => ({ label, type: "property", detail: "stat" })),
          ...getSnippets().map((s) => snippetCompletion(s.body, { label: s.label, detail: s.detail, type: "text", boost: 2 })),
        ];
        return { from: word ? word.from : ctx.pos, options, validFor: /^\w*$/ };
      },
    ],
  });
}

export const hoverDocs = hoverTooltip((view, pos) => {
  const line = view.state.doc.lineAt(pos);
  let start = pos;
  let end = pos;
  while (start > line.from && /\w/.test(line.text[start - line.from - 1])) start--;
  while (end < line.to && /\w/.test(line.text[end - line.from])) end++;
  const word = line.text.slice(start - line.from, end - line.from);
  const doc = KEYWORD_DOCS[word];
  if (!doc) return null;
  return {
    pos: start,
    end,
    above: true,
    create() {
      const dom = document.createElement("div");
      dom.className = "nb-hover-doc";
      dom.innerHTML = `<strong>${word}</strong><span>${doc.replace(/</g, "&lt;")}</span>`;
      return { dom };
    },
  };
});

export function toCmDiagnostics(view: EditorView, list: DunMaDiagnostic[]): Diagnostic[] {
  const doc = view.state.doc;
  return list.map((d) => {
    const line = doc.line(Math.min(Math.max(1, d.line), doc.lines));
    const from = Math.min(line.from + Math.max(0, d.column - 1), line.to);
    let to = from;
    while (to < line.to && /[\w.]/.test(doc.sliceString(to, to + 1))) to++;
    return { from, to: Math.max(to, Math.min(from + 1, line.to)), severity: d.severity, message: `${d.code}: ${d.message}`, source: "DunMa" };
  });
}

export function dunmaLinter(extraLint: () => ((src: string) => DunMaDiagnostic[])[]) {
  return linter(
    (view) => {
      const src = view.state.doc.toString();
      const base = validateProgram(src).diagnostics;
      const extra = extraLint().flatMap((fn) => { try { return fn(src); } catch { return []; } });
      return toCmDiagnostics(view, [...base, ...extra]);
    },
    { delay: 400 },
  );
}
