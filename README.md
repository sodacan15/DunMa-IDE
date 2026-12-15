# DunMa IDE

NetBeans-style IDE for **DunMa**, a declarative language for turn-based RPG character and combat specification.

## What's inside

* **Editor** (CodeMirror 6) with DunMa highlighting, folding, completion, hover docs, live lint and breakpoints.
* **Three analyzers** sharing one pipeline: Lexical (tokens), Syntax (AST tree) and Semantic (engine roles, symbol tables, stat references, diagnostics).
* **Problems window** across the project, filterable by severity, stage and file.
* **Seeded battle simulator** with two views of the same session: **Logs** (every event with its calculations) and **Play** (a game-style arena).
* **Debugger, test runner, build/package lifecycle, built-in versioning and terminal.**
* **Dark/light themes** plus accent **skins**.

## DunMa in brief

```dunma
engine { vital: hp; initiative: spd; attack: atk; }

unit Pyraxis {
    stat hp = 230;
    stat atk = 11;
    stat burn = 0;
    passive EmberCrown on damaged limit 1 per turn { modify burn 1 to source; }
    ability Sear priority 1 { deal self.atk to target; }
    ability AshNova priority 2 {                    // AoE when wounded
        deal self.atk + target.burn to [enemies];   // every living enemy
        modify burn 1 to [enemies];
    }
}

battle AshenCrucible {   // party units omitted for brevity
    team A: Mavra, Ione, Vess;
    team B: Pyraxis;
    seed 77;
}

run AshenCrucible;
```

Effect recipients are `self`, `target`, `source`, `enemies`, `allies` - or an array grouping them (`[enemies]`, `[allies]`, `[target, source]`). References inside expressions stay `self.stat`, `target.stat` and `source.stat`.

The bundled project ships four sample programs (`skirmish`, `cycle_demo`, `cinder_boss`, `ashen_crucible`) and three test suites (`tests/skirmish.dtest`, `tests/bosses.dtest`, `tests/errors.dtest` - the latter asserts specific diagnostics from intentionally broken fixtures). Run them with **Alt+F6**.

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

## Demos

* [`demos/emberfall`](demos/emberfall) - **Emberfall · Cinder Court**, a card RPG built on DunMa. It is completely self-contained: open `demos/emberfall/index.html` in a browser - no server or build step (the compiled runtime and rule bundle are included).

## Documentation

* [Full technical documentation](docs/DOCUMENTATION.md)
* [Completed v2 checklist](docs/CHECKLIST.md)
* [DunMa vs Godot comparison](docs/GODOT-COMPARISON.md)
* [Simulated Play update](docs/SIMULATED-PLAY-UPDATE.md)
