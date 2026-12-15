import { readFileSync } from "node:fs";
import { validateProgram, checkProgram, simulateBattle } from "../../Educ/Dunma/DunMa-IDE/src/core/index";

const source = readFileSync("rules/emberfall.dunma", "utf8");
const validation = validateProgram(source);
console.log("validate:", validation.ok, validation.summary);
for (const d of validation.diagnostics) console.log(`  ${d.severity} ${d.code} ${d.line}:${d.column} ${d.message}`);
for (const kind of ["cycles", "conflicts"] as const) {
  const check = checkProgram(source, kind);
  console.log(`check ${kind}:`, check.ok);
  for (const f of check.findings) console.log(`  [${f.severity}] ${f.title} :: ${f.detail}`);
}
const sim = simulateBattle(source);
console.log("simulate:", sim.ok, sim.battle?.outcome, sim.battle?.winner, "rounds", sim.battle?.rounds, "events", sim.battle?.events.length);
if (sim.battle) {
  console.log("units:", sim.battle.units.map((u) => `${u.team}.${u.name} hp=${u.stats.hp} alive=${u.alive}`).join(" | "));
  for (const e of sim.battle.events) {
    console.log(`[R${e.round} T${e.turn}] ${e.kind} ${e.label} :: ${e.description}`);
  }
}
