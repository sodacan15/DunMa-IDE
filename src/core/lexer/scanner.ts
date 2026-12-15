import type { DunMaDiagnostic } from "../types";
import { type Token, type SourceLocation, isLetter, isDigit, isWordTail, diagnostic, SPECIAL_WORDS, KEYWORDS, RESERVED_WORDS, LOGICAL_WORDS } from "./tokens";

export function scanDunMa(source: string): { tokens: Token[]; diagnostics: DunMaDiagnostic[] } {
  const tokens: Token[] = [];
  const diagnostics: DunMaDiagnostic[] = [];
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

  const push = (kind: Token["kind"], value: string, location: SourceLocation) => {
    tokens.push({ kind, value, ...location });
  };

  while (index < source.length) {
    const char = peek()!;
    if (char === " " || char === "\t" || char === "\r" || char === "\n") {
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
      let kind: Token["kind"] = "integer";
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
          kind === "decimal"
            ? "Malformed decimal constant. Use digits, a decimal point, and up to 6 fractional digits."
            : "Malformed integer constant. Integers must be between 0 and 2147483647.",
          location,
        ));
      } else {
        push(kind, value, location);
      }
      continue;
    }

    if (char === "\"") {
      let value = advance();
      let closed = false;
      let invalidEscape = false;
      let contentLength = 0;
      while (index < source.length && peek() !== "\n" && peek() !== "\r") {
        const current = advance();
        value += current;
        if (current === "\"") {
          closed = true;
          break;
        }
        if (current === "\\") {
          const escaped = peek();
          if (escaped === undefined || !["\"", "\\", "n", "t"].includes(escaped)) {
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
          !closed
            ? "Unterminated string constant."
            : invalidEscape
              ? "Invalid string escape. Use \\\", \\\\, \\\\n, or \\\\t."
              : "String constants may contain at most 80 characters.",
          location,
        ));
      } else {
        push("word", value, location);
      }
      continue;
    }

    if (char === "_" ) {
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
    diagnostics.push(diagnostic("error", "LEX-001", `Character “${char}” is not valid in DunMa source.`, location));
  }

  tokens.push({ kind: "eof", value: "end of file", line, column });
  return { tokens, diagnostics };
}
