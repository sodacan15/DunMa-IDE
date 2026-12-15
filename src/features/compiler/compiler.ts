/**
 * Compiler / interpreter integration.
 * Thin wrappers around the language core that turn results into
 * IDE-friendly output lines (for the Output window and the Terminal).
 */
import { checkProgram, simulateBattle, validateProgram, parseDunMa } from "../../core";
import type { DunMaDiagnostic, ProgramCheck, SimulationResult, ValidationResult } from "../../core";

export type OutputLevel = "info" | "success" | "warn" | "error" | "muted" | "head";
export interface OutputLine {
  text: string;
  level: OutputLevel;
  file?: string;
  line?: number;
  column?: number;
}

export const out = (text: string, level: OutputLevel = "info", extra: Partial<OutputLine> = {}): OutputLine => ({ text, level, ...extra });

export function diagnosticLines(file: string, diagnostics: DunMaDiagnostic[]): OutputLine[] {
  return diagnostics.map((d) =>
    out(`${file}:${d.line}:${d.column}: ${d.severity} ${d.code}: ${d.message}`, d.severity === "error" ? "error" : d.severity === "warning" ? "warn" : "muted", { file, line: d.line, column: d.column }),
  );
}

export function listBattles(source: string): string[] {
  return parseDunMa(source).battles.map((b) => b.name);
}

export function compileFile(file: string, source: string): { result: ValidationResult; lines: OutputLine[] } {
  const started = performance.now();
  const result = validateProgram(source);
  const ms = (performance.now() - started).toFixed(1);
  const errors = result.diagnostics.filter((d) => d.severity === "error").length;
  const warnings = result.diagnostics.filter((d) => d.severity === "warning").length;
  const lines = [
    out(`compile: ${file}`, "head"),
    out(`  lexer  → ${result.tokens.length} tokens`, "muted"),
    out(`  parser → ${result.summary.units} units, ${result.summary.abilities} abilities, ${result.summary.passives} passives, ${result.summary.battles} battles`, "muted"),
    ...diagnosticLines(file, result.diagnostics),
    errors ? out(`COMPILE FAILED (${errors} errors, ${warnings} warnings, ${ms} ms)`, "error") : out(`COMPILE SUCCESSFUL (${warnings} warnings, ${ms} ms)`, "success"),
  ];
  return { result, lines };
}

export function checkFile(file: string, source: string, kind: "cycles" | "conflicts", battle?: string): { result: ProgramCheck; lines: OutputLine[] } {
  const result = checkProgram(source, kind, battle);
  const lines = [
    out(`check ${kind}: ${file}${battle ? ` (${battle})` : ""}`, "head"),
    ...diagnosticLines(file, result.diagnostics),
    ...result.findings.map((f) => out(`  ${f.severity === "warning" ? "⚠" : "ℹ"} ${f.title} — ${f.detail}`, f.severity === "warning" ? "warn" : "info")),
    result.findings.some((f) => f.severity === "warning") ? out(`${result.findings.filter((f) => f.severity === "warning").length} warning finding(s).`, "warn") : out(`No ${kind} problems found.`, "success"),
  ];
  return { result, lines };
}

export function runFile(file: string, source: string, battle?: string): { result: SimulationResult; lines: OutputLine[] } {
  const result = simulateBattle(source, battle);
  const lines: OutputLine[] = [out(`run: ${file}${battle ? ` → battle ${battle}` : ""}`, "head"), ...diagnosticLines(file, result.diagnostics)];
  const b = result.battle;
  if (b) {
    lines.push(out(`seed ${b.seed}`, "muted"));
    for (const e of b.events) {
      lines.push(out(`  [R${e.round} T${e.turn}]${e.chainIndex ? " ".repeat(Math.min(6, e.chainIndex) * 2) + "↳" : ""} ${e.label} — ${e.description}`, e.kind === "system" ? "warn" : e.kind === "passive" ? "muted" : "info"));
    }
    lines.push(out(`Result: ${b.outcome === "team-a" ? "Team A wins" : b.outcome === "team-b" ? "Team B wins" : b.outcome} after ${b.rounds} round(s).`, b.outcome === "runtime-error" ? "error" : "success"));
  } else lines.push(out("BUILD FAILED — battle could not start.", "error"));
  return { result, lines };
}
