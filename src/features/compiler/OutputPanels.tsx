/** Output window, Problems list and Lexical Analyzer (token table). */
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, AlertTriangle, FileCode2, Info } from "lucide-react";
import { categoryForToken, scanDunMa } from "../../core";
import type { DunMaDiagnostic } from "../../core";
import type { OutputLine } from "./compiler";

export function OutputPanel({ lines, onJump }: { lines: OutputLine[]; onJump: (file: string, line: number, col: number) => void }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [lines]);
  if (!lines.length) return <div className="nb-empty">No output yet. Build (F11), Run (F6) or Validate (F9) a file.</div>;
  return (
    <div className="nb-console">
      {lines.map((l, i) => (
        <div key={i} className={`nb-out ${l.level} ${l.file ? "link" : ""}`} onClick={() => l.file && l.line && onJump(l.file, l.line, l.column ?? 1)}>{l.text}</div>
      ))}
      <div ref={end} />
    </div>
  );
}

export interface Problem extends DunMaDiagnostic { file: string }

const DIAGNOSTIC_HELP: Record<string, string> = {
  LEX: "Lexical stage: the scanner could not tokenize part of the source. Look for stray characters, smart quotes or an unterminated string/comment.",
  PAR: "Syntax stage: the token stream does not match the grammar. Check the surrounding declaration for a missing “;”, “}”, keyword or operand.",
  SEM: "Semantic stage: the program parses but breaks the language rules (undeclared names, missing engine stats, invalid references, limits…).",
  BAL: "Balance linter: a style/balance warning from an enabled plugin - it does not stop the build.",
  RUN: "Runtime stage: the battle simulator stopped on an error while resolving the program.",
  "LEX-001": "Invalid character or malformed token. The scanner skips it and keeps going, so check the reported column carefully.",
  "PAR-001": "First syntax error. Fix this one before chasing the ones after it - the parser stops here.",
  "SEM-002": "Two units share a name. Rename one of them.",
  "SEM-008": "A battle references a unit that is not declared (or is declared later). Declare the unit above the battle.",
  "SEM-010": "A check/run query references a battle that is not declared.",
  "SEM-013": "Deal/heal effects need an engine vital stat: add engine { vital: <stat>; }.",
  "SEM-014": "An engine role maps to a stat that a battle unit does not declare. Give every unit in the battle that stat.",
  "SEM-017": "A rule reads target./source. stat, but some unit that can be that target does not declare it.",
  "SEM-018": "A modify effect changes a stat that the recipient does not declare.",
  "SEM-027": "This rule has no effects - it can never change the battle. Add effects or remove it.",
  "SEM-028": "This stat is declared but never read, written or mapped to an engine role.",
  "SEM-029": "This unit enters the battle with a non-positive vital stat and is defeated immediately.",
};

function helpFor(code: string): string {
  return DIAGNOSTIC_HELP[code] ?? DIAGNOSTIC_HELP[code.split("-")[0]] ?? "Open the file at the reported line for more context.";
}

export function ProblemsPanel({ problems, onJump }: { problems: Problem[]; onJump: (file: string, line: number, col: number) => void }) {
  const [severity, setSeverity] = useState<"all" | "error" | "warning" | "info">("all");
  const [stage, setStage] = useState("all");
  const [file, setFile] = useState("all");
  const [selected, setSelected] = useState<Problem | null>(null);
  const files = [...new Set(problems.map((problem) => problem.file))];
  const stages = [...new Set(problems.map((problem) => problem.code.split("-")[0]))];
  const counts = {
    error: problems.filter((problem) => problem.severity === "error").length,
    warning: problems.filter((problem) => problem.severity === "warning").length,
    info: problems.filter((problem) => problem.severity === "info").length,
  };
  const filtered = problems.filter((problem) =>
    (severity === "all" || problem.severity === severity)
    && (stage === "all" || problem.code.startsWith(`${stage}-`))
    && (file === "all" || problem.file === file));
  const grouped = new Map<string, Problem[]>();
  for (const problem of filtered) {
    const list = grouped.get(problem.file) ?? [];
    list.push(problem);
    grouped.set(problem.file, list);
  }
  const severityIcon = (value: Problem["severity"], size = 13) =>
    value === "error" ? <AlertCircle size={size} className="ic-error" /> : value === "warning" ? <AlertTriangle size={size} className="ic-warn" /> : <Info size={size} className="ic-info" />;
  return (
    <div className="nb-problems">
      <div className="nb-subbar">
        <div className="nb-problem-filters">
          {(["all", "error", "warning", "info"] as const).map((value) => (
            <button key={value} className={`nb-problem-filter ${severity === value ? "active" : ""} ${value}`} onClick={() => setSeverity(value)}>
              {value === "all" ? "All" : value}<small>{value === "all" ? problems.length : counts[value]}</small>
            </button>
          ))}
        </div>
        {stages.length > 1 && (
          <div className="nb-problem-filters">
            {(["all", ...stages] as const).map((value) => (
              <button key={value} className={`nb-problem-filter ${stage === value ? "active" : ""}`} onClick={() => setStage(value)}>{value === "all" ? "Any stage" : value}</button>
            ))}
          </div>
        )}
        {files.length > 1 && (
          <select className="nb-input" value={file} onChange={(event) => setFile(event.target.value)} aria-label="Filter by file">
            <option value="all">All files</option>
            {files.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        )}
      </div>
      <div className="nb-problem-list">
        {filtered.length === 0 ? <div className="nb-empty">No problems{problems.length ? " match these filters" : ""}. ✔</div> : [...grouped.entries()].map(([groupFile, list]) => (
          <section className="nb-problem-group" key={groupFile}>
            <div className="nb-problem-file"><FileCode2 size={13} />{groupFile}<span>{list.length}</span></div>
            <table className="nb-table">
              <thead><tr><th style={{ width: 28 }} /><th>Description</th><th>Code</th><th>Line</th></tr></thead>
              <tbody>
                {list.map((problem, index) => (
                  <tr
                    key={`${problem.code}-${problem.line}-${index}`}
                    onClick={() => { setSelected(problem); onJump(problem.file, problem.line, problem.column); }}
                    className={`clickable ${selected === problem ? "row-selected" : ""}`}
                  >
                    <td>{severityIcon(problem.severity)}</td>
                    <td>{problem.message}</td>
                    <td className="nb-mono">{problem.code}</td>
                    <td className="nb-mono">{problem.line}:{problem.column}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
      <footer className={`nb-problem-detail ${selected ? "" : "empty"}`}>
        {selected ? (
          <>
            <div className="nb-problem-detail-head">
              {severityIcon(selected.severity, 14)}
              <span className="nb-mono">{selected.code}</span>
              <span className="nb-problem-detail-msg">{selected.message}</span>
              <span className="nb-dim">{selected.file}:{selected.line}:{selected.column}</span>
              <button className="nb-btn" onClick={() => onJump(selected.file, selected.line, selected.column)}>Go to line</button>
            </div>
            <p>{helpFor(selected.code)}</p>
          </>
        ) : <span className="nb-dim">Select a problem to see its full details and an explanation of the diagnostic code.</span>}
      </footer>
    </div>
  );
}

/** Lexical Analyzer view — token stream of the active file, filterable by class. */
export function LexicalAnalyzerPanel({ file, source, onJump }: { file: string; source: string | undefined; onJump: (line: number, col: number) => void }) {
  const [filter, setFilter] = useState("");
  const scanned = useMemo(() => (source !== undefined ? scanDunMa(source) : null), [source]);
  if (!scanned) return <div className="nb-empty">Open a .dunma file to run the lexical analyzer.</div>;
  const rows = scanned.tokens.map((t) => ({ ...t, category: categoryForToken(t) })).filter((t) => !filter || t.category.toLowerCase().includes(filter.toLowerCase()) || t.value.toLowerCase().includes(filter.toLowerCase()));
  const counts = scanned.tokens.reduce<Record<string, number>>((acc, t) => { const k = categoryForToken(t).split("_")[0].split(" ")[0]; acc[k] = (acc[k] ?? 0) + 1; return acc; }, {});
  return (
    <div className="nb-split-h">
      <div className="nb-split-main">
        <div className="nb-subbar">
          <span>{file} · {scanned.tokens.length} tokens · {scanned.diagnostics.length} lexical errors</span>
          <input className="nb-input" placeholder="Filter tokens…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </div>
        <table className="nb-table">
          <thead><tr><th>#</th><th>Lexeme</th><th>Token class</th><th>Line</th><th>Col</th></tr></thead>
          <tbody>
            {rows.map((t, i) => (
              <tr key={i} className={`clickable ${t.kind === "invalid" ? "row-error" : ""}`} onClick={() => onJump(t.line, t.column)}>
                <td className="nb-dim">{i + 1}</td><td className="nb-mono">{t.value}</td><td className="nb-mono tok">{t.category}</td><td>{t.line}</td><td>{t.column}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="nb-split-side">
        <div className="nb-side-title">Token classes</div>
        {Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
          <div key={k} className="nb-kv" onClick={() => setFilter(k)}><span className="nb-mono">{k}</span><span>{v}</span></div>
        ))}
      </div>
    </div>
  );
}
