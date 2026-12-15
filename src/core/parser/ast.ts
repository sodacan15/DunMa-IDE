import type { SourceLocation, Token } from "../lexer";
import type { DunMaDiagnostic } from "../types";
export type { SourceLocation, Token };

export interface NumberExpr extends SourceLocation {
  type: "number";
  raw: string;
  decimal: boolean;
}

export interface ReferenceExpr extends SourceLocation {
  type: "reference";
  who: Who;
  stat: string;
}

export interface UnaryExpr extends SourceLocation {
  type: "unary";
  operator: "-";
  value: Expr;
}

export interface BinaryExpr extends SourceLocation {
  type: "binary";
  operator: "+" | "-" | "*" | "/" | "%" | "^";
  left: Expr;
  right: Expr;
}

export type Expr = NumberExpr | ReferenceExpr | UnaryExpr | BinaryExpr;
export type Who = "self" | "target" | "source";
/** A unit selector usable as an effect recipient, including team-wide selectors. */
export type Recipient = Who | "enemies" | "allies";
/** Recipient list: a bare selector or an array such as [enemies] or [target, source]. */
export interface RecipientGroup extends SourceLocation {
  type: "group";
  members: Recipient[];
}
export type EffectRecipient = Recipient | RecipientGroup;
export const recipientText = (who: EffectRecipient): string =>
  typeof who === "string" ? who : `[${who.members.join(", ")}]`;
export type DunMaEventName = "damaged" | "healed" | "defeated";

export interface CompareCondition extends SourceLocation {
  type: "compare";
  operator: "<" | "<=" | ">" | ">=" | "==" | "!=";
  left: Expr;
  right: Expr;
}

export interface NotCondition extends SourceLocation {
  type: "not";
  value: Condition;
}

export interface LogicCondition extends SourceLocation {
  type: "logic";
  operator: "and" | "or";
  left: Condition;
  right: Condition;
}

export type Condition = CompareCondition | NotCondition | LogicCondition;

export interface DealEffect extends SourceLocation {
  kind: "deal" | "heal";
  amount: Expr;
  who: EffectRecipient;
}

export interface ModifyEffect extends SourceLocation {
  kind: "modify";
  stat: string;
  amount: number;
  who: EffectRecipient;
}

export type Effect = DealEffect | ModifyEffect;

export interface StatDecl extends SourceLocation {
  name: string;
  value: number;
}

export interface PassiveDecl extends SourceLocation {
  name: string;
  event: DunMaEventName;
  when?: Condition;
  priority: number;
  limit?: number;
  effects: Effect[];
  declarationOrder: number;
}

export interface AbilityDecl extends SourceLocation {
  name: string;
  unlock?: Condition;
  priority: number;
  effects: Effect[];
  declarationOrder: number;
}

export interface UnitDecl extends SourceLocation {
  name: string;
  stats: StatDecl[];
  passives: PassiveDecl[];
  abilities: AbilityDecl[];
}

export interface EngineDecl extends SourceLocation {
  vital?: string;
  initiative?: string;
  attack?: string;
}

export type PolicyStrategy = "priority" | "specific" | "declared" | "recent";

export interface PolicyDecl extends SourceLocation {
  order: PolicyStrategy[];
}

export interface TeamDecl extends SourceLocation {
  name: string;
  units: string[];
}

export interface BattleDecl extends SourceLocation {
  name: string;
  teams: [TeamDecl, TeamDecl];
  seed: number;
}

export interface QueryDecl extends SourceLocation {
  kind: "check" | "run";
  battleName: string;
  checkKind?: "cycles" | "conflicts";
}

export interface DunMaProgram {
  engine?: EngineDecl;
  policies: PolicyDecl[];
  units: UnitDecl[];
  battles: BattleDecl[];
  queries: QueryDecl[];
  diagnostics: DunMaDiagnostic[];
  tokens: Token[];
}
