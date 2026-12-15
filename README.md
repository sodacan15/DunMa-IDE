# DunMa IDE

NetBeans-style IDE for **DunMa**, a declarative language for turn-based RPG character and combat specification.

## What's inside

* **Editor** (CodeMirror 6) with DunMa highlighting, folding, completion, hover docs, live lint and breakpoints.
* **Three analyzers** sharing one pipeline: Lexical (tokens), Syntax (AST tree) and Semantic (engine roles, symbol tables, stat references, diagnostics).
* **Problems window** across the project, filterable by severity, stage and file.
* **Seeded battle simulator** with two views of the same session: **Logs** (every event with its calculations) and **Play** (a game-style arena).
* **Debugger, test runner, build/package lifecycle, built-in versioning and terminal.**
* **Dark/light themes** plus accent **skins**.

## Tech stack

| Layer | Choice |
|---|---|
| Language | TypeScript 5 |
| UI | React 18, lucide-react icons |
| Editor | CodeMirror 6 |
| Bundler | Vite 5 |
| Desktop shell | Electron 33, @electron/packager |
| Storage | Browser/Electron local storage - no backend |

## Running it

* **Windows:** unzip `DunMa-IDE-v2-win32-x64.zip` and run `DunMa IDE (v2).exe`. Keep the folder together - it can live anywhere, including the Desktop.
* **From source:** `npm install`, then `npm run dev` (browser), `npm run desktop` (Electron), `npm run package:win` (folder app) or `npm run package:portable` (zip).
* Requires **Node.js 20+**.

## Documentation

* [Full technical documentation](docs/DOCUMENTATION.md)
* [Completed v2 checklist](docs/CHECKLIST.md)
* [DunMa vs Godot comparison](docs/GODOT-COMPARISON.md)
* [Simulated Play update](docs/SIMULATED-PLAY-UPDATE.md)
