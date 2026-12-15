/**
 * DunMa IDE — application shell.
 * Wires the workspace state to every feature module and lays them out in a
 * NetBeans-style window system:
 *
 *   ┌ menu bar ───────────────────────────────────────────────┐
 *   ├ toolbar ────────────────────────────────────────────────┤
 *   │ Projects   │ editor tabs (code / Entity Profiles / Play) │
 *   │ Navigator  │                                             │
 *   │            ├ Output · Problems · Lexical · Terminal ·    │
 *   │            │ Debugger · Test Results · Versioning        │
 *   ├ status bar ─────────────────────────────────────────────┤
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { EditorView } from "@codemirror/view";
import {
  FilePlus2, FolderOpen, Save, SaveAll, Undo2, Redo2, Hammer, Brush, Play, Bug, ShieldCheck, Activity, Sparkles, FlaskConical,
  StepForward, ArrowDownToLine, ArrowUpFromLine, FastForward, Square, Puzzle, Users, Gamepad2, FileCode2, Terminal, AlertCircle,
  ListTree, GitBranch, TerminalSquare, Braces, Package, Sun, Moon, Palette,
} from "lucide-react";
import { redo, undo } from "@codemirror/commands";
import { openSearchPanel } from "@codemirror/search";
import { validateProgram, parseDunMa } from "../core";
import { useWorkspace } from "./useWorkspace";
import { MenuBar, type Menu } from "../shell/MenuBar";
import { DunmaLogo } from "../shell/Logo";
import { UserGuide } from "../shell/UserGuide";
import { Dialog, TabStrip, ToolButton, ToolSep } from "../shell/Chrome";
import { CodeEditor } from "../features/editor/CodeEditor";
import { ProjectsPanel, NavigatorPanel } from "../features/explorer/ProjectsPanel";
import { deletePath, fileName, readConfig, renamePath, sourceFiles } from "../features/explorer/vfs";
import { OutputPanel, ProblemsPanel, LexicalAnalyzerPanel, type Problem } from "../features/compiler/OutputPanels";
import { SemanticAnalyzerPanel, SyntaxAnalyzerPanel } from "../features/compiler/AnalyzerPanels";
import { checkFile, compileFile, listBattles, out, runFile, type OutputLine } from "../features/compiler/compiler";
import * as buildSystem from "../features/build/buildSystem";
import { DebuggerPanel } from "../features/debugger/DebuggerPanel";
import { continueToBreakpoint, startSession, stepBack, stepOut, stepOver, type DebugSession } from "../features/debugger/debugSession";
import { runTests, type TestReport } from "../features/testing/testRunner";
import { TestResultsPanel } from "../features/testing/TestResultsPanel";
import { GitPanel } from "../features/vcs/GitPanel";
import { status as gitStatus, initRepo, push as pushRepo } from "../features/vcs/git";
import { TerminalPanel } from "../features/terminal/TerminalPanel";
import type { IdeShellContext } from "../features/terminal/shell";
import { formatSource } from "../features/refactor/refactor";
import { ExtractAbilityDialog, PromptDialog, RenameDialog } from "../features/refactor/RefactorDialogs";
import { PluginsDialog } from "../features/extensions/PluginsDialog";
import { activeExtensions } from "../features/extensions/registry";
import { EntityExplorer } from "../features/entities/EntityExplorer";
import { SimulatedPlay } from "../features/play/SimulatedPlay";

type BottomTab = "output" | "problems" | "analyzers" | "terminal" | "debugger" | "tests" | "git";
type AnalyzerTab = "lexer" | "syntax" | "semantics";
type DialogState =
  | { kind: "rename"; symbol: string }
  | { kind: "extract" }
  | { kind: "plugins" }
  | { kind: "about" }
  | { kind: "guide" }
  | { kind: "shortcuts" }
  | { kind: "prompt"; title: string; label: string; initial: string; submit: (v: string) => void }
  | null;

const ENTITIES = "@entities";
const PLAY = "@play";
const SKINS = ["default", "ocean", "forest", "violet", "rose"] as const;
const skinLabel = (skin: string) => skin.charAt(0).toUpperCase() + skin.slice(1);

export default function App() {
  const { state, update, reset } = useWorkspace();
  const { files, openTabs, activeTab, breakpoints, repo } = state;
  const config = readConfig(files);
  const [output, setOutput] = useState<OutputLine[]>([]);
  const [bottomTab, setBottomTab] = useState<BottomTab>("output");
  const [analyzerTab, setAnalyzerTab] = useState<AnalyzerTab>("lexer");
  const [cursor, setCursor] = useState({ line: 1, column: 1, fromLine: 1, toLine: 1, text: "" });
  const [dialog, setDialog] = useState<DialogState>(null);
  const [debug, setDebug] = useState<DebugSession | null>(null);
  const [tests, setTests] = useState<TestReport | null>(null);
  const [toast, setToast] = useState<{ msg: string; error?: boolean } | null>(null);
  const [battle, setBattle] = useState("");
  const [disabledRules, setDisabledRules] = useState<string[]>([]);
  const [pendingJump, setPendingJump] = useState<{ line: number; col: number } | null>(null);
  const editorRef = useRef<EditorView | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const leftRef = useRef<HTMLElement>(null);
  const focusRef = useRef<{ left: boolean; bottom: boolean } | null>(null);

  const exts = activeExtensions(state.extensions);
  const snippets = useMemo(() => exts.flatMap((e) => e.snippets ?? []), [state.extensions]);
  const lintRules = useMemo(() => exts.flatMap((e) => (e.lint ? [e.lint] : [])), [state.extensions]);
  const wordWrap = exts.some((e) => e.editor?.wordWrap);
  const formatOnSave = exts.some((e) => e.editor?.formatOnSave);
  const themeVars = Object.assign({}, ...exts.map((e) => e.theme ?? {})) as React.CSSProperties;

  // The DunMa file that Entity Profiles / Simulated Play / Run act on.
  const [focusFile, setFocusFile] = useState(config.main);
  useEffect(() => { if (activeTab.endsWith(".dunma")) setFocusFile(activeTab); }, [activeTab]);
  const runTarget = files[focusFile] !== undefined ? focusFile : sourceFiles(files)[0] ?? "";
  const runSource = files[runTarget] ?? "";
  const battles = useMemo(() => listBattles(runSource), [runSource]);
  useEffect(() => { if (!battles.includes(battle)) setBattle(battles[0] ?? ""); }, [battles, battle]);

  const notify = useCallback((msg: string, error?: boolean) => setToast({ msg, error }), []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2600); return () => clearTimeout(t); }, [toast]);

  const print = (lines: OutputLine[], tab: BottomTab = "output") => {
    setOutput((o) => [...o.slice(-1500), ...lines]);
    setBottomTab(tab);
    update((s) => ({ layout: { ...s.layout, bottom: true } }));
  };

  // ── files & tabs ──────────────────────────────────────────────
  const setFiles = (next: typeof files) => update((s) => ({
    files: next,
    openTabs: s.openTabs.filter((t) => t.startsWith("@") || t in next),
    activeTab: s.activeTab.startsWith("@") || s.activeTab in next ? s.activeTab : (s.openTabs.find((t) => t in next) ?? ENTITIES),
  }));
  const openFile = (path: string, jump?: { line: number; col: number }) => {
    update((s) => ({ openTabs: s.openTabs.includes(path) ? s.openTabs : [...s.openTabs, path], activeTab: path }));
    if (jump) setPendingJump(jump);
  };
  const closeTab = (path: string) => update((s) => {
    const tabs = s.openTabs.filter((t) => t !== path);
    const idx = s.openTabs.indexOf(path);
    return { openTabs: tabs, activeTab: s.activeTab === path ? tabs[Math.max(0, idx - 1)] ?? "" : s.activeTab };
  });
  const editFile = (path: string, content: string) => update((s) => ({ files: { ...s.files, [path]: content } }));
  const isDirty = (p: string) => state.saved[p] !== files[p];
  const save = (path = activeTab) => {
    if (!(path in files)) return;
    let content = files[path];
    if (formatOnSave && path.endsWith(".dunma")) content = formatSource(content);
    update((s) => ({ files: { ...s.files, [path]: content }, saved: { ...s.saved, [path]: content } }));
    notify(`Saved ${fileName(path)}`);
  };
  const saveAll = () => { update((s) => ({ saved: { ...s.files } })); notify("All files saved."); };

  useEffect(() => {
    if (!pendingJump || !editorRef.current) return;
    const view = editorRef.current;
    const line = view.state.doc.line(Math.min(Math.max(1, pendingJump.line), view.state.doc.lines));
    view.focus();
    view.dispatch({ selection: { anchor: Math.min(line.from + pendingJump.col - 1, line.to) }, scrollIntoView: true });
    setPendingJump(null);
  });

  const jump = (file: string, line: number, col = 1) => openFile(file, { line, col });

  const download = (name: string, content: string) => {
    const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    a.click();
    URL.revokeObjectURL(url);
  };

  const importFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    const next = { ...files };
    for (const f of Array.from(list)) {
      const text = await f.text();
      if (f.name.endsWith(".dunmaproj.json")) {
        try { const proj = JSON.parse(text); update({ files: proj.files, saved: proj.files, openTabs: [readConfig(proj.files).main], activeTab: readConfig(proj.files).main, repo: initRepo(proj.files), breakpoints: {} }); notify(`Opened project ${f.name}`); } catch { notify("Invalid project file.", true); }
        if (importRef.current) importRef.current.value = "";
        return;
      }
      next[`${f.name.endsWith(".dtest") ? config.testDir : config.sourceDir}/${f.name}`] = text;
    }
    setFiles(next);
    notify(`Imported ${list.length} file(s).`);
    if (importRef.current) importRef.current.value = "";
  };

  // ── compiler / build / run / test ────────────────────────────
  const compileActive = () => { if (runTarget) print(compileFile(runTarget, runSource).lines); };
  const check = (kind: "cycles" | "conflicts") => runTarget && print(checkFile(runTarget, runSource, kind, battle || undefined).lines);
  const checkProject = () => {
    const sources = sourceFiles(files);
    const lines: OutputLine[] = [out(`Checking ${sources.length} source file(s)…`, "head")];
    let errors = 0;
    let warnings = 0;
    let analysisFindings = 0;
    for (const file of sources) {
      const validation = validateProgram(files[file]);
      const diagnostics = validation.diagnostics;
      const fileErrors = diagnostics.filter((d) => d.severity === "error").length;
      const fileWarnings = diagnostics.filter((d) => d.severity === "warning").length;
      errors += fileErrors;
      warnings += fileWarnings;
      lines.push(out(`${file} · ${fileErrors} error(s) · ${fileWarnings} warning(s)`, fileErrors ? "error" : fileWarnings ? "warn" : "success"));
      for (const d of diagnostics) lines.push(out(`${d.code}  line ${d.line}:${d.column}  ${d.message}`, d.severity === "error" ? "error" : d.severity === "warning" ? "warn" : "muted"));
      const program = parseDunMa(files[file]);
      for (const entry of program.battles) {
        for (const kind of ["cycles", "conflicts"] as const) {
          const report = checkFile(file, files[file], kind, entry.name);
          const findings = report.lines.filter((line) => line.level === "warn" || line.level === "error");
          if (findings.length) {
            analysisFindings += findings.length;
            lines.push(out(`${file} · ${entry.name} · ${kind}: ${findings.length} finding(s)`, "warn"));
            lines.push(...findings);
          }
        }
      }
    }
    lines.push(out(`Check complete · ${errors} error(s) · ${warnings} warning(s) · ${analysisFindings} analysis finding(s)`, errors ? "error" : "success"));
    print(lines);
  };
  const run = () => { if (runTarget) print(runFile(runTarget, runSource, battle || undefined).lines); };
  const doBuild = (fn: (f: typeof files) => buildSystem.BuildResult) => { const r = fn(files); setFiles(r.files); print(r.lines); notify(r.ok ? "Build successful" : "Build failed", !r.ok); };
  const cleanBuild = () => { const c = buildSystem.clean(files); const b = buildSystem.build(c.files); setFiles(b.files); print([...c.lines, ...b.lines]); };
  const runAllTests = () => { const r = runTests(files); setTests(r); setBottomTab("tests"); update((s) => ({ layout: { ...s.layout, bottom: true } })); notify(`${r.cases.filter((c) => c.status === "pass").length}/${r.cases.length} tests passed`, r.cases.some((c) => c.status !== "pass")); };

  // ── debugger ─────────────────────────────────────────────────
  const startDebug = () => {
    if (!runTarget) return;
    const s = startSession(runTarget, runSource, battle || undefined);
    const bps = breakpoints[runTarget] ?? [];
    const next = bps.length ? continueToBreakpoint(s, bps) : stepOver(s);
    setDebug(next);
    setBottomTab("debugger");
    update((st) => ({ layout: { ...st.layout, bottom: true } }));
    openFile(runTarget);
    if (s.error) notify(s.error, true);
  };
  const dbg = (fn: (s: DebugSession) => DebugSession) => debug && setDebug(fn(debug));
  const execLine = debug && debug.index >= 0 && activeTab === debug.file ? debug.steps[debug.index]?.line ?? null : null;
  const toggleBreakpoint = (file: string, line: number) => update((s) => {
    const list = s.breakpoints[file] ?? [];
    return { breakpoints: { ...s.breakpoints, [file]: list.includes(line) ? list.filter((l) => l !== line) : [...list, line] } };
  });

  // ── refactor ─────────────────────────────────────────────────
  const wordAtCursor = () => {
    const v = editorRef.current;
    if (!v) return "";
    const range = v.state.wordAt(v.state.selection.main.head);
    return range ? v.state.sliceDoc(range.from, range.to) : "";
  };
  const formatActive = () => { if (activeTab.endsWith(".dunma")) { editFile(activeTab, formatSource(files[activeTab])); notify("Formatted."); } };

  // ── explorer actions ─────────────────────────────────────────
  const explorer = {
    open: (p: string) => openFile(p),
    newFile: (folder: string) => setDialog({ kind: "prompt", title: "New File", label: "File name (e.g. boss.dunma, boss.dtest)", initial: "untitled.dunma", submit: (name) => {
      const path = folder ? `${folder}/${name}` : name;
      if (path in files) return notify("File already exists.", true);
      const body = name.endsWith(".dunma") ? `engine { vital: hp; initiative: spd; attack: atk; }\n\n` : name.endsWith(".dtest") ? `use ${runTarget}\n\ntest valid\n` : "";
      setFiles({ ...files, [path]: body });
      openFile(path);
    } }),
    newFolder: (folder: string) => setDialog({ kind: "prompt", title: "New Folder", label: "Folder name", initial: "folder", submit: (name) => setFiles({ ...files, [`${folder ? folder + "/" : ""}${name}/.keep`]: "" }) }),
    rename: (path: string) => setDialog({ kind: "prompt", title: "Rename", label: "New path", initial: path, submit: (to) => {
      update((s) => ({ files: renamePath(s.files, path, to), saved: renamePath(s.saved, path, to), openTabs: s.openTabs.map((t) => (t === path ? to : t.startsWith(path + "/") ? to + t.slice(path.length) : t)), activeTab: s.activeTab === path ? to : s.activeTab }));
    } }),
    remove: (path: string) => { if (confirm(`Delete ${path}?`)) setFiles(deletePath(files, path)); },
  };

  // ── problems across all source files ─────────────────────────
  const problems: Problem[] = useMemo(() => sourceFiles(files).flatMap((f) => {
    try {
      const base = validateProgram(files[f]).diagnostics;
      const extra = lintRules.flatMap((r) => r(files[f]));
      return [...base, ...extra].map((d) => ({ ...d, file: f }));
    } catch { return []; }
  }), [files, lintRules]);
  const errorCount = problems.filter((p) => p.severity === "error").length;
  const warnCount = problems.filter((p) => p.severity === "warning").length;
  const changes = gitStatus(repo, files);

  const shellCtx: IdeShellContext = {
    files, setFiles, repo, setRepo: (r) => update({ repo: r }),
    build: () => doBuild(buildSystem.build), clean: () => doBuild(buildSystem.clean), packageProject: () => doBuild(buildSystem.packageProject), test: runAllTests, open: openFile,
  };

  // ── keyboard shortcuts (NetBeans defaults) ──────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      const hit = (cond: boolean, fn: () => void) => { if (cond) { e.preventDefault(); fn(); } };
      hit(ctrl && !e.shiftKey && k === "s", () => save());
      hit(ctrl && e.shiftKey && k === "s", saveAll);
      hit(ctrl && k === "n", () => explorer.newFile(config.sourceDir));
      hit(ctrl && k === "o", () => importRef.current?.click());
      hit(ctrl && k === "w", () => activeTab && closeTab(activeTab));
      hit(ctrl && k === "r", () => setDialog({ kind: "rename", symbol: wordAtCursor() }));
      hit(e.altKey && e.shiftKey && k === "f", formatActive);
      hit(ctrl && e.shiftKey && k === "m", toggleFocus);
      hit(e.key === "F6" && !e.altKey && !e.shiftKey, run);
      hit(e.key === "F6" && (e.altKey || e.shiftKey), runAllTests);
      hit(e.key === "F9" && ctrl && e.shiftKey, checkProject);
      hit(e.key === "F9" && !ctrl && !e.shiftKey && !e.altKey, compileActive);
      hit(e.key === "F11" && !e.shiftKey, () => doBuild(buildSystem.build));
      hit(e.key === "F11" && e.shiftKey, cleanBuild);
      hit(ctrl && e.key === "F5", startDebug);
      hit(!ctrl && e.key === "F5" && !e.shiftKey && !!debug, () => dbg((s) => continueToBreakpoint(s, breakpoints[s.file] ?? [])));
      hit(!ctrl && e.key === "F5" && e.shiftKey && !!debug, () => setDebug(null));
      hit(e.key === "F8" && !e.shiftKey && !!debug, () => dbg(stepOver));
      hit(e.key === "F8" && e.shiftKey && !!debug, () => dbg(stepBack));
      hit(ctrl && e.key === "F7" && !!debug, () => dbg(stepOut));
      hit(ctrl && e.key === "Enter", run);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const layout = state.layout;
  const theme = state.theme ?? "dark";
  const skin = state.skin ?? "default";
  const density = state.density ?? "comfortable";
  const leftSplit = layout.leftSplit ?? 0.6;
  const toggleTheme = () => update({ theme: theme === "dark" ? "light" : "dark" });
  const cycleSkin = () => update({ skin: SKINS[(SKINS.indexOf(skin as typeof SKINS[number]) + 1) % SKINS.length] });
  const toggleFocus = () => {
    if (layout.left || layout.bottom) {
      focusRef.current = { left: layout.left, bottom: layout.bottom };
      setLayout({ left: false, bottom: false });
    } else {
      setLayout(focusRef.current ?? { left: true, bottom: true });
      focusRef.current = null;
    }
  };
  const resizeLeftSplit = (delta: number) => {
    const height = leftRef.current?.clientHeight ?? 600;
    update((s) => ({ layout: { ...s.layout, leftSplit: Math.min(0.85, Math.max(0.2, (s.layout.leftSplit ?? 0.6) + delta / height)) } }));
  };
  const setLayout = (p: Partial<typeof layout>) => update((s) => ({ layout: { ...s.layout, ...p } }));
  const openSpecial = (id: string) => update((s) => ({ openTabs: s.openTabs.includes(id) ? s.openTabs : [...s.openTabs, id], activeTab: id }));
  const showBottom = (t: BottomTab) => { setBottomTab(t); setLayout({ bottom: true }); };

  const menus: Menu[] = [
    { label: "File", items: [
      { label: "New File…", shortcut: "Ctrl+N", action: () => explorer.newFile(config.sourceDir) },
      { label: "Open File / Project…", shortcut: "Ctrl+O", action: () => importRef.current?.click() },
      { separator: true },
      { label: "Save", shortcut: "Ctrl+S", action: () => save(), disabled: !(activeTab in files) },
      { label: "Save All", shortcut: "Ctrl+Shift+S", action: saveAll },
      { label: "Export Current File…", action: () => activeTab in files && download(fileName(activeTab), files[activeTab]) },
      { label: "Export Project…", action: () => download(`${config.name}.dunmaproj.json`, JSON.stringify({ format: "dunma-project/1", files }, null, 2)) },
      { separator: true },
      { label: "Close Tab", shortcut: "Ctrl+W", action: () => closeTab(activeTab) },
      { label: "Reset Workspace to Sample Project", action: () => confirm("Discard the whole workspace and restore the sample project?") && reset() },
    ] },
    { label: "Edit", items: [
      { label: "Undo", shortcut: "Ctrl+Z", action: () => editorRef.current && undo(editorRef.current) },
      { label: "Redo", shortcut: "Ctrl+Y", action: () => editorRef.current && redo(editorRef.current) },
      { separator: true },
      { label: "Find / Replace…", shortcut: "Ctrl+F", action: () => editorRef.current && openSearchPanel(editorRef.current) },
      { label: "Toggle Breakpoint", shortcut: "Ctrl+F8", action: () => activeTab.endsWith(".dunma") && toggleBreakpoint(activeTab, cursor.line) },
    ] },
    { label: "View", items: [
      { label: "Projects & Navigator", checked: layout.left, action: () => setLayout({ left: !layout.left }) },
      { label: "Output Windows", checked: layout.bottom, action: () => setLayout({ bottom: !layout.bottom }) },
      { label: "Focus Mode", shortcut: "Ctrl+Shift+M", checked: !layout.left && !layout.bottom, action: toggleFocus },
      { label: "Compact UI", checked: density === "compact", action: () => update({ density: density === "compact" ? "comfortable" : "compact" }) },
      { separator: true },
      { label: theme === "dark" ? "Light Theme" : "Dark Theme", action: toggleTheme },
      ...SKINS.map((value) => ({ label: `Skin: ${skinLabel(value)}`, checked: skin === value, action: () => update({ skin: value }) })),
      { separator: true },
      { label: "Entity Profiles", action: () => openSpecial(ENTITIES) },
      { label: "Simulated Play", action: () => openSpecial(PLAY) },
    ] },
    { label: "Source", items: [
      { label: "Format", shortcut: "Alt+Shift+F", action: formatActive },
      { label: "Lexical Analysis (Tokens)", action: () => { setAnalyzerTab("lexer"); showBottom("analyzers"); } },
      { label: "Syntax Analysis (AST)", action: () => { setAnalyzerTab("syntax"); showBottom("analyzers"); } },
      { label: "Semantic Analysis", action: () => { setAnalyzerTab("semantics"); showBottom("analyzers"); } },
      { label: "Validate File", shortcut: "F9", action: compileActive },
      { label: "Check Cycles", action: () => check("cycles") },
      { label: "Check Conflicts", action: () => check("conflicts") },
      { label: "Check Project (all files)", shortcut: "Ctrl+Shift+F9", action: checkProject },
    ] },
    { label: "Refactor", items: [
      { label: "Rename…", shortcut: "Ctrl+R", action: () => setDialog({ kind: "rename", symbol: wordAtCursor() }) },
      { label: "Extract Ability…", action: () => setDialog({ kind: "extract" }), disabled: !activeTab.endsWith(".dunma") },
    ] },
    { label: "Run", items: [
      { label: "Run Battle", shortcut: "F6", action: run },
      { label: "Test Project", shortcut: "Alt+F6", action: runAllTests },
      { separator: true },
      { label: "Build Project", shortcut: "F11", action: () => doBuild(buildSystem.build) },
      { label: "Clean and Build Project", shortcut: "Shift+F11", action: cleanBuild },
      { label: "Clean", action: () => doBuild(buildSystem.clean) },
      { label: "Package (.dmpkg)", action: () => doBuild(buildSystem.packageProject) },
    ] },
    { label: "Debug", items: [
      { label: "Debug Battle", shortcut: "Ctrl+F5", action: startDebug },
      { label: "Continue", shortcut: "F5", action: () => dbg((s) => continueToBreakpoint(s, breakpoints[s.file] ?? [])), disabled: !debug },
      { label: "Step Over", shortcut: "F8", action: () => dbg(stepOver), disabled: !debug },
      { label: "Step Back", shortcut: "Shift+F8", action: () => dbg(stepBack), disabled: !debug },
      { label: "Step Out (next round)", shortcut: "Ctrl+F7", action: () => dbg(stepOut), disabled: !debug },
      { label: "Finish Session", shortcut: "Shift+F5", action: () => setDebug(null), disabled: !debug },
    ] },
    { label: "Team", items: [
      { label: "Show Changes / Commit…", action: () => showBottom("git") },
      { label: "Push to origin", action: () => { shellCtx.setRepo(pushRepo(repo)); notify(`Pushed ${repo.head} to origin.`); } },
    ] },
    { label: "Tools", items: [
      { label: "Terminal", action: () => showBottom("terminal") },
      { label: "Plugins…", action: () => setDialog({ kind: "plugins" }) },
    ] },
    { label: "Help", items: [
      { label: "User Guide", action: () => setDialog({ kind: "guide" }) },
      { label: "Keyboard Shortcuts", action: () => setDialog({ kind: "shortcuts" }) },
      { label: "About DunMa IDE", action: () => setDialog({ kind: "about" }) },
    ] },
  ];

  const editorTabs = openTabs.map((t) => ({
    id: t,
    label: t === ENTITIES ? "Entity Profiles" : t === PLAY ? "Simulated Play" : fileName(t),
    icon: t === ENTITIES ? <Users size={13} /> : t === PLAY ? <Gamepad2 size={13} /> : <FileCode2 size={13} className={t.endsWith(".dunma") ? "ic-dunma" : "ic-text"} />,
    closable: true,
    dirty: t in files && isDirty(t),
  }));

  const bottomTabs = [
    { id: "output", label: "Output", icon: <TerminalSquare size={13} /> },
    { id: "problems", label: "Problems", icon: <AlertCircle size={13} />, badge: errorCount + warnCount || undefined },
    { id: "analyzers", label: "Analyzers", icon: <Braces size={13} /> },
    { id: "terminal", label: "Terminal", icon: <Terminal size={13} /> },
    { id: "debugger", label: "Debugger", icon: <Bug size={13} /> },
    { id: "tests", label: "Test Results", icon: <FlaskConical size={13} />, badge: tests ? `${tests.cases.filter((c) => c.status === "pass").length}/${tests.cases.length}` : undefined },
    { id: "git", label: "Versioning", icon: <GitBranch size={13} />, badge: Object.keys(changes).length || undefined },
  ];

  return (
    <div className="nb-app" data-theme={theme} data-skin={skin} data-density={density} style={themeVars}>
      <MenuBar menus={menus} title={`${config.name} - DunMa IDE`} />

      <div className="nb-toolbar">
        <ToolButton icon={<FilePlus2 size={16} />} title="New File (Ctrl+N)" onClick={() => explorer.newFile(config.sourceDir)} />
        <ToolButton icon={<FolderOpen size={16} />} title="Open File / Project (Ctrl+O)" onClick={() => importRef.current?.click()} />
        <ToolButton icon={<Save size={16} />} title="Save (Ctrl+S)" onClick={() => save()} />
        <ToolButton icon={<SaveAll size={16} />} title="Save All (Ctrl+Shift+S)" onClick={saveAll} />
        <ToolSep />
        <ToolButton icon={<Undo2 size={16} />} title="Undo" onClick={() => editorRef.current && undo(editorRef.current)} />
        <ToolButton icon={<Redo2 size={16} />} title="Redo" onClick={() => editorRef.current && redo(editorRef.current)} />
        <ToolSep />
        <label className="nb-select-wrap" title="Battle to run / debug">
          <span>{fileName(runTarget) || "no file"}</span>
          <select value={battle} onChange={(e) => setBattle(e.target.value)} aria-label="Battle">
            {battles.length ? battles.map((b) => <option key={b}>{b}</option>) : <option value="">no battle</option>}
          </select>
        </label>
        <ToolButton icon={<Hammer size={16} />} title="Build Project (F11)" tone="build" onClick={() => doBuild(buildSystem.build)} />
        <ToolButton icon={<Brush size={16} />} title="Clean and Build (Shift+F11)" tone="build" onClick={cleanBuild} />
        <ToolButton icon={<Package size={16} />} title="Package (.dmpkg)" onClick={() => doBuild(buildSystem.packageProject)} />
        <ToolButton icon={<Play size={16} fill="currentColor" />} title="Run Battle (F6)" tone="run" onClick={run} disabled={!battle} />
        <ToolButton icon={<Bug size={16} />} title="Debug Battle (Ctrl+F5)" tone="debug" onClick={startDebug} disabled={!battle} />
        <ToolButton icon={<FlaskConical size={16} />} title="Test Project (Alt+F6)" onClick={runAllTests} />
        <ToolSep />
        <ToolButton icon={<ShieldCheck size={16} />} title="Validate (F9)" onClick={compileActive} />
        <ToolButton icon={<Activity size={16} />} title="Check Cycles" onClick={() => check("cycles")} />
        <ToolButton icon={<Sparkles size={16} />} title="Check Conflicts" onClick={() => check("conflicts")} />
        {debug && <>
          <ToolSep />
          <span className="nb-debug-label">DEBUG</span>
          <ToolButton icon={<FastForward size={16} />} title="Continue (F5)" tone="run" onClick={() => dbg((s) => continueToBreakpoint(s, breakpoints[s.file] ?? []))} />
          <ToolButton icon={<StepForward size={16} />} title="Step Over (F8)" onClick={() => dbg(stepOver)} />
          <ToolButton icon={<ArrowDownToLine size={16} />} title="Step Back (Shift+F8)" onClick={() => dbg(stepBack)} />
          <ToolButton icon={<ArrowUpFromLine size={16} />} title="Step Out to next round (Ctrl+F7)" onClick={() => dbg(stepOut)} />
          <ToolButton icon={<Square size={14} fill="currentColor" />} title="Finish Session (Shift+F5)" tone="stop" onClick={() => setDebug(null)} />
        </>}
        <div className="nb-tool-fill" />
        <ToolButton icon={theme === "dark" ? <Sun size={16} /> : <Moon size={16} />} title={theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme"} onClick={toggleTheme} />
        <ToolButton icon={<Palette size={16} />} title={`Skin: ${skinLabel(skin)} (click to cycle)`} onClick={cycleSkin} />
        <ToolButton icon={<Users size={16} />} title="Entity Profiles" onClick={() => openSpecial(ENTITIES)} />
        <ToolButton icon={<Gamepad2 size={16} />} title="Simulated Play" onClick={() => openSpecial(PLAY)} />
        <ToolButton icon={<Puzzle size={16} />} title="Plugins" onClick={() => setDialog({ kind: "plugins" })} />
      </div>

      <input ref={importRef} type="file" hidden multiple accept=".dunma,.dtest,.txt,.json" onChange={(e) => void importFiles(e.target.files)} />

      <div className="nb-body">
        {layout.left && (
          <aside className="nb-left" ref={leftRef} style={{ width: layout.leftWidth }}>
            <div className="nb-window" style={{ flexGrow: leftSplit, flexBasis: 0 }}>
              <TabStrip tabs={[{ id: "projects", label: "Projects", icon: <ListTree size={13} /> }]} active="projects" onSelect={() => {}} />
              <ProjectsPanel files={files} projectName={config.name} active={activeTab} gitStatus={changes} actions={explorer} />
            </div>
            <Splitter axis="y" onDrag={resizeLeftSplit} onReset={() => update((s) => ({ layout: { ...s.layout, leftSplit: 0.6 } }))} />
            <div className="nb-window" style={{ flexGrow: 1 - leftSplit, flexBasis: 0 }}>
              <TabStrip tabs={[{ id: "nav", label: `Navigator${activeTab.endsWith(".dunma") ? ` - ${fileName(activeTab)}` : ""}` }]} active="nav" onSelect={() => {}} />
              <NavigatorPanel source={activeTab.endsWith(".dunma") ? files[activeTab] : undefined} onJump={(l, c) => jump(activeTab, l, c)} />
            </div>
          </aside>
        )}
        {layout.left && <Splitter axis="x" onDrag={(d) => update((s) => ({ layout: { ...s.layout, leftWidth: Math.min(520, Math.max(170, s.layout.leftWidth + d)) } }))} onReset={() => setLayout({ left: false })} />}

        <main className="nb-center">
          <section className="nb-window nb-editor-window">
            <TabStrip variant="editor" tabs={editorTabs} active={activeTab} onSelect={(id) => update({ activeTab: id })} onClose={closeTab} />
            <div className="nb-editor-area">
              {activeTab in files ? (
                <CodeEditor
                  key={activeTab}
                  path={activeTab}
                  value={files[activeTab]}
                  onChange={(v) => editFile(activeTab, v)}
                  onCursor={(line, column, sel) => setCursor({ line, column, ...sel })}
                  editorRef={editorRef}
                  breakpoints={breakpoints[activeTab] ?? []}
                  execLine={execLine}
                  onToggleBreakpoint={(l) => toggleBreakpoint(activeTab, l)}
                  wordWrap={wordWrap}
                  snippets={snippets}
                  lintRules={lintRules}
                  theme={theme}
                />
              ) : activeTab === ENTITIES ? (
                <div className="nb-legacy-host"><EntityExplorer source={runSource} onJump={(l, c) => jump(runTarget, l, c)} disabledRules={disabledRules} onToggleRule={(k) => setDisabledRules((d) => (d.includes(k) ? d.filter((x) => x !== k) : [...d, k]))} /></div>
              ) : activeTab === PLAY ? (
                <div className="nb-legacy-host simplay-host"><SimulatedPlay source={runSource} battleName={battle} onBattleChange={setBattle} disabledRules={disabledRules} /></div>
              ) : (
                <div className="nb-welcome">
                  <div className="nb-logo big"><DunmaLogo /></div>
                  <h2>DunMa IDE</h2>
                  <p>Open a file from the Projects window, or press <kbd>Ctrl+N</kbd> to create one.</p>
                  <div className="nb-row"><button className="nb-btn primary" onClick={() => openFile(config.main)}>Open {config.main}</button><button className="nb-btn" onClick={() => setDialog({ kind: "guide" })}>User Guide</button><button className="nb-btn" onClick={() => setDialog({ kind: "shortcuts" })}>Shortcuts</button></div>
                </div>
              )}
            </div>
          </section>

          {layout.bottom && <Splitter axis="y" onDrag={(d) => update((s) => ({ layout: { ...s.layout, bottomHeight: Math.min(640, Math.max(120, s.layout.bottomHeight - d)) } }))} onReset={() => setLayout({ bottom: false })} />}
          {layout.bottom && (
            <section className="nb-window nb-bottom" style={{ height: layout.bottomHeight }}>
              <TabStrip tabs={bottomTabs} active={bottomTab} onSelect={(id) => setBottomTab(id as BottomTab)}
                right={<>{bottomTab === "output" && <button className="nb-link" onClick={() => setOutput([])}>Clear</button>}<button className="nb-tab-close" title="Minimize" onClick={() => setLayout({ bottom: false })}>—</button></>} />
              <div className="nb-bottom-body">
                {bottomTab === "output" && <OutputPanel lines={output} onJump={jump} />}
                {bottomTab === "problems" && <ProblemsPanel problems={problems} onJump={jump} />}
                {bottomTab === "analyzers" && (
                  <div className="nb-analyzer-host">
                    <div className="nb-analyzer-tabs" role="tablist" aria-label="Analyzer">
                      {([["lexer", "Lexical Analyzer"], ["syntax", "Syntax Analyzer"], ["semantics", "Semantic Analyzer"]] as const).map(([id, label]) => (
                        <button key={id} role="tab" aria-selected={analyzerTab === id} className={`nb-analyzer-tab ${analyzerTab === id ? "active" : ""}`} onClick={() => setAnalyzerTab(id)}>{label}</button>
                      ))}
                    </div>
                    <div className="nb-analyzer-body">
                      {analyzerTab === "lexer" && <LexicalAnalyzerPanel file={runTarget} source={files[runTarget]} onJump={(l, c) => jump(runTarget, l, c)} />}
                      {analyzerTab === "syntax" && <SyntaxAnalyzerPanel file={runTarget} source={files[runTarget]} onJump={(l, c) => jump(runTarget, l, c)} />}
                      {analyzerTab === "semantics" && <SemanticAnalyzerPanel file={runTarget} source={files[runTarget]} onJump={(l, c) => jump(runTarget, l, c)} />}
                    </div>
                  </div>
                )}
                {bottomTab === "terminal" && <TerminalPanel ctx={shellCtx} projectName={config.name} />}
                {bottomTab === "debugger" && <DebuggerPanel session={debug} breakpoints={breakpoints} onJump={(f, l) => jump(f, l)} onRemoveBreakpoint={(f, l) => toggleBreakpoint(f, l)} />}
                {bottomTab === "tests" && <TestResultsPanel report={tests} onRun={runAllTests} onJump={(f, l) => jump(f, l)} />}
                {bottomTab === "git" && <GitPanel repo={repo} files={files} onRepo={(r) => update({ repo: r })} onFiles={setFiles} notify={notify} />}
              </div>
            </section>
          )}
        </main>
      </div>

      <footer className="nb-status">
        <span className="nb-status-item" onClick={() => showBottom("git")}><GitBranch size={12} /> {repo.head}{Object.keys(changes).length ? "*" : ""}</span>
        <span className="nb-status-item" onClick={() => showBottom("problems")}><AlertCircle size={12} className={errorCount ? "ic-error" : ""} /> {errorCount} errors · {warnCount} warnings</span>
        {debug && <span className="nb-status-item ic-warn">Debugging {debug.battle} · step {debug.index + 1}/{debug.steps.length}</span>}
        <span className="nb-tool-fill" />
        <span className="nb-status-item">{activeTab in files ? (activeTab.endsWith(".dunma") ? "DunMa" : activeTab.split(".").pop()?.toUpperCase()) : ""}</span>
        <span className="nb-status-item">{activeTab in files ? `${cursor.line}:${cursor.column}` : ""}</span>
        <span className="nb-status-item">INS</span>
        <span className="nb-status-item">UTF-8</span>
      </footer>

      {toast && <div className={`nb-toast ${toast.error ? "error" : ""}`}>{toast.msg}</div>}

      {dialog?.kind === "rename" && <RenameDialog files={files} initial={dialog.symbol} onClose={() => setDialog(null)} onApply={(f, msg) => { setFiles(f); print([out(msg, "success")]); }} />}
      {dialog?.kind === "extract" && activeTab.endsWith(".dunma") && <ExtractAbilityDialog source={files[activeTab]} fromLine={cursor.fromLine} toLine={cursor.toLine} onClose={() => setDialog(null)} onApply={(src) => { editFile(activeTab, src); notify("Ability extracted."); }} />}
      {dialog?.kind === "plugins" && <PluginsDialog enabled={state.extensions} onChange={(ids) => update({ extensions: ids })} onClose={() => setDialog(null)} />}
      {dialog?.kind === "prompt" && <PromptDialog title={dialog.title} label={dialog.label} initial={dialog.initial} onSubmit={dialog.submit} onClose={() => setDialog(null)} />}
      {dialog?.kind === "about" && (
        <Dialog title="About DunMa IDE" onClose={() => setDialog(null)} footer={<button className="nb-btn primary" onClick={() => setDialog(null)}>OK</button>}>
          <div className="nb-about"><div className="nb-logo big"><DunmaLogo /></div><div><h3>DunMa IDE 1.0</h3><p>A declarative language for turn-based RPG character and combat specification.</p><p className="nb-dim">COSC 303 – Principles of Programming Languages · PUP Sta. Mesa · Group 1, BSCS 3-5</p></div></div>
        </Dialog>
      )}
      {dialog?.kind === "guide" && (
        <Dialog title="DunMa User Guide" onClose={() => setDialog(null)} wide footer={<button className="nb-btn primary" onClick={() => setDialog(null)}>Close</button>}>
          <UserGuide />
        </Dialog>
      )}
      {dialog?.kind === "shortcuts" && (
        <Dialog title="Keyboard Shortcuts" onClose={() => setDialog(null)} wide>
          <table className="nb-table">
            <tbody>
              {[["Ctrl+N", "New file"], ["Ctrl+O", "Open file / project"], ["Ctrl+S / Ctrl+Shift+S", "Save / Save all"], ["Ctrl+W", "Close tab"], ["Ctrl+Space", "Code completion"], ["Ctrl+F", "Find / replace"], ["Alt+Shift+F", "Format"], ["Ctrl+R", "Rename symbol"], ["F9", "Validate file"], ["F11 / Shift+F11", "Build / Clean & build"], ["F6 or Ctrl+Enter", "Run battle"], ["Alt+F6", "Run tests"], ["Ctrl+F5", "Debug battle"], ["F5", "Continue to breakpoint"], ["F8 / Shift+F8", "Step over / back"], ["Ctrl+F7", "Step out (next round)"], ["Shift+F5", "Finish debug session"], ["Ctrl+[ / Ctrl+]", "Indent / outdent"], ["Ctrl+Shift+[", "Fold block"]].map(([k, v]) => <tr key={k}><td className="nb-mono" style={{ width: 200 }}>{k}</td><td>{v}</td></tr>)}
            </tbody>
          </table>
        </Dialog>
      )}
    </div>
  );
}

function Splitter({ axis, onDrag, onReset }: { axis: "x" | "y"; onDrag: (delta: number) => void; onReset?: () => void }) {
  return (
    <div className={`nb-splitter ${axis}`} onDoubleClick={onReset} onMouseDown={(e) => {
      e.preventDefault();
      let last = axis === "x" ? e.clientX : e.clientY;
      const move = (ev: MouseEvent) => { const now = axis === "x" ? ev.clientX : ev.clientY; onDrag(now - last); last = now; };
      const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", up);
    }} />
  );
}

