/* ==========================================================================
   Emberfall play engine
   Adapted from the DunMa IDE's Simulated Play resolver (same semantics:
   ability unlocks, seeded turn order, passives, limits, chains, victory).
   It is compiled to vendor/play-engine.js and exposes window.PlayEngine.
   ========================================================================== */

import type {
  AbilityDecl,
  BattleDecl,
  BattleEvent,
  Condition,
  Effect,
  Expr,
  UnitDecl,
} from "../../Educ/Dunma/DunMa-IDE/src/core/index";

const DunMa = (window as any).DunMa;
type Program = ReturnType<typeof DunMa.parseDunMa>;

export type LiveUnit = {
  id: string;
  label: string;
  name: string;
  team: string;
  teamIndex: 0 | 1;
  definition: UnitDecl;
  stats: Record<string, number>;
  startingVital: number;
  alive: boolean;
};

export type Session = {
  battle: BattleDecl;
  units: LiveUnit[];
  events: BattleEvent[];
  round: number;
  turn: number;
  order: string[];
  activeIndex: number;
  finished: string;
  passiveLastFired: Record<string, number>;
};

type PlayContext = { self: LiveUnit; target?: LiveUnit; source?: LiveUnit };
type QueuedTrigger = { event: "damaged" | "healed" | "defeated"; target: LiveUnit; source: LiveUnit };

export function entityRuleKey(unitName: string, kind: "passive" | "ability", ruleName: string) {
  return `${unitName}::${kind}::${ruleName}`;
}

function resolveExpr(expression: Expr, context: PlayContext): number {
  if (expression.type === "number") return Number(expression.raw);
  if (expression.type === "reference") {
    const unit = expression.who === "self" ? context.self : expression.who === "target" ? context.target : context.source;
    const value = unit?.stats[expression.stat];
    if (value === undefined) throw new Error(`Cannot read ${expression.who}.${expression.stat} in this action.`);
    return value;
  }
  if (expression.type === "unary") return -resolveExpr(expression.value, context);

  const left = resolveExpr(expression.left, context);
  const right = resolveExpr(expression.right, context);
  switch (expression.operator) {
    case "+": return left + right;
    case "-": return left - right;
    case "*": return left * right;
    case "/":
      if (right === 0) throw new Error("An effect tried to divide by zero.");
      return left / right;
    case "%":
      if (right === 0) throw new Error("An effect tried to use a remainder of zero.");
      return left % right;
    case "^": return left ** right;
  }
}

export function testCondition(condition: Condition, context: PlayContext): boolean {
  if (condition.type === "not") return !testCondition(condition.value, context);
  if (condition.type === "logic") {
    return condition.operator === "and"
      ? testCondition(condition.left, context) && testCondition(condition.right, context)
      : testCondition(condition.left, context) || testCondition(condition.right, context);
  }

  const left = resolveExpr(condition.left, context);
  const right = resolveExpr(condition.right, context);
  switch (condition.operator) {
    case "<": return left < right;
    case "<=": return left <= right;
    case ">": return left > right;
    case ">=": return left >= right;
    case "==": return left === right;
    case "!=": return left !== right;
  }
}

export function activeUnit(session: Session | null): LiveUnit | undefined {
  if (!session || session.finished) return undefined;
  const activeId = session.order[session.activeIndex];
  return session.units.find((unit) => unit.id === activeId && unit.alive);
}

export function targetOptions(session: Session, actor: LiveUnit): LiveUnit[] {
  return session.units.filter((unit) => unit.teamIndex !== actor.teamIndex && unit.alive);
}

export function allyTargetOptions(session: Session, actor: LiveUnit): LiveUnit[] {
  return session.units.filter((unit) => unit.teamIndex === actor.teamIndex && unit.alive);
}

function conditionSpecificity(condition?: Condition): number {
  if (!condition) return 0;
  if (condition.type === "compare") return 1;
  if (condition.type === "not") return conditionSpecificity(condition.value);
  return conditionSpecificity(condition.left) + conditionSpecificity(condition.right);
}

export function abilityOptions(
  actor: LiveUnit,
  target: LiveUnit | undefined,
  disabledRules: string[],
): AbilityDecl[] {
  return actor.definition.abilities
    .filter((ability) => !disabledRules.includes(entityRuleKey(actor.name, "ability", ability.name)))
    .filter((ability) => {
      try {
        return !ability.unlock || testCondition(ability.unlock, { self: actor, target });
      } catch {
        return false;
      }
    })
    .sort((left, right) => right.priority - left.priority || left.declarationOrder - right.declarationOrder);
}

export function allAbilityOptions(actor: LiveUnit, disabledRules: string[]): AbilityDecl[] {
  return actor.definition.abilities
    .filter((ability) => !disabledRules.includes(entityRuleKey(actor.name, "ability", ability.name)))
    .sort((left, right) => right.priority - left.priority || left.declarationOrder - right.declarationOrder);
}

function createTurnOrder(units: LiveUnit[], initiative: string | undefined, seed: number, round: number): string[] {
  const groups = new Map<number, LiveUnit[]>();
  for (const unit of units.filter((entry) => entry.alive)) {
    const score = initiative ? unit.stats[initiative] ?? 0 : 0;
    const group = groups.get(score) ?? [];
    group.push(unit);
    groups.set(score, group);
  }
  let randomState = (seed + round * 0x9e3779b9) >>> 0;
  const random = () => {
    randomState = (randomState + 0x6d2b79f5) | 0;
    let value = randomState;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  return [...groups.entries()]
    .sort(([left], [right]) => right - left)
    .flatMap(([, group]) => {
      const shuffled = [...group];
      for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(random() * (index + 1));
        const first = shuffled[index];
        const second = shuffled[swap];
        if (first && second) [shuffled[index], shuffled[swap]] = [second, first];
      }
      return shuffled;
    })
    .map((unit) => unit.id);
}

export function createSession(battle: BattleDecl, program: Program): Session {
  const unitByName = new Map(program.units.map((unit: UnitDecl) => [unit.name, unit]));
  const units: LiveUnit[] = [];

  battle.teams.forEach((team, teamIndex) => {
    const occurrences = new Map<string, number>();
    for (const name of team.units) {
      const definition = unitByName.get(name);
      if (!definition) throw new Error(`The battle references missing unit “${name}”.`);
      const occurrence = (occurrences.get(name) ?? 0) + 1;
      occurrences.set(name, occurrence);
      const stats = Object.fromEntries(definition.stats.map((stat) => [stat.name, stat.value]));
      const vital = program.engine?.vital ?? "hp";
      const startingVital = stats[vital] ?? 0;
      units.push({
        id: `${teamIndex}-${units.length}`,
        name,
        label: `${team.name}.${name}${occurrence > 1 ? ` #${occurrence}` : ""}`,
        team: team.name,
        teamIndex: teamIndex as 0 | 1,
        definition,
        stats,
        startingVital,
        alive: startingVital > 0,
      });
    }
  });

  if (!units.some((unit) => unit.teamIndex === 0) || !units.some((unit) => unit.teamIndex === 1)) {
    throw new Error("Both teams need at least one declared combatant.");
  }

  return {
    battle,
    units,
    events: [],
    round: 1,
    turn: 0,
    order: createTurnOrder(units, program.engine?.initiative, battle.seed, 1),
    activeIndex: 0,
    finished: "",
    passiveLastFired: {},
  };
}

function makeEvent(
  events: BattleEvent[],
  round: number,
  turn: number,
  event: Omit<BattleEvent, "id" | "round" | "turn">,
) {
  events.push({ ...event, id: events.length + 1, round, turn });
}

export function runAction(
  current: Session,
  program: Program,
  actorId: string,
  actionName: string,
  targetId: string,
  disabledRules: string[],
  options: { followUp?: boolean; deferAdvance?: boolean } = {},
): Session {
  const units = current.units.map((unit) => ({ ...unit, stats: { ...unit.stats } }));
  const actor = units.find((unit) => unit.id === actorId);
  if (!actor || !actor.alive) return current;
  if (options.followUp && (actor.stats.combo ?? 0) <= 0) return current;
  const target = units.find((unit) => unit.id === targetId && unit.alive);
  const events = [...current.events];
  const round = current.round;
  const turn = current.turn + 1;
  const vital = program.engine?.vital ?? "hp";
  const queue: QueuedTrigger[] = [];
  const firedCounts = new Map<string, number>();
  let chainCount = 0;
  const policy = program.policies[0]?.order ?? ["declared"];
  const lastFired = new Map(Object.entries(current.passiveLastFired));

  if (options.followUp && actor.stats.combo !== undefined) {
    const before = actor.stats.combo;
    actor.stats.combo = Math.max(0, before - 1);
    makeEvent(events, round, turn, {
      kind: "system",
      label: `${actor.label} chains a follow-up`,
      description: `Combo ${before} → ${actor.stats.combo}`,
      source: actor.label,
      stat: "combo",
      before,
      after: actor.stats.combo,
    });
  }

  const addEffectEvent = (
    owner: LiveUnit,
    recipient: LiveUnit,
    ruleName: string,
    kind: "action" | "passive",
    effectKind: string,
    stat: string | undefined,
    before: number | undefined,
    after: number | undefined,
    chainIndex?: number,
  ) => {
    makeEvent(events, round, turn, {
      kind,
      label: kind === "passive" ? `${owner.label}.${ruleName} fires` : `${owner.label} · ${ruleName}`,
      description: `${effectKind}${stat && before !== undefined && after !== undefined ? ` · ${recipient.label} ${stat} ${before} → ${after}` : ""}`,
      source: owner.label,
      target: recipient.label,
      stat,
      before,
      after,
      chainIndex,
    });
  };

  const applyEffects = (
    owner: LiveUnit,
    name: string,
    effects: Effect[],
    effectKind: "action" | "passive",
    targetUnit: LiveUnit | undefined,
    sourceUnit: LiveUnit | undefined,
    chainIndex?: number,
  ) => {
    const context = { self: owner, target: targetUnit, source: sourceUnit };
    for (const effect of effects) {
      const recipient = effect.who === "self" ? owner : effect.who === "target" ? targetUnit : sourceUnit;
      if (!recipient) throw new Error(`This effect needs a ${effect.who} unit.`);
      if (effect.kind === "modify") {
        const before = recipient.stats[effect.stat];
        if (before === undefined) throw new Error(`${recipient.label} does not have a ${effect.stat} stat.`);
        const cap = effect.stat === "ward" || effect.stat === "might" ? 6 : Number.POSITIVE_INFINITY;
        const after = Math.min(cap, Math.max(0, before + effect.amount));
        recipient.stats[effect.stat] = after;
        if (effect.stat === vital && after <= 0) recipient.alive = false;
        addEffectEvent(owner, recipient, name, effectKind, `modify ${effect.stat} ${effect.amount > 0 ? "+" : ""}${effect.amount}`, effect.stat, before, after, chainIndex);
        continue;
      }

      const amount = Math.trunc(resolveExpr(effect.amount, context));
      if (amount <= 0 || !recipient.alive) continue;
      const before = recipient.stats[vital];
      if (before === undefined) throw new Error(`${recipient.label} does not have the engine vital stat ${vital}.`);
      const after = effect.kind === "deal" ? Math.max(0, before - amount) : before + amount;
      recipient.stats[vital] = after;
      if (effect.kind === "deal" && after < before) {
        queue.push({ event: "damaged", target: recipient, source: owner });
        if (before > 0 && after === 0) {
          recipient.alive = false;
          queue.push({ event: "defeated", target: recipient, source: owner });
        }
      } else if (effect.kind === "heal" && after > before) {
        queue.push({ event: "healed", target: recipient, source: owner });
      }
      addEffectEvent(owner, recipient, name, effectKind, `${effect.kind} ${amount}`, vital, before, after, chainIndex);
    }
  };

  const resolvePassives = () => {
    while (queue.length && chainCount < 100) {
      const trigger = queue.shift();
      if (!trigger) break;
      chainCount += 1;
      const candidates = trigger.target.definition.passives
        .filter((passive) => !disabledRules.includes(entityRuleKey(trigger.target.name, "passive", passive.name)))
        .filter((passive) => passive.event === trigger.event)
        .filter((passive) => passive.limit === undefined || (firedCounts.get(`${trigger.target.id}:${passive.name}`) ?? 0) < passive.limit)
        .filter((passive) => {
          try {
            return !passive.when || testCondition(passive.when, { self: trigger.target, target: trigger.target, source: trigger.source });
          } catch {
            return false;
          }
        })
        .sort((left, right) => {
          for (const strategy of policy) {
            if (strategy === "priority" && left.priority !== right.priority) return right.priority - left.priority;
            if (strategy === "specific") {
              const difference = conditionSpecificity(right.when) - conditionSpecificity(left.when);
              if (difference) return difference;
            }
            if (strategy === "declared" && left.declarationOrder !== right.declarationOrder) return left.declarationOrder - right.declarationOrder;
            if (strategy === "recent") {
              const recent = (lastFired.get(`${trigger.target.id}.${right.name}`) ?? -1) - (lastFired.get(`${trigger.target.id}.${left.name}`) ?? -1);
              if (recent) return recent;
            }
          }
          return left.declarationOrder - right.declarationOrder;
        });

      for (const passive of candidates) {
        const key = `${trigger.target.id}:${passive.name}`;
        if (passive.limit !== undefined && (firedCounts.get(key) ?? 0) >= passive.limit) continue;
        if (passive.when && !testCondition(passive.when, { self: trigger.target, target: trigger.target, source: trigger.source })) continue;
        firedCounts.set(key, (firedCounts.get(key) ?? 0) + 1);
        lastFired.set(`${trigger.target.id}.${passive.name}`, turn);
        makeEvent(events, round, turn, {
          kind: "passive",
          label: `${trigger.event}(${trigger.target.label}) → ${passive.name}`,
          description: `Triggered by ${trigger.source.label}${passive.when ? " · condition matched" : ""}${passive.limit !== undefined ? ` · limit ${firedCounts.get(key)}/${passive.limit}` : ""}`,
          source: trigger.source.label,
          target: trigger.target.label,
          chainIndex: chainCount,
        });
        applyEffects(trigger.target, passive.name, passive.effects, "passive", trigger.target, trigger.source, chainCount);
      }
    }
    if (queue.length) {
      queue.length = 0;
      makeEvent(events, round, turn, {
        kind: "system",
        label: "Passive chain limit reached",
        description: "The remaining triggered mechanics were discarded after 100 chained events.",
        chainIndex: 100,
      });
    }
  };

  try {
    const ability = actor.definition.abilities.find((item) => item.name === actionName);
    if (actionName === "pass") {
      makeEvent(events, round, turn, {
        kind: "action",
        label: `${actor.label} passes`,
        description: "No action was selected for this turn.",
        source: actor.label,
      });
    } else if (ability) {
      if (disabledRules.includes(entityRuleKey(actor.name, "ability", ability.name))) throw new Error(`${ability.name} is dormant this run.`);
      if (ability.unlock && !testCondition(ability.unlock, { self: actor, target })) throw new Error(`${ability.name} is locked for the current stats and target.`);
      makeEvent(events, round, turn, {
        kind: "action",
        label: `${actor.label} uses ${ability.name}`,
        description: `${options.followUp ? "Follow-up" : options.deferAdvance ? "Assist" : "Ability"} · priority ${ability.priority}`,
        source: actor.label,
        target: target?.label,
      });
      applyEffects(actor, ability.name, ability.effects, "action", target, undefined);
    } else if (actionName === "attack") {
      if (!target) throw new Error("Choose a living enemy to attack.");
      const attackStat = program.engine?.attack;
      if (!attackStat) throw new Error("Declare an engine attack stat to enable basic attacks.");
      const damage = actor.stats[attackStat];
      if (damage === undefined) throw new Error(`${actor.label} does not have the engine attack stat ${attackStat}.`);
      makeEvent(events, round, turn, {
        kind: "action",
        label: `${actor.label} attacks ${target.label}`,
        description: `${options.followUp ? "Follow-up" : options.deferAdvance ? "Assist" : "Basic attack"} · ${damage} ${vital} damage`,
        source: actor.label,
        target: target.label,
      });
      applyEffects(actor, "basic attack", [{
        kind: "deal",
        amount: { type: "number", raw: String(Math.max(0, damage)), decimal: false, line: 1, column: 1 },
        who: "target",
        line: 1,
        column: 1,
      }], "action", target, undefined);
    } else {
      throw new Error("The selected action is not available.");
    }

    resolvePassives();
  } catch (error) {
    makeEvent(events, round, turn, {
      kind: "system",
      label: "Action could not resolve",
      description: error instanceof Error ? error.message : "Unknown simulation error.",
      source: actor.label,
    });
  }

  const teamAAlive = units.some((unit) => unit.teamIndex === 0 && unit.alive);
  const teamBAlive = units.some((unit) => unit.teamIndex === 1 && unit.alive);
  let finished = "";
  if (teamAAlive && !teamBAlive) finished = `${current.battle.teams[0].name} wins`;
  else if (!teamAAlive && teamBAlive) finished = `${current.battle.teams[1].name} wins`;
  else if (!teamAAlive && !teamBAlive) finished = "Draw";

  const next: Session = {
    ...current,
    units,
    events,
    turn,
    finished,
    order: [...current.order],
    activeIndex: options.followUp || options.deferAdvance ? current.activeIndex : current.activeIndex + 1,
    passiveLastFired: Object.fromEntries(lastFired),
  };
  while (!finished && next.activeIndex < next.order.length) {
    const upcoming = units.find((unit) => unit.id === next.order[next.activeIndex] && unit.alive);
    if (upcoming) break;
    next.activeIndex += 1;
  }
  if (!finished && next.activeIndex >= next.order.length) {
    if (next.round >= 100) {
      next.finished = "Stalemate · 100 round limit";
    } else {
      next.round += 1;
      next.order = createTurnOrder(units, program.engine?.initiative, current.battle.seed, next.round);
      next.activeIndex = 0;
    }
  }
  return next;
}

export function defaultTarget(session: Session | null, actor: LiveUnit | undefined, vital = "hp"): string {
  if (!session || !actor) return "";
  return targetOptions(session, actor).sort((left, right) => {
    return (left.stats[vital] ?? Number.MAX_SAFE_INTEGER) - (right.stats[vital] ?? Number.MAX_SAFE_INTEGER);
  })[0]?.id ?? "";
}

/** Seeded target pick, in the same spirit as DunMa's own RNG-driven targeting. */
export function randomTarget(
  session: Session,
  actor: LiveUnit,
  salt = 0,
  allowedIds?: string[],
): LiveUnit | undefined {
  const options = targetOptions(session, actor)
    .filter((unit) => !allowedIds || allowedIds.includes(unit.id));
  if (!options.length) return undefined;
  const seed = (
    session.battle.seed
    ^ Math.imul(session.turn + 1, 0x9e3779b9)
    ^ Math.imul(session.round, 0x85ebca6b)
    ^ salt
  ) >>> 0;
  const random = seededRandom(seed);
  return options[Math.floor(random() * options.length)];
}

export function resolveAiTurnFor(
  session: Session,
  program: Program,
  disabledRules: string[],
  actorId: string,
  followUp = false,
): Session {
  const actor = session.units.find((unit) => unit.id === actorId && unit.alive);
  if (!actor) return session;
  const target = randomTarget(session, actor, followUp ? 0x27d4eb2f : 0);
  const ability = abilityOptions(actor, target, disabledRules)[0];
  const attackStat = program.engine?.attack;
  const action = ability?.name ?? (attackStat && actor.stats[attackStat] !== undefined ? "attack" : "pass");
  return runAction(session, program, actor.id, action, target?.id ?? "", disabledRules, { followUp });
}

export function resolveAiTurn(session: Session, program: Program, disabledRules: string[]): Session {
  const actor = activeUnit(session);
  return actor ? resolveAiTurnFor(session, program, disabledRules, actor.id, false) : session;
}

function abilityTargetsAlly(ability: AbilityDecl): boolean {
  const targeted = ability.effects.filter((effect) => effect.who === "target");
  if (!targeted.length) return false;
  if (targeted.some((effect) => effect.kind === "deal")) return false;
  if (targeted.some((effect) => effect.kind === "heal")) return true;
  if (targeted.some((effect) => effect.kind === "modify" && effect.amount < 0)) return false;
  return true;
}

/**
 * Summons an off-field assist for a free action. The assist is temporarily
 * added to the session, resolves one declared DunMa ability with deferAdvance,
 * and is removed again. Returns the cleaned session plus the assist snapshot
 * so the interface can animate its events.
 */
export function runAssist(
  session: Session,
  program: Program,
  unitName: string,
  enemyTargetId: string,
  allyTargetId: string,
  abilityName?: string,
): { session: Session; assist: LiveUnit | null; abilityName: string; targetLabel: string } {
  const definition = program.units.find((unit: UnitDecl) => unit.name === unitName);
  if (!definition) return { session, assist: null, abilityName: "", targetLabel: "" };

  const stats = Object.fromEntries(definition.stats.map((stat) => [stat.name, stat.value]));
  const vital = program.engine?.vital ?? "hp";
  const assist: LiveUnit = {
    id: `assist-${unitName}`,
    name: unitName,
    label: `ASSIST.${unitName}`,
    team: session.battle.teams[0].name,
    teamIndex: 0,
    definition,
    stats,
    startingVital: stats[vital] ?? 1,
    alive: (stats[vital] ?? 1) > 0,
  };

  const withAssist: Session = { ...session, units: [...session.units, assist] };
  const enemyTarget = withAssist.units.find((unit) => unit.id === enemyTargetId && unit.alive);
  const allyTarget = withAssist.units.find((unit) => unit.id === allyTargetId && unit.alive);
  const ability = abilityName
    ? definition.abilities.find((candidate) => candidate.name === abilityName)
    : [...definition.abilities]
      .sort((left, right) => right.priority - left.priority || left.declarationOrder - right.declarationOrder)
      .find((candidate) => {
        if (!candidate.unlock) return true;
        const target = abilityTargetsAlly(candidate) ? allyTarget : enemyTarget;
        try {
          return testCondition(candidate.unlock, { self: assist, target });
        } catch {
          return false;
        }
      });

  const target = ability && abilityTargetsAlly(ability) ? allyTarget : enemyTarget;
  const resolved = ability
    ? runAction(withAssist, program, assist.id, ability.name, target?.id ?? "", [], { deferAdvance: true })
    : withAssist;

  const clean: Session = { ...resolved, units: resolved.units.filter((unit) => unit.id !== assist.id) };
  if (!clean.finished) {
    const teamAAlive = clean.units.some((unit) => unit.teamIndex === 0 && unit.alive);
    const teamBAlive = clean.units.some((unit) => unit.teamIndex === 1 && unit.alive);
    if (teamAAlive && !teamBAlive) clean.finished = `${clean.battle.teams[0].name} wins`;
    else if (!teamAAlive && teamBAlive) clean.finished = `${clean.battle.teams[1].name} wins`;
    else if (!teamAAlive && !teamBAlive) clean.finished = "Draw";
  }
  return { session: clean, assist, abilityName: ability?.name ?? "", targetLabel: target?.label ?? "" };
}

/* ------------------------------------------------------------ random loadout */

function seededRandom(seed: number): () => number {
  let state = (seed >>> 0) || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

/**
 * Randomized skillset, "just for fun": each combatant keeps a random subset of
 * its declared abilities (and occasionally loses a passive). Everything still
 * resolves through the DunMa semantics above.
 */
export function randomSkillset(program: Program, battle: BattleDecl, seed: number): string[] {
  const random = seededRandom(seed);
  const unitByName = new Map(program.units.map((unit: UnitDecl) => [unit.name, unit]));
  const names = [...new Set(battle.teams.flatMap((team) => team.units))] as string[];
  const disabled: string[] = [];

  for (const name of names) {
    const unit = unitByName.get(name);
    if (!unit) continue;
    const isParty = battle.teams[0].units.includes(name);
    const abilities = shuffled(unit.abilities, random);
    const keep = isParty
      ? Math.min(abilities.length, abilities.length >= 4 ? 3 : 2)
      : Math.min(abilities.length, abilities.length >= 3 ? 2 : 1);

    // Always leave at least one way to deal damage: randomized runs should be
    // strange, not unwinnable.
    const offensive = abilities.find((ability) => ability.effects.some((effect) => effect.kind === "deal"));
    const comboSource = abilities.find((ability) => ability.effects.some((effect) =>
      effect.kind === "modify" && effect.stat === "combo"));
    const kept = new Set<AbilityDecl>();
    if (offensive) kept.add(offensive);
    if (comboSource) kept.add(comboSource);
    for (const ability of abilities) {
      if (kept.size >= keep) break;
      kept.add(ability);
    }
    for (const ability of abilities) {
      if (!kept.has(ability)) disabled.push(entityRuleKey(name, "ability", ability.name));
    }
    if (unit.passives.length > 1 && random() < 0.35) {
      const dormant = unit.passives[Math.floor(random() * unit.passives.length)];
      if (dormant) disabled.push(entityRuleKey(name, "passive", dormant.name));
    }
  }
  return disabled;
}
