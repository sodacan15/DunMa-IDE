import { readFileSync } from "node:fs";
import vm from "node:vm";

const sandbox = {};
sandbox.window = sandbox;
sandbox.console = console;
vm.createContext(sandbox);
for (const file of ["vendor/dunma-core.js", "vendor/play-engine.js"]) {
  vm.runInContext(readFileSync(file, "utf8"), sandbox, { filename: file });
}

const source = readFileSync("rules/emberfall.dunma", "utf8");
const { DunMa, PlayEngine } = sandbox;
const program = DunMa.parseDunMa(source);
const battle = program.battles[0];

const abilityMode = (ability) => {
  const targeted = ability.effects.filter((effect) => effect.who === "target");
  if (!targeted.length) return "enemy";
  if (targeted.some((effect) => effect.kind === "deal")) return "enemy";
  if (targeted.some((effect) => effect.kind === "heal")) return "ally";
  if (targeted.some((effect) => effect.kind === "modify" && effect.amount < 0)) return "enemy";
  return "ally";
};

const outcomes = [];
for (let seed = 1; seed <= 24; seed += 1) {
  const disabled = PlayEngine.randomSkillset(program, battle, seed * 977);
  let session = PlayEngine.createSession(battle, program);
  let assistUsed = false;
  let guard = 0;

  while (!session.finished && guard++ < 500) {
    const actor = PlayEngine.activeUnit(session);
    if (!actor) break;

    if (actor.teamIndex === 0) {
      const enemies = PlayEngine.targetOptions(session, actor);
      const allies = PlayEngine.allyTargetOptions(session, actor);
      const enemy = [...enemies].sort((a, b) => a.stats.hp - b.stats.hp)[0];
      const ally = [...allies].sort((a, b) => a.stats.hp - b.stats.hp)[0];

      if (!assistUsed && (actor.stats.combo ?? 0) >= 3) {
        const result = PlayEngine.runAssist(session, program, "Mochi", enemy?.id ?? "", ally?.id ?? "");
        session = result.session;
        const refreshed = session.units.find((unit) => unit.id === actor.id);
        if (refreshed) refreshed.stats.combo = Math.max(0, (refreshed.stats.combo ?? 0) - 3);
        assistUsed = true;
      }

      const usable = actor.definition.abilities
        .filter((ability) => !disabled.includes(PlayEngine.entityRuleKey(actor.name, "ability", ability.name)))
        .map((ability) => {
          const mode = abilityMode(ability);
          const target = mode === "ally" ? ally : enemy;
          let unlocked = true;
          try { unlocked = !ability.unlock || PlayEngine.testCondition(ability.unlock, { self: actor, target }); } catch { unlocked = false; }
          return { ability, target, mode, unlocked };
        })
        .filter((entry) => entry.unlocked && entry.target);

      const heal = usable.find((entry) => entry.mode === "ally" && entry.ability.effects.some((effect) => effect.kind === "heal"));
      const damage = usable.find((entry) => entry.ability.effects.some((effect) => effect.kind === "deal"));
      const buff = usable.find((entry) => entry.mode === "ally");
      const choice = (ally && ally.stats.hp < 34 && heal) || damage || buff || usable[0];
      if (choice) {
        session = PlayEngine.runAction(session, program, actor.id, choice.ability.name, choice.target.id, disabled);
      } else {
        session = PlayEngine.runAction(session, program, actor.id, "attack", enemy?.id ?? "", disabled);
      }
    } else {
      session = PlayEngine.resolveAiTurn(session, program, disabled);
    }

    const after = session.units.find((unit) => unit.id === actor.id);
    if (!session.finished && after?.alive && (after.stats.combo ?? 0) > 0) {
      if (actor.teamIndex === 0) {
        const target = PlayEngine.targetOptions(session, after)[0];
        const options = PlayEngine.abilityOptions(after, target, disabled);
        const action = (options.find((ability) => ability.effects.some((effect) => effect.kind === "deal")) ?? options[0])?.name ?? "attack";
        session = PlayEngine.runAction(session, program, after.id, action, target?.id ?? "", disabled, { followUp: true });
      } else {
        session = PlayEngine.resolveAiTurnFor(session, program, disabled, after.id, true);
      }
    }

    if (session.units.find((unit) => unit.id === actor.id)?.teamIndex === 0) assistUsed = false;
  }
  outcomes.push({ seed, result: session.finished, rounds: session.round, bossHp: session.units.find((unit) => unit.name === "Curator")?.stats.hp });
}

const wins = outcomes.filter((outcome) => outcome.result.startsWith("A")).length;
console.log(`wins ${wins}/${outcomes.length}`);
for (const outcome of outcomes) console.log(JSON.stringify(outcome));
