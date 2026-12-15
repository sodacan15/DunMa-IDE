import type { DunMaDiagnostic } from "../types";

export interface SourceLocation {
  line: number;
  column: number;
}

export interface Token extends SourceLocation {
  kind: "word" | "identifier" | "integer" | "decimal" | "symbol" | "invalid" | "eof";
  value: string;
}

export const KEYWORDS = new Set([
  "unit", "template", "extends", "stat", "const", "status", "passive",
  "ability", "view", "setrule", "policy", "engine", "battle", "team",
  "on", "when", "unlock", "priority", "limit", "per", "turn", "turns",
  "cost", "for", "case", "else", "kind", "reapply", "source_lost", "stun",
  "taunt", "resolve", "must", "scope", "deal", "heal", "modify", "apply",
  "remove", "log", "each", "self", "target", "source", "it", "order",
  "seed", "run", "check", "diff", "preview", "sweep", "times", "from",
  "step", "side", "filter", "pick", "agg", "combine", "random", "in",
  "stacks", "group", "vital", "initiative", "attack",
]);

export const RESERVED_WORDS = new Set([
  "int", "dec", "bool", "str", "attacked", "damaged", "healed", "defeated",
  "turn_start", "turn_end", "specific", "declared", "recent", "cycles",
  "conflicts", "balance", "rules", "base", "current", "min", "max",
  "allies", "enemies", "union", "both", "minus", "sum", "avg", "count",
  "largest", "smallest", "buff", "debuff", "neutral", "refresh", "stack",
  "ignore", "cascade", "persist", "fixed", "live",
]);

export const LOGICAL_WORDS = new Set(["and", "or", "not", "true", "false", "to"]);
export const PROTOTYPE_WORDS = new Set([
  "unit", "stat", "passive", "ability", "policy", "engine", "battle", "team",
  "on", "when", "unlock", "priority", "limit", "per", "turn", "deal", "heal",
  "modify", "self", "target", "source", "order", "seed", "run", "check",
  "vital", "initiative", "attack", "damaged", "healed", "defeated", "specific",
  "declared", "recent", "cycles", "conflicts", "and", "or", "not", "to",
]);

export const SPECIAL_WORDS = new Set([
  ...KEYWORDS,
  ...RESERVED_WORDS,
  ...LOGICAL_WORDS,
]);

export const TOP_LEVEL_WORDS = new Set(["engine", "policy", "unit", "battle", "check", "run"]);

export function isLetter(char: string | undefined): boolean {
  return char !== undefined && /^[A-Za-z]$/.test(char);
}

export function isDigit(char: string | undefined): boolean {
  return char !== undefined && /^[0-9]$/.test(char);
}

export function isWordTail(char: string | undefined): boolean {
  return isLetter(char) || isDigit(char) || char === "_";
}

export function diagnostic(
  severity: DunMaDiagnostic["severity"],
  code: string,
  message: string,
  location: SourceLocation,
): DunMaDiagnostic {
  return { severity, code, message, line: location.line, column: location.column };
}

export function isPrototypeWord(value: string): boolean {
  return PROTOTYPE_WORDS.has(value);
}

export function categoryForToken(token: Token): string {
  if (token.kind === "identifier") return "ID";
  if (token.kind === "integer") return "INT_CONST";
  if (token.kind === "decimal") return "DEC_CONST";
  if (token.kind === "invalid") return "INVALID";
  if (token.kind === "eof") return "EOF";
  if (token.kind === "word") {
    if (token.value.startsWith("\"")) return "STR_CONST · full language";
    if (token.value === "to") return "TO · noise word";
    if (["and", "or", "not"].includes(token.value)) return `LOGIC_${token.value.toUpperCase()}`;
    if (token.value === "true" || token.value === "false") return "BOOL_CONST · full language";
    if (KEYWORDS.has(token.value)) return `KW_${token.value.toUpperCase()}`;
    if (RESERVED_WORDS.has(token.value)) return `RW_${token.value.toUpperCase()}`;
    return "WORD";
  }
  const symbols: Record<string, string> = {
    "{": "LBRACE", "}": "RBRACE", "(": "LPAREN", ")": "RPAREN",
    "[": "LBRACKET", "]": "RBRACKET", ";": "SEMI", ",": "COMMA",
    ":": "COLON", ".": "DOT", "+": "PLUS", "-": "MINUS", "*": "TIMES",
    "/": "SLASH", "%": "MODULO", "^": "POWER", "<": "LT", "<=": "LTE",
    ">": "GT", ">=": "GTE", "==": "EQ", "!=": "NE", "=": "ASSIGN",
  };
  return symbols[token.value] ?? "SYMBOL";
}
