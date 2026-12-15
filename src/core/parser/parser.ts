import type { DunMaDiagnostic } from "../types";
import { scanDunMa, diagnostic, KEYWORDS, RESERVED_WORDS, PROTOTYPE_WORDS, TOP_LEVEL_WORDS, SPECIAL_WORDS, LOGICAL_WORDS, type Token } from "../lexer";
import type * as AST from "./ast";
import type { AbilityDecl, BattleDecl, BinaryExpr, CompareCondition, Condition, DealEffect, DunMaProgram, Effect, EffectRecipient, EngineDecl, Expr, LogicCondition, ModifyEffect, NotCondition, NumberExpr, PassiveDecl, PolicyDecl, PolicyStrategy, QueryDecl, Recipient, ReferenceExpr, StatDecl, TeamDecl, UnaryExpr, UnitDecl, Who, DunMaEventName } from "./ast";

class ParseFault extends Error {
  constructor(
    message: string,
    readonly token: Token,
  ) {
    super(message);
  }
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let row = 1; row <= a.length; row += 1) {
    const current = [row];
    for (let col = 1; col <= b.length; col += 1) {
      current[col] = Math.min(
        previous[col] + 1,
        current[col - 1] + 1,
        previous[col - 1] + (a[row - 1] === b[col - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length];
}

function closestHint(value: string, candidates: Iterable<string>): string {
  if (!value) return "";
  let best = "";
  let bestScore = Number.POSITIVE_INFINITY;
  for (const candidate of candidates) {
    if (candidate === value) continue;
    const score = editDistance(value.toLowerCase(), candidate.toLowerCase());
    if (score < bestScore) { best = candidate; bestScore = score; }
  }
  const threshold = Math.max(2, Math.floor(value.length / 3));
  return best && bestScore <= threshold ? ` Did you mean “${best}”?` : "";
}

class Parser {
  private index = 0;
  private diagnostics: DunMaDiagnostic[] = [];
  private policies: PolicyDecl[] = [];
  private units: UnitDecl[] = [];
  private battles: BattleDecl[] = [];
  private queries: QueryDecl[] = [];
  private engine?: EngineDecl;
  private declarationOrder = 0;

  constructor(private readonly tokens: Token[], lexicalDiagnostics: DunMaDiagnostic[]) {
    this.diagnostics = [...lexicalDiagnostics];
  }

  parse(): DunMaProgram {
    if (this.diagnostics.some((item) => item.severity === "error")) {
      return this.result();
    }

    try {
      while (!this.atEnd()) {
        const start = this.index;
        const token = this.current();
        if (token.kind !== "word" || !TOP_LEVEL_WORDS.has(token.value)) {
          const unsupported = RESERVED_WORDS.has(token.value) || (KEYWORDS.has(token.value) && !PROTOTYPE_WORDS.has(token.value));
          throw new ParseFault(
            unsupported
              ? `“${token.value}” is reserved for the full language and is not available in this prototype.`
              : `Expected a top-level declaration, check, or run statement; found “${token.value}”.${closestHint(token.value, TOP_LEVEL_WORDS)}`,
            token,
          );
        }

        switch (token.value) {
          case "engine":
            if (this.engine) {
              throw new ParseFault("A program may declare only one engine block.", token);
            }
            this.engine = this.parseEngine();
            break;
          case "policy":
            this.policies.push(this.parsePolicy());
            break;
          case "unit":
            this.units.push(this.parseUnit());
            break;
          case "battle":
            this.battles.push(this.parseBattle());
            break;
          case "check":
            this.queries.push(this.parseCheck());
            break;
          case "run":
            this.queries.push(this.parseRun());
            break;
        }
        if (this.index <= start) throw new Error("Parser did not advance.");
      }
    } catch (error) {
      if (error instanceof ParseFault) {
        this.diagnostics.push(diagnostic("error", "PAR-001", error.message, error.token));
      } else {
        throw error;
      }
    }
    return this.result();
  }

  private result(): DunMaProgram {
    return {
      engine: this.engine,
      policies: this.policies,
      units: this.units,
      battles: this.battles,
      queries: this.queries,
      diagnostics: this.diagnostics,
      tokens: this.tokens,
    };
  }

  private current(): Token {
    return this.tokens[this.index] ?? this.tokens[this.tokens.length - 1]!;
  }

  private previous(): Token {
    return this.tokens[Math.max(0, this.index - 1)]!;
  }

  private atEnd(): boolean {
    return this.current().kind === "eof";
  }

  private match(value: string): boolean {
    if (this.current().value !== value) return false;
    this.index += 1;
    return true;
  }

  private expect(value: string, label = `“${value}”`): Token {
    if (this.current().value !== value) {
      throw new ParseFault(`Expected ${label}; found “${this.current().value}”.`, this.current());
    }
    return this.tokens[this.index++]!;
  }

  private expectInteger(label = "an integer"): Token {
    const token = this.current();
    if (token.kind !== "integer") throw new ParseFault(`Expected ${label}; found “${token.value}”.`, token);
    this.index += 1;
    return token;
  }

  private expectId(label = "an identifier"): Token {
    const token = this.current();
    if (token.kind !== "identifier") {
      throw new ParseFault(`Expected ${label}; found “${token.value}”.`, token);
    }
    this.index += 1;
    return token;
  }

  private expectWord(values: readonly string[], label: string): Token {
    const token = this.current();
    if (token.kind !== "word" || !values.includes(token.value)) {
      throw new ParseFault(`Expected ${label}; found “${token.value}”.${closestHint(token.value, values)}`, token);
    }
    this.index += 1;
    return token;
  }

  private signedInteger(): number {
    const negative = this.match("-");
    const token = this.expectInteger();
    const number = Number(token.value);
    return negative ? -number : number;
  }

  private parseEngine(): EngineDecl {
    const start = this.expect("engine");
    const engine: EngineDecl = { line: start.line, column: start.column };
    const seenRoles = new Set<string>();
    this.expect("{");
    while (!this.match("}")) {
      if (this.atEnd()) throw new ParseFault("Expected “}” to close engine block.", this.current());
      const role = this.expectWord(["vital", "initiative", "attack"], "engine role (vital, initiative, or attack)");
      this.expect(":");
      const stat = this.expectId("a stat name");
      this.expect(";");
      if (seenRoles.has(role.value)) {
        this.diagnostics.push(diagnostic("error", "SEM-026", `Engine role “${role.value}” is declared more than once.`, role));
      }
      seenRoles.add(role.value);
      engine[role.value as "vital" | "initiative" | "attack"] = stat.value;
    }
    return engine;
  }

  private parsePolicy(): PolicyDecl {
    const start = this.expect("policy");
    const order: PolicyStrategy[] = [];
    this.expect("{");
    this.expect("order");
    this.expect(":");
    order.push(this.expectWord(
      ["priority", "specific", "declared", "recent"],
      "a conflict strategy",
    ).value as PolicyStrategy);
    while (this.match(",")) {
      order.push(this.expectWord(
        ["priority", "specific", "declared", "recent"],
        "a conflict strategy",
      ).value as PolicyStrategy);
    }
    this.expect(";");
    this.expect("}");
    return { line: start.line, column: start.column, order };
  }

  private parseUnit(): UnitDecl {
    const start = this.expect("unit");
    const name = this.expectId("a unit name");
    const unit: UnitDecl = {
      line: start.line,
      column: start.column,
      name: name.value,
      stats: [],
      passives: [],
      abilities: [],
    };
    this.expect("{");
    while (!this.match("}")) {
      if (this.atEnd()) throw new ParseFault(`Expected “}” to close unit ${unit.name}.`, this.current());
      switch (this.current().value) {
        case "stat":
          unit.stats.push(this.parseStat());
          break;
        case "passive":
          unit.passives.push(this.parsePassive());
          break;
        case "ability":
          unit.abilities.push(this.parseAbility());
          break;
        default:
          throw new ParseFault("Expected stat, passive, ability, or “}” in unit block.", this.current());
      }
    }
    return unit;
  }

  private parseStat(): StatDecl {
    const start = this.expect("stat");
    const name = this.expectId("a stat name");
    this.expect("=");
    const value = this.signedInteger();
    this.expect(";");
    return { line: start.line, column: start.column, name: name.value, value };
  }

  private parsePassive(): PassiveDecl {
    const start = this.expect("passive");
    const name = this.expectId("a passive name");
    this.expect("on");
    const event = this.expectWord(["damaged", "healed", "defeated"], "event name (damaged, healed, or defeated)");
    const passive: PassiveDecl = {
      line: start.line,
      column: start.column,
      name: name.value,
      event: event.value as DunMaEventName,
      priority: 0,
      effects: [],
      declarationOrder: this.declarationOrder++,
    };
    if (this.match("when")) passive.when = this.condition();
    if (this.match("priority")) passive.priority = Number(this.expectInteger("a priority value").value);
    if (this.match("limit")) {
      passive.limit = Number(this.expectInteger("a positive limit").value);
      this.expect("per");
      this.expect("turn");
    }
    this.expect("{");
    passive.effects = this.effectList();
    this.expect("}");
    return passive;
  }

  private parseAbility(): AbilityDecl {
    const start = this.expect("ability");
    const name = this.expectId("an ability name");
    const ability: AbilityDecl = {
      line: start.line,
      column: start.column,
      name: name.value,
      priority: 0,
      effects: [],
      declarationOrder: this.declarationOrder++,
    };
    if (this.match("unlock")) {
      this.expect("when");
      ability.unlock = this.condition();
    }
    if (this.match("priority")) ability.priority = Number(this.expectInteger("a priority value").value);
    this.expect("{");
    ability.effects = this.effectList();
    this.expect("}");
    return ability;
  }

  private effectList(): Effect[] {
    const effects: Effect[] = [];
    while (["deal", "heal", "modify"].includes(this.current().value)) {
      effects.push(this.effect());
    }
    return effects;
  }

  private effect(): Effect {
    const start = this.current();
    if (this.match("deal") || this.match("heal")) {
      const kind = start.value as "deal" | "heal";
      const amount = this.expression();
      this.expect("to", "“to”");
      const who = this.recipient();
      this.expect(";");
      return { kind, amount, who, line: start.line, column: start.column };
    }
    this.expect("modify");
    const stat = this.expectId("a stat name");
    const amount = this.signedInteger();
    this.expect("to", "“to”");
    const who = this.recipient();
    this.expect(";");
    return {
      kind: "modify",
      stat: stat.value,
      amount,
      who,
      line: start.line,
      column: start.column,
    };
  }

  /** Effect recipient: self/target/source/enemies/allies, or an array of them. */
  private recipient(): EffectRecipient {
    const start = this.current();
    const choices = ["self", "target", "source", "enemies", "allies"] as const;
    if (this.match("[")) {
      const members: Recipient[] = [];
      if (this.current().value !== "]") {
        members.push(this.expectWord(choices, "a recipient (self, target, source, enemies or allies)").value as Recipient);
        while (this.match(",")) {
          members.push(this.expectWord(choices, "a recipient (self, target, source, enemies or allies)").value as Recipient);
        }
      }
      this.expect("]");
      return { type: "group", members, line: start.line, column: start.column };
    }
    return this.expectWord(choices, "recipient (self, target, source, enemies or allies)").value as Recipient;
  }

  private parseBattle(): BattleDecl {
    const start = this.expect("battle");
    const name = this.expectId("a battle name");
    this.expect("{");
    const teamA = this.team();
    const teamB = this.team();
    this.expect("seed");
    const seed = Number(this.expectInteger("a seed value").value);
    this.expect(";");
    this.expect("}");
    return { line: start.line, column: start.column, name: name.value, teams: [teamA, teamB], seed };
  }

  private team(): TeamDecl {
    const start = this.expect("team");
    const name = this.expectId("a team name");
    this.expect(":");
    const units = [this.expectId("a unit name").value];
    while (this.match(",")) units.push(this.expectId("a unit name").value);
    this.expect(";");
    return { line: start.line, column: start.column, name: name.value, units };
  }

  private parseCheck(): QueryDecl {
    const start = this.expect("check");
    const battle = this.expectId("a battle name");
    const kind = this.expectWord(["cycles", "conflicts"], "cycles or conflicts");
    this.expect(";");
    return {
      line: start.line,
      column: start.column,
      kind: "check",
      battleName: battle.value,
      checkKind: kind.value as "cycles" | "conflicts",
    };
  }

  private parseRun(): QueryDecl {
    const start = this.expect("run");
    const battle = this.expectId("a battle name");
    this.expect(";");
    return { line: start.line, column: start.column, kind: "run", battleName: battle.value };
  }

  private condition(): Condition {
    return this.orCondition();
  }

  private orCondition(): Condition {
    let condition = this.andCondition();
    while (this.match("or")) {
      const operator = this.previous();
      condition = {
        type: "logic",
        operator: "or",
        left: condition,
        right: this.andCondition(),
        line: operator.line,
        column: operator.column,
      };
    }
    return condition;
  }

  private andCondition(): Condition {
    let condition = this.notCondition();
    while (this.match("and")) {
      const operator = this.previous();
      condition = {
        type: "logic",
        operator: "and",
        left: condition,
        right: this.notCondition(),
        line: operator.line,
        column: operator.column,
      };
    }
    return condition;
  }

  private notCondition(): Condition {
    if (this.match("not")) {
      const operator = this.previous();
      return {
        type: "not",
        value: this.notCondition(),
        line: operator.line,
        column: operator.column,
      };
    }
    if (this.match("[")) {
      const grouped = this.condition();
      this.expect("]");
      return grouped;
    }

    const left = this.expression();
    const rel = this.current();
    if (!["<", "<=", ">", ">=", "==", "!="].includes(rel.value)) {
      throw new ParseFault("Expected a relational operator in a condition.", rel);
    }
    this.index += 1;
    const right = this.expression();
    if (["<", "<=", ">", ">=", "==", "!="].includes(this.current().value)) {
      throw new ParseFault("Relational operators cannot be chained; combine comparisons with and or or.", this.current());
    }
    return {
      type: "compare",
      operator: rel.value as CompareCondition["operator"],
      left,
      right,
      line: rel.line,
      column: rel.column,
    };
  }

  private expression(): Expr {
    let expression = this.term();
    while (this.current().value === "+" || this.current().value === "-") {
      const operator = this.current();
      this.index += 1;
      expression = {
        type: "binary",
        operator: operator.value as "+" | "-",
        left: expression,
        right: this.term(),
        line: operator.line,
        column: operator.column,
      };
    }
    return expression;
  }

  private term(): Expr {
    let expression = this.unary();
    while (["*", "/", "%"].includes(this.current().value)) {
      const operator = this.current();
      this.index += 1;
      expression = {
        type: "binary",
        operator: operator.value as "*" | "/" | "%",
        left: expression,
        right: this.unary(),
        line: operator.line,
        column: operator.column,
      };
    }
    return expression;
  }

  private unary(): Expr {
    if (this.match("-")) {
      const operator = this.previous();
      return {
        type: "unary",
        operator: "-",
        value: this.unary(),
        line: operator.line,
        column: operator.column,
      };
    }
    return this.power();
  }

  private power(): Expr {
    let expression = this.primary();
    if (this.match("^")) {
      const operator = this.previous();
      expression = {
        type: "binary",
        operator: "^",
        left: expression,
        right: this.unary(),
        line: operator.line,
        column: operator.column,
      };
    }
    return expression;
  }

  private primary(): Expr {
    const token = this.current();
    if (token.kind === "integer" || token.kind === "decimal") {
      this.index += 1;
      return {
        type: "number",
        raw: token.value,
        decimal: token.kind === "decimal",
        line: token.line,
        column: token.column,
      };
    }
    if (token.kind === "symbol" && token.value === "(") {
      this.index += 1;
      const expression = this.expression();
      this.expect(")");
      return expression;
    }
    if (token.kind === "word" && ["self", "target", "source"].includes(token.value)) {
      this.index += 1;
      this.expect(".");
      const stat = this.expectId("a stat name after the dot");
      return {
        type: "reference",
        who: token.value as Who,
        stat: stat.value,
        line: token.line,
        column: token.column,
      };
    }
    throw new ParseFault("Expected a number, stat reference, or parenthesized expression.", token);
  }
}

export function parseDunMa(source: string): DunMaProgram {
  const scanned = scanDunMa(source);
  return new Parser(scanned.tokens, scanned.diagnostics).parse();
}
