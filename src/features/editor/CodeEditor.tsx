/**
 * Source code editor (CodeMirror 6).
 * Line numbers, syntax highlighting, auto-indent, bracket matching/closing,
 * code folding, search (Ctrl+F), autocomplete, hover docs, live lint and a
 * breakpoint gutter. One instance per open tab (keyed by file path).
 */
import { useEffect, useRef } from "react";
import { EditorState, type Extension } from "@codemirror/state";
import { bracketMatching, foldGutter, foldKeymap, indentOnInput, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { closeBrackets, closeBracketsKeymap, completionKeymap } from "@codemirror/autocomplete";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { lintGutter, lintKeymap } from "@codemirror/lint";
import { EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from "@codemirror/view";
import { braceFolding, dunmaHighlight, dunmaLanguage } from "./dunmaLanguage";
import { breakpointGutter, setBreakpointsEffect, setExecLineEffect } from "./breakpoints";
import { dunmaCompletion, dunmaLinter, hoverDocs } from "../completion/completion";
import type { DunMaDiagnostic } from "../../core";
import type { Snippet } from "../extensions/registry";

export interface CodeEditorProps {
  path: string;
  value: string;
  onChange: (value: string) => void;
  onCursor?: (line: number, column: number, selection: { fromLine: number; toLine: number; text: string }) => void;
  editorRef?: { current: EditorView | null };
  breakpoints?: number[];
  execLine?: number | null;
  onToggleBreakpoint?: (line: number) => void;
  wordWrap?: boolean;
  snippets?: Snippet[];
  lintRules?: ((src: string) => DunMaDiagnostic[])[];
  theme?: "dark" | "light";
}

const editorTheme = (mode: "dark" | "light") => EditorView.theme(
  {
    "&": { height: "100%", backgroundColor: "var(--nb-editor-bg)", color: "var(--nb-editor-text)", fontSize: "13px" },
    ".cm-scroller": { fontFamily: "var(--nb-mono)", lineHeight: "1.6" },
    ".cm-content": { caretColor: "var(--nb-editor-caret)", padding: "6px 0" },
    ".cm-gutters": { backgroundColor: "var(--nb-gutter-bg)", color: "var(--nb-gutter-text)", borderRight: "1px solid var(--nb-editor-border)" },
    ".cm-activeLine": { backgroundColor: "var(--nb-editor-active)" },
    ".cm-activeLineGutter": { backgroundColor: "var(--nb-editor-active)", color: "var(--nb-editor-text)" },
    "&.cm-focused": { outline: "none" },
    ".cm-cursor": { borderLeftColor: "var(--nb-editor-caret)" },
    ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": { backgroundColor: "var(--nb-editor-selection) !important" },
    ".cm-matchingBracket": { backgroundColor: "var(--nb-match-bg)", outline: "1px solid var(--nb-match-border)" },
    ".cm-foldGutter span": { color: "var(--nb-gutter-text)", padding: "0 3px" },
    ".cm-tooltip": { backgroundColor: "var(--nb-tooltip-bg)", border: "1px solid var(--nb-tooltip-border)", color: "var(--nb-text)" },
    ".cm-tooltip-autocomplete ul li[aria-selected]": { backgroundColor: "var(--nb-select)", color: "#fff" },
    ".cm-panels": { backgroundColor: "var(--nb-panel-2)", color: "var(--nb-text)" },
  },
  { dark: mode === "dark" },
);

export function CodeEditor(props: CodeEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const isDunMa = props.path.endsWith(".dunma");

  useEffect(() => {
    if (!host.current) return;
    const extensions: Extension[] = [
      lineNumbers(),
      foldGutter(),
      highlightActiveLineGutter(),
      drawSelection(),
      history(),
      indentOnInput(),
      bracketMatching(),
      closeBrackets(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      EditorState.tabSize.of(4),
      indentUnit.of("    "),
      keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap, ...completionKeymap, ...lintKeymap, indentWithTab]),
      editorTheme(props.theme ?? "dark"),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) latest.current.onChange(u.state.doc.toString());
        if (u.selectionSet || u.docChanged) {
          const sel = u.state.selection.main;
          const line = u.state.doc.lineAt(sel.head);
          latest.current.onCursor?.(line.number, sel.head - line.from + 1, {
            fromLine: u.state.doc.lineAt(sel.from).number,
            toLine: u.state.doc.lineAt(sel.to).number,
            text: u.state.sliceDoc(sel.from, sel.to),
          });
        }
      }),
    ];
    if (latest.current.wordWrap) extensions.push(EditorView.lineWrapping);
    if (isDunMa) {
      extensions.push(
        dunmaLanguage,
        syntaxHighlighting(dunmaHighlight),
        braceFolding,
        breakpointGutter((line) => latest.current.onToggleBreakpoint?.(line)),
        dunmaCompletion(() => latest.current.snippets ?? []),
        hoverDocs,
        dunmaLinter(() => latest.current.lintRules ?? []),
        lintGutter(),
      );
    }
    const view = new EditorView({ state: EditorState.create({ doc: latest.current.value, extensions }), parent: host.current });
    viewRef.current = view;
    if (props.editorRef) props.editorRef.current = view;
    view.dispatch({ effects: [setBreakpointsEffect.of(latest.current.breakpoints ?? [])] });
    return () => {
      if (props.editorRef?.current === view) props.editorRef.current = null;
      view.destroy();
    };
    // Editor is rebuilt only when the file, wrapping mode or theme changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.path, props.wordWrap, props.theme]);

  useEffect(() => {
    const view = viewRef.current;
    if (view && view.state.doc.toString() !== props.value) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: props.value } });
    }
  }, [props.value]);

  useEffect(() => {
    if (!isDunMa) return;
    viewRef.current?.dispatch({ effects: setBreakpointsEffect.of(props.breakpoints ?? []) });
  }, [props.breakpoints, isDunMa]);

  useEffect(() => {
    if (!isDunMa || !viewRef.current) return;
    const view = viewRef.current;
    const effects = [setExecLineEffect.of(props.execLine ?? null)];
    if (props.execLine && props.execLine <= view.state.doc.lines) {
      view.dispatch({ effects: [...effects, EditorView.scrollIntoView(view.state.doc.line(props.execLine).from, { y: "center" })] });
    } else view.dispatch({ effects });
  }, [props.execLine, isDunMa]);

  return <div className="nb-editor-host" ref={host} />;
}
