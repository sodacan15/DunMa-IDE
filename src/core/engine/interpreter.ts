import {
  categoryForToken,
  parseDunMa,
  recipientText,
  type AbilityDecl,
  type BattleDecl,
  type Condition,
  type DunMaProgram,
  type Effect,
  type EffectRecipient,
  type Expr,
  type PassiveDecl,
  type PolicyStrategy,
  type Recipient,
  type SourceLocation,
  type UnitDecl,
  type Who,
} from "../parser";
import type {
  BattleEvent,
  BattleResult,
  CombatantState,
  DunMaDiagnostic,
  ProgramCheck,
  ProgramSummary,
  RuleFinding,
  SimulationResult,
  TokenPreview,
} from "../types";

export type {
  BattleEvent,
  BattleResult,
  CombatantState,
  DunMaDiagnostic,
  ProgramCheck,
  ProgramSummary,
  RuleFinding,
  SimulationResult,
  TokenPreview,
} from "../types";

const SCALE = 1_000_000n;
const CHAIN_LIMIT = 100;
const ROUND_LIMIT = 100;
const MIN_INT64 = -(1n << 63n);
const MAX_INT64 = (1n << 63n) - 1n;


export interface ValidationResult {
  ok: boolean;
  diagnostics: DunMaDiagnostic[];
  summary: ProgramSummary;
  tokens: TokenPreview[];
}

interface NumericValue {
  units: bigint;
  decimal: boolean;
}

interface RuntimeUnit extends CombatantState {
  definition: UnitDecl;
  teamIndex: 0 | 1;
  label: string;
}

interface EvalContext {
  self: RuntimeUnit;
  target?: RuntimeUnit;
  source?: RuntimeUnit;
}

interface QueuedEvent {
  kind: "damaged" | "healed" | "defeated";
  target: RuntimeUnit;
  source: RuntimeUnit;
}

function makeDiagnostic(
  severity: DunMaDiagnostic["severity"],
  code: string,
  message: string,
  location: SourceLocation,
): DunMaDiagnostic {
  return { severity, code, message, line: location.line, column: location.column };
}

function summarize(program: DunMaProgram): ProgramSummary {
  return {
    units: program.units.length,
    battles: program.battles.length,
    passives: program.units.reduce((count, unit) => count + unit.passives.length, 0),
    abilities: program.units.reduce((count, unit) => count + unit.abilities.length, 0),
  };
}

function hasErrors(diagnostics: DunMaDiagnostic[]): boolean {
  return diagnostics.some((item) => item.severity === "error");
}

function unitByName(program: DunMaProgram): Map<string, UnitDecl> {
  const map = new Map<string, UnitDecl>();
  for (const unit of program.units) if (!map.has(unit.name)) map.set(unit.name, unit);
  return map;
}

function battleByName(program: DunMaProgram): Map<string, BattleDecl> {
  const map = new Map<string, BattleDecl>();
  for (const battle of program.battles) if (!map.has(battle.name)) map.set(battle.name, battle);
  return map;
}

function before(a: SourceLocation, b: SourceLocation): boolean {
  return a.line < b.line || (a.line === b.line && a.column < b.column);
}

/** Levenshtein distance, used for “did you mean” hints in diagnostics. */
function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  let previous = Array.from({ length: cols }, (_, index) => index);
  for (let row = 1; row < rows; row += 1) {
    const current = [row];
    for (let col = 1; col < cols; col += 1) {
      current[col] = Math.min(
        previous[col] + 1,
        current[col - 1] + 1,
        previous[col - 1] + (a[row - 1] === b[col - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[cols - 1];
}

function suggestion(value: string, candidates: Iterable<string>): string {
  let best: string | undefined;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const candidate of candidates) {
    if (candidate === value) continue;
    const score = editDistance(value.toLowerCase(), candidate.toLowerCase());
    if (score < bestScore) { best = candidate; bestScore = score; }
  }
  const threshold = Math.max(2, Math.floor(value.length / 3));
  return best && bestScore <= threshold ? ` Did you mean “${best}”?` : "";
}

function collectExprReferences(expr: Expr, visit: (who: Who, stat: string, loc: SourceLocation) => void): void {
  switch (expr.type) {
    case "reference":
      visit(expr.who, expr.stat, expr);
      break;
    case "unary":
      collectExprReferences(expr.value, visit);
      break;
    case "binary":
      collectExprReferences(expr.left, visit);
      collectExprReferences(expr.right, visit);
      break;
  }
}

function visitCondition(condition: Condition, visit: (expr: Expr) => void): void {
  switch (condition.type) {
    case "compare":
      visit(condition.left);
      visit(condition.right);
      break;
    case "not":
      visitCondition(condition.value, visit);
      break;
    case "logic":
      visitCondition(condition.left, visit);
      visitCondition(condition.right, visit);
      break;
  }
}

function comparisonCount(condition?: Condition): number {
  if (!condition) return 0;
  switch (condition.type) {
    case "compare":
      return 1;
    case "not":
      return comparisonCount(condition.value);
    case "logic":
      return comparisonCount(condition.left) + comparisonCount(condition.right);
  }
}

function literalInteger(expr: Expr): bigint | null {
  if (expr.type === "number") {
    if (expr.decimal) return null;
    return BigInt(expr.raw) * SCALE;
  }
  if (expr.type === "unary") {
    const value = literalInteger(expr.value);
    return value === null ? null : -value;
  }
  return null;
}

function isDecimalExpression(expr: Expr): boolean {
  switch (expr.type) {
    case "number":
      return expr.decimal;
    case "reference":
      return false;
    case "unary":
      return isDecimalExpression(expr.value);
    case "binary":
      return isDecimalExpression(expr.left) || isDecimalExpression(expr.right);
  }
}

function checkExpressionRules(
  expr: Expr,
  diagnostics: DunMaDiagnostic[],
  context: string,
): void {
  if (expr.type === "unary") {
    checkExpressionRules(expr.value, diagnostics, context);
    return;
  }
  if (expr.type !== "binary") return;

  checkExpressionRules(expr.left, diagnostics, context);
  checkExpressionRules(expr.right, diagnostics, context);
  if ((expr.operator === "/" || expr.operator === "%") && literalInteger(expr.right) === 0n) {
    diagnostics.push(makeDiagnostic("error", "SEM-021", `Literal division by zero in ${context}.`, expr));
  }
  if (expr.operator === "%" && (isDecimalExpression(expr.left) || isDecimalExpression(expr.right))) {
    diagnostics.push(makeDiagnostic("error", "SEM-022", `The remainder operator in ${context} accepts integers only.`, expr));
  }
  if (expr.operator === "^") {
    if (isDecimalExpression(expr.right)) {
      diagnostics.push(makeDiagnostic("error", "SEM-023", `The exponent in ${context} must be an integer.`, expr.right));
    }
    const exponent = literalInteger(expr.right);
    if (exponent !== null && (exponent < 0n || exponent > 16n * SCALE)) {
      diagnostics.push(makeDiagnostic("error", "SEM-024", `The literal exponent in ${context} must be from 0 to 16.`, expr.right));
    }
  }
}

function semanticDiagnostics(
  program: DunMaProgram,
  selectedBattleName?: string,
): DunMaDiagnostic[] {
  const diagnostics = [...program.diagnostics];
  const units = unitByName(program);
  const battles = battleByName(program);

  if (program.policies.length > 1) {
    for (const policy of program.policies.slice(1)) {
      diagnostics.push(makeDiagnostic("error", "SEM-001", "A program may declare at most one policy block.", policy));
    }
  }

  const seenUnitNames = new Set<string>();
  for (const unit of program.units) {
    if (seenUnitNames.has(unit.name)) {
      diagnostics.push(makeDiagnostic("error", "SEM-002", `Unit “${unit.name}” is declared more than once.`, unit));
    }
    seenUnitNames.add(unit.name);

    const seenStatNames = new Set<string>();
    for (const stat of unit.stats) {
      if (seenStatNames.has(stat.name)) {
        diagnostics.push(makeDiagnostic("error", "SEM-003", `Stat “${stat.name}” is repeated in unit ${unit.name}.`, stat));
      }
      seenStatNames.add(stat.name);
    }
    const seenRuleNames = new Set<string>();
    for (const rule of [...unit.passives, ...unit.abilities]) {
      if (seenRuleNames.has(rule.name)) {
        diagnostics.push(makeDiagnostic("error", "SEM-004", `Rule “${rule.name}” is repeated in unit ${unit.name}.`, rule));
      }
      seenRuleNames.add(rule.name);
    }
    for (const passive of unit.passives) {
      if (passive.limit !== undefined && passive.limit <= 0) {
        diagnostics.push(makeDiagnostic("error", "SEM-005", `Limit for ${unit.name}.${passive.name} must be greater than zero.`, passive));
      }
    }
  }

  const seenBattleNames = new Set<string>();
  for (const battle of program.battles) {
    if (seenBattleNames.has(battle.name)) {
      diagnostics.push(makeDiagnostic("error", "SEM-006", `Battle “${battle.name}” is declared more than once.`, battle));
    }
    seenBattleNames.add(battle.name);
    if (battle.teams[0].name === battle.teams[1].name) {
      diagnostics.push(makeDiagnostic("error", "SEM-007", "A battle must use two different team names.", battle.teams[1]));
    }
    for (const team of battle.teams) {
      for (const name of team.units) {
        const unit = units.get(name);
        if (!unit) {
          diagnostics.push(makeDiagnostic("error", "SEM-008", `Unit “${name}” has not been declared.${suggestion(name, units.keys())}`, team));
        } else if (!before(unit, battle)) {
          diagnostics.push(makeDiagnostic("error", "SEM-009", `Unit “${name}” must be declared before battle “${battle.name}”.`, battle));
        }
      }
    }
  }

  for (const query of program.queries) {
    const battle = battles.get(query.battleName);
    if (!battle) {
      diagnostics.push(makeDiagnostic("error", "SEM-010", `Battle “${query.battleName}” has not been declared.${suggestion(query.battleName, battles.keys())}`, query));
    } else if (!before(battle, query)) {
      diagnostics.push(makeDiagnostic("error", "SEM-011", `Battle “${query.battleName}” must be declared before it is used.`, query));
    }
  }

  const relevantBattles = selectedBattleName
    ? program.battles.filter((battle) => battle.name === selectedBattleName)
    : program.battles;
  if (selectedBattleName && !battles.has(selectedBattleName)) {
    diagnostics.push(makeDiagnostic(
      "error",
      "SEM-012",
      `Battle “${selectedBattleName}” is not declared in this source.`,
      { line: 1, column: 1 },
    ));
  }

  const usedUnits = new Set(relevantBattles.flatMap((battle) => battle.teams.flatMap((team) => team.units)));
  const roles = program.engine;

  if (relevantBattles.length && !roles?.vital) {
    diagnostics.push(makeDiagnostic(
      "error",
      "SEM-013",
      "Declare engine { vital: <stat>; } before simulating or analyzing a battle.",
      relevantBattles[0]!,
    ));
  }

  for (const battle of relevantBattles) {
    for (const role of ["vital", "initiative", "attack"] as const) {
      const statName = roles?.[role];
      if (!statName) continue;
      for (const team of battle.teams) {
        for (const name of team.units) {
          const unit = units.get(name);
          if (unit && !unit.stats.some((stat) => stat.name === statName)) {
            diagnostics.push(makeDiagnostic(
              "error",
              "SEM-014",
              `Engine role “${role}” uses stat “${statName}”, which ${name} does not declare.${suggestion(statName, unit.stats.map((stat) => stat.name))}`,
              unit,
            ));
          }
        }
      }
    }
  }

  const possibleBattleUnits = relevantBattles.flatMap((battle) =>
    battle.teams.flatMap((team) => team.units.map((name) => units.get(name)).filter((unit): unit is UnitDecl => Boolean(unit))),
  );
  const candidateUnits = possibleBattleUnits.length ? possibleBattleUnits : program.units;

  const checkReference = (
    who: Who,
    statName: string,
    location: SourceLocation,
    owner: UnitDecl,
    ruleKind: "passive" | "ability",
    ruleName: string,
  ) => {
    if (who === "source" && ruleKind === "ability") {
      diagnostics.push(makeDiagnostic(
        "error",
        "SEM-015",
        `“source” is only available inside passives; ${owner.name}.${ruleName} is an ability.`,
        location,
      ));
      return;
    }
    if (who === "self") {
      if (!owner.stats.some((stat) => stat.name === statName)) {
        diagnostics.push(makeDiagnostic(
          "error",
          "SEM-016",
          `${owner.name}.${ruleName} refers to undeclared stat self.${statName}.${suggestion(statName, owner.stats.map((stat) => stat.name))}`,
          location,
        ));
      }
      return;
    }
    const missing = [...new Set(candidateUnits.map((unit) => unit.name))]
      .filter((name) => !units.get(name)?.stats.some((stat) => stat.name === statName));
    if (missing.length) {
      diagnostics.push(makeDiagnostic(
        "error",
        "SEM-017",
        `${owner.name}.${ruleName} refers to ${who}.${statName}, but ${missing.join(", ")} do not declare that stat.${suggestion(statName, [...new Set(candidateUnits.flatMap((unit) => unit.stats.map((stat) => stat.name)))])}`,
        location,
      ));
    }
  };

  for (const unit of program.units) {
    const visitRule = (
      rule: PassiveDecl | AbilityDecl,
      kind: "passive" | "ability",
      condition?: Condition,
    ) => {
      if (condition) {
        visitCondition(condition, (expr) => {
          collectExprReferences(expr, (who, stat, loc) => checkReference(who, stat, loc, unit, kind, rule.name));
          checkExpressionRules(expr, diagnostics, `${unit.name}.${rule.name}`);
        });
      }
      for (const effect of rule.effects) {
        if (effect.kind === "modify") {
          const recipients = effect.who === "self" ? [unit] : candidateUnits;
          const missing = [...new Set(recipients.map((item) => item.name))]
            .filter((name) => !units.get(name)?.stats.some((stat) => stat.name === effect.stat));
          if (missing.length) {
            diagnostics.push(makeDiagnostic(
              "error",
              "SEM-018",
              `${unit.name}.${rule.name} modifies stat “${effect.stat}”, which ${missing.join(", ")} do not declare.${suggestion(effect.stat, [...new Set(recipients.flatMap((item) => units.get(item.name)?.stats.map((stat) => stat.name) ?? []))])}`,
              effect,
            ));
          }
          if ((effect.who === "source" || (typeof effect.who !== "string" && effect.who.members.includes("source"))) && kind === "ability") {
            diagnostics.push(makeDiagnostic(
              "error",
              "SEM-019",
              `“source” is not available as an ability recipient in ${unit.name}.${rule.name}.`,
              effect,
            ));
          }
        } else {
          collectExprReferences(effect.amount, (who, stat, loc) => checkReference(who, stat, loc, unit, kind, rule.name));
          checkExpressionRules(effect.amount, diagnostics, `${unit.name}.${rule.name}`);
          if ((effect.who === "source" || (typeof effect.who !== "string" && effect.who.members.includes("source"))) && kind === "ability") {
            diagnostics.push(makeDiagnostic(
              "error",
              "SEM-019",
              `“source” is not available as an ability recipient in ${unit.name}.${rule.name}.`,
              effect,
            ));
          }
        }
      }
    };
    for (const passive of unit.passives) visitRule(passive, "passive", passive.when);
    for (const ability of unit.abilities) visitRule(ability, "ability", ability.unlock);
  }

  const needsVital = program.units.some((unit) =>
    [...unit.passives, ...unit.abilities].some((rule) =>
      rule.effects.some((effect) => effect.kind === "deal" || effect.kind === "heal"),
    ),
  );
  if (needsVital && !roles?.vital && !relevantBattles.length) {
    const firstRule = program.units.find((unit) =>
      [...unit.passives, ...unit.abilities].some((rule) =>
        rule.effects.some((effect) => effect.kind === "deal" || effect.kind === "heal"),
      ),
    );
    if (firstRule) {
      diagnostics.push(makeDiagnostic("error", "SEM-013", "Deal and heal effects require an engine vital stat.", firstRule));
    }
  }

  // Detailed rule / stat checks: empty rules, unused stats and units that start defeated.
  const referencedStats = new Set<string>();
  if (roles) {
    for (const role of ["vital", "initiative", "attack"] as const) {
      const stat = roles[role];
      if (stat) referencedStats.add(stat);
    }
  }
  for (const unit of program.units) {
    const inspectRule = (rule: PassiveDecl | AbilityDecl, condition?: Condition) => {
      if (!rule.effects.length) {
        diagnostics.push(makeDiagnostic("warning", "SEM-027", `${unit.name}.${rule.name} has no effects and cannot change the battle.`, rule));
      }
      for (const effect of rule.effects) {
        if (effect.kind === "modify") referencedStats.add(effect.stat);
        else collectExprReferences(effect.amount, (_who, stat) => referencedStats.add(stat));
      }
      if (condition) visitCondition(condition, (expr) => collectExprReferences(expr, (_who, stat) => referencedStats.add(stat)));
    };
    for (const passive of unit.passives) inspectRule(passive, passive.when);
    for (const ability of unit.abilities) inspectRule(ability, ability.unlock);
  }
  for (const unit of program.units) {
    for (const stat of unit.stats) {
      if (!referencedStats.has(stat.name)) {
        diagnostics.push(makeDiagnostic("warning", "SEM-028", `Stat “${stat.name}” in ${unit.name} is never used by a rule or engine role.`, stat));
      }
    }
  }
  if (roles?.vital) {
    const vital = roles.vital;
    for (const battle of relevantBattles) {
      for (const team of battle.teams) {
        for (const name of team.units) {
          const unit = units.get(name);
          const value = unit?.stats.find((stat) => stat.name === vital)?.value;
          if (unit && value !== undefined && value <= 0) {
            diagnostics.push(makeDiagnostic("warning", "SEM-029", `${name} starts battle “${battle.name}” with ${vital} ${value} and is immediately defeated.`, unit));
          }
        }
      }
    }
  }

  if (!selectedBattleName) {
    for (const unit of program.units) {
      if (program.battles.length && !program.battles.some((battle) =>
        battle.teams.some((team) => team.units.includes(unit.name)),
      )) {
        diagnostics.push(makeDiagnostic("warning", "SEM-020", `Unit “${unit.name}” is not used by any battle.`, unit));
      }
    }
  }
  return diagnostics;
}

export function validateProgram(source: string): ValidationResult {
  const program = parseDunMa(source);
  const diagnostics = semanticDiagnostics(program);
  const tokens = program.tokens
    .filter((token) => token.kind !== "eof")
    .map((token) => ({
      lexeme: token.value,
      category: categoryForToken(token),
      line: token.line,
      column: token.column,
    }));
  return { ok: !hasErrors(diagnostics), diagnostics, summary: summarize(program), tokens };
}

function resolveBattle(
  program: DunMaProgram,
  battleName?: string,
): BattleDecl | undefined {
  if (battleName) return program.battles.find((battle) => battle.name === battleName);
  const runQuery = program.queries.find((query) => query.kind === "run");
  return program.battles.find((battle) => battle.name === runQuery?.battleName) ?? program.battles[0];
}

function eventTypes(effect: Effect): Array<"damaged" | "healed" | "defeated"> {
  if (effect.kind === "heal") return ["healed"];
  if (effect.kind === "deal") return ["damaged", "defeated"];
  return [];
}

function analyzeCycles(
  program: DunMaProgram,
  battle: BattleDecl,
): RuleFinding[] {
  const units = unitByName(program);
  const battleUnitNames = new Set(battle.teams.flatMap((team) => team.units));
  const definitions = [...battleUnitNames].map((name) => units.get(name)).filter((unit): unit is UnitDecl => Boolean(unit));
  const rules = definitions.flatMap((unit) => unit.passives.map((passive) => ({
    id: `${unit.name}.${passive.name}`,
    unit,
    passive,
  })));
  const edges = new Map<string, Set<string>>();

  for (const node of rules) {
    const destinations = new Set<string>();
    for (const effect of node.passive.effects) {
      const emitted = eventTypes(effect);
      if (!emitted.length) continue;
      const recipientUnits = effect.who === "self" ? [node.unit] : definitions;
      for (const recipient of recipientUnits) {
        for (const passive of recipient.passives) {
          if (emitted.includes(passive.event)) destinations.add(`${recipient.name}.${passive.name}`);
        }
      }
    }
    edges.set(node.id, destinations);
  }

  const ruleById = new Map(rules.map((rule) => [rule.id, rule.passive]));
  const seenCycles = new Set<string>();
  const unboundedCycles: string[][] = [];
  let boundedCycleCount = 0;
  for (const node of rules) {
    const path: string[] = [];
    const active = new Map<string, number>();
    const walk = (id: string) => {
      if (unboundedCycles.length >= 20 && boundedCycleCount >= 20) return;
      active.set(id, path.length);
      path.push(id);
      for (const next of edges.get(id) ?? []) {
        if (active.has(next)) {
          const cycle = path.slice(active.get(next)!);
          const canonical = [...cycle].sort().join("|");
          if (!seenCycles.has(canonical)) {
            seenCycles.add(canonical);
            if (cycle.some((member) => (ruleById.get(member)?.limit ?? 0) > 0)) {
              boundedCycleCount += 1;
            } else {
              unboundedCycles.push([...cycle, cycle[0]!]);
            }
          }
        } else if (path.length < rules.length) {
          walk(next);
        }
      }
      path.pop();
      active.delete(id);
    };
    walk(node.id);
  }
  if (!unboundedCycles.length) {
    return [{
      title: "No unbounded trigger cycle found",
      detail: boundedCycleCount
        ? "Trigger cycles were detected, and each contains a per-turn limit."
        : "No passive effects can re-trigger a passive in this battle.",
      severity: "info",
    }];
  }
  return unboundedCycles.map((path) => ({
    title: "Possible unbounded cycle",
    detail: "This trigger path can repeat. The conservative check ignores conditions and numeric values; add a limit N per turn or change an emitted effect.",
    path,
    severity: "warning",
  }));
}

function compareRules(
  left: PassiveDecl,
  right: PassiveDecl,
  policy: PolicyStrategy[],
): number {
  for (const strategy of policy) {
    if (strategy === "priority" && left.priority !== right.priority) {
      return right.priority - left.priority;
    }
    if (strategy === "specific") {
      const difference = comparisonCount(right.when) - comparisonCount(left.when);
      if (difference) return difference;
    }
    if (strategy === "declared" && left.declarationOrder !== right.declarationOrder) {
      return left.declarationOrder - right.declarationOrder;
    }
    // Two rules awakened by the same event can be equally recent.
  }
  return 0;
}

function analyzeConflicts(
  program: DunMaProgram,
  battle: BattleDecl,
): RuleFinding[] {
  const units = unitByName(program);
  const policy = program.policies[0]?.order ?? ["declared"];
  const usedNames = new Set(battle.teams.flatMap((team) => team.units));
  const findings: RuleFinding[] = [];
  for (const name of usedNames) {
    const unit = units.get(name);
    if (!unit) continue;
    for (let i = 0; i < unit.passives.length; i += 1) {
      for (let j = i + 1; j < unit.passives.length; j += 1) {
        const left = unit.passives[i]!;
        const right = unit.passives[j]!;
        if (left.event !== right.event || compareRules(left, right, policy) !== 0) continue;
        findings.push({
          title: "Unranked passive pair",
          detail: `${name}.${left.name} and ${name}.${right.name} both listen for ${left.event} and remain tied after policy order (${policy.join(", ")}). Conditions are treated as possibly true.`,
          path: [`${name}.${left.name}`, `${name}.${right.name}`],
          severity: "warning",
        });
      }
    }
  }
  if (!findings.length) {
    return [{
      title: "No unranked passive conflicts",
      detail: policy.includes("declared")
        ? `The ${policy.join(" → ")} policy gives each same-event passive pair a deterministic order.`
        : `No same-event passive pair remains tied under ${policy.join(" → ")}.`,
      severity: "info",
    }];
  }
  return findings;
}

export function checkProgram(
  source: string,
  kind: "cycles" | "conflicts",
  battleName?: string,
): ProgramCheck {
  const program = parseDunMa(source);
  const battle = resolveBattle(program, battleName);
  const diagnostics = semanticDiagnostics(program, battle?.name ?? battleName);
  if (!battle && !hasErrors(diagnostics)) {
    diagnostics.push(makeDiagnostic(
      "error",
      "SEM-025",
      "Declare a battle before running static analysis.",
      { line: 1, column: 1 },
    ));
  }
  const findings = battle && !hasErrors(diagnostics)
    ? kind === "cycles" ? analyzeCycles(program, battle) : analyzeConflicts(program, battle)
    : [];
  return { ok: !hasErrors(diagnostics), kind, diagnostics, findings, summary: summarize(program) };
}

function integerPart(value: NumericValue): bigint {
  return value.units / SCALE;
}

function checkedInt64(value: bigint): void {
  if (value < MIN_INT64 || value > MAX_INT64) {
    throw new Error("Integer result exceeds the signed 64-bit range.");
  }
}

function fixed(raw: string, decimal: boolean): NumericValue {
  if (!decimal) return { units: BigInt(raw) * SCALE, decimal: false };
  const [whole, fraction = ""] = raw.split(".");
  const fractionUnits = BigInt(fraction.padEnd(6, "0"));
  return { units: BigInt(whole) * SCALE + fractionUnits, decimal: true };
}

function evaluateExpr(expr: Expr, context: EvalContext): NumericValue {
  if (expr.type === "number") return fixed(expr.raw, expr.decimal);
  if (expr.type === "reference") {
    const unit = expr.who === "self" ? context.self : expr.who === "target" ? context.target : context.source;
    if (!unit) throw new Error(`No ${expr.who} unit is available while evaluating ${expr.who}.${expr.stat}.`);
    const value = unit.stats[expr.stat];
    if (value === undefined) throw new Error(`${unit.label} does not declare stat “${expr.stat}”.`);
    return { units: BigInt(Math.trunc(value)) * SCALE, decimal: false };
  }
  if (expr.type === "unary") {
    const value = evaluateExpr(expr.value, context);
    const result = { units: -value.units, decimal: value.decimal };
    if (!result.decimal) checkedInt64(integerPart(result));
    return result;
  }

  const left = evaluateExpr(expr.left, context);
  const right = evaluateExpr(expr.right, context);
  const decimal = left.decimal || right.decimal;
  let result: NumericValue;
  switch (expr.operator) {
    case "+":
      result = { units: left.units + right.units, decimal };
      break;
    case "-":
      result = { units: left.units - right.units, decimal };
      break;
    case "*":
      result = { units: (left.units * right.units) / SCALE, decimal };
      break;
    case "/":
      if (right.units === 0n) throw new Error("Division by zero.");
      result = decimal
        ? { units: (left.units * SCALE) / right.units, decimal: true }
        : { units: (integerPart(left) / integerPart(right)) * SCALE, decimal: false };
      break;
    case "%":
      if (decimal) throw new Error("The remainder operator accepts integers only.");
      if (right.units === 0n) throw new Error("Remainder by zero.");
      result = { units: (integerPart(left) % integerPart(right)) * SCALE, decimal: false };
      break;
    case "^": {
      if (right.decimal) throw new Error("The exponent must be an integer.");
      const exponent = integerPart(right);
      if (exponent < 0n || exponent > 16n) throw new Error("The exponent must be an integer from 0 to 16.");
      let powered = { units: SCALE, decimal: false };
      for (let i = 0n; i < exponent; i += 1n) {
        powered = { units: (powered.units * left.units) / SCALE, decimal: left.decimal };
      }
      result = powered;
      break;
    }
  }
  if (!result.decimal) checkedInt64(integerPart(result));
  return result;
}

function evaluateCondition(condition: Condition, context: EvalContext): boolean {
  switch (condition.type) {
    case "not":
      return !evaluateCondition(condition.value, context);
    case "logic":
      return condition.operator === "and"
        ? evaluateCondition(condition.left, context) && evaluateCondition(condition.right, context)
        : evaluateCondition(condition.left, context) || evaluateCondition(condition.right, context);
    case "compare": {
      const left = evaluateExpr(condition.left, context).units;
      const right = evaluateExpr(condition.right, context).units;
      switch (condition.operator) {
        case "<": return left < right;
        case "<=": return left <= right;
        case ">": return left > right;
        case ">=": return left >= right;
        case "==": return left === right;
        case "!=": return left !== right;
      }
    }
  }
}

function seededRandom(seed: number): () => number {
  let state = (seed >>> 0) || 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

function getStat(unit: RuntimeUnit, statName?: string): number | undefined {
  return statName ? unit.stats[statName] : undefined;
}

function createCombatants(program: DunMaProgram, battle: BattleDecl): RuntimeUnit[] {
  const definitions = unitByName(program);
  const result: RuntimeUnit[] = [];
  battle.teams.forEach((team, teamIndex) => {
    const occurrences = new Map<string, number>();
    for (const name of team.units) {
      const definition = definitions.get(name);
      if (!definition) continue;
      const occurrence = (occurrences.get(name) ?? 0) + 1;
      occurrences.set(name, occurrence);
      const label = `${team.name}.${name}${occurrence > 1 ? ` #${occurrence}` : ""}`;
      const stats = Object.fromEntries(definition.stats.map((stat) => [stat.name, stat.value]));
      result.push({
        id: `${teamIndex}-${result.length}`,
        name,
        team: team.name,
        teamIndex: teamIndex as 0 | 1,
        label,
        definition,
        stats,
        alive: stats[program.engine?.vital ?? "hp"] !== undefined
          ? (stats[program.engine?.vital ?? "hp"] ?? 0) > 0
          : true,
      });
    }
  });
  return result;
}

function orderPassives(
  passives: PassiveDecl[],
  policy: PolicyStrategy[],
  lastFired: Map<string, number>,
  ownerName: string,
): PassiveDecl[] {
  return [...passives].sort((left, right) => {
    for (const strategy of policy) {
      if (strategy === "priority" && left.priority !== right.priority) {
        return right.priority - left.priority;
      }
      if (strategy === "specific") {
        const difference = comparisonCount(right.when) - comparisonCount(left.when);
        if (difference) return difference;
      }
      if (strategy === "declared" && left.declarationOrder !== right.declarationOrder) {
        return left.declarationOrder - right.declarationOrder;
      }
      if (strategy === "recent") {
        const leftTime = lastFired.get(`${ownerName}.${left.name}`) ?? -1;
        const rightTime = lastFired.get(`${ownerName}.${right.name}`) ?? -1;
        if (leftTime !== rightTime) return rightTime - leftTime;
      }
    }
    return left.declarationOrder - right.declarationOrder;
  });
}

function makeBattleEvent(
  event: Omit<BattleEvent, "id">,
  events: BattleEvent[],
): void {
  events.push({ ...event, id: events.length + 1 });
}

function runBattle(program: DunMaProgram, battle: BattleDecl): BattleResult {
  const vital = program.engine?.vital;
  if (!vital) throw new Error("Declare an engine vital stat before running a battle.");
  const initiative = program.engine?.initiative;
  const attack = program.engine?.attack;
  const units = createCombatants(program, battle);
  const events: BattleEvent[] = [];
  const random = seededRandom(battle.seed);
  const policy = program.policies[0]?.order ?? ["declared"];
  const limitCounts = new Map<string, number>();
  const lastFired = new Map<string, number>();
  let activationClock = 0;
  let rounds = 0;
  let turnCount = 0;
  let chainLimitReached = false;
  let runtimeError: string | undefined;
  let outcome: BattleResult["outcome"] = "stalemate";
  let winner = "Stalemate";
  const queue: QueuedEvent[] = [];

  const aliveByTeam = (teamIndex: 0 | 1) => units.filter((unit) => unit.teamIndex === teamIndex && unit.alive);
  const chooseTarget = (actor: RuntimeUnit): RuntimeUnit | undefined => {
    const enemies = aliveByTeam(actor.teamIndex === 0 ? 1 : 0);
    return enemies.length ? enemies[Math.floor(random() * enemies.length)] : undefined;
  };
  const getOutcome = (): BattleResult["outcome"] | null => {
    const aAlive = aliveByTeam(0).length > 0;
    const bAlive = aliveByTeam(1).length > 0;
    if (aAlive && bAlive) return null;
    if (!aAlive && !bAlive) return "draw";
    return aAlive ? "team-a" : "team-b";
  };
  const setOutcome = (value: BattleResult["outcome"]) => {
    outcome = value;
    winner = value === "team-a"
      ? `${battle.teams[0].name} wins`
      : value === "team-b"
        ? `${battle.teams[1].name} wins`
        : value === "draw"
          ? "Draw"
          : value === "runtime-error"
            ? "Runtime error"
            : "Stalemate";
  };

  const applyEffects = (
    owner: RuntimeUnit,
    ruleName: string,
    ruleKind: "action" | "passive",
    effects: Effect[],
    target: RuntimeUnit | undefined,
    source: RuntimeUnit | undefined,
    round: number,
    turn: number,
    chainIndex?: number,
  ) => {
    const membersOf = (who: Recipient): RuntimeUnit[] => {
      if (who === "self") return [owner];
      if (who === "target") return target ? [target] : [];
      if (who === "source") return source ? [source] : [];
      if (who === "enemies") return units.filter((unit) => unit.alive && unit.teamIndex !== owner.teamIndex);
      return units.filter((unit) => unit.alive && unit.teamIndex === owner.teamIndex);
    };
    const recipientsOf = (who: EffectRecipient): RuntimeUnit[] => {
      const list = typeof who === "string" ? membersOf(who) : who.members.flatMap(membersOf);
      return [...new Map(list.map((unit) => [unit.id, unit])).values()];
    };
    for (const effect of effects) {
      const recipients = recipientsOf(effect.who);
      if (!recipients.length) throw new Error(`No ${recipientText(effect.who)} unit is available for ${owner.label}.${ruleName}.`);
      const spreads = typeof effect.who !== "string" || effect.who === "enemies" || effect.who === "allies";
      const effectLabel = effect.kind === "modify"
        ? `modify ${effect.stat} ${effect.amount} to ${recipientText(effect.who)}`
        : `${effect.kind} ${recipientText(effect.who)}`;
      for (const recipient of recipients) {
        const context: EvalContext = { self: owner, target: spreads ? recipient : target, source };
        let stat: string | undefined;
        let beforeValue: number | undefined;
        let afterValue: number | undefined;

        if (effect.kind === "modify") {
          const beforeStat = recipient.stats[effect.stat];
          if (beforeStat === undefined) throw new Error(`${recipient.label} does not declare stat “${effect.stat}”.`);
          beforeValue = beforeStat;
          afterValue = Math.max(0, beforeStat + effect.amount);
          if (!Number.isSafeInteger(afterValue)) throw new Error("Stat result exceeds the safe integer range.");
          recipient.stats[effect.stat] = afterValue;
          if (effect.stat === vital && afterValue <= 0) recipient.alive = false;
          stat = effect.stat;
        } else {
          const amountValue = evaluateExpr(effect.amount, context);
          const amount = Number(integerPart(amountValue));
          if (!Number.isSafeInteger(amount)) throw new Error("Effect amount exceeds the safe integer range.");
          if (amount <= 0 || !recipient.alive) continue;
          const beforeVital = recipient.stats[vital];
          if (beforeVital === undefined) throw new Error(`${recipient.label} does not declare the vital stat “${vital}”.`);
          beforeValue = beforeVital;
          if (effect.kind === "deal") {
            afterValue = Math.max(0, beforeVital - amount);
            recipient.stats[vital] = afterValue;
            if (afterValue < beforeVital) {
              queue.push({ kind: "damaged", target: recipient, source: owner });
              if (beforeVital > 0 && afterValue === 0) {
                recipient.alive = false;
                queue.push({ kind: "defeated", target: recipient, source: owner });
              }
            }
          } else {
            afterValue = beforeVital + amount;
            if (!Number.isSafeInteger(afterValue)) throw new Error("Vital stat exceeds the safe integer range.");
            recipient.stats[vital] = afterValue;
            if (afterValue > beforeVital) queue.push({ kind: "healed", target: recipient, source: owner });
          }
          stat = vital;
        }

        makeBattleEvent({
          round,
          turn,
          kind: ruleKind,
          label: ruleKind === "passive" ? `${owner.label}.${ruleName} fires` : `${owner.label} · ${ruleName}`,
          description: `${effectLabel}${stat && beforeValue !== undefined && afterValue !== undefined ? ` · ${recipient.label} ${stat} ${beforeValue} → ${afterValue}` : ""}`,
          source: owner.label,
          target: recipient.label,
          stat,
          before: beforeValue,
          after: afterValue,
          chainIndex,
        }, events);
      }
    }
  };

  const actionOrder = (living: RuntimeUnit[]): RuntimeUnit[] => {
    const groups = new Map<number, RuntimeUnit[]>();
    for (const unit of living) {
      const score = initiative ? (getStat(unit, initiative) ?? 0) : 0;
      (groups.get(score) ?? (groups.set(score, []), groups.get(score)!)).push(unit);
    }
    return [...groups.entries()]
      .sort(([left], [right]) => right - left)
      .flatMap(([, group]) => shuffle(group, random));
  };

  const resolveQueue = (round: number, turn: number) => {
    let processed = 0;
    while (queue.length && processed < CHAIN_LIMIT) {
      const queued = queue.shift()!;
      processed += 1;
      const candidates = queued.target.definition.passives.filter((passive) => {
        if (passive.event !== queued.kind) return false;
        const key = `${queued.target.id}:${passive.name}`;
        if (passive.limit !== undefined && (limitCounts.get(key) ?? 0) >= passive.limit) return false;
        return !passive.when || evaluateCondition(passive.when, {
          self: queued.target,
          target: queued.target,
          source: queued.source,
        });
      });
      const ordered = orderPassives(candidates, policy, lastFired, queued.target.id);
      for (const passive of ordered) {
        const key = `${queued.target.id}:${passive.name}`;
        if (passive.limit !== undefined && (limitCounts.get(key) ?? 0) >= passive.limit) continue;
        if (passive.when && !evaluateCondition(passive.when, {
          self: queued.target,
          target: queued.target,
          source: queued.source,
        })) continue;
        if (passive.limit !== undefined) limitCounts.set(key, (limitCounts.get(key) ?? 0) + 1);
        lastFired.set(`${queued.target.id}.${passive.name}`, activationClock++);
        makeBattleEvent({
          round,
          turn,
          kind: "passive",
          label: `${queued.kind}(${queued.target.label}) → ${passive.name}`,
          description: `Triggered by ${queued.source.label}${passive.when ? " · condition matched" : ""}${passive.limit !== undefined ? ` · limit ${limitCounts.get(key)}/${passive.limit}` : ""}`,
          source: queued.source.label,
          target: queued.target.label,
          chainIndex: processed,
        }, events);
        applyEffects(
          queued.target,
          passive.name,
          "passive",
          passive.effects,
          queued.target,
          queued.source,
          round,
          turn,
          processed,
        );
      }
    }
    if (queue.length) {
      chainLimitReached = true;
      queue.length = 0;
      makeBattleEvent({
        round,
        turn,
        kind: "system",
        label: `Chain limit reached (${CHAIN_LIMIT} events)`,
        description: "Remaining queued events were discarded; the battle continues.",
        chainIndex: CHAIN_LIMIT,
      }, events);
    }
  };

  try {
    if (!units.length) throw new Error("The selected battle has no declared combatants.");
    if (!units.some((unit) => unit.teamIndex === 0) || !units.some((unit) => unit.teamIndex === 1)) {
      throw new Error("Both teams need at least one declared combatant.");
    }

    const initialOutcome = getOutcome();
    if (initialOutcome) setOutcome(initialOutcome);
    while (!initialOutcome && !getOutcome() && rounds < ROUND_LIMIT) {
      rounds += 1;
      const order = actionOrder(units.filter((unit) => unit.alive));
      for (const actor of order) {
        if (!actor.alive || getOutcome()) continue;
        turnCount += 1;
        limitCounts.clear();
        const target = chooseTarget(actor);
        if (!target) break;
        const context: EvalContext = { self: actor, target };
        const ability = [...actor.definition.abilities]
          .sort((left, right) => right.priority - left.priority || left.declarationOrder - right.declarationOrder)
          .find((candidate) => !candidate.unlock || evaluateCondition(candidate.unlock, context));

        if (ability) {
          makeBattleEvent({
            round: rounds,
            turn: turnCount,
            kind: "action",
            label: `${actor.label} uses ${ability.name}`,
            description: `Ability · priority ${ability.priority}`,
            source: actor.label,
            target: target.label,
          }, events);
          applyEffects(actor, ability.name, "action", ability.effects, target, undefined, rounds, turnCount);
        } else if (attack) {
          const damage = actor.stats[attack];
          if (damage === undefined) throw new Error(`${actor.label} does not declare attack stat “${attack}”.`);
          makeBattleEvent({
            round: rounds,
            turn: turnCount,
            kind: "action",
            label: `${actor.label} attacks ${target.label}`,
            description: `Basic attack · ${damage} ${vital} damage`,
            source: actor.label,
            target: target.label,
          }, events);
          applyEffects(
            actor,
            "basic attack",
            "action",
            [{ kind: "deal", amount: { type: "number", raw: String(Math.max(0, damage)), decimal: false, line: 1, column: 1 }, who: "target", line: 1, column: 1 }],
            target,
            undefined,
            rounds,
            turnCount,
          );
        } else {
          makeBattleEvent({
            round: rounds,
            turn: turnCount,
            kind: "action",
            label: `${actor.label} passes`,
            description: "No unlocked ability or engine attack role is available.",
            source: actor.label,
          }, events);
        }
        resolveQueue(rounds, turnCount);
        const outcomeAfterTurn = getOutcome();
        if (outcomeAfterTurn) {
          setOutcome(outcomeAfterTurn);
          break;
        }
      }
      const endOfRound = getOutcome();
      if (endOfRound) setOutcome(endOfRound);
    }
    if (!getOutcome() && rounds >= ROUND_LIMIT) setOutcome("stalemate");
  } catch (error) {
    runtimeError = error instanceof Error ? error.message : "Unknown runtime error.";
    setOutcome("runtime-error");
    makeBattleEvent({
      round: Math.max(1, rounds),
      turn: turnCount,
      kind: "system",
      label: "Runtime error",
      description: runtimeError,
    }, events);
  }

  return {
    battleName: battle.name,
    seed: battle.seed,
    outcome,
    winner,
    rounds,
    events,
    units: units.map(({ definition: _definition, teamIndex: _team, label: _label, ...unit }) => unit),
    chainLimitReached,
    runtimeError,
  };
}

export function simulateBattle(source: string, battleName?: string): SimulationResult {
  const program = parseDunMa(source);
  const battle = resolveBattle(program, battleName);
  const diagnostics = semanticDiagnostics(program, battle?.name ?? battleName);
  if (!battle && !hasErrors(diagnostics)) {
    diagnostics.push(makeDiagnostic(
      "error",
      "SEM-025",
      "Declare a battle before running a simulation.",
      { line: 1, column: 1 },
    ));
  }
  if (!battle || hasErrors(diagnostics)) return { ok: false, diagnostics, battle: null };
  try {
    const result = runBattle(program, battle);
    return { ok: result.outcome !== "runtime-error", diagnostics, battle: result };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown runtime error.";
    return {
      ok: false,
      diagnostics: [...diagnostics, makeDiagnostic("error", "RUN-001", message, battle)],
      battle: null,
    };
  }
}
