# DunMa IDE — Technical Documentation & User Guide

> **DunMa: A Declarative Language for Turn-Based RPG Character and Combat Specification**
> COSC 303 – Principles of Programming Languages · Polytechnic University of the Philippines – Sta. Mesa
> Group 1, BSCS 3-5 · A.Y. 2026-2027

---

## Table of Contents

1. [Overview](#1-overview)
2. [Installing and Running](#2-installing-and-running)
3. [The DunMa Language in Brief](#3-the-dunma-language-in-brief)
4. [Architecture](#4-architecture)
5. [File Tree](#5-file-tree)
6. [Module Reference (the 11 IDE features + Lexical Analyzer)](#6-module-reference)
7. [Using the IDE](#7-using-the-ide)
8. [Project, Test and Build File Formats](#8-project-test-and-build-file-formats)
9. [Keyboard Shortcuts](#9-keyboard-shortcuts)
10. [Extending the IDE](#10-extending-the-ide)
11. [Changes from the Prototype](#11-changes-from-the-prototype)
12. [Limitations](#12-limitations)

---

## 1. Overview

DunMa is a declarative domain-specific language (DSL) for specifying RPG units and resolving turn-based combat from those specifications. A designer states **what a unit is** (statistics, passive effects, abilities) rather than **how a battle is computed**. A passive has the shape of an Event-Condition-Action (ECA) rule, and randomness is limited to seeded tie-breaking and seeded target choice, so the same declarations with the same seed always produce the same event trace.

**DunMa IDE** is the programming environment for the language. Its window layout follows NetBeans: menu bar, toolbar, a **Projects** window and **Navigator** on the left, tabbed editors in the centre, and docked output windows at the bottom (Output, Problems, Lexical Analyzer, Terminal, Debugger, Test Results, Versioning).

| Attribute | Specification |
|---|---|
| Target domain | Declaring RPG units and resolving turn-based combat from those declarations |
| Paradigm | Declarative, rule-based (event → condition → action) |
| Source file | `.dunma` (test suites: `.dtest`) |
| Pipeline | Scanner → recursive-descent parser → AST → semantic validation → static analysis → deterministic, seeded, event-driven engine |
| Determinism | Identical declarations + seed = identical event trace |
| Runtime | 100% local. No server, no account, works offline |
| Delivery | Windows desktop app (`DunMa IDE.exe`, Electron) or any modern browser |

---

## 2. Installing and Running

### 2.1 Windows desktop app (.exe)

1. Unzip `DunMa-IDE-win32-x64.zip` anywhere (e.g. `C:\Program Files\DunMa IDE`).
2. Double-click **`DunMa IDE.exe`**.
3. Windows SmartScreen may warn because the app is not code-signed. Click **More info → Run anyway**.

Keep the whole folder together. The `.exe` needs the `.dll`/`.pak` files and the `resources\` folder next to it.

### 2.2 From source (developers)

Requirements: Node.js 20+ and npm (or bun).

```bash
npm install            # install dependencies
npm run dev            # browser dev server  → http://localhost:5199
npm run desktop        # build + open in an Electron window
npm run package:win    # build release/DunMa IDE (v2)-win32-x64/DunMa IDE (v2).exe
npm run package:portable  # package:win + zip the folder for distribution
npm run typecheck      # TypeScript check
```

`package:linux` and `package:mac` produce the other desktop builds.

### 2.3 Where your work is stored

The whole workspace (files, open tabs, breakpoints, Git history, plugin settings) is saved automatically in the app's local storage. Use **File → Export Project…** to save a portable `*.dunmaproj.json` backup and **File → Open File / Project…** to load it again or to import loose `.dunma` / `.dtest` files.

---

## 3. The DunMa Language in Brief

```dunma
engine { vital: hp; initiative: spd; attack: atk; }   // engine roles
policy { order: priority, specific, declared; }        // conflict order

unit Knight {
    stat hp = 40;
    stat atk = 12;
    stat def = 5;
    stat spd = 6;
    passive Thorns on damaged limit 1 per turn {       // ECA rule
        deal 2 to source;
    }
    ability Rally unlock when self.hp < 15 priority 2 {
        modify atk 4 to self;
    }
    ability Smash priority 1 {
        deal self.atk - target.def to target;
    }
}

battle Skirmish {
    team A: Knight;
    team B: Goblin, Goblin;
    seed 42;
}

check Skirmish cycles;   // static analysis query
run Skirmish;            // simulate
```

| Construct | Meaning |
|---|---|
| `engine { … }` | Maps the three engine roles (vital, initiative, attack) to the designer's stat names |
| `policy { order: … }` | Ordering strategies when several rules fire together: `priority`, `specific`, `declared`, `recent` |
| `unit Name { … }` | Combatant type: `stat`, `passive`, `ability` |
| `passive N on <event> [when c] [limit n per turn] { … }` | Fires on `damaged`, `healed`, `defeated` |
| `ability N [unlock when c] [priority n] { … }` | Action chosen on the unit's turn (highest priority that is unlocked) |
| Effects | `deal e to who;` `heal e to who;` `modify stat e to who;` |
| Recipients | `self`, `target`, `source`, `enemies`, `allies` - or an array grouping them: `[enemies]`, `[self, allies]`, `[target, source]` |
| References | `self`, `target`, `source` (+ `.stat`) |
| Operators | `+ - * / % ^`, `< <= > >= == !=`, `and or not` |
| Queries | `check B cycles;` `check B conflicts;` `run B;` |
| Comments | `// line` and `/* block */` |

### 3.1 Token classes (Lexical Analyzer)

| Token class | Lexemes |
|---|---|
| `ID` | Names of units, passives, abilities, battles, teams, stats |
| `KW_*` | 67 keywords such as `unit`, `passive`, `deal` |
| `RW_*` | 41 reserved words such as `damaged`, `cycles`, `dec` |
| `LOGIC_AND/OR/NOT` | `and`, `or`, `not` |
| `BOOL_CONST` | `true`, `false` |
| `TO` | `to` (connector / noise word) |
| `INT_CONST`, `DEC_CONST` | `40`, `1.5` |
| Delimiters | `{ } ( ) [ ] ; , : .` |
| Operators | `+ - * / % ^ < <= > >= == != =` |
| `INVALID` | Any lexeme that matches no rule (reported as `LEX-001`, scanning resumes) |

The scanner reads left-to-right with **maximal munch** (the longest matching lexeme wins). Blanks and comments are discarded.

### 3.2 Runtime guardrails

* Passive trigger chains are capped at **100** processed events per turn (reported as *Chain limit reached*).
* Battles are capped at **100** rounds (outcome `stalemate`).
* Integers are 64-bit, and decimals use 6-digit fixed point.

### 3.3 What makes DunMa different

* **Declarative, rule-based combat.** Characters are described (stats + event-condition-action passives + prioritized abilities) instead of scripted; the engine resolves the rules.
* **Determinism as a feature.** Identical declarations and seed produce an identical event trace, which is what makes exact tests, replays and the event log possible.
* **One pipeline, three analyzers.** Lexing, parsing and semantic validation are separate stages you can inspect in the IDE, and the editor highlighting reuses the same word tables as the scanner.
* **Same session, two views.** Logs shows every event and stat change; Play turns the same session into a game.
* **Self-contained toolchain.** No server or account: editor, debugger, tests, versioning and terminal ship together.

---

## 4. Architecture

```text
                ┌──────────────────────── src/core  (pure TypeScript, no UI) ─────────────────────────┐
 .dunma text →  │  lexer/scanner.ts  →  parser/parser.ts  →  AST  →  engine/interpreter.ts             │
                │   scanDunMa()          parseDunMa()                 validateProgram()  checkProgram() │
                │   tokens.ts (word sets, token categories)            simulateBattle()                 │
                └───────────────────────────────────────▲─────────────────────────────────────────────┘
                                                        │  imported only through  src/core/index.ts
 ┌────────────────────────── src/features  (one folder per IDE capability) ─────────────────────────────┐
 │ editor · completion · compiler · build · debugger · explorer · vcs · terminal · refactor · testing · │
 │ extensions · entities · play                                                                         │
 └───────────────────────────────────────▲──────────────────────────────────────────────────────────────┘
                                         │
 ┌────────── src/shell (generic window chrome) ──────────┐   ┌───────── src/app ─────────┐
 │ MenuBar · ToolButton · TabStrip · Dialog              │ → │ App.tsx  useWorkspace.ts  │ → main.tsx → Electron
 └───────────────────────────────────────────────────────┘   └───────────────────────────┘
```

**Design rules**

1. **`core/` never imports from `features/`, `shell/` or React.** It is the language implementation and can be reused in tests, a CLI, or a server.
2. **Each feature lives in its own folder.** Logic files (`*.ts`) are pure functions, and views (`*.tsx`) only render state. For example, `vcs/git.ts` holds the logic and `vcs/GitPanel.tsx` holds the view.
3. **`app/App.tsx` is the only place features are wired together.** It owns commands, keyboard shortcuts and layout.
4. **State lives in one place** (`app/useWorkspace.ts`) and persists to local storage.
5. **All colours are CSS variables** (`styles/ide.css`), so theme plugins can restyle the whole IDE.

---

## 5. File Tree

```text
DunMa-IDE/
├── package.json                  npm scripts (dev / build / desktop / package:win …) and dependencies
├── vite.config.ts                Vite bundler config (base "./" so the build loads from file:// in Electron)
├── tsconfig.json                 TypeScript compiler options
├── index.html                    HTML entry, loads src/main.tsx
├── .gitignore
├── public/
│   └── favicon.svg               App icon
├── electron/
│   └── main.cjs                  Desktop shell: creates the window, loads dist/index.html
├── docs/
│   └── DOCUMENTATION.md          This document
└── src/
    ├── main.tsx                  React entry point (mounts <App/>, loads styles)
    ├── vite-env.d.ts             Vite type declarations
    │
    ├── core/                     ── THE DUNMA LANGUAGE (no UI) ──
    │   ├── index.ts              Public API barrel: everything features may import
    │   ├── types.ts              Shared result types: diagnostics, tokens, battle events, results
    │   ├── samples.ts            Built-in example programs (Skirmish, Cycle demo)
    │   ├── ruleKeys.ts           Stable key for a unit's rule (used to toggle rules in Play)
    │   ├── lexer/                ★ LEXICAL ANALYZER
    │   │   ├── index.ts          Lexer barrel
    │   │   ├── tokens.ts         Token / SourceLocation types, KEYWORDS, RESERVED_WORDS, LOGICAL_WORDS,
    │   │   │                     PROTOTYPE_WORDS, character-class helpers, categoryForToken()
    │   │   └── scanner.ts        scanDunMa(): finite-automaton scanner, maximal munch, LEX-xxx errors
    │   ├── parser/
    │   │   ├── index.ts          Parser barrel
    │   │   ├── ast.ts            AST node types (UnitDecl, PassiveDecl, Expr, Condition, Effect …)
    │   │   └── parser.ts         Recursive-descent parser → DunMaProgram, PAR-/SEM- diagnostics
    │   └── engine/
    │       └── interpreter.ts    Semantic validation, cycle/conflict analysis, seeded battle simulator
    │
    ├── app/                      ── COMPOSITION ROOT ──
    │   ├── App.tsx               Window layout, menus, toolbar, commands, shortcuts, dialogs
    │   └── useWorkspace.ts       Workspace state (files, tabs, breakpoints, repo, plugins, layout)
    │
    ├── shell/                    ── GENERIC WINDOW CHROME ──
    │   ├── MenuBar.tsx           NetBeans-style drop-down menu bar
    │   ├── Chrome.tsx            ToolButton, ToolSep, TabStrip, Dialog, Empty
    │   ├── Logo.tsx              The DunMa d20 mark (menubar, welcome, about)
    │   └── UserGuide.tsx         In-app user guide (Help → User Guide)
    │
    ├── features/                 ── ONE FOLDER PER IDE CAPABILITY ──
    │   ├── editor/               (1) Source code editor
    │   │   ├── CodeEditor.tsx    CodeMirror 6 editor: line numbers, folding, auto-indent, search …
    │   │   ├── dunmaLanguage.ts  Syntax highlighter (uses core word tables) + brace folding
    │   │   └── breakpoints.ts    Breakpoint gutter + current execution line decoration
    │   ├── completion/           (2) Code completion & intelligent assistance
    │   │   ├── completion.ts     Autocomplete, member completion, hover docs, live linter
    │   │   └── languageDocs.ts   Quick-documentation text for every keyword
    │   ├── compiler/             (3) Compiler / interpreter integration
    │   │   ├── compiler.ts       compileFile / checkFile / runFile → Output lines
    │   │   ├── OutputPanels.tsx  Output window, filterable Problems list, Lexical Analyzer
    │   │   └── AnalyzerPanels.tsx Syntax Analyzer (AST tree) and Semantic Analyzer
    │   ├── build/                (4) Build automation
    │   │   └── buildSystem.ts    clean / build / package lifecycle driven by dunma.json
    │   ├── debugger/             (5) Debugger
    │   │   ├── debugSession.ts   Step over / back / out, continue to breakpoint, variables, call stack
    │   │   └── DebuggerPanel.tsx Variables, Call Stack, Breakpoints, Events windows
    │   ├── explorer/             (6) Project / file explorer
    │   │   ├── vfs.ts            Virtual file system, default project, tree builder, rename/delete
    │   │   └── ProjectsPanel.tsx Projects tree (context menu) + Navigator outline
    │   ├── vcs/                  (7) Version control integration
    │   │   ├── git.ts            Commit, status, log, branch, checkout, merge, push, pull
    │   │   ├── diff.ts           LCS line diff
    │   │   └── GitPanel.tsx      Versioning window: changes, commit, branches, history, diff
    │   ├── terminal/             (8) Terminal / console
    │   │   ├── shell.ts          Command interpreter (ls, cat, lex, compile, run, build, test, git …)
    │   │   └── TerminalPanel.tsx Terminal UI with command history
    │   ├── refactor/             (9) Refactoring tools
    │   │   ├── refactor.ts       Token-accurate rename, formatter, extract ability
    │   │   └── RefactorDialogs.tsx Rename (with preview), Extract Ability, generic prompt
    │   ├── testing/              (10) Testing tools
    │   │   ├── testRunner.ts     .dtest runner + rule coverage
    │   │   └── TestResultsPanel.tsx Test Results window
    │   ├── extensions/           (11) Extensions / plugins
    │   │   ├── registry.ts       Plugin registry (snippets, linters, themes, editor options)
    │   │   └── PluginsDialog.tsx Tools → Plugins manager
    │   ├── entities/
    │   │   └── EntityExplorer.tsx Entity Profiles view (unit cards, rule toggles)
    │   └── play/
    │       ├── SimulatedPlay.tsx Logs view (event log + decision rail) and Play view
    │       ├── BattleArena.tsx   Arena battlefield, combat sprites and damage feedback
    │       └── PlayButton.tsx    Shared button primitive for play-test controls
    │
    └── styles/
        ├── ide.css               NetBeans-dark window system (CSS variables → themeable)
        └── panels.css            Styles for Entity Profiles and Simulated Play
```

---

## 6. Module Reference

### ★ Lexical Analyzer — `core/lexer/`
* **`scanDunMa(source)`** returns `{ tokens, diagnostics }`. Each token has `kind` (`word | identifier | integer | decimal | symbol | invalid | eof`), `value`, `line` and `column`.
* **`categoryForToken(token)`** maps a token to its documented class (`KW_UNIT`, `RW_DAMAGED`, `ID`, `INT_CONST`, `LBRACE` …).
* The word tables (`KEYWORDS`, `RESERVED_WORDS`, `LOGICAL_WORDS`) are exported and reused by the editor highlighter, so highlighting always matches the scanner.
* **In the IDE:** the **Lexical Analyzer** bottom window shows the token stream of the current file with a filter and per-class counts. Click a row to jump to it. In the terminal, `lex <file>` prints the same table.

### (1) Source code editor — `features/editor/`
CodeMirror 6 with line numbers, DunMa syntax highlighting, auto-indent (4 spaces), bracket matching and auto-closing, **code folding** (fold arrows on every `{` block), active line highlight, multi-cursor selection, **Find/Replace** (`Ctrl+F`), selection-match highlighting, undo/redo history and a **breakpoint gutter**. Each open file gets its own tab, and a `*` marks unsaved changes.

### (2) Code completion & intelligent assistance — `features/completion/`
* **Autocomplete** offers keywords with docs, unit names, rule names, battle names, stats and snippets (`Ctrl+Space`, or just type).
* **Member completion** lists stat names after `self.`, `target.` or `source.`.
* **Quick documentation** appears when you hover over any keyword.
* **Real-time linting** marks errors with squiggles and gutter markers 400 ms after you type, using the core validator plus any lint plugins. The **Problems** window lists issues for every file in the project.

### (3) Compiler / interpreter integration — `features/compiler/`
* **Validate (F9)** runs the lexer, parser and semantic checks. It prints token/AST statistics and `COMPILE SUCCESSFUL/FAILED`.
* **Check Cycles / Check Conflicts** run static analysis queries.
* **Run (F6)** simulates the selected battle. It prints the full seeded event trace (`[R1 T2] …`) and the result.
* Diagnostics in the Output window are clickable and jump to the file and line.
* The bottom dock also hosts the **Analyzers** tab - **Lexical** (token table), **Syntax** (AST tree with jump-to-line) and **Semantic** (engine-role mapping, unit symbol tables with the stats each rule reads, battle compositions and diagnostics) as sub-tabs. The **Problems** window aggregates every lexical, syntax and semantic issue in the project with severity/stage/file filters, per-file grouping, “did you mean” hints on name errors and a detail pane that explains the selected diagnostic. **Source → Check Project (Ctrl+Shift+F9)** validates every file and runs cycle/conflict analysis on every battle, printing a grouped report.

### (4) Build automation — `features/build/`
An Ant/Maven-style lifecycle configured by `dunma.json`:

| Target | Action |
|---|---|
| **Build (F11)** | Compiles every `src/*.dunma` into `build/<name>.dmc.json` (compiled module: summary, engine, policies, units, battles) |
| **Clean** | Deletes `build/` and `dist/` |
| **Clean & Build (Shift+F11)** | Clean, then build |
| **Package** | Clean + build, then bundles all modules and sources into `dist/<name>-<version>.dmpkg` |

The build fails (and writes nothing for that file) when a source has errors.

### (5) Debugger — `features/debugger/`
* Click the gutter left of the line numbers to toggle a **breakpoint** (red dot). A breakpoint anywhere inside a passive/ability body pauses whenever that rule fires.
* **Debug (Ctrl+F5)** starts a session and stops at the first breakpoint, or at the first event if there are none. The rule being executed is highlighted in green.
* **Continue (F5)**, **Step Over (F8)**, **Step Back (Shift+F8)**, **Step Out to next round (Ctrl+F7)**, **Finish (Shift+F5)**.
* **Variables** shows every combatant's live stats, with the changed stat highlighted. **Call Stack** shows the trigger chain (turn action → passive → passive …). **Breakpoints** lists them all, and **Events** shows the trace up to the current step.

### (6) Project / file explorer — `features/explorer/`
The **Projects** window shows the project tree with file icons and Git colours (blue = modified, green = added). Right-click to get **New File / New Folder / Rename / Delete**. The **Navigator** shows the outline of the current file (units → stats, passives, abilities; battles). Click to jump.

### (7) Version control — `features/vcs/`
A built-in Git-style repository (no external Git needed):
* **Status / Diff** shows changed files with +/- counts and a side-by-side line diff against HEAD.
* **Commit** with a message, **History** (log).
* **Branches**: create, check out (blocked while you have uncommitted changes), and **merge** (three-way, with conflict markers when both sides changed a file).
* **Push / Pull** sync with a local `origin` remote.
* The same commands work in the terminal: `git status | commit -m "…" | log | branch | checkout [-b] | merge | diff | push | pull`.

### (8) Terminal / console — `features/terminal/`
An embedded command line (↑/↓ for history). Type `help` for the full list: `ls`, `cat`, `open`, `touch`, `rm`, `lex`, `compile`, `check`, `run`, `build`, `clean`, `package`, `test`, `git …`, `clear`. The **Output** window is the program/build console.

### (9) Refactoring tools — `features/refactor/`
* **Rename (Ctrl+R)** is token-accurate. It renames a unit, ability, passive, battle or stat across every `.dunma` file and the `.dtest` suites, but never inside comments. A preview shows every change before you apply it.
* **Extract Ability**: select one or more `deal/heal/modify` statements inside a unit and run *Refactor → Extract Ability*. They move into a new ability of that unit.
* **Format (Alt+Shift+F)** re-indents by brace depth and normalises spacing.

### (10) Testing tools — `features/testing/`
`.dtest` suites (see §8.2) run with **Alt+F6**. The **Test Results** window shows pass/fail per assertion with timings, a progress bar, and **rule coverage**: which abilities and passives fired at least once.

### (11) Extensions / plugins — `features/extensions/`
**Tools → Plugins** turns plugins on and off. Built-in plugins:

| Plugin | Contributes |
|---|---|
| DunMa Snippets | `unit`, `passive`, `ability`, `battle`, `engine`, `policy` templates |
| Balance Linter | BAL-001…003 warnings (no abilities, huge stats, zero speed) |
| Format on Save | Formats `.dunma` files on `Ctrl+S` |
| Word Wrap | Soft-wraps long lines |
| NetBeans Light Theme / High Contrast Theme | Re-colours the IDE chrome |

### Entity Profiles & Simulated Play
* **Entity Profiles** (toolbar 👥) shows a card view of each unit's stats and rules. Click a rule to jump to its source, or toggle a rule off for play-testing.
* **Simulated Play** (toolbar 🎮) is an interactive battle. You control team A, and the rules AI controls team B. You can also run an AI-vs-AI test at different speeds.

---

## 7. Using the IDE

### 7.1 Window layout

```text
┌ File Edit View Source Refactor Run Debug Team Tools Help ──────── DunMaProject - DunMa IDE ┐
├ [new][open][save][save all] │ [undo][redo] │ file ▸ battle ▾ [build][clean][pkg][▶][🐞][⚗] … ┤
│ Projects            │ skirmish.dunma × │ cycle_demo.dunma × │ Simulated Play ×              │
│  ▾ DunMaProject     │  1 engine { vital: hp; … }                                          │
│    ▾ src            │  2 policy { order: … }                                              │
│    ▾ tests          │ ●9  passive Thorns on damaged …                                      │
│ Navigator           ├ Output │ Problems │ Lexical Analyzer │ Terminal │ Debugger │ Tests │ Versioning ┤
│  Knight · hp · …    │ BUILD SUCCESSFUL (total time: 0.01 seconds)                          │
├ ⑂ main* │ 0 errors · 1 warning ──────────────────────────────── DunMa │ 9:5 │ INS │ UTF-8 ┤
```

Drag the thin borders to resize the windows (the Projects/Navigator split inside the left dock is draggable too) and double-click a splitter to collapse that panel. **View → Focus Mode** (`Ctrl+Shift+M`) hides both docks and restores them; **View → Compact UI** tightens the spacing. Use **View** to hide or show the side and bottom windows. The toolbar's sun/moon button switches light and dark mode, and the palette button cycles accent skins (**View → Skin: …** lists them all).

### 7.2 Typical workflow

1. **Write**: open `src/skirmish.dunma` from Projects. Type, use `Ctrl+Space` for suggestions, and hover keywords for docs.
2. **Validate**: press **F9**. Errors appear as squiggles, in **Problems** and in **Output**.
3. **Inspect tokens**: open the **Lexical Analyzer** window.
4. **Run**: pick the battle in the toolbar drop-down and press **F6**.
5. **Debug**: click the gutter next to a passive, press **Ctrl+F5**, then step with **F8** and watch **Variables**.
6. **Test**: edit `tests/skirmish.dtest` and press **Alt+F6**.
7. **Build**: **F11** writes `build/*.dmc.json`. **Run → Package** writes `dist/*.dmpkg`.
8. **Commit**: open **Versioning**, write a message, then **Commit** and **Push**.
9. **Back up**: **File → Export Project…**.

### 7.3 Error codes

| Prefix | Stage | Example |
|---|---|---|
| `LEX-` | Lexical analysis | `LEX-001` invalid character |
| `PAR-` | Syntax | `PAR-001` expected “;” |
| `SEM-` | Semantic validation | `SEM-026` engine role declared twice |
| `BAL-` | Balance Linter plugin | `BAL-003` unit has no speed |

---

## 8. Project, Test and Build File Formats

### 8.1 `dunma.json` (project configuration)
```json
{ "name": "DunMaProject", "version": "1.0.0", "main": "src/skirmish.dunma",
  "sourceDir": "src", "testDir": "tests", "outDir": "build" }
```

### 8.2 `.dtest` (test suite)
```text
# comment
use src/skirmish.dunma          # program under test
test valid                      # compiles with no errors
test invalid                    # reports at least one error (for broken fixtures)
test diagnostic SEM-008         # a diagnostic with this code is reported
test no-diagnostic LEX-001      # no diagnostic with this code is reported
test winner Skirmish B          # A | B | DRAW | STALEMATE
test rounds Skirmish <= 30      # <, <=, ==, >=, >
test no-cycles Skirmish         # no warning findings from the cycle check
test no-conflicts Skirmish
test fires Skirmish Thorns      # rule fired at least once
test events Skirmish > 5       # event-count comparison
test survivors Skirmish B >= 1 # living units left on a team
test stat Skirmish Knight hp >= 0  # final stat value of a unit
test no-chain-limit Skirmish   # the 100-event chain cap was never hit
```

The bundled project also ships `tests/errors.dtest`: each fixture in `tests/fixtures/` is intentionally broken and the suite asserts the exact diagnostic family it reports (`LEX-001`, `PAR-001`, `SEM-008`, `SEM-003`), while the samples must stay clean. `tests/bosses.dtest` asserts the Cinderfall and Ashen Crucible mechanics (winners, survivors, key rules firing, no chain-limit hits).

### 8.3 Build outputs
* `build/<file>.dmc.json`: compiled module (`format: "dunma-compiled/1"`).
* `dist/<name>-<version>.dmpkg`: package with all modules and sources.
* `*.dunmaproj.json`: exported project (`format: "dunma-project/1"`, `files` map).

---

## 9. Keyboard Shortcuts

| Keys | Action |
|---|---|
| Ctrl+N / Ctrl+O | New file / Open file or project |
| Ctrl+S / Ctrl+Shift+S | Save / Save all |
| Ctrl+W | Close tab |
| Ctrl+Space | Code completion |
| Ctrl+F | Find / Replace |
| Alt+Shift+F | Format |
| Ctrl+R | Rename symbol |
| Ctrl+/ | Toggle comment |
| Ctrl+Shift+[ / ] | Fold / unfold block |
| F9 | Validate file |
| F11 / Shift+F11 | Build / Clean & build |
| F6 or Ctrl+Enter | Run battle |
| Alt+F6 | Run tests |
| Ctrl+F5 | Debug battle |
| F5 / Shift+F5 | Continue / Finish debug session |
| F8 / Shift+F8 | Step over / Step back |
| Ctrl+F7 | Step out (next round) |
| F12 (desktop) | Developer tools |

---

## 10. Extending the IDE

**Add a plugin:** append an object to `BUILTIN_EXTENSIONS` in `src/features/extensions/registry.ts`:

```ts
{
  id: "my.plugin", name: "My Plugin", version: "1.0.0", author: "me",
  category: "Linter", description: "…", defaultEnabled: false,
  snippets: [{ label: "boss", detail: "boss unit", body: "unit ${Name} { stat hp = 200; }" }],
  lint: (source) => [/* DunMaDiagnostic[] */],
  theme: { "--nb-accent": "#ff8800" },
  editor: { wordWrap: true },
}
```
No other file changes are needed. The editor, Problems window and theme pick it up automatically.

**Add a terminal command:** add a `case` in `src/features/terminal/shell.ts`.
**Add a test assertion:** add a branch in `src/features/testing/testRunner.ts`.
**Change the language:** edit `src/core/lexer` (tokens), `src/core/parser` (grammar/AST) and `src/core/engine/interpreter.ts` (semantics). Every IDE feature uses only `src/core/index.ts`.

---

## 11. Changes from the Prototype

| Prototype (Replit monorepo) | Reorganized IDE |
|---|---|
| pnpm workspace with unused `api-server`, `mockup-sandbox`, `lib/api-*`, `lib/db`, `scripts` | One standalone app. Unused scaffolding was removed |
| ~50 unused shadcn UI components, Tailwind, wouter, react-query… | Only CodeMirror, React and lucide icons |
| `lib/dunma-parser.ts` (scanner and parser in one 950-line file) | `core/lexer/{tokens,scanner}.ts` + `core/parser/{ast,parser}.ts` |
| `lib/dunma.ts` (engine and samples mixed) | `core/engine/interpreter.ts` + `core/samples.ts` |
| Single file, single editor, one output pane | Multi-file project, editor tabs, NetBeans window system |
| Features: edit, validate, check, simulate, play | All 11 IDE capabilities + Lexical Analyzer window |
| Browser only | Browser **and** Windows `.exe` (Electron) |

---

## 12. Limitations

* The desktop build is not code-signed, so SmartScreen shows a warning on first run.
* The workspace is stored in the app's local storage. Export the project regularly as a backup.
* Version control is built in and local. Pushing to a real GitHub remote is not supported.
* The debugger replays the deterministic trace event-by-event. You cannot edit variables during a session.
* Only the prototype subset of the language (40 of the 114 special words) runs. Other reserved words are recognised by the scanner and reported as unsupported.
