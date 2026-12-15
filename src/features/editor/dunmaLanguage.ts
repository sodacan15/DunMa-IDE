/**
 * Syntax highlighting + brace folding for DunMa.
 * The highlighter uses the same keyword tables as the core lexer so the
 * editor colours exactly what the scanner recognises.
 */
import { HighlightStyle, StreamLanguage, foldService } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { KEYWORDS, LOGICAL_WORDS, RESERVED_WORDS } from "../../core";

const EVENTS = new Set(["damaged", "healed", "defeated", "attacked", "turn_start", "turn_end"]);
const REFS = new Set(["self", "target", "source", "enemies", "allies", "it"]);

export const dunmaLanguage = StreamLanguage.define<{ inBlockComment: boolean; propertyNext: boolean }>({
  name: "dunma",
  startState: () => ({ inBlockComment: false, propertyNext: false }),
  token(stream, state) {
    if (state.inBlockComment) {
      if (stream.match(/.*?\*\//)) state.inBlockComment = false;
      else stream.skipToEnd();
      return "comment";
    }
    if (stream.eatSpace()) return null;
    if (stream.match("//")) { stream.skipToEnd(); return "comment"; }
    if (stream.match("/*")) {
      state.inBlockComment = !stream.match(/.*?\*\//);
      if (state.inBlockComment) stream.skipToEnd();
      return "comment";
    }
    if (stream.match(/"(?:\\.|[^"\\])*"/)) return "string";
    if (stream.match(/\d+(?:\.\d+)?/)) return "number";
    if (stream.match(/[A-Za-z][A-Za-z0-9_]*/)) {
      const word = stream.current();
      if (state.propertyNext) { state.propertyNext = false; return "propertyName"; }
      if (REFS.has(word)) return "atom";
      if (EVENTS.has(word)) return "typeName";
      if (word === "true" || word === "false") return "bool";
      if (KEYWORDS.has(word) || RESERVED_WORDS.has(word) || LOGICAL_WORDS.has(word)) return "keyword";
      return "variableName";
    }
    if (stream.match(/<=|>=|==|!=/)) return "operator";
    if (stream.match(/[{}()[\];,:.]/)) {
      state.propertyNext = stream.current() === ".";
      return "punctuation";
    }
    if (stream.match(/[+\-*/%^<>=!]/)) return "operator";
    stream.next();
    state.propertyNext = false;
    return "invalid";
  },
  languageData: { commentTokens: { line: "//", block: { open: "/*", close: "*/" } }, closeBrackets: { brackets: ["(", "[", "{", '"'] } },
});

/** NetBeans inspired palette, driven by theme variables from styles/ide.css. */
export const dunmaHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: "var(--tok-keyword)", fontWeight: "600" },
  { tag: tags.variableName, color: "var(--tok-variable)" },
  { tag: tags.propertyName, color: "var(--tok-property)" },
  { tag: tags.number, color: "var(--tok-number)" },
  { tag: tags.operator, color: "var(--tok-operator)" },
  { tag: tags.punctuation, color: "var(--tok-punctuation)" },
  { tag: tags.comment, color: "var(--tok-comment)", fontStyle: "italic" },
  { tag: tags.string, color: "var(--tok-string)" },
  { tag: tags.typeName, color: "var(--tok-type)" },
  { tag: tags.atom, color: "var(--tok-atom)" },
  { tag: tags.bool, color: "var(--tok-bool)" },
  { tag: tags.invalid, color: "var(--tok-invalid)", textDecoration: "underline wavy" },
]);

/** Fold any line that opens a `{` block until its matching `}`. */
export const braceFolding = foldService.of((state, lineStart, lineEnd) => {
  const text = state.doc.sliceString(lineStart, lineEnd);
  const open = text.lastIndexOf("{");
  if (open < 0 || text.indexOf("}", open) > -1) return null;
  let depth = 0;
  const doc = state.doc.toString();
  for (let i = lineStart + open; i < doc.length; i++) {
    if (doc[i] === "{") depth++;
    else if (doc[i] === "}" && --depth === 0) {
      if (state.doc.lineAt(i).number === state.doc.lineAt(lineStart).number) return null;
      return { from: lineStart + open + 1, to: i };
    }
  }
  return null;
});
