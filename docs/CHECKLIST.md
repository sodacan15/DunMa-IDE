# DunMa IDE v2 - Checklist

All items from the Compiler checklist are implemented in v2. Each row lists where the work lives and how to verify it in the app.

| # | Item | Done | Where / how to verify |
|---|------|------|----------------------|
| 1 | **Syntax Analyzer Visualizer** | ✅ | Bottom dock → *Syntax Analyzer* (or Source menu). Renders the AST as an expandable tree with expand/collapse all and jump-to-line. Code: `src/features/compiler/AnalyzerPanels.tsx`. |
| 2 | **Enhanced Error Checking for Lexical, Syntax and Semantic errors** | ✅ | Diagnostics now carry "did you mean" hints for misspelled units, battles, stats and keywords. The *Problems* window filters by severity, stage (LEX/PAR/SEM) and file, grouped per file with counts. Code: `src/core/parser/parser.ts`, `src/core/engine/interpreter.ts`, `src/features/compiler/OutputPanels.tsx`. |
| 3 | **Semantic Analyzer Visualizer** | ✅ | Bottom dock → *Semantic Analyzer*. Shows engine-role mapping, policy order, per-unit symbol tables with the stats each rule reads, battle compositions and grouped diagnostics. |
| 4 | **File Guide + User Documentation + Emphasize Unique Features** | ✅ | Help → *User Guide* (also on the welcome screen) with a "Unique features" section. `docs/DOCUMENTATION.md` §3.3 and `README.md` were updated. |
| 5 | **Improve Tech Stacks** | ✅ | Stack documented in `README.md`; `engines.node >= 20` declared; portable packaging script added. No runtime dependency changes (the stack is already minimal: TS + React + CodeMirror + Vite + Electron). |
| 6 | **Independent Packaging (exe can run inside or outside source folder)** | ✅ | The Windows build is a self-contained folder app. `npm run package:portable` produces `release/DunMa-IDE-v2-win32-x64.zip`; the extracted folder was launch-tested from the Desktop, outside the source tree. |
| 7 | **Comparison Document with Godot (with screenshots and test cases)** | ✅ | `docs/GODOT-COMPARISON.md` - feature matrix, real IDE screenshots (`docs/screenshots/`), matching DunMa/GDScript test cases, integration paths and limitations. |
| 8 | **Skin Customization** | ✅ | Toolbar palette button cycles skins, View menu lists them: Default, Ocean, Forest, Violet, Rose - persisted in the workspace. Combined with the light/dark theme toggle. |
| 9 | **Improved Simulation Testing** | ✅ | New `.dtest` assertions: `events`, `survivors`, `stat`, `no-chain-limit` (besides `valid`, `winner`, `rounds`, `no-cycles`, `no-conflicts`, `fires`). Test Results groups by suite with a failures-only filter. Code: `src/features/testing/`. |

## Branding

The DunMa d20 "D" mark is the app icon everywhere: favicon, Electron window icon, packaged `.exe` icon, and the in-app logo (menu bar, welcome screen, about dialog). Assets: `public/favicon.svg`, `electron/icon.png`, `electron/icon.ico`, `src/shell/Logo.tsx`.

> Note: if Windows Explorer still shows an old icon, it is the icon cache - it was refreshed during the v2 build. Reopen the folder or restart Explorer if it reappears.
