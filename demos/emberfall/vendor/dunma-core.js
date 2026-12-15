"use strict";
var DunMa = (() => {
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

  // ../Educ/Dunma/DunMa-IDE/src/core/index.ts
  var core_exports = {};
  __export(core_exports, {
    ASHEN_CRUCIBLE_PROGRAM: () => ASHEN_CRUCIBLE_PROGRAM,
    CINDER_BOSS_PROGRAM: () => CINDER_BOSS_PROGRAM,
    CYCLE_DEMO_PROGRAM: () => CYCLE_DEMO_PROGRAM,
    KEYWORDS: () => KEYWORDS,
    LOGICAL_WORDS: () => LOGICAL_WORDS,
    PROTOTYPE_WORDS: () => PROTOTYPE_WORDS,
    RESERVED_WORDS: () => RESERVED_WORDS,
    SAMPLE_PROGRAM: () => SAMPLE_PROGRAM,
    SPECIAL_WORDS: () => SPECIAL_WORDS,
    TOP_LEVEL_WORDS: () => TOP_LEVEL_WORDS,
    categoryForToken: () => categoryForToken,
    checkProgram: () => checkProgram,
    diagnostic: () => diagnostic,
    isDigit: () => isDigit,
    isLetter: () => isLetter,
    isPrototypeWord: () => isPrototypeWord,
    isWordTail: () => isWordTail,
    parseDunMa: () => parseDunMa,
    scanDunMa: () => scanDunMa,
    simulateBattle: () => simulateBattle,
    validateProgram: () => validateProgram
  });

  // ../Educ/Dunma/DunMa-IDE/src/core/lexer/tokens.ts
  var KEYWORDS = /* @__PURE__ */ new Set([
    "unit",
    "template",
    "extends",
    "stat",
    "const",
    "status",
    "passive",
    "ability",
    "view",
    "setrule",
    "policy",
    "engine",
    "battle",
    "team",
    "on",
    "when",
    "unlock",
    "priority",
    "limit",
    "per",
    "turn",
    "turns",
    "cost",
    "for",
    "case",
    "else",
    "kind",
    "reapply",
    "source_lost",
    "stun",
    "taunt",
    "resolve",
    "must",
    "scope",
    "deal",
    "heal",
    "modify",
    "apply",
    "remove",
    "log",
    "each",
    "self",
    "target",
    "source",
    "it",
    "order",
    "seed",
    "run",
    "check",
    "diff",
    "preview",
    "sweep",
    "times",
    "from",
    "step",
    "side",
    "filter",
    "pick",
    "agg",
    "combine",
    "random",
    "in",
    "stacks",
    "group",
    "vital",
    "initiative",
    "attack"
  ]);
  var RESERVED_WORDS = /* @__PURE__ */ new Set([
    "int",
    "dec",
    "bool",
    "str",
    "attacked",
    "damaged",
    "healed",
    "defeated",
    "turn_start",
    "turn_end",
    "specific",
    "declared",
    "recent",
    "cycles",
    "conflicts",
    "balance",
    "rules",
    "base",
    "current",
    "min",
    "max",
    "allies",
    "enemies",
    "union",
    "both",
    "minus",
    "sum",
    "avg",
    "count",
    "largest",
    "smallest",
    "buff",
    "debuff",
    "neutral",
    "refresh",
    "stack",
    "ignore",
    "cascade",
    "persist",
    "fixed",
    "live"
  ]);
  var LOGICAL_WORDS = /* @__PURE__ */ new Set(["and", "or", "not", "true", "false", "to"]);
  var PROTOTYPE_WORDS = /* @__PURE__ */ new Set([
    "unit",
    "stat",
    "passive",
    "ability",
    "policy",
    "engine",
    "battle",
    "team",
    "on",
    "when",
    "unlock",
    "priority",
    "limit",
    "per",
    "turn",
    "deal",
    "heal",
    "modify",
    "self",
    "target",
    "source",
    "order",
    "seed",
    "run",
    "check",
    "vital",
    "initiative",
    "attack",
    "damaged",
    "healed",
    "defeated",
    "specific",
    "declared",
    "recent",
    "cycles",
    "conflicts",
    "and",
    "or",
    "not",
    "to"
  ]);
  var SPECIAL_WORDS = /* @__PURE__ */ new Set([
    ...KEYWORDS,
    ...RESERVED_WORDS,
    ...LOGICAL_WORDS
  ]);
  var TOP_LEVEL_WORDS = /* @__PURE__ */ new Set(["engine", "policy", "unit", "battle", "check", "run"]);
  function isLetter(char) {
    return char !== void 0 && /^[A-Za-z]$/.test(char);
  }
  function isDigit(char) {
    return char !== void 0 && /^[0-9]$/.test(char);
  }
  function isWordTail(char) {
    return isLetter(char) || isDigit(char) || char === "_";
  }
  function diagnostic(severity, code, message, location) {
    return { severity, code, message, line: location.line, column: location.column };
  }
  function isPrototypeWord(value) {
    return PROTOTYPE_WORDS.has(value);
  }
  function categoryForToken(token) {
    if (token.kind === "identifier") return "ID";
    if (token.kind === "integer") return "INT_CONST";
    if (token.kind === "decimal") return "DEC_CONST";
    if (token.kind === "invalid") return "INVALID";
    if (token.kind === "eof") return "EOF";
    if (token.kind === "word") {
      if (token.value.startsWith('"')) return "STR_CONST \xB7 full language";
      if (token.value === "to") return "TO \xB7 noise word";
      if (["and", "or", "not"].includes(token.value)) return `LOGIC_${token.value.toUpperCase()}`;
      if (token.value === "true" || token.value === "false") return "BOOL_CONST \xB7 full language";
      if (KEYWORDS.has(token.value)) return `KW_${token.value.toUpperCase()}`;
      if (RESERVED_WORDS.has(token.value)) return `RW_${token.value.toUpperCase()}`;
      return "WORD";
    }
    const symbols = {
      "{": "LBRACE",
      "}": "RBRACE",
      "(": "LPAREN",
      ")": "RPAREN",
      "[": "LBRACKET",
      "]": "RBRACKET",
      ";": "SEMI",
      ",": "COMMA",
      ":": "COLON",
      ".": "DOT",
      "+": "PLUS",
      "-": "MINUS",
      "*": "TIMES",
      "/": "SLASH",
      "%": "MODULO",
      "^": "POWER",
      "<": "LT",
      "<=": "LTE",
      ">": "GT",
      ">=": "GTE",
      "==": "EQ",
      "!=": "NE",
      "=": "ASSIGN"
    };
    return symbols[token.value] ?? "SYMBOL";
  }

  // ../Educ/Dunma/DunMa-IDE/src/core/lexer/scanner.ts
  function scanDunMa(source) {
    const tokens = [];
    const diagnostics = [];
    let index = 0;
    let line = 1;
    let column = 1;
    const peek = (offset = 0) => source[index + offset];
    const advance = () => {
      const char = source[index++];
      if (char === "\n") {
        line += 1;
        column = 1;
      } else {
        column += 1;
      }
      return char;
    };
    const push = (kind, value, location) => {
      tokens.push({ kind, value, ...location });
    };
    while (index < source.length) {
      const char = peek();
      if (char === " " || char === "	" || char === "\r" || char === "\n") {
        advance();
        continue;
      }
      const location = { line, column };
      if (char === "/" && peek(1) === "/") {
        advance();
        advance();
        while (index < source.length && peek() !== "\n") advance();
        continue;
      }
      if (char === "/" && peek(1) === "*") {
        advance();
        advance();
        let closed = false;
        while (index < source.length) {
          if (peek() === "*" && peek(1) === "/") {
            advance();
            advance();
            closed = true;
            break;
          }
          advance();
        }
        if (!closed) {
          push("invalid", "/*", location);
          diagnostics.push(diagnostic("error", "LEX-004", "Unterminated block comment.", location));
        }
        continue;
      }
      if (isLetter(char)) {
        let value = "";
        while (isWordTail(peek())) value += advance();
        if (value.length > 32) {
          push("invalid", value, location);
          diagnostics.push(diagnostic("error", "LEX-002", "Identifiers may contain at most 32 characters.", location));
        } else if (SPECIAL_WORDS.has(value)) {
          push("word", value, location);
        } else {
          push("identifier", value, location);
        }
        continue;
      }
      if (isDigit(char)) {
        let value = "";
        while (isDigit(peek())) value += advance();
        let kind = "integer";
        let malformed = false;
        if (peek() === ".") {
          value += advance();
          if (!isDigit(peek())) malformed = true;
          while (isDigit(peek())) value += advance();
          kind = "decimal";
        }
        if (isLetter(peek()) || peek() === "_") {
          malformed = true;
          while (isWordTail(peek())) value += advance();
        }
        if (peek() === ".") {
          malformed = true;
          while (peek() === ".") {
            value += advance();
            while (isDigit(peek())) value += advance();
          }
        }
        if (kind === "integer" && value.length > 10) malformed = true;
        if (kind === "integer" && !malformed && BigInt(value) > 2147483647n) {
          malformed = true;
        }
        if (kind === "decimal" && (value.split(".")[1]?.length ?? 0) > 6) malformed = true;
        if (malformed) {
          push("invalid", value, location);
          diagnostics.push(diagnostic(
            "error",
            "LEX-003",
            kind === "decimal" ? "Malformed decimal constant. Use digits, a decimal point, and up to 6 fractional digits." : "Malformed integer constant. Integers must be between 0 and 2147483647.",
            location
          ));
        } else {
          push(kind, value, location);
        }
        continue;
      }
      if (char === '"') {
        let value = advance();
        let closed = false;
        let invalidEscape = false;
        let contentLength = 0;
        while (index < source.length && peek() !== "\n" && peek() !== "\r") {
          const current = advance();
          value += current;
          if (current === '"') {
            closed = true;
            break;
          }
          if (current === "\\") {
            const escaped = peek();
            if (escaped === void 0 || !['"', "\\", "n", "t"].includes(escaped)) {
              invalidEscape = true;
            } else {
              value += advance();
              contentLength += 1;
            }
          } else {
            contentLength += 1;
          }
        }
        if (!closed || invalidEscape || contentLength > 80) {
          push("invalid", value, location);
          diagnostics.push(diagnostic(
            "error",
            "LEX-005",
            !closed ? "Unterminated string constant." : invalidEscape ? 'Invalid string escape. Use \\", \\\\, \\\\n, or \\\\t.' : "String constants may contain at most 80 characters.",
            location
          ));
        } else {
          push("word", value, location);
        }
        continue;
      }
      if (char === "_") {
        advance();
        push("invalid", "_", location);
        diagnostics.push(diagnostic("error", "LEX-001", "Identifiers must start with a letter.", location));
        continue;
      }
      const two = `${char}${peek(1) ?? ""}`;
      if (["<=", ">=", "==", "!="].includes(two)) {
        advance();
        advance();
        push("symbol", two, location);
        continue;
      }
      if ("{}()[];,:.+-*%/^<>=.".includes(char)) {
        advance();
        push("symbol", char, location);
        continue;
      }
      advance();
      push("invalid", char, location);
      diagnostics.push(diagnostic("error", "LEX-001", `Character \u201C${char}\u201D is not valid in DunMa source.`, location));
    }
    tokens.push({ kind: "eof", value: "end of file", line, column });
    return { tokens, diagnostics };
  }

  // ../Educ/Dunma/DunMa-IDE/src/core/parser/parser.ts
  var ParseFault = class extends Error {
    constructor(message, token) {
      super(message);
      this.token = token;
    }
  };
  var Parser = class {
    constructor(tokens, lexicalDiagnostics) {
      this.tokens = tokens;
      this.diagnostics = [...lexicalDiagnostics];
    }
    index = 0;
    diagnostics = [];
    policies = [];
    units = [];
    battles = [];
    queries = [];
    engine;
    declarationOrder = 0;
    parse() {
      if (this.diagnostics.some((item) => item.severity === "error")) {
        return this.result();
      }
      try {
        while (!this.atEnd()) {
          const start = this.index;
          const token = this.current();
          if (token.kind !== "word" || !TOP_LEVEL_WORDS.has(token.value)) {
            const unsupported = RESERVED_WORDS.has(token.value) || KEYWORDS.has(token.value) && !PROTOTYPE_WORDS.has(token.value);
            throw new ParseFault(
              unsupported ? `\u201C${token.value}\u201D is reserved for the full language and is not available in this prototype.` : `Expected a top-level declaration, check, or run statement; found \u201C${token.value}\u201D.`,
              token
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
    result() {
      return {
        engine: this.engine,
        policies: this.policies,
        units: this.units,
        battles: this.battles,
        queries: this.queries,
        diagnostics: this.diagnostics,
        tokens: this.tokens
      };
    }
    current() {
      return this.tokens[this.index] ?? this.tokens[this.tokens.length - 1];
    }
    previous() {
      return this.tokens[Math.max(0, this.index - 1)];
    }
    atEnd() {
      return this.current().kind === "eof";
    }
    match(value) {
      if (this.current().value !== value) return false;
      this.index += 1;
      return true;
    }
    expect(value, label = `\u201C${value}\u201D`) {
      if (this.current().value !== value) {
        throw new ParseFault(`Expected ${label}; found \u201C${this.current().value}\u201D.`, this.current());
      }
      return this.tokens[this.index++];
    }
    expectInteger(label = "an integer") {
      const token = this.current();
      if (token.kind !== "integer") throw new ParseFault(`Expected ${label}; found \u201C${token.value}\u201D.`, token);
      this.index += 1;
      return token;
    }
    expectId(label = "an identifier") {
      const token = this.current();
      if (token.kind !== "identifier") {
        throw new ParseFault(`Expected ${label}; found \u201C${token.value}\u201D.`, token);
      }
      this.index += 1;
      return token;
    }
    expectWord(values, label) {
      const token = this.current();
      if (token.kind !== "word" || !values.includes(token.value)) {
        throw new ParseFault(`Expected ${label}; found \u201C${token.value}\u201D.`, token);
      }
      this.index += 1;
      return token;
    }
    signedInteger() {
      const negative = this.match("-");
      const token = this.expectInteger();
      const number = Number(token.value);
      return negative ? -number : number;
    }
    parseEngine() {
      const start = this.expect("engine");
      const engine = { line: start.line, column: start.column };
      const seenRoles = /* @__PURE__ */ new Set();
      this.expect("{");
      while (!this.match("}")) {
        if (this.atEnd()) throw new ParseFault("Expected \u201C}\u201D to close engine block.", this.current());
        const role = this.expectWord(["vital", "initiative", "attack"], "engine role (vital, initiative, or attack)");
        this.expect(":");
        const stat = this.expectId("a stat name");
        this.expect(";");
        if (seenRoles.has(role.value)) {
          this.diagnostics.push(diagnostic("error", "SEM-026", `Engine role \u201C${role.value}\u201D is declared more than once.`, role));
        }
        seenRoles.add(role.value);
        engine[role.value] = stat.value;
      }
      return engine;
    }
    parsePolicy() {
      const start = this.expect("policy");
      const order = [];
      this.expect("{");
      this.expect("order");
      this.expect(":");
      order.push(this.expectWord(
        ["priority", "specific", "declared", "recent"],
        "a conflict strategy"
      ).value);
      while (this.match(",")) {
        order.push(this.expectWord(
          ["priority", "specific", "declared", "recent"],
          "a conflict strategy"
        ).value);
      }
      this.expect(";");
      this.expect("}");
      return { line: start.line, column: start.column, order };
    }
    parseUnit() {
      const start = this.expect("unit");
      const name = this.expectId("a unit name");
      const unit = {
        line: start.line,
        column: start.column,
        name: name.value,
        stats: [],
        passives: [],
        abilities: []
      };
      this.expect("{");
      while (!this.match("}")) {
        if (this.atEnd()) throw new ParseFault(`Expected \u201C}\u201D to close unit ${unit.name}.`, this.current());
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
            throw new ParseFault("Expected stat, passive, ability, or \u201C}\u201D in unit block.", this.current());
        }
      }
      return unit;
    }
    parseStat() {
      const start = this.expect("stat");
      const name = this.expectId("a stat name");
      this.expect("=");
      const value = this.signedInteger();
      this.expect(";");
      return { line: start.line, column: start.column, name: name.value, value };
    }
    parsePassive() {
      const start = this.expect("passive");
      const name = this.expectId("a passive name");
      this.expect("on");
      const event = this.expectWord(["damaged", "healed", "defeated"], "event name (damaged, healed, or defeated)");
      const passive = {
        line: start.line,
        column: start.column,
        name: name.value,
        event: event.value,
        priority: 0,
        effects: [],
        declarationOrder: this.declarationOrder++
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
    parseAbility() {
      const start = this.expect("ability");
      const name = this.expectId("an ability name");
      const ability = {
        line: start.line,
        column: start.column,
        name: name.value,
        priority: 0,
        effects: [],
        declarationOrder: this.declarationOrder++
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
    effectList() {
      const effects = [];
      while (["deal", "heal", "modify"].includes(this.current().value)) {
        effects.push(this.effect());
      }
      return effects;
    }
    effect() {
      const start = this.current();
      if (this.match("deal") || this.match("heal")) {
        const kind = start.value;
        const amount2 = this.expression();
        this.expect("to", "\u201Cto\u201D");
        const who2 = this.expectWord(["self", "target", "source"], "recipient (self, target, or source)");
        this.expect(";");
        return { kind, amount: amount2, who: who2.value, line: start.line, column: start.column };
      }
      this.expect("modify");
      const stat = this.expectId("a stat name");
      const amount = this.signedInteger();
      this.expect("to", "\u201Cto\u201D");
      const who = this.expectWord(["self", "target", "source"], "recipient (self, target, or source)");
      this.expect(";");
      return {
        kind: "modify",
        stat: stat.value,
        amount,
        who: who.value,
        line: start.line,
        column: start.column
      };
    }
    parseBattle() {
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
    team() {
      const start = this.expect("team");
      const name = this.expectId("a team name");
      this.expect(":");
      const units = [this.expectId("a unit name").value];
      while (this.match(",")) units.push(this.expectId("a unit name").value);
      this.expect(";");
      return { line: start.line, column: start.column, name: name.value, units };
    }
    parseCheck() {
      const start = this.expect("check");
      const battle = this.expectId("a battle name");
      const kind = this.expectWord(["cycles", "conflicts"], "cycles or conflicts");
      this.expect(";");
      return {
        line: start.line,
        column: start.column,
        kind: "check",
        battleName: battle.value,
        checkKind: kind.value
      };
    }
    parseRun() {
      const start = this.expect("run");
      const battle = this.expectId("a battle name");
      this.expect(";");
      return { line: start.line, column: start.column, kind: "run", battleName: battle.value };
    }
    condition() {
      return this.orCondition();
    }
    orCondition() {
      let condition = this.andCondition();
      while (this.match("or")) {
        const operator = this.previous();
        condition = {
          type: "logic",
          operator: "or",
          left: condition,
          right: this.andCondition(),
          line: operator.line,
          column: operator.column
        };
      }
      return condition;
    }
    andCondition() {
      let condition = this.notCondition();
      while (this.match("and")) {
        const operator = this.previous();
        condition = {
          type: "logic",
          operator: "and",
          left: condition,
          right: this.notCondition(),
          line: operator.line,
          column: operator.column
        };
      }
      return condition;
    }
    notCondition() {
      if (this.match("not")) {
        const operator = this.previous();
        return {
          type: "not",
          value: this.notCondition(),
          line: operator.line,
          column: operator.column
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
        operator: rel.value,
        left,
        right,
        line: rel.line,
        column: rel.column
      };
    }
    expression() {
      let expression = this.term();
      while (this.current().value === "+" || this.current().value === "-") {
        const operator = this.current();
        this.index += 1;
        expression = {
          type: "binary",
          operator: operator.value,
          left: expression,
          right: this.term(),
          line: operator.line,
          column: operator.column
        };
      }
      return expression;
    }
    term() {
      let expression = this.unary();
      while (["*", "/", "%"].includes(this.current().value)) {
        const operator = this.current();
        this.index += 1;
        expression = {
          type: "binary",
          operator: operator.value,
          left: expression,
          right: this.unary(),
          line: operator.line,
          column: operator.column
        };
      }
      return expression;
    }
    unary() {
      if (this.match("-")) {
        const operator = this.previous();
        return {
          type: "unary",
          operator: "-",
          value: this.unary(),
          line: operator.line,
          column: operator.column
        };
      }
      return this.power();
    }
    power() {
      let expression = this.primary();
      if (this.match("^")) {
        const operator = this.previous();
        expression = {
          type: "binary",
          operator: "^",
          left: expression,
          right: this.unary(),
          line: operator.line,
          column: operator.column
        };
      }
      return expression;
    }
    primary() {
      const token = this.current();
      if (token.kind === "integer" || token.kind === "decimal") {
        this.index += 1;
        return {
          type: "number",
          raw: token.value,
          decimal: token.kind === "decimal",
          line: token.line,
          column: token.column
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
          who: token.value,
          stat: stat.value,
          line: token.line,
          column: token.column
        };
      }
      throw new ParseFault("Expected a number, stat reference, or parenthesized expression.", token);
    }
  };
  function parseDunMa(source) {
    const scanned = scanDunMa(source);
    return new Parser(scanned.tokens, scanned.diagnostics).parse();
  }

  // ../Educ/Dunma/DunMa-IDE/src/core/engine/interpreter.ts
  var SCALE = 1000000n;
  var CHAIN_LIMIT = 100;
  var ROUND_LIMIT = 100;
  var MIN_INT64 = -(1n << 63n);
  var MAX_INT64 = (1n << 63n) - 1n;
  function makeDiagnostic(severity, code, message, location) {
    return { severity, code, message, line: location.line, column: location.column };
  }
  function summarize(program) {
    return {
      units: program.units.length,
      battles: program.battles.length,
      passives: program.units.reduce((count, unit) => count + unit.passives.length, 0),
      abilities: program.units.reduce((count, unit) => count + unit.abilities.length, 0)
    };
  }
  function hasErrors(diagnostics) {
    return diagnostics.some((item) => item.severity === "error");
  }
  function unitByName(program) {
    const map = /* @__PURE__ */ new Map();
    for (const unit of program.units) if (!map.has(unit.name)) map.set(unit.name, unit);
    return map;
  }
  function battleByName(program) {
    const map = /* @__PURE__ */ new Map();
    for (const battle of program.battles) if (!map.has(battle.name)) map.set(battle.name, battle);
    return map;
  }
  function before(a, b) {
    return a.line < b.line || a.line === b.line && a.column < b.column;
  }
  function collectExprReferences(expr, visit) {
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
  function visitCondition(condition, visit) {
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
  function comparisonCount(condition) {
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
  function literalInteger(expr) {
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
  function isDecimalExpression(expr) {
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
  function checkExpressionRules(expr, diagnostics, context) {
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
  function semanticDiagnostics(program, selectedBattleName) {
    const diagnostics = [...program.diagnostics];
    const units = unitByName(program);
    const battles = battleByName(program);
    if (program.policies.length > 1) {
      for (const policy of program.policies.slice(1)) {
        diagnostics.push(makeDiagnostic("error", "SEM-001", "A program may declare at most one policy block.", policy));
      }
    }
    const seenUnitNames = /* @__PURE__ */ new Set();
    for (const unit of program.units) {
      if (seenUnitNames.has(unit.name)) {
        diagnostics.push(makeDiagnostic("error", "SEM-002", `Unit \u201C${unit.name}\u201D is declared more than once.`, unit));
      }
      seenUnitNames.add(unit.name);
      const seenStatNames = /* @__PURE__ */ new Set();
      for (const stat of unit.stats) {
        if (seenStatNames.has(stat.name)) {
          diagnostics.push(makeDiagnostic("error", "SEM-003", `Stat \u201C${stat.name}\u201D is repeated in unit ${unit.name}.`, stat));
        }
        seenStatNames.add(stat.name);
      }
      const seenRuleNames = /* @__PURE__ */ new Set();
      for (const rule of [...unit.passives, ...unit.abilities]) {
        if (seenRuleNames.has(rule.name)) {
          diagnostics.push(makeDiagnostic("error", "SEM-004", `Rule \u201C${rule.name}\u201D is repeated in unit ${unit.name}.`, rule));
        }
        seenRuleNames.add(rule.name);
      }
      for (const passive of unit.passives) {
        if (passive.limit !== void 0 && passive.limit <= 0) {
          diagnostics.push(makeDiagnostic("error", "SEM-005", `Limit for ${unit.name}.${passive.name} must be greater than zero.`, passive));
        }
      }
    }
    const seenBattleNames = /* @__PURE__ */ new Set();
    for (const battle of program.battles) {
      if (seenBattleNames.has(battle.name)) {
        diagnostics.push(makeDiagnostic("error", "SEM-006", `Battle \u201C${battle.name}\u201D is declared more than once.`, battle));
      }
      seenBattleNames.add(battle.name);
      if (battle.teams[0].name === battle.teams[1].name) {
        diagnostics.push(makeDiagnostic("error", "SEM-007", "A battle must use two different team names.", battle.teams[1]));
      }
      for (const team of battle.teams) {
        for (const name of team.units) {
          const unit = units.get(name);
          if (!unit) {
            diagnostics.push(makeDiagnostic("error", "SEM-008", `Unit \u201C${name}\u201D has not been declared.`, team));
          } else if (!before(unit, battle)) {
            diagnostics.push(makeDiagnostic("error", "SEM-009", `Unit \u201C${name}\u201D must be declared before battle \u201C${battle.name}\u201D.`, battle));
          }
        }
      }
    }
    for (const query of program.queries) {
      const battle = battles.get(query.battleName);
      if (!battle) {
        diagnostics.push(makeDiagnostic("error", "SEM-010", `Battle \u201C${query.battleName}\u201D has not been declared.`, query));
      } else if (!before(battle, query)) {
        diagnostics.push(makeDiagnostic("error", "SEM-011", `Battle \u201C${query.battleName}\u201D must be declared before it is used.`, query));
      }
    }
    const relevantBattles = selectedBattleName ? program.battles.filter((battle) => battle.name === selectedBattleName) : program.battles;
    if (selectedBattleName && !battles.has(selectedBattleName)) {
      diagnostics.push(makeDiagnostic(
        "error",
        "SEM-012",
        `Battle \u201C${selectedBattleName}\u201D is not declared in this source.`,
        { line: 1, column: 1 }
      ));
    }
    const usedUnits = new Set(relevantBattles.flatMap((battle) => battle.teams.flatMap((team) => team.units)));
    const roles = program.engine;
    if (relevantBattles.length && !roles?.vital) {
      diagnostics.push(makeDiagnostic(
        "error",
        "SEM-013",
        "Declare engine { vital: <stat>; } before simulating or analyzing a battle.",
        relevantBattles[0]
      ));
    }
    for (const battle of relevantBattles) {
      for (const role of ["vital", "initiative", "attack"]) {
        const statName = roles?.[role];
        if (!statName) continue;
        for (const team of battle.teams) {
          for (const name of team.units) {
            const unit = units.get(name);
            if (unit && !unit.stats.some((stat) => stat.name === statName)) {
              diagnostics.push(makeDiagnostic(
                "error",
                "SEM-014",
                `Engine role \u201C${role}\u201D uses stat \u201C${statName}\u201D, which ${name} does not declare.`,
                unit
              ));
            }
          }
        }
      }
    }
    const possibleBattleUnits = relevantBattles.flatMap(
      (battle) => battle.teams.flatMap((team) => team.units.map((name) => units.get(name)).filter((unit) => Boolean(unit)))
    );
    const candidateUnits = possibleBattleUnits.length ? possibleBattleUnits : program.units;
    const checkReference = (who, statName, location, owner, ruleKind, ruleName) => {
      if (who === "source" && ruleKind === "ability") {
        diagnostics.push(makeDiagnostic(
          "error",
          "SEM-015",
          `\u201Csource\u201D is only available inside passives; ${owner.name}.${ruleName} is an ability.`,
          location
        ));
        return;
      }
      if (who === "self") {
        if (!owner.stats.some((stat) => stat.name === statName)) {
          diagnostics.push(makeDiagnostic(
            "error",
            "SEM-016",
            `${owner.name}.${ruleName} refers to undeclared stat self.${statName}.`,
            location
          ));
        }
        return;
      }
      const missing = [...new Set(candidateUnits.map((unit) => unit.name))].filter((name) => !units.get(name)?.stats.some((stat) => stat.name === statName));
      if (missing.length) {
        diagnostics.push(makeDiagnostic(
          "error",
          "SEM-017",
          `${owner.name}.${ruleName} refers to ${who}.${statName}, but ${missing.join(", ")} do not declare that stat.`,
          location
        ));
      }
    };
    for (const unit of program.units) {
      const visitRule = (rule, kind, condition) => {
        if (condition) {
          visitCondition(condition, (expr) => {
            collectExprReferences(expr, (who, stat, loc) => checkReference(who, stat, loc, unit, kind, rule.name));
            checkExpressionRules(expr, diagnostics, `${unit.name}.${rule.name}`);
          });
        }
        for (const effect of rule.effects) {
          if (effect.kind === "modify") {
            const recipients = effect.who === "self" ? [unit] : candidateUnits;
            const missing = [...new Set(recipients.map((item) => item.name))].filter((name) => !units.get(name)?.stats.some((stat) => stat.name === effect.stat));
            if (missing.length) {
              diagnostics.push(makeDiagnostic(
                "error",
                "SEM-018",
                `${unit.name}.${rule.name} modifies stat \u201C${effect.stat}\u201D, which ${missing.join(", ")} do not declare.`,
                effect
              ));
            }
            if (effect.who === "source" && kind === "ability") {
              diagnostics.push(makeDiagnostic(
                "error",
                "SEM-019",
                `\u201Csource\u201D is not available as an ability recipient in ${unit.name}.${rule.name}.`,
                effect
              ));
            }
          } else {
            collectExprReferences(effect.amount, (who, stat, loc) => checkReference(who, stat, loc, unit, kind, rule.name));
            checkExpressionRules(effect.amount, diagnostics, `${unit.name}.${rule.name}`);
            if (effect.who === "source" && kind === "ability") {
              diagnostics.push(makeDiagnostic(
                "error",
                "SEM-019",
                `\u201Csource\u201D is not available as an ability recipient in ${unit.name}.${rule.name}.`,
                effect
              ));
            }
          }
        }
      };
      for (const passive of unit.passives) visitRule(passive, "passive", passive.when);
      for (const ability of unit.abilities) visitRule(ability, "ability", ability.unlock);
    }
    const needsVital = program.units.some(
      (unit) => [...unit.passives, ...unit.abilities].some(
        (rule) => rule.effects.some((effect) => effect.kind === "deal" || effect.kind === "heal")
      )
    );
    if (needsVital && !roles?.vital && !relevantBattles.length) {
      const firstRule = program.units.find(
        (unit) => [...unit.passives, ...unit.abilities].some(
          (rule) => rule.effects.some((effect) => effect.kind === "deal" || effect.kind === "heal")
        )
      );
      if (firstRule) {
        diagnostics.push(makeDiagnostic("error", "SEM-013", "Deal and heal effects require an engine vital stat.", firstRule));
      }
    }
    if (!selectedBattleName) {
      for (const unit of program.units) {
        if (program.battles.length && !program.battles.some(
          (battle) => battle.teams.some((team) => team.units.includes(unit.name))
        )) {
          diagnostics.push(makeDiagnostic("warning", "SEM-020", `Unit \u201C${unit.name}\u201D is not used by any battle.`, unit));
        }
      }
    }
    return diagnostics;
  }
  function validateProgram(source) {
    const program = parseDunMa(source);
    const diagnostics = semanticDiagnostics(program);
    const tokens = program.tokens.filter((token) => token.kind !== "eof").map((token) => ({
      lexeme: token.value,
      category: categoryForToken(token),
      line: token.line,
      column: token.column
    }));
    return { ok: !hasErrors(diagnostics), diagnostics, summary: summarize(program), tokens };
  }
  function resolveBattle(program, battleName) {
    if (battleName) return program.battles.find((battle) => battle.name === battleName);
    const runQuery = program.queries.find((query) => query.kind === "run");
    return program.battles.find((battle) => battle.name === runQuery?.battleName) ?? program.battles[0];
  }
  function eventTypes(effect) {
    if (effect.kind === "heal") return ["healed"];
    if (effect.kind === "deal") return ["damaged", "defeated"];
    return [];
  }
  function analyzeCycles(program, battle) {
    const units = unitByName(program);
    const battleUnitNames = new Set(battle.teams.flatMap((team) => team.units));
    const definitions = [...battleUnitNames].map((name) => units.get(name)).filter((unit) => Boolean(unit));
    const rules = definitions.flatMap((unit) => unit.passives.map((passive) => ({
      id: `${unit.name}.${passive.name}`,
      unit,
      passive
    })));
    const edges = /* @__PURE__ */ new Map();
    for (const node of rules) {
      const destinations = /* @__PURE__ */ new Set();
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
    const seenCycles = /* @__PURE__ */ new Set();
    const unboundedCycles = [];
    let boundedCycleCount = 0;
    for (const node of rules) {
      const path = [];
      const active = /* @__PURE__ */ new Map();
      const walk = (id) => {
        if (unboundedCycles.length >= 20 && boundedCycleCount >= 20) return;
        active.set(id, path.length);
        path.push(id);
        for (const next of edges.get(id) ?? []) {
          if (active.has(next)) {
            const cycle = path.slice(active.get(next));
            const canonical = [...cycle].sort().join("|");
            if (!seenCycles.has(canonical)) {
              seenCycles.add(canonical);
              if (cycle.some((member) => (ruleById.get(member)?.limit ?? 0) > 0)) {
                boundedCycleCount += 1;
              } else {
                unboundedCycles.push([...cycle, cycle[0]]);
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
        detail: boundedCycleCount ? "Trigger cycles were detected, and each contains a per-turn limit." : "No passive effects can re-trigger a passive in this battle.",
        severity: "info"
      }];
    }
    return unboundedCycles.map((path) => ({
      title: "Possible unbounded cycle",
      detail: "This trigger path can repeat. The conservative check ignores conditions and numeric values; add a limit N per turn or change an emitted effect.",
      path,
      severity: "warning"
    }));
  }
  function compareRules(left, right, policy) {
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
    }
    return 0;
  }
  function analyzeConflicts(program, battle) {
    const units = unitByName(program);
    const policy = program.policies[0]?.order ?? ["declared"];
    const usedNames = new Set(battle.teams.flatMap((team) => team.units));
    const findings = [];
    for (const name of usedNames) {
      const unit = units.get(name);
      if (!unit) continue;
      for (let i = 0; i < unit.passives.length; i += 1) {
        for (let j = i + 1; j < unit.passives.length; j += 1) {
          const left = unit.passives[i];
          const right = unit.passives[j];
          if (left.event !== right.event || compareRules(left, right, policy) !== 0) continue;
          findings.push({
            title: "Unranked passive pair",
            detail: `${name}.${left.name} and ${name}.${right.name} both listen for ${left.event} and remain tied after policy order (${policy.join(", ")}). Conditions are treated as possibly true.`,
            path: [`${name}.${left.name}`, `${name}.${right.name}`],
            severity: "warning"
          });
        }
      }
    }
    if (!findings.length) {
      return [{
        title: "No unranked passive conflicts",
        detail: policy.includes("declared") ? `The ${policy.join(" \u2192 ")} policy gives each same-event passive pair a deterministic order.` : `No same-event passive pair remains tied under ${policy.join(" \u2192 ")}.`,
        severity: "info"
      }];
    }
    return findings;
  }
  function checkProgram(source, kind, battleName) {
    const program = parseDunMa(source);
    const battle = resolveBattle(program, battleName);
    const diagnostics = semanticDiagnostics(program, battle?.name ?? battleName);
    if (!battle && !hasErrors(diagnostics)) {
      diagnostics.push(makeDiagnostic(
        "error",
        "SEM-025",
        "Declare a battle before running static analysis.",
        { line: 1, column: 1 }
      ));
    }
    const findings = battle && !hasErrors(diagnostics) ? kind === "cycles" ? analyzeCycles(program, battle) : analyzeConflicts(program, battle) : [];
    return { ok: !hasErrors(diagnostics), kind, diagnostics, findings, summary: summarize(program) };
  }
  function integerPart(value) {
    return value.units / SCALE;
  }
  function checkedInt64(value) {
    if (value < MIN_INT64 || value > MAX_INT64) {
      throw new Error("Integer result exceeds the signed 64-bit range.");
    }
  }
  function fixed(raw, decimal) {
    if (!decimal) return { units: BigInt(raw) * SCALE, decimal: false };
    const [whole, fraction = ""] = raw.split(".");
    const fractionUnits = BigInt(fraction.padEnd(6, "0"));
    return { units: BigInt(whole) * SCALE + fractionUnits, decimal: true };
  }
  function evaluateExpr(expr, context) {
    if (expr.type === "number") return fixed(expr.raw, expr.decimal);
    if (expr.type === "reference") {
      const unit = expr.who === "self" ? context.self : expr.who === "target" ? context.target : context.source;
      if (!unit) throw new Error(`No ${expr.who} unit is available while evaluating ${expr.who}.${expr.stat}.`);
      const value = unit.stats[expr.stat];
      if (value === void 0) throw new Error(`${unit.label} does not declare stat \u201C${expr.stat}\u201D.`);
      return { units: BigInt(Math.trunc(value)) * SCALE, decimal: false };
    }
    if (expr.type === "unary") {
      const value = evaluateExpr(expr.value, context);
      const result2 = { units: -value.units, decimal: value.decimal };
      if (!result2.decimal) checkedInt64(integerPart(result2));
      return result2;
    }
    const left = evaluateExpr(expr.left, context);
    const right = evaluateExpr(expr.right, context);
    const decimal = left.decimal || right.decimal;
    let result;
    switch (expr.operator) {
      case "+":
        result = { units: left.units + right.units, decimal };
        break;
      case "-":
        result = { units: left.units - right.units, decimal };
        break;
      case "*":
        result = { units: left.units * right.units / SCALE, decimal };
        break;
      case "/":
        if (right.units === 0n) throw new Error("Division by zero.");
        result = decimal ? { units: left.units * SCALE / right.units, decimal: true } : { units: integerPart(left) / integerPart(right) * SCALE, decimal: false };
        break;
      case "%":
        if (decimal) throw new Error("The remainder operator accepts integers only.");
        if (right.units === 0n) throw new Error("Remainder by zero.");
        result = { units: integerPart(left) % integerPart(right) * SCALE, decimal: false };
        break;
      case "^": {
        if (right.decimal) throw new Error("The exponent must be an integer.");
        const exponent = integerPart(right);
        if (exponent < 0n || exponent > 16n) throw new Error("The exponent must be an integer from 0 to 16.");
        let powered = { units: SCALE, decimal: false };
        for (let i = 0n; i < exponent; i += 1n) {
          powered = { units: powered.units * left.units / SCALE, decimal: left.decimal };
        }
        result = powered;
        break;
      }
    }
    if (!result.decimal) checkedInt64(integerPart(result));
    return result;
  }
  function evaluateCondition(condition, context) {
    switch (condition.type) {
      case "not":
        return !evaluateCondition(condition.value, context);
      case "logic":
        return condition.operator === "and" ? evaluateCondition(condition.left, context) && evaluateCondition(condition.right, context) : evaluateCondition(condition.left, context) || evaluateCondition(condition.right, context);
      case "compare": {
        const left = evaluateExpr(condition.left, context).units;
        const right = evaluateExpr(condition.right, context).units;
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
    }
  }
  function seededRandom(seed) {
    let state = seed >>> 0 || 1831565813;
    return () => {
      state = state + 1831565813 | 0;
      let value = state;
      value = Math.imul(value ^ value >>> 15, value | 1);
      value ^= value + Math.imul(value ^ value >>> 7, value | 61);
      return ((value ^ value >>> 14) >>> 0) / 4294967296;
    };
  }
  function shuffle(items, random) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  function getStat(unit, statName) {
    return statName ? unit.stats[statName] : void 0;
  }
  function createCombatants(program, battle) {
    const definitions = unitByName(program);
    const result = [];
    battle.teams.forEach((team, teamIndex) => {
      const occurrences = /* @__PURE__ */ new Map();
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
          teamIndex,
          label,
          definition,
          stats,
          alive: stats[program.engine?.vital ?? "hp"] !== void 0 ? (stats[program.engine?.vital ?? "hp"] ?? 0) > 0 : true
        });
      }
    });
    return result;
  }
  function orderPassives(passives, policy, lastFired, ownerName) {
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
  function makeBattleEvent(event, events) {
    events.push({ ...event, id: events.length + 1 });
  }
  function runBattle(program, battle) {
    const vital = program.engine?.vital;
    if (!vital) throw new Error("Declare an engine vital stat before running a battle.");
    const initiative = program.engine?.initiative;
    const attack = program.engine?.attack;
    const units = createCombatants(program, battle);
    const events = [];
    const random = seededRandom(battle.seed);
    const policy = program.policies[0]?.order ?? ["declared"];
    const limitCounts = /* @__PURE__ */ new Map();
    const lastFired = /* @__PURE__ */ new Map();
    let activationClock = 0;
    let rounds = 0;
    let turnCount = 0;
    let chainLimitReached = false;
    let runtimeError;
    let outcome = "stalemate";
    let winner = "Stalemate";
    const queue = [];
    const aliveByTeam = (teamIndex) => units.filter((unit) => unit.teamIndex === teamIndex && unit.alive);
    const chooseTarget = (actor) => {
      const enemies = aliveByTeam(actor.teamIndex === 0 ? 1 : 0);
      return enemies.length ? enemies[Math.floor(random() * enemies.length)] : void 0;
    };
    const getOutcome = () => {
      const aAlive = aliveByTeam(0).length > 0;
      const bAlive = aliveByTeam(1).length > 0;
      if (aAlive && bAlive) return null;
      if (!aAlive && !bAlive) return "draw";
      return aAlive ? "team-a" : "team-b";
    };
    const setOutcome = (value) => {
      outcome = value;
      winner = value === "team-a" ? `${battle.teams[0].name} wins` : value === "team-b" ? `${battle.teams[1].name} wins` : value === "draw" ? "Draw" : value === "runtime-error" ? "Runtime error" : "Stalemate";
    };
    const applyEffects = (owner, ruleName, ruleKind, effects, target, source, round, turn, chainIndex) => {
      const context = { self: owner, target, source };
      for (const effect of effects) {
        const recipient = effect.who === "self" ? owner : effect.who === "target" ? target : source;
        if (!recipient) throw new Error(`No ${effect.who} unit is available for ${owner.label}.${ruleName}.`);
        const effectLabel = effect.kind === "modify" ? `modify ${effect.stat} ${effect.amount} to ${effect.who}` : `${effect.kind} ${effect.who}`;
        let stat;
        let beforeValue;
        let afterValue;
        if (effect.kind === "modify") {
          const beforeStat = recipient.stats[effect.stat];
          if (beforeStat === void 0) throw new Error(`${recipient.label} does not declare stat \u201C${effect.stat}\u201D.`);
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
          if (beforeVital === void 0) throw new Error(`${recipient.label} does not declare the vital stat \u201C${vital}\u201D.`);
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
          label: ruleKind === "passive" ? `${owner.label}.${ruleName} fires` : `${owner.label} \xB7 ${ruleName}`,
          description: `${effectLabel}${stat && beforeValue !== void 0 && afterValue !== void 0 ? ` \xB7 ${recipient.label} ${stat} ${beforeValue} \u2192 ${afterValue}` : ""}`,
          source: owner.label,
          target: recipient.label,
          stat,
          before: beforeValue,
          after: afterValue,
          chainIndex
        }, events);
      }
    };
    const actionOrder = (living) => {
      const groups = /* @__PURE__ */ new Map();
      for (const unit of living) {
        const score = initiative ? getStat(unit, initiative) ?? 0 : 0;
        (groups.get(score) ?? (groups.set(score, []), groups.get(score))).push(unit);
      }
      return [...groups.entries()].sort(([left], [right]) => right - left).flatMap(([, group]) => shuffle(group, random));
    };
    const resolveQueue = (round, turn) => {
      let processed = 0;
      while (queue.length && processed < CHAIN_LIMIT) {
        const queued = queue.shift();
        processed += 1;
        const candidates = queued.target.definition.passives.filter((passive) => {
          if (passive.event !== queued.kind) return false;
          const key = `${queued.target.id}:${passive.name}`;
          if (passive.limit !== void 0 && (limitCounts.get(key) ?? 0) >= passive.limit) return false;
          return !passive.when || evaluateCondition(passive.when, {
            self: queued.target,
            target: queued.target,
            source: queued.source
          });
        });
        const ordered = orderPassives(candidates, policy, lastFired, queued.target.id);
        for (const passive of ordered) {
          const key = `${queued.target.id}:${passive.name}`;
          if (passive.limit !== void 0 && (limitCounts.get(key) ?? 0) >= passive.limit) continue;
          if (passive.when && !evaluateCondition(passive.when, {
            self: queued.target,
            target: queued.target,
            source: queued.source
          })) continue;
          if (passive.limit !== void 0) limitCounts.set(key, (limitCounts.get(key) ?? 0) + 1);
          lastFired.set(`${queued.target.id}.${passive.name}`, activationClock++);
          makeBattleEvent({
            round,
            turn,
            kind: "passive",
            label: `${queued.kind}(${queued.target.label}) \u2192 ${passive.name}`,
            description: `Triggered by ${queued.source.label}${passive.when ? " \xB7 condition matched" : ""}${passive.limit !== void 0 ? ` \xB7 limit ${limitCounts.get(key)}/${passive.limit}` : ""}`,
            source: queued.source.label,
            target: queued.target.label,
            chainIndex: processed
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
            processed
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
          chainIndex: CHAIN_LIMIT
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
          const context = { self: actor, target };
          const ability = [...actor.definition.abilities].sort((left, right) => right.priority - left.priority || left.declarationOrder - right.declarationOrder).find((candidate) => !candidate.unlock || evaluateCondition(candidate.unlock, context));
          if (ability) {
            makeBattleEvent({
              round: rounds,
              turn: turnCount,
              kind: "action",
              label: `${actor.label} uses ${ability.name}`,
              description: `Ability \xB7 priority ${ability.priority}`,
              source: actor.label,
              target: target.label
            }, events);
            applyEffects(actor, ability.name, "action", ability.effects, target, void 0, rounds, turnCount);
          } else if (attack) {
            const damage = actor.stats[attack];
            if (damage === void 0) throw new Error(`${actor.label} does not declare attack stat \u201C${attack}\u201D.`);
            makeBattleEvent({
              round: rounds,
              turn: turnCount,
              kind: "action",
              label: `${actor.label} attacks ${target.label}`,
              description: `Basic attack \xB7 ${damage} ${vital} damage`,
              source: actor.label,
              target: target.label
            }, events);
            applyEffects(
              actor,
              "basic attack",
              "action",
              [{ kind: "deal", amount: { type: "number", raw: String(Math.max(0, damage)), decimal: false, line: 1, column: 1 }, who: "target", line: 1, column: 1 }],
              target,
              void 0,
              rounds,
              turnCount
            );
          } else {
            makeBattleEvent({
              round: rounds,
              turn: turnCount,
              kind: "action",
              label: `${actor.label} passes`,
              description: "No unlocked ability or engine attack role is available.",
              source: actor.label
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
        description: runtimeError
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
      runtimeError
    };
  }
  function simulateBattle(source, battleName) {
    const program = parseDunMa(source);
    const battle = resolveBattle(program, battleName);
    const diagnostics = semanticDiagnostics(program, battle?.name ?? battleName);
    if (!battle && !hasErrors(diagnostics)) {
      diagnostics.push(makeDiagnostic(
        "error",
        "SEM-025",
        "Declare a battle before running a simulation.",
        { line: 1, column: 1 }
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
        battle: null
      };
    }
  }

  // ../Educ/Dunma/DunMa-IDE/src/core/samples.ts
  var SAMPLE_PROGRAM = `engine { vital: hp; initiative: spd; attack: atk; }
policy { order: priority, specific, declared; }

unit Knight {
    stat hp = 40;
    stat atk = 12;
    stat def = 5;
    stat spd = 6;
    passive Thorns on damaged limit 1 per turn {
        deal 2 to source;
    }
    ability Rally unlock when self.hp < 15 priority 2 {
        modify atk 4 to self;
    }
    ability Smash priority 1 {
        deal self.atk - target.def to target;
    }
}

unit Goblin {
    stat hp = 18;
    stat atk = 7;
    stat def = 2;
    stat spd = 8;
}

battle Skirmish {
    team A: Knight;
    team B: Goblin, Goblin;
    seed 42;
}

check Skirmish cycles;
run Skirmish;
`;
  var CINDER_BOSS_PROGRAM = `// Cinderfall - a boss encounter for the DunMa engine.
// Party A (player): Kael the Ember Knight, Lyra the Pyromancer, Sera the Ash Mender.
// Party B (rules AI): Cinder, the Ashen Tyrant, and a Cinder Wisp.
// Every fighter has two mechanics, so each turn is a small decision.
engine { vital: hp; initiative: spd; attack: atk; }
policy { order: priority, specific, declared; }

unit Kael {
    stat hp = 64;
    stat atk = 9;
    stat def = 6;
    stat spd = 5;
    // Every hit hardens his plate; at low health he patches himself once per turn.
    passive KindledGuard on damaged limit 1 per turn {
        modify def 2 to self;
    }
    passive LastStand on damaged when self.hp < 18 limit 1 per turn {
        heal 7 to self;
    }
    ability ShieldBash priority 1 {
        deal self.atk - target.def to target;
        modify def -1 to target;
    }
    ability Rally unlock when self.hp < 30 priority 2 {
        heal 5 to self;
        modify atk 3 to self;
    }
}

unit Lyra {
    stat hp = 42;
    stat atk = 14;
    stat def = 2;
    stat spd = 7;
    // Retaliation burns the attacker; pain also stokes her damage.
    passive Backdraft on damaged limit 1 per turn {
        deal 3 to source;
    }
    passive Overheat on damaged limit 1 per turn {
        modify atk 2 to self;
    }
    ability Fireball priority 1 {
        deal self.atk + 2 to target;
    }
    ability Combustion unlock when target.hp < 16 priority 3 {
        deal self.atk + 5 to target;
    }
}

unit Sera {
    stat hp = 50;
    stat atk = 6;
    stat def = 3;
    stat spd = 6;
    // Her own healing echoes back as extra restoration.
    passive Fervor on healed limit 1 per turn {
        heal 2 to source;
    }
    passive Resolve on damaged when self.hp < 20 limit 1 per turn {
        heal 4 to self;
    }
    ability Mend priority 1 {
        heal 6 to self;
    }
    ability Blessing unlock when self.hp < 32 priority 2 {
        heal 4 to self;
        modify def 3 to self;
    }
}

unit Cinder {
    stat hp = 120;
    stat atk = 13;
    stat def = 4;
    stat spd = 4;
    // The Tyrant knits embers back together, burns attackers and grows angrier.
    passive EmberRegrowth on damaged limit 1 per turn {
        heal 3 to self;
    }
    passive MoltenRetort on damaged limit 1 per turn {
        deal 3 to source;
    }
    passive AshenFury on damaged when self.hp < 60 limit 1 per turn {
        modify atk 4 to self;
    }
    ability CinderLash priority 1 {
        deal self.atk to target;
    }
    ability Ashfall unlock when self.hp < 45 priority 3 {
        deal self.atk + 4 to target;
        modify def -2 to target;
    }
    ability Cinderstorm unlock when self.hp < 30 priority 4 {
        deal self.atk + 6 to target;
        heal 4 to self;
    }
}

unit Wisp {
    stat hp = 26;
    stat atk = 8;
    stat def = 1;
    stat spd = 9;
    // The wisp sears whoever strikes it and bursts when it finally dies.
    passive Sear on damaged limit 2 per turn {
        deal 2 to source;
    }
    passive EmberBurst on defeated {
        deal 5 to source;
    }
    ability Scorch priority 1 {
        deal self.atk - target.def to target;
    }
}

battle Cinderfall {
    team A: Kael, Lyra, Sera;
    team B: Cinder, Wisp;
    seed 7;
}

run Cinderfall;
`;
  var ASHEN_CRUCIBLE_PROGRAM = `// Ashen Crucible - a big boss that brands the party with searing embers.
// Party A is three healers, each surviving the burn a different way.
//
// Damage over time: Pyraxis' EmberCrown brands whoever strikes him, and a
// branded healer takes burn damage whenever their kit ticks (heal or hit).
engine { vital: hp; initiative: spd; attack: atk; }
policy { order: priority, specific, declared; }

unit Pyraxis {
    stat hp = 170;
    stat atk = 11;
    stat def = 4;
    stat spd = 5;
    stat burn = 0;
    // The Tyrant's embers cling to attackers, and he mends as he is struck.
    passive EmberCrown on damaged limit 1 per turn {
        modify burn 1 to source;
    }
    passive MoltenHeart on damaged limit 1 per turn {
        heal 2 to self;
    }
    passive AshenFury on damaged when self.hp < 90 limit 1 per turn {
        modify atk 3 to self;
    }
    passive WrathOfAsh on damaged when self.hp < 60 limit 1 per turn {
        deal 6 to source;
    }
    // Every strike feeds the brand, and the brand feeds the strike.
    ability Sear priority 1 {
        deal self.atk to target;
        modify burn 1 to target;
    }
    ability Pyre unlock when self.hp < 130 priority 2 {
        deal self.atk + target.burn to target;
        modify burn 1 to target;
    }
    ability Cataclysm unlock when self.hp < 60 priority 3 {
        deal self.atk + target.burn + 4 to target;
        modify burn 2 to target;
    }
}

unit Mavra {
    stat hp = 44;
    stat atk = 9;
    stat def = 2;
    stat spd = 7;
    stat burn = 0;
    stat charge = 0;
    // Pain and embers stoke her charge; every point of harm becomes fuel.
    passive Overflow on damaged limit 1 per turn {
        modify charge 2 to self;
    }
    passive Smolder on damaged when self.burn > 0 limit 1 per turn {
        deal self.burn to self;
        modify charge 1 to self;
    }
    // The more force she channels, the bigger the mending she releases.
    passive EmberSurge on damaged when self.charge >= 8 limit 1 per turn {
        heal self.charge to self;
        modify charge -4 to self;
    }
    ability SiphonLash priority 1 {
        deal self.atk + self.charge * 2 to target;
        modify charge 2 to self;
    }
}

unit Ione {
    stat hp = 38;
    stat atk = 6;
    stat def = 3;
    stat spd = 6;
    stat burn = 0;
    stat grace = 0;
    // Healing that reaches her echoes back as a blessing on its source.
    passive Resonance on healed limit 1 per turn {
        modify grace 2 to self;
        modify atk 1 to source;
        heal 1 to source;
    }
    passive Purge on healed when self.burn > 0 limit 1 per turn {
        deal self.burn to self;
        modify grace 1 to self;
    }
    ability Benediction priority 1 {
        heal 5 to self;
    }
    ability Sanctum unlock when self.grace >= 6 priority 2 {
        heal 6 to self;
        modify def 2 to self;
        modify grace -4 to self;
    }
}

unit Vess {
    stat hp = 46;
    stat atk = 8;
    stat def = 4;
    stat spd = 8;
    stat burn = 0;
    // Her hide hardens, and shedding the burn reshapes her.
    passive SkinShift on damaged limit 1 per turn {
        modify def 1 to self;
    }
    passive Carapace on damaged limit 1 per turn {
        heal self.def to self;
    }
    passive Shed on healed when self.burn > 0 limit 1 per turn {
        deal self.burn to self;
        heal 2 to self;
    }
    // HP thresholds swap her moveset, chameleon-style.
    ability VenomSpit priority 1 {
        deal self.atk + 3 to target;
        modify burn 2 to target;
    }
    ability Molt unlock when self.hp < 20 priority 2 {
        heal 6 to self;
        modify def 3 to self;
    }
    ability LastResort unlock when self.hp < 10 priority 3 {
        deal self.atk + 8 to target;
        heal 4 to self;
    }
}

battle AshenCrucible {
    team A: Mavra, Ione, Vess;
    team B: Pyraxis;
    seed 77;
}

run AshenCrucible;
`;
  var CYCLE_DEMO_PROGRAM = `engine { vital: hp; initiative: spd; attack: atk; }

unit Knight {
  stat hp = 40;
  stat atk = 12;
  stat spd = 6;
  passive Thorns on damaged { deal 2 to source; }
  passive Mend on damaged { heal 2 to self; }
}

battle Duel {
  team A: Knight;
  team B: Knight;
  seed 42;
}

check Duel cycles;
run Duel;
`;
  return __toCommonJS(core_exports);
})();
