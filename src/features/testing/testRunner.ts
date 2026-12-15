/**
 * Test runner for .dtest suites.
 *
 *   use <path.dunma>                 select program under test
 *   test valid                       program compiles with no errors
 *   test invalid                     program reports at least one error
 *   test diagnostic <CODE>           a diagnostic with this code is reported (e.g. SEM-008)
 *   test no-diagnostic <CODE>        no diagnostic with this code is reported
 *   test winner <Battle> <A|B|draw>  battle outcome
 *   test rounds <Battle> <op> <n>    round count comparison (<, <=, ==, >=, >)
 *   test no-cycles <Battle>          cycle check has no findings
 *   test no-conflicts <Battle>       conflict check has no findings
 *   test fires <Battle> <Rule>       ability/passive fires at least once
 *   test events <Battle> <op> <n>    event count comparison
 *   test survivors <Battle> <A|B> <op> <n>  living units left on a team
 *   test stat <Battle> <Unit> <stat> <op> <n>  final stat value of a unit
 *   test no-chain-limit <Battle>     the 100-event passive chain cap was never hit
 *
 * Coverage = rules (abilities + passives) that fired in any simulated battle.
 */
import { checkProgram, parseDunMa, simulateBattle, validateProgram } from "../../core";
import type { FileMap } from "../explorer/vfs";

export interface TestCase {
  suite: string;
  name: string;
  line: number;
  status: "pass" | "fail" | "error";
  message: string;
  ms: number;
}

export interface TestReport {
  cases: TestCase[];
  coverage: { covered: number; total: number; rules: { name: string; hit: boolean }[] };
}

const compare = (a: number, op: string, b: number) =>
  op === "<" ? a < b : op === "<=" ? a <= b : op === "==" ? a === b : op === ">=" ? a >= b : op === ">" ? a > b : false;

export function runTests(files: FileMap, only?: string): TestReport {
  const cases: TestCase[] = [];
  const fired = new Set<string>();
  const allRules = new Set<string>();
  const suites = Object.keys(files).filter((p) => p.endsWith(".dtest") && (!only || p === only));

  for (const suite of suites) {
    let target = "";
    files[suite].split("\n").forEach((raw, index) => {
      const line = raw.trim();
      if (!line || line.startsWith("#")) return;
      const [cmd, ...args] = line.split(/\s+/);
      if (cmd === "use") {
        target = args[0];
        const program = files[target] ? parseDunMa(files[target]) : null;
        program?.units.forEach((u) => [...u.abilities, ...u.passives].forEach((r) => allRules.add(`${u.name}.${r.name}`)));
        return;
      }
      if (cmd !== "test") return;
      const started = performance.now();
      const push = (status: TestCase["status"], message: string) =>
        cases.push({ suite, name: args.join(" "), line: index + 1, status, message, ms: +(performance.now() - started).toFixed(1) });
      const source = files[target];
      if (!source) return push("error", `No program under test. Add “use <file>.dunma”.`);
      try {
        const [kind, battle, ...rest] = args;
        if (kind === "valid") {
          const r = validateProgram(source);
          return r.ok ? push("pass", "Program is valid") : push("fail", `${r.diagnostics.filter((d) => d.severity === "error").length} error(s)`);
        }
        if (kind === "invalid") {
          const errors = validateProgram(source).diagnostics.filter((d) => d.severity === "error");
          return errors.length ? push("pass", `${errors.length} error(s) as expected`) : push("fail", "Expected errors, but the program is valid");
        }
        if (kind === "diagnostic" || kind === "no-diagnostic") {
          const code = (battle ?? "").toUpperCase();
          const hits = validateProgram(source).diagnostics.filter((d) => d.code === code);
          if (kind === "diagnostic") {
            return hits.length ? push("pass", `${code}: ${hits[0].message}`) : push("fail", `Expected ${code}, but it was not reported`);
          }
          return hits.length ? push("fail", `${code} was reported: ${hits[0].message}`) : push("pass", `${code} not reported`);
        }
        if (kind === "no-cycles" || kind === "no-conflicts") {
          const r = checkProgram(source, kind === "no-cycles" ? "cycles" : "conflicts", battle);
          const bad = r.findings.filter((f) => f.severity === "warning");
          return bad.length ? push("fail", bad.map((f) => f.title).join("; ")) : push("pass", r.findings[0]?.title ?? "No findings");
        }
        const sim = simulateBattle(source, battle);
        if (!sim.battle) return push("error", sim.diagnostics[0]?.message ?? "Battle did not start");
        const program = parseDunMa(source);
        for (const e of sim.battle.events) {
          for (const u of program.units) for (const r of [...u.abilities, ...u.passives]) if (e.label.includes(r.name) && (e.source ?? "").includes(u.name) || e.label.endsWith(`→ ${r.name}`) && (e.target ?? "").includes(u.name)) fired.add(`${u.name}.${r.name}`);
        }
        if (kind === "winner") {
          const expected = rest[0]?.toUpperCase();
          const got = sim.battle.outcome === "team-a" ? "A" : sim.battle.outcome === "team-b" ? "B" : sim.battle.outcome.toUpperCase();
          return got === expected ? push("pass", `Winner ${got}`) : push("fail", `Expected winner ${expected}, got ${got}`);
        }
        if (kind === "rounds") {
          const [op, n] = rest;
          return compare(sim.battle.rounds, op, Number(n)) ? push("pass", `${sim.battle.rounds} rounds ${op} ${n}`) : push("fail", `Expected rounds ${op} ${n}, got ${sim.battle.rounds}`);
        }
        if (kind === "fires") {
          const rule = rest[0];
          return sim.battle.events.some((e) => e.label.includes(rule)) ? push("pass", `${rule} fired`) : push("fail", `${rule} never fired`);
        }
        if (kind === "events") {
          const [op, n] = rest;
          const total = sim.battle.events.length;
          return compare(total, op, Number(n)) ? push("pass", `${total} events ${op} ${n}`) : push("fail", `Expected events ${op} ${n}, got ${total}`);
        }
        if (kind === "survivors") {
          const [team, op, n] = rest;
          const vital = program.engine?.vital ?? "hp";
          const count = sim.battle.units.filter((u) => u.team.toUpperCase() === (team ?? "").toUpperCase() && (u.stats[vital] ?? 0) > 0).length;
          return compare(count, op, Number(n)) ? push("pass", `${count} survivors on ${team.toUpperCase()} ${op} ${n}`) : push("fail", `Expected ${team.toUpperCase()} survivors ${op} ${n}, got ${count}`);
        }
        if (kind === "stat") {
          const [unitName, stat, op, n] = rest;
          const unit = sim.battle.units.find((u) => u.name === unitName);
          if (!unit) return push("error", `Unit “${unitName}” was not in the battle`);
          const value = unit.stats[stat] ?? 0;
          return compare(value, op, Number(n)) ? push("pass", `${unitName}.${stat} = ${value} ${op} ${n}`) : push("fail", `Expected ${unitName}.${stat} ${op} ${n}, got ${value}`);
        }
        if (kind === "no-chain-limit") {
          return sim.battle.chainLimitReached ? push("fail", "Passive chain limit was reached") : push("pass", "No chain limit reached");
        }
        push("error", `Unknown assertion “${kind}”`);
      } catch (error) {
        push("error", error instanceof Error ? error.message : String(error));
      }
    });
  }
  const rules = [...allRules].map((name) => ({ name, hit: fired.has(name) }));
  return { cases, coverage: { covered: rules.filter((r) => r.hit).length, total: rules.length, rules } };
}
