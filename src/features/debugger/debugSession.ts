/**
 * Debugger.
 * A debug session pre-computes the deterministic battle trace and then lets the
 * user walk it event-by-event. Every event is mapped back to the source line of
 * the ability/passive that produced it, so line breakpoints set in the editor
 * gutter pause execution there.
 *   Variables  → live stats of every combatant at the current step
 *   Call stack → the trigger chain (action → passive → passive …)
 */
import { parseDunMa, simulateBattle } from "../../core";
import type { BattleEvent, DunMaProgram } from "../../core";

export interface DebugFrame {
  label: string;
  line: number;
}

export interface DebugStep {
  event: BattleEvent;
  line: number;
  endLine: number; // last line of the rule body — breakpoints anywhere in [line, endLine] hit
  stack: DebugFrame[];
  vars: Record<string, Record<string, number>>; // combatant label → stats
}

export interface DebugSession {
  file: string;
  battle: string;
  steps: DebugStep[];
  index: number; // -1 = not started
  finished: boolean;
  outcome: string;
  error?: string;
}

function ruleSpan(program: DunMaProgram, line: number): number {
  for (const unit of program.units)
    for (const rule of [...unit.abilities, ...unit.passives])
      if (rule.line === line) return Math.max(line, ...rule.effects.map((e) => e.line)) + 1;
  return line;
}

function ruleLine(program: DunMaProgram, event: BattleEvent, battleLine: number): number {
  for (const unit of program.units) {
    for (const rule of [...unit.abilities, ...unit.passives]) {
      const owner = event.kind === "passive" && event.label.includes("→") ? event.target : event.source;
      const named = event.label.endsWith(` ${rule.name}`) || event.label.includes(`· ${rule.name}`) || event.label.includes(`.${rule.name} fires`) || event.label.endsWith(`→ ${rule.name}`);
      if (named && (owner ?? "").replace(/^[^.]+\./, "").replace(/ #\d+$/, "") === unit.name) return rule.line;
    }
  }
  if (event.label.includes(" attacks ")) {
    const unitName = (event.source ?? "").replace(/^[^.]+\./, "").replace(/ #\d+$/, "");
    return program.units.find((u) => u.name === unitName)?.line ?? battleLine;
  }
  return battleLine;
}

export function startSession(file: string, source: string, battleName?: string): DebugSession {
  const program = parseDunMa(source);
  const sim = simulateBattle(source, battleName);
  if (!sim.battle) {
    return { file, battle: battleName ?? "", steps: [], index: -1, finished: true, outcome: "error", error: sim.diagnostics[0]?.message ?? "Battle could not start." };
  }
  const decl = program.battles.find((b) => b.name === sim.battle!.battleName);
  const vars: Record<string, Record<string, number>> = {};
  decl?.teams.forEach((team) => {
    const seen = new Map<string, number>();
    team.units.forEach((name) => {
      const n = (seen.get(name) ?? 0) + 1;
      seen.set(name, n);
      const def = program.units.find((u) => u.name === name);
      vars[`${team.name}.${name}${n > 1 ? ` #${n}` : ""}`] = Object.fromEntries((def?.stats ?? []).map((s) => [s.name, s.value]));
    });
  });

  const steps: DebugStep[] = [];
  let stack: DebugFrame[] = [];
  for (const event of sim.battle.events) {
    const line = ruleLine(program, event, decl?.line ?? 1);
    if (event.kind === "action" && !event.chainIndex) stack = [{ label: `turn ${event.turn} · ${event.label}`, line }];
    else if (event.kind === "passive" && event.label.includes("→")) stack = [...stack.slice(0, 1 + Math.min(event.chainIndex ?? 0, 8)), { label: event.label, line }];
    if (event.target && event.stat && event.after !== undefined) {
      vars[event.target] = { ...(vars[event.target] ?? {}), [event.stat]: event.after };
    }
    steps.push({ event, line, endLine: ruleSpan(program, line), stack: [...stack].reverse(), vars: structuredClone(vars) });
  }
  return { file, battle: sim.battle.battleName, steps, index: -1, finished: false, outcome: sim.battle.outcome };
}

export function stepOver(s: DebugSession): DebugSession {
  const index = Math.min(s.index + 1, s.steps.length - 1);
  return { ...s, index, finished: index >= s.steps.length - 1 };
}

export function stepBack(s: DebugSession): DebugSession {
  return { ...s, index: Math.max(0, s.index - 1), finished: false };
}

/** Run until the next event whose source line has a breakpoint (or the end). */
export function continueToBreakpoint(s: DebugSession, breakpoints: number[]): DebugSession {
  for (let i = s.index + 1; i < s.steps.length; i++) {
    if (breakpoints.some((b) => b >= s.steps[i].line && b <= s.steps[i].endLine)) return { ...s, index: i, finished: false };
  }
  return { ...s, index: s.steps.length - 1, finished: true };
}

/** Step until the round counter changes. */
export function stepOut(s: DebugSession): DebugSession {
  const round = s.steps[Math.max(0, s.index)]?.event.round;
  for (let i = s.index + 1; i < s.steps.length; i++) if (s.steps[i].event.round !== round) return { ...s, index: i, finished: false };
  return { ...s, index: s.steps.length - 1, finished: true };
}
