var PlayEngine = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/play-engine.ts
  var play_engine_exports = {};
  __export(play_engine_exports, {
    abilityOptions: () => abilityOptions,
    activeUnit: () => activeUnit,
    allAbilityOptions: () => allAbilityOptions,
    allyTargetOptions: () => allyTargetOptions,
    createSession: () => createSession,
    defaultTarget: () => defaultTarget,
    entityRuleKey: () => entityRuleKey,
    randomSkillset: () => randomSkillset,
    randomTarget: () => randomTarget,
    resolveAiTurn: () => resolveAiTurn,
    resolveAiTurnFor: () => resolveAiTurnFor,
    runAction: () => runAction,
    runAssist: () => runAssist,
    targetOptions: () => targetOptions,
    testCondition: () => testCondition
  });
  var DunMa = window.DunMa;
  function entityRuleKey(unitName, kind, ruleName) {
    return `${unitName}::${kind}::${ruleName}`;
  }
  function resolveExpr(expression, context) {
    if (expression.type === "number") return Number(expression.raw);
    if (expression.type === "reference") {
      const unit = expression.who === "self" ? context.self : expression.who === "target" ? context.target : context.source;
      const value = unit?.stats[expression.stat];
      if (value === void 0) throw new Error(`Cannot read ${expression.who}.${expression.stat} in this action.`);
      return value;
    }
    if (expression.type === "unary") return -resolveExpr(expression.value, context);
    const left = resolveExpr(expression.left, context);
    const right = resolveExpr(expression.right, context);
    switch (expression.operator) {
      case "+":
        return left + right;
      case "-":
        return left - right;
      case "*":
        return left * right;
      case "/":
        if (right === 0) throw new Error("An effect tried to divide by zero.");
        return left / right;
      case "%":
        if (right === 0) throw new Error("An effect tried to use a remainder of zero.");
        return left % right;
      case "^":
        return left ** right;
    }
  }
  function testCondition(condition, context) {
    if (condition.type === "not") return !testCondition(condition.value, context);
    if (condition.type === "logic") {
      return condition.operator === "and" ? testCondition(condition.left, context) && testCondition(condition.right, context) : testCondition(condition.left, context) || testCondition(condition.right, context);
    }
    const left = resolveExpr(condition.left, context);
    const right = resolveExpr(condition.right, context);
    switch (condition.operator) {
      case "<":
        return left < right;
      case "<=":
        return left <= right;
      case ">":
        return left > right;
      case ">=":
        return left >= right;
      case "==":
        return left === right;
      case "!=":
        return left !== right;
    }
  }
  function activeUnit(session) {
    if (!session || session.finished) return void 0;
    const activeId = session.order[session.activeIndex];
    return session.units.find((unit) => unit.id === activeId && unit.alive);
  }
  function targetOptions(session, actor) {
    return session.units.filter((unit) => unit.teamIndex !== actor.teamIndex && unit.alive);
  }
  function allyTargetOptions(session, actor) {
    return session.units.filter((unit) => unit.teamIndex === actor.teamIndex && unit.alive);
  }
  function conditionSpecificity(condition) {
    if (!condition) return 0;
    if (condition.type === "compare") return 1;
    if (condition.type === "not") return conditionSpecificity(condition.value);
    return conditionSpecificity(condition.left) + conditionSpecificity(condition.right);
  }
  function abilityOptions(actor, target, disabledRules) {
    return actor.definition.abilities.filter((ability) => !disabledRules.includes(entityRuleKey(actor.name, "ability", ability.name))).filter((ability) => {
      try {
        return !ability.unlock || testCondition(ability.unlock, { self: actor, target });
      } catch {
        return false;
      }
    }).sort((left, right) => right.priority - left.priority || left.declarationOrder - right.declarationOrder);
  }
  function allAbilityOptions(actor, disabledRules) {
    return actor.definition.abilities.filter((ability) => !disabledRules.includes(entityRuleKey(actor.name, "ability", ability.name))).sort((left, right) => right.priority - left.priority || left.declarationOrder - right.declarationOrder);
  }
  function createTurnOrder(units, initiative, seed, round) {
    const groups = /* @__PURE__ */ new Map();
    for (const unit of units.filter((entry) => entry.alive)) {
      const score = initiative ? unit.stats[initiative] ?? 0 : 0;
      const group = groups.get(score) ?? [];
      group.push(unit);
      groups.set(score, group);
    }
    let randomState = seed + round * 2654435769 >>> 0;
    const random = () => {
      randomState = randomState + 1831565813 | 0;
      let value = randomState;
      value = Math.imul(value ^ value >>> 15, value | 1);
      value ^= value + Math.imul(value ^ value >>> 7, value | 61);
      return ((value ^ value >>> 14) >>> 0) / 4294967296;
    };
    return [...groups.entries()].sort(([left], [right]) => right - left).flatMap(([, group]) => {
      const shuffled2 = [...group];
      for (let index = shuffled2.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(random() * (index + 1));
        const first = shuffled2[index];
        const second = shuffled2[swap];
        if (first && second) [shuffled2[index], shuffled2[swap]] = [second, first];
      }
      return shuffled2;
    }).map((unit) => unit.id);
  }
  function createSession(battle, program) {
    const unitByName = new Map(program.units.map((unit) => [unit.name, unit]));
    const units = [];
    battle.teams.forEach((team, teamIndex) => {
      const occurrences = /* @__PURE__ */ new Map();
      for (const name of team.units) {
        const definition = unitByName.get(name);
        if (!definition) throw new Error(`The battle references missing unit \u201C${name}\u201D.`);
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
          teamIndex,
          definition,
          stats,
          startingVital,
          alive: startingVital > 0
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
      passiveLastFired: {}
    };
  }
  function makeEvent(events, round, turn, event) {
    events.push({ ...event, id: events.length + 1, round, turn });
  }
  function runAction(current, program, actorId, actionName, targetId, disabledRules, options = {}) {
    const units = current.units.map((unit) => ({ ...unit, stats: { ...unit.stats } }));
    const actor = units.find((unit) => unit.id === actorId);
    if (!actor || !actor.alive) return current;
    if (options.followUp && (actor.stats.combo ?? 0) <= 0) return current;
    const target = units.find((unit) => unit.id === targetId && unit.alive);
    const events = [...current.events];
    const round = current.round;
    const turn = current.turn + 1;
    const vital = program.engine?.vital ?? "hp";
    const queue = [];
    const firedCounts = /* @__PURE__ */ new Map();
    let chainCount = 0;
    const policy = program.policies[0]?.order ?? ["declared"];
    const lastFired = new Map(Object.entries(current.passiveLastFired));
    if (options.followUp && actor.stats.combo !== void 0) {
      const before = actor.stats.combo;
      actor.stats.combo = Math.max(0, before - 1);
      makeEvent(events, round, turn, {
        kind: "system",
        label: `${actor.label} chains a follow-up`,
        description: `Combo ${before} \u2192 ${actor.stats.combo}`,
        source: actor.label,
        stat: "combo",
        before,
        after: actor.stats.combo
      });
    }
    const addEffectEvent = (owner, recipient, ruleName, kind, effectKind, stat, before, after, chainIndex) => {
      makeEvent(events, round, turn, {
        kind,
        label: kind === "passive" ? `${owner.label}.${ruleName} fires` : `${owner.label} \xB7 ${ruleName}`,
        description: `${effectKind}${stat && before !== void 0 && after !== void 0 ? ` \xB7 ${recipient.label} ${stat} ${before} \u2192 ${after}` : ""}`,
        source: owner.label,
        target: recipient.label,
        stat,
        before,
        after,
        chainIndex
      });
    };
    const applyEffects = (owner, name, effects, effectKind, targetUnit, sourceUnit, chainIndex) => {
      const context = { self: owner, target: targetUnit, source: sourceUnit };
      for (const effect of effects) {
        const recipient = effect.who === "self" ? owner : effect.who === "target" ? targetUnit : sourceUnit;
        if (!recipient) throw new Error(`This effect needs a ${effect.who} unit.`);
        if (effect.kind === "modify") {
          const before2 = recipient.stats[effect.stat];
          if (before2 === void 0) throw new Error(`${recipient.label} does not have a ${effect.stat} stat.`);
          const cap = effect.stat === "ward" || effect.stat === "might" ? 6 : Number.POSITIVE_INFINITY;
          const after2 = Math.min(cap, Math.max(0, before2 + effect.amount));
          recipient.stats[effect.stat] = after2;
          if (effect.stat === vital && after2 <= 0) recipient.alive = false;
          addEffectEvent(owner, recipient, name, effectKind, `modify ${effect.stat} ${effect.amount > 0 ? "+" : ""}${effect.amount}`, effect.stat, before2, after2, chainIndex);
          continue;
        }
        const amount = Math.trunc(resolveExpr(effect.amount, context));
        if (amount <= 0 || !recipient.alive) continue;
        const before = recipient.stats[vital];
        if (before === void 0) throw new Error(`${recipient.label} does not have the engine vital stat ${vital}.`);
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
        const candidates = trigger.target.definition.passives.filter((passive) => !disabledRules.includes(entityRuleKey(trigger.target.name, "passive", passive.name))).filter((passive) => passive.event === trigger.event).filter((passive) => passive.limit === void 0 || (firedCounts.get(`${trigger.target.id}:${passive.name}`) ?? 0) < passive.limit).filter((passive) => {
          try {
            return !passive.when || testCondition(passive.when, { self: trigger.target, target: trigger.target, source: trigger.source });
          } catch {
            return false;
          }
        }).sort((left, right) => {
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
          if (passive.limit !== void 0 && (firedCounts.get(key) ?? 0) >= passive.limit) continue;
          if (passive.when && !testCondition(passive.when, { self: trigger.target, target: trigger.target, source: trigger.source })) continue;
          firedCounts.set(key, (firedCounts.get(key) ?? 0) + 1);
          lastFired.set(`${trigger.target.id}.${passive.name}`, turn);
          makeEvent(events, round, turn, {
            kind: "passive",
            label: `${trigger.event}(${trigger.target.label}) \u2192 ${passive.name}`,
            description: `Triggered by ${trigger.source.label}${passive.when ? " \xB7 condition matched" : ""}${passive.limit !== void 0 ? ` \xB7 limit ${firedCounts.get(key)}/${passive.limit}` : ""}`,
            source: trigger.source.label,
            target: trigger.target.label,
            chainIndex: chainCount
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
          chainIndex: 100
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
          source: actor.label
        });
      } else if (ability) {
        if (disabledRules.includes(entityRuleKey(actor.name, "ability", ability.name))) throw new Error(`${ability.name} is dormant this run.`);
        if (ability.unlock && !testCondition(ability.unlock, { self: actor, target })) throw new Error(`${ability.name} is locked for the current stats and target.`);
        makeEvent(events, round, turn, {
          kind: "action",
          label: `${actor.label} uses ${ability.name}`,
          description: `${options.followUp ? "Follow-up" : options.deferAdvance ? "Assist" : "Ability"} \xB7 priority ${ability.priority}`,
          source: actor.label,
          target: target?.label
        });
        applyEffects(actor, ability.name, ability.effects, "action", target, void 0);
      } else if (actionName === "attack") {
        if (!target) throw new Error("Choose a living enemy to attack.");
        const attackStat = program.engine?.attack;
        if (!attackStat) throw new Error("Declare an engine attack stat to enable basic attacks.");
        const damage = actor.stats[attackStat];
        if (damage === void 0) throw new Error(`${actor.label} does not have the engine attack stat ${attackStat}.`);
        makeEvent(events, round, turn, {
          kind: "action",
          label: `${actor.label} attacks ${target.label}`,
          description: `${options.followUp ? "Follow-up" : options.deferAdvance ? "Assist" : "Basic attack"} \xB7 ${damage} ${vital} damage`,
          source: actor.label,
          target: target.label
        });
        applyEffects(actor, "basic attack", [{
          kind: "deal",
          amount: { type: "number", raw: String(Math.max(0, damage)), decimal: false, line: 1, column: 1 },
          who: "target",
          line: 1,
          column: 1
        }], "action", target, void 0);
      } else {
        throw new Error("The selected action is not available.");
      }
      resolvePassives();
    } catch (error) {
      makeEvent(events, round, turn, {
        kind: "system",
        label: "Action could not resolve",
        description: error instanceof Error ? error.message : "Unknown simulation error.",
        source: actor.label
      });
    }
    const teamAAlive = units.some((unit) => unit.teamIndex === 0 && unit.alive);
    const teamBAlive = units.some((unit) => unit.teamIndex === 1 && unit.alive);
    let finished = "";
    if (teamAAlive && !teamBAlive) finished = `${current.battle.teams[0].name} wins`;
    else if (!teamAAlive && teamBAlive) finished = `${current.battle.teams[1].name} wins`;
    else if (!teamAAlive && !teamBAlive) finished = "Draw";
    const next = {
      ...current,
      units,
      events,
      turn,
      finished,
      order: [...current.order],
      activeIndex: options.followUp || options.deferAdvance ? current.activeIndex : current.activeIndex + 1,
      passiveLastFired: Object.fromEntries(lastFired)
    };
    while (!finished && next.activeIndex < next.order.length) {
      const upcoming = units.find((unit) => unit.id === next.order[next.activeIndex] && unit.alive);
      if (upcoming) break;
      next.activeIndex += 1;
    }
    if (!finished && next.activeIndex >= next.order.length) {
      if (next.round >= 100) {
        next.finished = "Stalemate \xB7 100 round limit";
      } else {
        next.round += 1;
        next.order = createTurnOrder(units, program.engine?.initiative, current.battle.seed, next.round);
        next.activeIndex = 0;
      }
    }
    return next;
  }
  function defaultTarget(session, actor, vital = "hp") {
    if (!session || !actor) return "";
    return targetOptions(session, actor).sort((left, right) => {
      return (left.stats[vital] ?? Number.MAX_SAFE_INTEGER) - (right.stats[vital] ?? Number.MAX_SAFE_INTEGER);
    })[0]?.id ?? "";
  }
  function randomTarget(session, actor, salt = 0, allowedIds) {
    const options = targetOptions(session, actor).filter((unit) => !allowedIds || allowedIds.includes(unit.id));
    if (!options.length) return void 0;
    const seed = (session.battle.seed ^ Math.imul(session.turn + 1, 2654435769) ^ Math.imul(session.round, 2246822507) ^ salt) >>> 0;
    const random = seededRandom(seed);
    return options[Math.floor(random() * options.length)];
  }
  function resolveAiTurnFor(session, program, disabledRules, actorId, followUp = false) {
    const actor = session.units.find((unit) => unit.id === actorId && unit.alive);
    if (!actor) return session;
    const target = randomTarget(session, actor, followUp ? 668265263 : 0);
    const ability = abilityOptions(actor, target, disabledRules)[0];
    const attackStat = program.engine?.attack;
    const action = ability?.name ?? (attackStat && actor.stats[attackStat] !== void 0 ? "attack" : "pass");
    return runAction(session, program, actor.id, action, target?.id ?? "", disabledRules, { followUp });
  }
  function resolveAiTurn(session, program, disabledRules) {
    const actor = activeUnit(session);
    return actor ? resolveAiTurnFor(session, program, disabledRules, actor.id, false) : session;
  }
  function abilityTargetsAlly(ability) {
    const targeted = ability.effects.filter((effect) => effect.who === "target");
    if (!targeted.length) return false;
    if (targeted.some((effect) => effect.kind === "deal")) return false;
    if (targeted.some((effect) => effect.kind === "heal")) return true;
    if (targeted.some((effect) => effect.kind === "modify" && effect.amount < 0)) return false;
    return true;
  }
  function runAssist(session, program, unitName, enemyTargetId, allyTargetId, abilityName) {
    const definition = program.units.find((unit) => unit.name === unitName);
    if (!definition) return { session, assist: null, abilityName: "", targetLabel: "" };
    const stats = Object.fromEntries(definition.stats.map((stat) => [stat.name, stat.value]));
    const vital = program.engine?.vital ?? "hp";
    const assist = {
      id: `assist-${unitName}`,
      name: unitName,
      label: `ASSIST.${unitName}`,
      team: session.battle.teams[0].name,
      teamIndex: 0,
      definition,
      stats,
      startingVital: stats[vital] ?? 1,
      alive: (stats[vital] ?? 1) > 0
    };
    const withAssist = { ...session, units: [...session.units, assist] };
    const enemyTarget = withAssist.units.find((unit) => unit.id === enemyTargetId && unit.alive);
    const allyTarget = withAssist.units.find((unit) => unit.id === allyTargetId && unit.alive);
    const ability = abilityName ? definition.abilities.find((candidate) => candidate.name === abilityName) : [...definition.abilities].sort((left, right) => right.priority - left.priority || left.declarationOrder - right.declarationOrder).find((candidate) => {
      if (!candidate.unlock) return true;
      const target2 = abilityTargetsAlly(candidate) ? allyTarget : enemyTarget;
      try {
        return testCondition(candidate.unlock, { self: assist, target: target2 });
      } catch {
        return false;
      }
    });
    const target = ability && abilityTargetsAlly(ability) ? allyTarget : enemyTarget;
    const resolved = ability ? runAction(withAssist, program, assist.id, ability.name, target?.id ?? "", [], { deferAdvance: true }) : withAssist;
    const clean = { ...resolved, units: resolved.units.filter((unit) => unit.id !== assist.id) };
    if (!clean.finished) {
      const teamAAlive = clean.units.some((unit) => unit.teamIndex === 0 && unit.alive);
      const teamBAlive = clean.units.some((unit) => unit.teamIndex === 1 && unit.alive);
      if (teamAAlive && !teamBAlive) clean.finished = `${clean.battle.teams[0].name} wins`;
      else if (!teamAAlive && teamBAlive) clean.finished = `${clean.battle.teams[1].name} wins`;
      else if (!teamAAlive && !teamBAlive) clean.finished = "Draw";
    }
    return { session: clean, assist, abilityName: ability?.name ?? "", targetLabel: target?.label ?? "" };
  }
  function seededRandom(seed) {
    let state = seed >>> 0 || 2654435769;
    return () => {
      state = state + 1831565813 | 0;
      let value = state;
      value = Math.imul(value ^ value >>> 15, value | 1);
      value ^= value + Math.imul(value ^ value >>> 7, value | 61);
      return ((value ^ value >>> 14) >>> 0) / 4294967296;
    };
  }
  function shuffled(items, random) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(random() * (index + 1));
      [result[index], result[swap]] = [result[swap], result[index]];
    }
    return result;
  }
  function randomSkillset(program, battle, seed) {
    const random = seededRandom(seed);
    const unitByName = new Map(program.units.map((unit) => [unit.name, unit]));
    const names = [...new Set(battle.teams.flatMap((team) => team.units))];
    const disabled = [];
    for (const name of names) {
      const unit = unitByName.get(name);
      if (!unit) continue;
      const isParty = battle.teams[0].units.includes(name);
      const abilities = shuffled(unit.abilities, random);
      const keep = isParty ? Math.min(abilities.length, abilities.length >= 4 ? 3 : 2) : Math.min(abilities.length, abilities.length >= 3 ? 2 : 1);
      const offensive = abilities.find((ability) => ability.effects.some((effect) => effect.kind === "deal"));
      const comboSource = abilities.find((ability) => ability.effects.some((effect) => effect.kind === "modify" && effect.stat === "combo"));
      const kept = /* @__PURE__ */ new Set();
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
  return __toCommonJS(play_engine_exports);
})();
