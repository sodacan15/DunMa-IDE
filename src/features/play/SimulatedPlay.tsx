import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bot,
  ChevronDown,
  Check,
  CircleHelp,
  Crosshair,
  FastForward,
  Gamepad2,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Search,
  Shield,
  Swords,
  Zap,
} from 'lucide-react';
import { simulateBattle } from '../../core';
import {
  parseDunMa,
  recipientText,
  type AbilityDecl,
  type BattleDecl,
  type Condition,
  type Effect,
  type EffectRecipient,
  type Expr,
  type Recipient,
  type UnitDecl,
} from '../../core';
import type { BattleEvent } from '../../core';
import { BattleArena, CombatSprite } from './BattleArena';
import { PlayButton } from './PlayButton';
import { entityRuleKey } from '../../core/ruleKeys';

type LiveUnit = {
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

type Session = {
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
type QueuedTrigger = { event: 'damaged' | 'healed' | 'defeated'; target: LiveUnit; source: LiveUnit };

function resolveExpr(expression: Expr, context: PlayContext): number {
  if (expression.type === 'number') return Number(expression.raw);
  if (expression.type === 'reference') {
    const unit = expression.who === 'self' ? context.self : expression.who === 'target' ? context.target : context.source;
    const value = unit?.stats[expression.stat];
    if (value === undefined) throw new Error(`Cannot read ${expression.who}.${expression.stat} in this action.`);
    return value;
  }
  if (expression.type === 'unary') return -resolveExpr(expression.value, context);

  const left = resolveExpr(expression.left, context);
  const right = resolveExpr(expression.right, context);
  switch (expression.operator) {
    case '+': return left + right;
    case '-': return left - right;
    case '*': return left * right;
    case '/':
      if (right === 0) throw new Error('An effect tried to divide by zero.');
      return left / right;
    case '%':
      if (right === 0) throw new Error('An effect tried to use a remainder of zero.');
      return left % right;
    case '^': return left ** right;
  }
}

function testCondition(condition: Condition, context: PlayContext): boolean {
  if (condition.type === 'not') return !testCondition(condition.value, context);
  if (condition.type === 'logic') {
    return condition.operator === 'and'
      ? testCondition(condition.left, context) && testCondition(condition.right, context)
      : testCondition(condition.left, context) || testCondition(condition.right, context);
  }

  const left = resolveExpr(condition.left, context);
  const right = resolveExpr(condition.right, context);
  switch (condition.operator) {
    case '<': return left < right;
    case '<=': return left <= right;
    case '>': return left > right;
    case '>=': return left >= right;
    case '==': return left === right;
    case '!=': return left !== right;
  }
}

function activeUnit(session: Session | null) {
  if (!session || session.finished) return undefined;
  const activeId = session.order[session.activeIndex];
  return session.units.find((unit) => unit.id === activeId && unit.alive);
}

function targetOptions(session: Session, actor: LiveUnit) {
  return session.units.filter((unit) => unit.teamIndex !== actor.teamIndex && unit.alive);
}

function conditionSpecificity(condition?: Condition): number {
  if (!condition) return 0;
  if (condition.type === 'compare') return 1;
  if (condition.type === 'not') return conditionSpecificity(condition.value);
  return conditionSpecificity(condition.left) + conditionSpecificity(condition.right);
}

function abilityOptions(
  actor: LiveUnit,
  target: LiveUnit | undefined,
  disabledRules: string[],
): AbilityDecl[] {
  return actor.definition.abilities
    .filter((ability) => !disabledRules.includes(entityRuleKey(actor.name, 'ability', ability.name)))
    .filter((ability) => !ability.unlock || testCondition(ability.unlock, { self: actor, target }))
    .sort((left, right) => right.priority - left.priority || left.declarationOrder - right.declarationOrder);
}

function createTurnOrder(units: LiveUnit[], initiative: string | undefined, seed: number, round: number) {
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

function createSession(battle: BattleDecl, program: ReturnType<typeof parseDunMa>): Session {
  const unitByName = new Map(program.units.map((unit) => [unit.name, unit]));
  const units: LiveUnit[] = [];

  battle.teams.forEach((team, teamIndex) => {
    const occurrences = new Map<string, number>();
    for (const name of team.units) {
      const definition = unitByName.get(name);
      if (!definition) throw new Error(`The battle references missing unit “${name}”.`);
      const occurrence = (occurrences.get(name) ?? 0) + 1;
      occurrences.set(name, occurrence);
      const stats = Object.fromEntries(definition.stats.map((stat) => [stat.name, stat.value]));
      const vital = program.engine?.vital ?? 'hp';
      const startingVital = stats[vital] ?? 0;
      units.push({
        id: `${teamIndex}-${units.length}`,
        name,
        label: `${team.name}.${name}${occurrence > 1 ? ` #${occurrence}` : ''}`,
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
    throw new Error('Both teams need at least one declared combatant.');
  }

  return {
    battle,
    units,
    events: [],
    round: 1,
    turn: 0,
    order: createTurnOrder(units, program.engine?.initiative, battle.seed, 1),
    activeIndex: 0,
    finished: '',
    passiveLastFired: {},
  };
}

function makeEvent(
  events: BattleEvent[],
  round: number,
  turn: number,
  event: Omit<BattleEvent, 'id' | 'round' | 'turn'>,
) {
  events.push({ ...event, id: events.length + 1, round, turn });
}

function runAction(
  current: Session,
  program: ReturnType<typeof parseDunMa>,
  actorId: string,
  actionName: string,
  targetId: string,
  disabledRules: string[],
): Session {
  const units = current.units.map((unit) => ({ ...unit, stats: { ...unit.stats } }));
  const actor = units.find((unit) => unit.id === actorId);
  if (!actor || !actor.alive) return current;
  const target = units.find((unit) => unit.id === targetId && unit.alive && unit.teamIndex !== actor.teamIndex);
  const events = [...current.events];
  const round = current.round;
  const turn = current.turn + 1;
  const vital = program.engine?.vital ?? 'hp';
  const queue: QueuedTrigger[] = [];
  const firedCounts = new Map<string, number>();
  let chainCount = 0;
  const policy = program.policies[0]?.order ?? ['declared'];
  const lastFired = new Map(Object.entries(current.passiveLastFired));

  const addEffectEvent = (
    owner: LiveUnit,
    recipient: LiveUnit,
    ruleName: string,
    kind: 'action' | 'passive',
    effectKind: string,
    stat: string | undefined,
    before: number | undefined,
    after: number | undefined,
    chainIndex?: number,
  ) => {
    makeEvent(events, round, turn, {
      kind,
      label: kind === 'passive' ? `${owner.label}.${ruleName} fires` : `${owner.label} · ${ruleName}`,
      description: `${effectKind}${stat && before !== undefined && after !== undefined ? ` · ${recipient.label} ${stat} ${before} → ${after}` : ''}`,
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
    effectKind: 'action' | 'passive',
    targetUnit: LiveUnit | undefined,
    sourceUnit: LiveUnit | undefined,
    chainIndex?: number,
  ) => {
    const membersOf = (who: Recipient): LiveUnit[] => {
      if (who === 'self') return [owner];
      if (who === 'target') return targetUnit ? [targetUnit] : [];
      if (who === 'source') return sourceUnit ? [sourceUnit] : [];
      if (who === 'enemies') return units.filter((unit) => unit.alive && unit.teamIndex !== owner.teamIndex);
      return units.filter((unit) => unit.alive && unit.teamIndex === owner.teamIndex);
    };
    const recipientsOf = (who: EffectRecipient): LiveUnit[] => {
      const list = typeof who === 'string' ? membersOf(who) : who.members.flatMap(membersOf);
      return [...new Map(list.map((unit) => [unit.id, unit])).values()];
    };
    for (const effect of effects) {
      const recipients = recipientsOf(effect.who);
      if (!recipients.length) throw new Error(`This effect needs a ${recipientText(effect.who)} unit.`);
      const spreads = typeof effect.who !== 'string' || effect.who === 'enemies' || effect.who === 'allies';
      for (const recipient of recipients) {
        const context = { self: owner, target: spreads ? recipient : targetUnit, source: sourceUnit };
        if (effect.kind === 'modify') {
          const before = recipient.stats[effect.stat];
          if (before === undefined) throw new Error(`${recipient.label} does not have a ${effect.stat} stat.`);
          const after = Math.max(0, before + effect.amount);
          recipient.stats[effect.stat] = after;
          if (effect.stat === vital && after <= 0) recipient.alive = false;
          addEffectEvent(owner, recipient, name, effectKind, `modify ${effect.stat} ${effect.amount > 0 ? '+' : ''}${effect.amount}`, effect.stat, before, after, chainIndex);
          continue;
        }

        const amount = Math.trunc(resolveExpr(effect.amount, context));
        if (amount <= 0 || !recipient.alive) continue;
        const before = recipient.stats[vital];
        if (before === undefined) throw new Error(`${recipient.label} does not have the engine vital stat ${vital}.`);
        const after = effect.kind === 'deal' ? Math.max(0, before - amount) : before + amount;
        recipient.stats[vital] = after;
        if (effect.kind === 'deal' && after < before) {
          queue.push({ event: 'damaged', target: recipient, source: owner });
          if (before > 0 && after === 0) {
            recipient.alive = false;
            queue.push({ event: 'defeated', target: recipient, source: owner });
          }
        } else if (effect.kind === 'heal' && after > before) {
          queue.push({ event: 'healed', target: recipient, source: owner });
        }
        addEffectEvent(owner, recipient, name, effectKind, `${effect.kind} ${amount}`, vital, before, after, chainIndex);
      }
    }
  };

  const resolvePassives = () => {
    while (queue.length && chainCount < 100) {
      const trigger = queue.shift();
      if (!trigger) break;
      chainCount += 1;
      const candidates = trigger.target.definition.passives
        .filter((passive) => !disabledRules.includes(entityRuleKey(trigger.target.name, 'passive', passive.name)))
        .filter((passive) => passive.event === trigger.event)
        .filter((passive) => passive.limit === undefined || (firedCounts.get(`${trigger.target.id}:${passive.name}`) ?? 0) < passive.limit)
        .filter((passive) => !passive.when || testCondition(passive.when, { self: trigger.target, target: trigger.target, source: trigger.source }))
        .sort((left, right) => {
          for (const strategy of policy) {
            if (strategy === 'priority' && left.priority !== right.priority) return right.priority - left.priority;
            if (strategy === 'specific') {
              const difference = conditionSpecificity(right.when) - conditionSpecificity(left.when);
              if (difference) return difference;
            }
            if (strategy === 'declared' && left.declarationOrder !== right.declarationOrder) return left.declarationOrder - right.declarationOrder;
            if (strategy === 'recent') {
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
          kind: 'passive',
          label: `${trigger.event}(${trigger.target.label}) → ${passive.name}`,
          description: `Triggered by ${trigger.source.label}${passive.when ? ' · condition matched' : ''}${passive.limit !== undefined ? ` · limit ${firedCounts.get(key)}/${passive.limit}` : ''}`,
          source: trigger.source.label,
          target: trigger.target.label,
          chainIndex: chainCount,
        });
        applyEffects(trigger.target, passive.name, passive.effects, 'passive', trigger.target, trigger.source, chainCount);
      }
    }
    if (queue.length) {
      queue.length = 0;
      makeEvent(events, round, turn, {
        kind: 'system',
        label: 'Passive chain limit reached',
        description: 'The remaining triggered mechanics were discarded after 100 chained events.',
        chainIndex: 100,
      });
    }
  };

  try {
    const ability = actor.definition.abilities.find((item) => item.name === actionName);
    if (actionName === 'pass') {
      makeEvent(events, round, turn, {
        kind: 'action',
        label: `${actor.label} passes`,
        description: 'No action was selected for this turn.',
        source: actor.label,
      });
    } else if (ability) {
      if (disabledRules.includes(entityRuleKey(actor.name, 'ability', ability.name))) throw new Error(`${ability.name} is toggled off.`);
      if (ability.unlock && !testCondition(ability.unlock, { self: actor, target })) throw new Error(`${ability.name} is locked for the current stats and target.`);
      makeEvent(events, round, turn, {
        kind: 'action',
        label: `${actor.label} uses ${ability.name}`,
        description: `Ability · priority ${ability.priority}`,
        source: actor.label,
        target: target?.label,
      });
      applyEffects(actor, ability.name, ability.effects, 'action', target, undefined);
    } else if (actionName === 'attack') {
      if (!target) throw new Error('Choose a living enemy to attack.');
      const attackStat = program.engine?.attack;
      if (!attackStat) throw new Error('Declare an engine attack stat to enable basic attacks.');
      const damage = actor.stats[attackStat];
      if (damage === undefined) throw new Error(`${actor.label} does not have the engine attack stat ${attackStat}.`);
      makeEvent(events, round, turn, {
        kind: 'action',
        label: `${actor.label} attacks ${target.label}`,
        description: `Basic attack · ${damage} ${vital} damage`,
        source: actor.label,
        target: target.label,
      });
      applyEffects(actor, 'basic attack', [{
        kind: 'deal',
        amount: { type: 'number', raw: String(Math.max(0, damage)), decimal: false, line: 1, column: 1 },
        who: 'target',
        line: 1,
        column: 1,
      }], 'action', target, undefined);
    } else {
      throw new Error('The selected action is not available.');
    }

    resolvePassives();
  } catch (error) {
    makeEvent(events, round, turn, {
      kind: 'system',
      label: 'Action could not resolve',
      description: error instanceof Error ? error.message : 'Unknown simulation error.',
      source: actor.label,
    });
  }

  const teamAAlive = units.some((unit) => unit.teamIndex === 0 && unit.alive);
  const teamBAlive = units.some((unit) => unit.teamIndex === 1 && unit.alive);
  let finished = '';
  if (teamAAlive && !teamBAlive) finished = `${current.battle.teams[0].name} wins`;
  else if (!teamAAlive && teamBAlive) finished = `${current.battle.teams[1].name} wins`;
  else if (!teamAAlive && !teamBAlive) finished = 'Draw';

  const next: Session = { ...current, units, events, turn, finished, order: [...current.order], activeIndex: current.activeIndex + 1, passiveLastFired: Object.fromEntries(lastFired) };
  while (!finished && next.activeIndex < next.order.length) {
    const upcoming = units.find((unit) => unit.id === next.order[next.activeIndex] && unit.alive);
    if (upcoming) break;
    next.activeIndex += 1;
  }
  if (!finished && next.activeIndex >= next.order.length) {
    if (next.round >= 100) {
      next.finished = 'Stalemate · 100 round limit';
    } else {
      next.round += 1;
      next.order = createTurnOrder(units, program.engine?.initiative, current.battle.seed, next.round);
      next.activeIndex = 0;
    }
  }
  return next;
}

function defaultTarget(session: Session | null, actor: LiveUnit | undefined, vital = 'hp') {
  if (!session || !actor) return '';
  return targetOptions(session, actor).sort((left, right) => {
    return (left.stats[vital] ?? Number.MAX_SAFE_INTEGER) - (right.stats[vital] ?? Number.MAX_SAFE_INTEGER);
  })[0]?.id ?? '';
}

function resolveAiTurn(
  session: Session,
  program: ReturnType<typeof parseDunMa>,
  disabledRules: string[],
) {
  const actor = activeUnit(session);
  if (!actor) return session;
  const vital = program.engine?.vital ?? 'hp';
  const target = targetOptions(session, actor).sort((left, right) =>
    (left.stats[vital] ?? Number.MAX_SAFE_INTEGER) - (right.stats[vital] ?? Number.MAX_SAFE_INTEGER),
  )[0];
  const ability = abilityOptions(actor, target, disabledRules)[0];
  const attackStat = program.engine?.attack;
  const action = ability?.name ?? (attackStat && actor.stats[attackStat] !== undefined ? 'attack' : 'pass');
  return runAction(session, program, actor.id, action, target?.id ?? '', disabledRules);
}

export function SimulatedPlay({
  source,
  battleName,
  onBattleChange,
  disabledRules = [],
}: {
  source: string;
  battleName: string;
  onBattleChange: (name: string) => void;
  disabledRules?: string[];
}) {
  const program = useMemo(() => parseDunMa(source), [source]);
  const selectedBattle = program.battles.find((battle) => battle.name === battleName) ?? program.battles[0];
  const [session, setSession] = useState<Session | null>(null);
  const [actionName, setActionName] = useState('attack');
  const [targetId, setTargetId] = useState('');
  const [setupError, setSetupError] = useState('');
  const [battleBusy, setBattleBusy] = useState(false);
  const [autoAiTurns, setAutoAiTurns] = useState(true);
  const [autoPlaytest, setAutoPlaytest] = useState(false);
  const [playtestPaused, setPlaytestPaused] = useState(false);
  const [autoDelay, setAutoDelay] = useState(500);
  const [statSearch, setStatSearch] = useState('');
  const [viewMode, setViewMode] = useState<'logs' | 'game'>('logs');
  const [logFilter, setLogFilter] = useState<'all' | 'action' | 'passive' | 'system'>('all');
  const [logLimit, setLogLimit] = useState(200);
  const effectiveAutoAi = viewMode === 'game' ? true : autoAiTurns;
  const effectiveAutoPlaytest = viewMode === 'game' ? false : autoPlaytest;
  const effectivePlaytestPaused = viewMode === 'game' ? false : playtestPaused;

  useEffect(() => {
    setSession(null);
    setSetupError('');
    setAutoPlaytest(false);
    setPlaytestPaused(false);
  }, [source, selectedBattle?.name]);

  useEffect(() => {
    if (selectedBattle && selectedBattle.name !== battleName) onBattleChange(selectedBattle.name);
  }, [battleName, onBattleChange, selectedBattle]);

  const actor = activeUnit(session);
  const targets = session && actor ? targetOptions(session, actor) : [];
  const selectedTarget = targets.find((unit) => unit.id === targetId) ?? targets[0];
  const choices = actor ? abilityOptions(actor, selectedTarget, disabledRules) : [];
  const hasBasicAttack = Boolean(program.engine?.attack && actor?.stats[program.engine.attack] !== undefined);
  const isPlayerTurn = actor?.teamIndex === 0;
  const statRows = useMemo(() => {
    if (session) {
      return session.units.flatMap((unit) => Object.entries(unit.stats).map(([stat, value]) => ({
        key: `${unit.id}:${stat}`,
        name: unit.name,
        team: unit.team,
        label: unit.label,
        stat,
        value,
      })));
    }
    if (!selectedBattle) return [];
    const unitsByName = new Map(program.units.map((unit) => [unit.name, unit]));
    return selectedBattle.teams.flatMap((team) => {
      const occurrences = new Map<string, number>();
      return team.units.flatMap((name) => {
        const definition = unitsByName.get(name);
        if (!definition) return [];
        const occurrence = (occurrences.get(name) ?? 0) + 1;
        occurrences.set(name, occurrence);
        const label = `${team.name}.${name}${occurrence > 1 ? ` #${occurrence}` : ''}`;
        return definition.stats.map((stat, index) => ({
          key: `${team.name}:${name}:${occurrence}:${stat.name}:${index}`,
          name,
          team: team.name,
          label,
          stat: stat.name,
          value: stat.value,
        }));
      });
    });
  }, [program.units, selectedBattle, session]);
  const searchTerms = statSearch.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const statMatches = searchTerms.length
    ? statRows.filter((row) => {
      const haystack = `${row.name} ${row.label} ${row.team} ${row.stat} ${row.value}`.toLowerCase();
      return searchTerms.every((term) => haystack.includes(term));
    })
    : [];

  useEffect(() => {
    if (!session || !actor) {
      setTargetId('');
      setActionName('attack');
      return;
    }
    const fallback = defaultTarget(session, actor, program.engine?.vital ?? 'hp');
    setTargetId((current) => targets.some((unit) => unit.id === current) ? current : fallback);
    setActionName((current) => current !== 'attack' && choices.some((ability) => ability.name === current) ? current : choices[0]?.name ?? (hasBasicAttack ? 'attack' : 'pass'));
  }, [actor?.id, session?.turn, selectedTarget?.id, choices.length, hasBasicAttack]);

  useEffect(() => {
    if (!session || session.finished || !actor) return;
    const shouldAutomate = !effectivePlaytestPaused && (effectiveAutoPlaytest || (effectiveAutoAi && actor.teamIndex === 1));
    if (!shouldAutomate) return;
    const timer = window.setTimeout(() => {
      setSession((current) => {
        if (!current || current.finished) return current;
        const currentActor = activeUnit(current);
        if (!currentActor) return current;
        if (effectivePlaytestPaused || (!effectiveAutoPlaytest && (!effectiveAutoAi || currentActor.teamIndex !== 1))) return current;
        return resolveAiTurn(current, program, disabledRules);
      });
    }, autoDelay);
    return () => window.clearTimeout(timer);
  }, [
    session?.turn,
    session?.round,
    session?.activeIndex,
    session?.finished,
    actor?.id,
    effectiveAutoAi,
    effectiveAutoPlaytest,
    effectivePlaytestPaused,
    autoDelay,
    program,
    disabledRules,
  ]);

  useEffect(() => {
    if (session?.finished) {
      setAutoPlaytest(false);
      setPlaytestPaused(false);
    }
  }, [session?.finished]);

  const start = (): boolean => {
    setAutoPlaytest(false);
    setPlaytestPaused(false);
    if (!selectedBattle) {
      setSetupError('Add a battle declaration before starting simulated play.');
      return false;
    }
    setBattleBusy(true);
    try {
      const check = simulateBattle(source, selectedBattle.name);
      const errors = check.diagnostics.filter((item) => item.severity === 'error');
      if (errors.length) {
        setSetupError(errors.slice(0, 3).map((item) => `Line ${item.line}: ${item.message}`).join(' '));
        return false;
      }
      const initial = createSession(selectedBattle, program);
      setSession(initial);
      setSetupError('');
      setActionName('attack');
      return true;
    } catch (error) {
      setSetupError(error instanceof Error ? error.message : 'Could not initialize this battle.');
      return false;
    } finally {
      setBattleBusy(false);
    }
  };

  const togglePlaytest = () => {
    if (autoPlaytest) {
      setPlaytestPaused((paused) => !paused);
      return;
    }
    if ((!session || session.finished) && !start()) return;
    setAutoPlaytest(true);
  };

  const performAction = (manual = false) => {
    if (!session || !actor) return;
    if (manual && actor.teamIndex !== 0) return;
    if (!manual && actor.teamIndex !== 1) return;
    const ability = manual
      ? choices.find((item) => item.name === actionName)
      : abilityOptions(actor, selectedTarget, disabledRules)[0];
    const action = manual ? (actionName === 'attack' || actionName === 'pass' ? actionName : ability?.name ?? 'pass')
      : ability?.name ?? (hasBasicAttack ? 'attack' : 'pass');
    const target = selectedTarget ?? targets[0];
    const next = runAction(session, program, actor.id, action, target?.id ?? '', disabledRules);
    setSession(next);
    if (next.finished) setSetupError('');
  };

  const allLogEvents = session?.events ?? [];
  const filteredLogEvents = logFilter === 'all' ? allLogEvents : allLogEvents.filter((event) => event.kind === logFilter);
  const visibleLogEvents = filteredLogEvents.slice(-logLimit).reverse();
  const remainingUnits = session?.units.filter((unit) => unit.alive).length ?? 0;
  const playerDecision = Boolean(session && !session.finished && actor && isPlayerTurn && (!autoPlaytest || playtestPaused));
  const aiDecision = Boolean(session && !session.finished && actor && !isPlayerTurn && ((!autoAiTurns && !playtestPaused) || (autoPlaytest && playtestPaused)));
  const showDecisionRail = playerDecision || aiDecision;
  const partyTurnsLeft = session
    ? session.order.slice(session.activeIndex).filter((id) => session.units.some((unit) => unit.id === id && unit.alive && unit.teamIndex === 0)).length
    : 0;
  const partyCastComplete = Boolean(session && !session.finished && partyTurnsLeft === 0);

  return (
    <section className="simplay" data-testid="panel-simulated-play">
      <div className="simplay-header">
        <div>
          <span className="simplay-kicker"><span className="simplay-live-dot" /> INTERACTIVE BATTLE TEST</span>
          <h2>Simulated Play</h2>
          <div className="simplay-viewtabs" role="tablist" aria-label="Simulated Play view">
            <PlayButton role="tab" aria-selected={viewMode === 'logs'} className={`simplay-viewtab ${viewMode === 'logs' ? 'active' : ''}`} onClick={() => setViewMode('logs')} data-testid="tab-play-logs"><Crosshair size={13} /> Logs</PlayButton>
            <PlayButton role="tab" aria-selected={viewMode === 'game'} className={`simplay-viewtab ${viewMode === 'game' ? 'active' : ''}`} onClick={() => setViewMode('game')} data-testid="tab-play-game"><Gamepad2 size={13} /> Play</PlayButton>
          </div>
        </div>
        {viewMode === 'logs' && (
        <div className="simplay-setup">
          <label>
            <span>Battle</span>
            <span className="simplay-select-wrap">
              <select
                aria-label="Choose simulated battle"
                value={selectedBattle?.name ?? ''}
                onChange={(event) => onBattleChange(event.target.value)}
                data-testid="select-play-battle"
                disabled={!program.battles.length}
              >
                {program.battles.map((battle) => <option value={battle.name} key={battle.name}>{battle.name}</option>)}
              </select>
              <ChevronDown size={14} />
            </span>
          </label>
          <PlayButton className="simplay-reset" onClick={start} disabled={battleBusy || !selectedBattle} data-testid="button-play-start">
            {session ? <RotateCcw size={15} /> : <Play size={15} />}
            {session ? 'Restart' : 'Start battle'}
          </PlayButton>
        </div>
        )}
      </div>

      {viewMode === 'game' ? (
        <GamePlayView ctx={{
          session, program, battles: program.battles, selectedBattle, battleName, onBattleChange,
          actor, targets, selectedTarget, choices, hasBasicAttack, actionName,
          onAction: setActionName, onTarget: setTargetId,
          onExecute: () => performAction(true),
          onStart: start, battleBusy, setupError, isPlayerTurn,
          autoPlaytest: effectiveAutoPlaytest, playtestPaused: effectivePlaytestPaused,
        }} />
      ) : (<>
      {selectedBattle && (
        <div className="simplay-tools">
          <div className="simplay-stat-search">
            <label htmlFor="simplay-stat-search">
              <span><Search size={13} /> STAT LOOKUP</span>
              <div className="simplay-search-input">
                <input
                  id="simplay-stat-search"
                  type="search"
                  value={statSearch}
                  onChange={(event) => setStatSearch(event.target.value)}
                  placeholder="Search unit or stat · hp, Knight atk"
                  aria-label="Search unit stats"
                  data-testid="input-stat-search"
                />
                {statSearch && <PlayButton type="button" onClick={() => setStatSearch('')} aria-label="Clear stat search">×</PlayButton>}
              </div>
            </label>
            {searchTerms.length > 0 && (
              <div className="simplay-stat-results" data-testid="list-stat-search-results">
                {statMatches.length ? statMatches.slice(0, 8).map((row) => (
                  <div className="simplay-stat-result" key={row.key}>
                    <span><b>{row.name}</b><small>{row.team}</small></span>
                    <span className="simplay-stat-result-name">{row.stat}</span>
                    <strong>{row.value}</strong>
                  </div>
                )) : <span className="simplay-stat-empty">No stats match “{statSearch}”.</span>}
                {statMatches.length > 8 && <span className="simplay-stat-more">Showing 8 of {statMatches.length} matches</span>}
              </div>
            )}
          </div>
          <div className="simplay-automation">
            <label className="simplay-auto-toggle">
              <input
                type="checkbox"
                checked={autoAiTurns}
                onChange={(event) => setAutoAiTurns(event.target.checked)}
                aria-label="Automatically resolve opponent turns"
                data-testid="toggle-auto-ai"
              />
              <span className="simplay-toggle-track"><i /></span>
              <span>Auto AI turns</span>
            </label>
            <label className="simplay-speed">
              <span>PACE</span>
              <select aria-label="Playtest pace" value={autoDelay} onChange={(event) => setAutoDelay(Number(event.target.value))} data-testid="select-playtest-speed">
                <option value={160}>Fast</option>
                <option value={500}>Watch</option>
                <option value={1000}>Slow</option>
              </select>
            </label>
            <PlayButton
              className={`simplay-playtest-button ${autoPlaytest ? 'running' : ''}`}
              type="button"
              onClick={togglePlaytest}
              disabled={battleBusy || !selectedBattle}
              data-testid="button-auto-playtest"
            >
              {autoPlaytest && !playtestPaused ? <Pause size={14} /> : <FastForward size={14} />}
              {autoPlaytest ? playtestPaused ? 'Resume test' : 'Pause test' : 'Run AI test'}
            </PlayButton>
          </div>
        </div>
      )}

      {statSearch.trim() && statMatches.length > 0 && (
        <div className="simplay-search-count">
          {statMatches.length} stat {statMatches.length === 1 ? 'match' : 'matches'} · {session ? 'live battle values' : 'starting values'}
        </div>
      )}

      {setupError && <div className="simplay-error" role="alert"><CircleHelp size={15} />{setupError}</div>}

      {!program.battles.length ? (
        <div className="simplay-empty"><Swords size={24} /><strong>No battle to play</strong><span>Declare two teams in a battle block to set up a live turn-by-turn simulation.</span></div>
      ) : !session ? (
        <div className="simplay-lobby">
          <div className="simplay-lobby-heading"><div><span>READY ROOM</span><h3>{selectedBattle?.name ?? 'Choose a battle'}</h3></div><span className="simplay-seed">SEED {selectedBattle?.seed}</span></div>
          <div className="simplay-teams-preview">
            {selectedBattle?.teams.map((team, index) => (
              <div className={`simplay-team-preview team-${index}`} key={`${team.name}-${index}`}>
                <span className="simplay-team-index">0{index + 1} / {index === 0 ? 'PLAYER' : 'RULES AI'}</span>
                <h4>{team.name}</h4>
                <div>{team.units.map((name, unitIndex) => {
                  const definition = program.units.find((unit) => unit.name === name);
                  return (
                    <div className="simplay-preview-unit" key={`${name}-${unitIndex}`}>
                      <span className="simplay-avatar"><CombatSprite name={name} /></span>
                      <span><b>{name}</b><small>{definition?.stats.map((stat) => `${stat.name.toUpperCase()} ${stat.value}`).join(' · ') ?? 'Definition unavailable'}</small></span>
                    </div>
                  );
                })}</div>
              </div>
            ))}
          </div>
          <div className="simplay-lobby-foot"><Activity size={14} /> Start manually or run an AI test. Auto AI turns can be switched off whenever you want to take control.</div>
        </div>
      ) : (
        <>
          <div className="simplay-statusbar">
            <span><b>ROUND {session.round}</b><i /> TURN {session.turn}</span>
            <span>{remainingUnits} combatants standing</span>
            <span className={`simplay-active-label ${autoPlaytest && !playtestPaused ? 'automation' : actor ? (actor.teamIndex === 0 ? 'player' : 'opponent') : 'finished'}`}>
              {session.finished ? session.finished : actor ? `${actor.label} · ${autoPlaytest ? playtestPaused ? 'TEST PAUSED' : 'AUTO TEST' : actor.teamIndex === 0 ? 'YOUR TURN' : autoAiTurns ? 'AUTO AI' : 'AI TURN'}` : 'Battle complete'}
            </span>
          </div>

          <BattleArena units={session.units} vital={program.engine?.vital ?? 'hp'} actorId={actor?.id}
            targetId={targetId} events={session.events} turn={session.turn} finished={session.finished}
            onTarget={setTargetId} canTarget={Boolean(isPlayerTurn && (!autoPlaytest || playtestPaused))} />
          <div className="simplay-battlefield">
            <TeamPanel
              team={session.battle.teams[0]}
              teamIndex={0}
              units={session.units.filter((unit) => unit.teamIndex === 0)}
              actorId={actor?.id}
              targetId={targetId}
              targetable={Boolean(actor && actor.teamIndex !== 0)}
              vital={program.engine?.vital ?? 'hp'}
              disabledRules={disabledRules}
              onTarget={setTargetId}
            />
            <div className="simplay-versus"><span>VS</span><div /></div>
            <TeamPanel
              team={session.battle.teams[1]}
              teamIndex={1}
              units={session.units.filter((unit) => unit.teamIndex === 1)}
              actorId={actor?.id}
              targetId={targetId}
              targetable={Boolean(actor?.teamIndex === 0)}
              vital={program.engine?.vital ?? 'hp'}
              disabledRules={disabledRules}
              onTarget={setTargetId}
            />
          </div>

          <div className="simplay-battle-layout">
            <section className="simplay-log-panel">
              <div className="simplay-section-heading"><div><Activity size={15} /><span>EVENT LOG</span></div><span>{session.events.length} EVENTS · ROUND {session.round}</span></div>
              <div className="simplay-log-filters" role="group" aria-label="Filter battle events">
                {(['all', 'action', 'passive', 'system'] as const).map((kind) => {
                  const count = kind === 'all' ? session.events.length : session.events.filter((event) => event.kind === kind).length;
                  return (
                    <PlayButton key={kind} className={`simplay-log-filter ${logFilter === kind ? 'active' : ''}`} aria-pressed={logFilter === kind} onClick={() => { setLogFilter(kind); setLogLimit(200); }}>
                      {kind.toUpperCase()}<small>{count}</small>
                    </PlayButton>
                  );
                })}
              </div>
              {partyCastComplete && <div className="simplay-party-complete"><Check size={13} /> Party actions complete for this round · no player decisions remain until the next round.</div>}
              {visibleLogEvents.length ? (
                <div className="simplay-event-list" data-testid="list-play-events">
                  {visibleLogEvents.map((event) => {
                    const delta = event.before !== undefined && event.after !== undefined ? event.after - event.before : undefined;
                    return (
                      <article className={`simplay-event ${event.kind}`} key={event.id}>
                        <span className="simplay-event-index">{String(event.id).padStart(2, '0')}</span>
                        <div>
                          <b>{event.label}</b>
                          <span>{event.description}</span>
                          <small>ROUND {event.round} · TURN {event.turn} · {event.kind.toUpperCase()}{event.chainIndex ? ` · CHAIN ${event.chainIndex}` : ''}</small>
                        </div>
                        {delta !== undefined && <span className={`simplay-event-delta ${delta > 0 ? 'up' : delta < 0 ? 'down' : ''}`}>{delta > 0 ? '+' : ''}{delta} {event.stat}</span>}
                      </article>
                    );
                  })}
                  {filteredLogEvents.length > logLimit && (
                    <PlayButton className="simplay-log-more" onClick={() => setLogLimit((current) => current + 300)}>
                      Load older events · {filteredLogEvents.length - logLimit} remaining
                    </PlayButton>
                  )}
                </div>
              ) : <div className="simplay-no-events">{session.events.length ? `No ${logFilter} events yet.` : 'No actions yet. The first move is ready.'}</div>}
            </section>
            <aside className={`simplay-action-panel simplay-decision-rail ${showDecisionRail ? '' : 'retracted'}`} aria-hidden={!showDecisionRail} aria-label="Turn decision">
              {showDecisionRail && <>
                <div className="simplay-section-heading"><div><Crosshair size={15} /><span>TURN INPUT</span></div><span>{actor ? `ACTOR · ${actor.name}` : 'NO ACTIVE ACTOR'}</span></div>
                {playerDecision ? (
                <>
                  <div className="simplay-action-picker">
                    <span className="simplay-picker-label">Action</span>
                    <div className="simplay-action-options" role="group" aria-label="Choose player action" data-testid="select-play-action">
                      {hasBasicAttack && (
                        <PlayButton className={`simplay-action-chip ${actionName === 'attack' ? 'selected' : ''}`} aria-pressed={actionName === 'attack'} onClick={() => setActionName('attack')}>
                          <Swords size={13} /><span>Basic attack</span><small>{program.engine?.attack}</small>
                        </PlayButton>
                      )}
                      {choices.map((ability) => (
                        <PlayButton key={ability.name} className={`simplay-action-chip ${actionName === ability.name ? 'selected' : ''}`} aria-pressed={actionName === ability.name} onClick={() => setActionName(ability.name)}>
                          <Zap size={13} /><span>{ability.name}</span><small>P{ability.priority}</small>
                        </PlayButton>
                      ))}
                      <PlayButton className={`simplay-action-chip ${actionName === 'pass' ? 'selected' : ''}`} aria-pressed={actionName === 'pass'} onClick={() => setActionName('pass')}>
                        <FastForward size={13} /><span>Pass</span>
                      </PlayButton>
                    </div>
                  </div>
                  <div className="simplay-action-picker">
                    <span className="simplay-picker-label">Target</span>
                    <div className="simplay-action-options" role="group" aria-label="Choose target" data-testid="select-play-target">
                      {targets.map((unit) => {
                        const vital = program.engine?.vital ?? 'hp';
                        return (
                          <PlayButton key={unit.id} className={`simplay-action-chip target ${selectedTarget?.id === unit.id ? 'selected' : ''}`} aria-pressed={selectedTarget?.id === unit.id} onClick={() => setTargetId(unit.id)}>
                            <Crosshair size={13} /><span>{unit.label}</span><small>{unit.stats[vital]} {vital}</small>
                          </PlayButton>
                        );
                      })}
                      {!targets.length && <span className="simplay-target-empty">No available target</span>}
                    </div>
                  </div>
                  {actionName !== 'attack' && actionName !== 'pass' && choices.find((ability) => ability.name === actionName)?.effects.length ? (
                    <div className="simplay-effect-preview">
                      <Zap size={13} /> {choices.find((ability) => ability.name === actionName)?.effects.map((effect) => effectSummary(effect)).join('  ·  ')}
                    </div>
                  ) : (
                    <div className="simplay-effect-preview"><Heart size={13} /> {actionName === 'attack' ? `Uses ${program.engine?.attack ?? 'attack'} to deal damage to the selected target.` : 'This unit will skip its action.'}</div>
                  )}
                  <PlayButton className="simplay-execute" onClick={() => performAction(true)} disabled={!targets.length && actionName !== 'pass'} data-testid="button-play-action">
                    <Play size={15} /> Execute player action
                  </PlayButton>
                </>
              ) : actor ? (
                <div className={`simplay-ai-turn ${autoPlaytest ? 'playtest' : ''}`}>
                  <div className="simplay-ai-icon"><Bot size={18} /></div>
                  <div>
                    <b>{autoPlaytest && !playtestPaused ? 'Auto playtest running' : `${actor.label} is acting`}</b>
                    <span>{autoPlaytest && !playtestPaused ? 'All units are choosing the highest-priority unlocked ability, or basic attack.' : autoAiTurns && !playtestPaused ? 'Opponent turn resolves automatically. Toggle Auto AI off to step it yourself.' : 'The AI targets the weakest living opponent, then uses its highest-priority unlocked ability or basic attack.'}</span>
                  </div>
                  {autoPlaytest && !playtestPaused || autoAiTurns && !playtestPaused ? (
                    <div className="simplay-auto-progress"><span /><b>{autoPlaytest ? 'TEST RUNNING' : 'AUTO RESOLVING'}</b></div>
                  ) : (
                    <PlayButton className="simplay-ai-button" onClick={() => performAction(false)} data-testid="button-play-ai-action">Resolve AI turn <Play size={13} /></PlayButton>
                  )}
                </div>
              ) : null}
              </>}
            </aside>
          </div>
          {session.finished && <div className="simplay-result simplay-result-banner"><Swords size={20} /><b>{session.finished}</b><span>Restart the battle to play another run.</span></div>}

          {disabledRules.length > 0 && <div className="simplay-override-note"><Zap size={13} />{disabledRules.length} mechanic {disabledRules.length === 1 ? 'override' : 'overrides'} active · toggles from Entity Profiles apply to this battle.</div>}
        </>
      )}
      </>)}
    </section>
  );
}

function effectSummary(effect: Effect) {
  if (effect.kind === 'modify') return `modify ${effect.stat} ${effect.amount > 0 ? '+' : ''}${effect.amount}`;
  return `${effect.kind} ${recipientText(effect.who)}`;
}

function TeamPanel({
  team,
  teamIndex,
  units,
  actorId,
  targetId,
  targetable,
  vital,
  disabledRules,
  onTarget,
}: {
  team: BattleDecl['teams'][number];
  teamIndex: 0 | 1;
  units: LiveUnit[];
  actorId?: string;
  targetId: string;
  targetable: boolean;
  vital: string;
  disabledRules: string[];
  onTarget: (id: string) => void;
}) {
  const living = units.filter((unit) => unit.alive).length;
  return (
    <section className={`simplay-team team-${teamIndex}`}>
      <div className="simplay-team-heading">
        <div><span>TEAM 0{teamIndex + 1} · {teamIndex === 0 ? 'PLAYER CONTROL' : 'RULES AI'}</span><h3>{team.name}</h3></div>
        <b>{living}<small> / {units.length} UP</small></b>
      </div>
      <div className="simplay-unit-list">
        {units.map((unit) => {
          const value = unit.stats[vital] ?? 0;
          const health = unit.startingVital > 0 ? Math.max(0, Math.min(100, (value / unit.startingVital) * 100)) : 0;
          const isTargetable = targetable && teamIndex !== 0 && unit.alive;
          const mechanicCount = unit.definition.abilities.filter((ability) => !disabledRules.includes(entityRuleKey(unit.name, 'ability', ability.name))).length
            + unit.definition.passives.filter((passive) => !disabledRules.includes(entityRuleKey(unit.name, 'passive', passive.name))).length;
          return (
            <article className={`simplay-unit-wrap ${unit.alive ? '' : 'fallen'} ${actorId === unit.id ? 'active' : ''} ${targetId === unit.id && targetable ? 'targeted' : ''}`} key={unit.id}>
              <PlayButton
                type="button"
                className="simplay-unit-card"
                onClick={() => isTargetable && onTarget(unit.id)}
                disabled={!isTargetable}
                aria-pressed={targetId === unit.id && isTargetable}
                aria-label={`${unit.label}, ${value} ${vital}${isTargetable ? ', select target' : ''}`}
              >
                <div className="simplay-unit-top">
                  <span className="simplay-avatar"><CombatSprite name={unit.name} /></span>
                  <span className="simplay-unit-title"><b>{unit.name}</b><small>{unit.label}</small></span>
                  {actorId === unit.id && <span className="simplay-turn-badge">{teamIndex === 0 ? 'YOU' : 'AI'}</span>}
                  {!unit.alive && <span className="simplay-down-badge">DOWN</span>}
                </div>
                <div className="simplay-hp-row"><span><Heart size={12} /> {vital.toUpperCase()}</span><b>{value}<small> / {unit.startingVital}</small></b></div>
                <div className="simplay-hp-track"><span style={{ width: `${health}%` }} /></div>
                <div className="simplay-unit-stats">
                  {Object.entries(unit.stats).map(([name, stat]) => <span key={name}><b>{name.toUpperCase()}</b> {stat}</span>)}
                </div>
                <div className="simplay-unit-footer"><span><Zap size={12} /> {mechanicCount} active mechanics</span><span>{unit.definition.abilities.length} abilities</span></div>
              </PlayButton>
              {isTargetable && <span className="simplay-target-hint"><Crosshair size={11} /> SELECT TARGET</span>}
            </article>
          );
        })}
      </div>
    </section>
  );
}

type GamePlayContext = {
  session: Session | null;
  program: ReturnType<typeof parseDunMa>;
  battles: BattleDecl[];
  selectedBattle?: BattleDecl;
  battleName: string;
  onBattleChange: (name: string) => void;
  actor?: LiveUnit;
  targets: LiveUnit[];
  selectedTarget?: LiveUnit;
  choices: AbilityDecl[];
  hasBasicAttack: boolean;
  actionName: string;
  onAction: (name: string) => void;
  onTarget: (id: string) => void;
  onExecute: () => void;
  onStart: () => void;
  battleBusy: boolean;
  setupError: string;
  isPlayerTurn: boolean;
  autoPlaytest: boolean;
  playtestPaused: boolean;
};

/** Game-style surface for the same session the Logs view drives. */
function GamePlayView({ ctx }: { ctx: GamePlayContext }) {
  const vital = ctx.program.engine?.vital ?? 'hp';
  const attackStat = ctx.program.engine?.attack;
  const session = ctx.session;
  const actor = ctx.actor;
  const playerCanAct = Boolean(session && !session.finished && actor && ctx.isPlayerTurn && (!ctx.autoPlaytest || ctx.playtestPaused));
  const upcoming = session
    ? session.order.slice(session.activeIndex).map((id) => session.units.find((unit) => unit.id === id)).filter((unit): unit is LiveUnit => Boolean(unit?.alive)).slice(0, 6)
    : [];
  const actionLabel = ctx.actionName === 'attack' ? 'attack' : ctx.actionName === 'pass' ? 'pass' : ctx.actionName;

  if (!ctx.selectedBattle) {
    return (
      <div className="gameplay">
        <div className="gp-title-screen">
          <div className="gp-title-emblem"><Swords size={30} /></div>
          <h3>No battle to play</h3>
          <p>Declare two teams in a battle block to enter the arena.</p>
        </div>
        {ctx.setupError && <div className="simplay-error" role="alert"><CircleHelp size={15} />{ctx.setupError}</div>}
      </div>
    );
  }

  return (
    <div className="gameplay">
      {!session ? (
        <div className="gp-title-screen">
          <span className="gp-title-kicker">DUNMA ENCOUNTER</span>
          <div className="gp-title-emblem"><Swords size={30} /></div>
          <h3>{ctx.selectedBattle.name}</h3>
          <p>Seed {ctx.selectedBattle.seed} · choose a battle and step into the arena.</p>
          {ctx.battles.length > 1 && (
            <label className="gp-title-select"><span>Battle</span>
              <span className="simplay-select-wrap">
                <select aria-label="Choose battle for game mode" value={ctx.battleName} onChange={(event) => ctx.onBattleChange(event.target.value)}>
                  {ctx.battles.map((battle) => <option value={battle.name} key={battle.name}>{battle.name}</option>)}
                </select>
                <ChevronDown size={14} />
              </span>
            </label>
          )}
          <div className="gp-title-teams">
            {ctx.selectedBattle.teams.map((team, index) => (
              <div className={`gp-title-team team-${index}`} key={`${team.name}-${index}`}>
                <span>{index === 0 ? 'YOUR PARTY' : 'ENEMY FORCES'}</span>
                <h4>{team.name}</h4>
                <div>{team.units.map((name, unitIndex) => (
                  <div className="gp-title-unit" key={`${name}-${unitIndex}`}><CombatSprite name={name} /><b>{name}</b></div>
                ))}</div>
              </div>
            ))}
          </div>
          <PlayButton className="gp-begin" onClick={ctx.onStart} disabled={ctx.battleBusy} data-testid="button-game-begin"><Play size={16} /> Begin battle</PlayButton>
        </div>
      ) : (
        <>
          <div className="gp-topbar">
            <div className="gp-encounter">
              <span>ENCOUNTER</span>
              <b>{session.battle.name}</b>
            </div>
            <div className="gp-round"><b>ROUND {session.round}</b><span>TURN {session.turn}</span></div>
            <div className="gp-controls">
              <PlayButton className="gp-ctl" onClick={ctx.onStart} title="Restart the battle"><RotateCcw size={13} /> Restart</PlayButton>
            </div>
          </div>

          <div className="gp-turn-order" aria-label="Turn order">
            <span className="gp-turn-order-label">NEXT</span>
            {upcoming.map((unit, index) => (
              <span className={`gp-order-chip team-${unit.teamIndex} ${index === 0 ? 'current' : ''}`} key={`${unit.id}-${index}`}>
                <CombatSprite name={unit.name} />
                {unit.name}
              </span>
            ))}
          </div>

          <div className="gp-stage">
            <BattleArena units={session.units} vital={vital} actorId={actor?.id} targetId={ctx.selectedTarget?.id ?? ''} events={session.events} turn={session.turn} finished={session.finished} onTarget={ctx.onTarget} canTarget={playerCanAct} />
            {session.finished && (
              <div className="gp-victory" role="status">
                <span className="gp-victory-kicker">BATTLE COMPLETE</span>
                <strong>{session.finished}</strong>
                <PlayButton className="gp-begin" onClick={ctx.onStart}><RotateCcw size={15} /> Play again</PlayButton>
              </div>
            )}
          </div>

          <div className={`gp-actionbar ${playerCanAct ? 'your-turn' : ''}`}>
            {playerCanAct ? (
              <>
                <div className="gp-command-row">
                  <span className="gp-command-label">{actor ? `${actor.name}'s move` : 'Choose a move'}</span>
                  <div className="gp-commands" role="group" aria-label="Choose action">
                    {ctx.hasBasicAttack && (
                      <PlayButton className={`gp-command ${ctx.actionName === 'attack' ? 'selected' : ''}`} aria-pressed={ctx.actionName === 'attack'} onClick={() => ctx.onAction('attack')}>
                        <Swords size={15} /><span>Attack</span><small>{attackStat}</small>
                      </PlayButton>
                    )}
                    {ctx.choices.map((ability) => (
                      <PlayButton key={ability.name} className={`gp-command ${ctx.actionName === ability.name ? 'selected' : ''}`} aria-pressed={ctx.actionName === ability.name} onClick={() => ctx.onAction(ability.name)}>
                        <Zap size={15} /><span>{ability.name}</span><small>P{ability.priority}</small>
                      </PlayButton>
                    ))}
                    <PlayButton className={`gp-command ${ctx.actionName === 'pass' ? 'selected' : ''}`} aria-pressed={ctx.actionName === 'pass'} onClick={() => ctx.onAction('pass')}>
                      <FastForward size={15} /><span>Pass</span>
                    </PlayButton>
                  </div>
                </div>
                <div className="gp-target-row">
                  <span className="gp-command-label">Target</span>
                  <div className="gp-targets" role="group" aria-label="Choose target">
                    {ctx.targets.map((unit) => (
                      <PlayButton key={unit.id} className={`gp-target ${ctx.selectedTarget?.id === unit.id ? 'selected' : ''}`} aria-pressed={ctx.selectedTarget?.id === unit.id} onClick={() => ctx.onTarget(unit.id)}>
                        <Crosshair size={12} /><span>{unit.label}</span><small><Heart size={10} /> {unit.stats[vital]} {vital}</small>
                      </PlayButton>
                    ))}
                    {!ctx.targets.length && <span className="gp-target-empty">No living target</span>}
                  </div>
                  <PlayButton className="gp-cast" onClick={ctx.onExecute} disabled={!ctx.targets.length && ctx.actionName !== 'pass'} data-testid="button-game-cast"><Play size={15} /> Cast {actionLabel}</PlayButton>
                </div>
              </>
            ) : actor ? (
              <div className="gp-ai-turn">
                <span className="gp-ai-avatar"><Bot size={18} /></span>
                <div><b>{actor.label} is acting</b><small>The rules AI is resolving this turn…</small></div>
                <span className="gp-dots" aria-label="resolving"><i /><i /><i /></span>
              </div>
            ) : (
              <div className="gp-ai-turn"><span className="gp-ai-avatar"><Swords size={18} /></span><div><b>Battle complete</b><small>Restart to enter the arena again.</small></div></div>
            )}
          </div>
        </>
      )}
      {ctx.setupError && <div className="simplay-error" role="alert"><CircleHelp size={15} />{ctx.setupError}</div>}
    </div>
  );
}
