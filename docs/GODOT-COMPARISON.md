# DunMa vs Godot for prototyping a turn-based RPG

> A practical comparison with screenshots and matching test cases.
> DunMa IDE v2 · Godot 4.x as the reference engine

## TL;DR

They solve different halves of the same problem:

- **Godot** is a full game engine: rendering, scenes, UI, input, audio, animation, physics, save systems, export.
- **DunMa** is a declarative character + combat-rules language with a deterministic resolver and an authoring IDE.

For an RPG you usually want **DunMa to design and test the combat rules**, and **Godot to ship the game** (or to reuse the rules by exporting them). They complement rather than compete.

## At a glance

| Concern | DunMa IDE | Godot 4 |
|---|---|---|
| Character definition | `unit` blocks: stats, passives (ECA), abilities with priority/unlock | Scripts + `Resource` files (`Combatant.gd`), scenes |
| Combat rules | Declared in the language; engine resolves them | You write the turn manager in GDScript |
| Determinism | Seeded; identical trace for identical input (built in) | Possible, but up to your code |
| Static analysis | Lexical, syntax (AST) and semantic analyzers built in | GDScript warnings; no AST visualizer |
| Testing | `.dtest` assertions over the deterministic trace | GUT / GdUnit4, arbitrary unit tests |
| UI / story / visuals | None - the IDE's Play view is for prototyping only | Everything: scenes, animation, dialogue, audio |
| Export | Windows/desktop app (IDE), compiled JSON modules | Everywhere Godot exports |
| Learning curve | Small DSL, hours | Full engine, weeks |
| Best role | Rules prototyping, balance, tests | The actual game |

## Screenshots

![The DunMa IDE with the Ashen Crucible program open](screenshots/ide-editor.jpeg)

*The DunMa IDE: CodeMirror editor with live lint, project tree, output dock. The bottom dock hosts the Lexical, Syntax and Semantic analyzers plus the battle simulator.*

![Simulated Play: the game-style Play view](screenshots/play-mode.jpeg)

*Play view - the same battle session the Logs view inspects event by event.*

> Godot screenshots are not included here because Godot is not installed in this environment; its side is shown as code/scene sketches below. The DunMa screenshots are from the real running IDE.

## Test case 1 - a retaliation passive

### DunMa

```dunma
engine { vital: hp; initiative: spd; attack: atk; }

unit Knight {
    stat hp = 40;  stat atk = 12;  stat def = 5;  stat spd = 6;
    passive Thorns on damaged limit 1 per turn { deal 2 to source; }
}

unit Goblin {
    stat hp = 18;  stat atk = 7;  stat def = 2;  stat spd = 8;
}

battle Skirmish { team A: Knight; team B: Goblin; seed 42; }
```

```text
# tests/skirmish.dtest
use src/skirmish.dunma
test valid
test winner Skirmish B
test rounds Skirmish <= 30
test fires Skirmish Thorns
test events Skirmish > 5
test survivors Skirmish B >= 1
test no-chain-limit Skirmish
```

The test suite runs against the deterministic event trace, so a balance change that flips the outcome fails the suite immediately.

### Godot equivalent (GDScript)

```gdscript
# combatant.gd
class_name Combatant extends Resource
@export var unit_name: String
@export var stats: Dictionary = {"hp": 40, "atk": 12, "def": 5, "spd": 6}
@export var passives: Array[String] = []

# battle.gd
func apply_damage(target: Combatant, amount: int, source: Combatant) -> void:
    target.stats.hp = maxi(0, target.stats.hp - amount)
    for passive in target.passives:
        if passive == "thorns":
            source.stats.hp = maxi(0, source.stats.hp - 2)
```

```gdscript
# test_thorns.gd - GdUnit4
func test_thorns_retaliates() -> void:
    var knight := Combatant.new()
    var goblin := Combatant.new()
    goblin.stats.hp = 10
    Battle.new().apply_damage(goblin, 3, knight)
    assert_that(knight.stats.hp).is_equal(38)
```

**Takeaway:** both can test the rule, but DunMa tests the *whole battle* declaratively (`winner`, `rounds`, `fires`…), while Godot tests the individual functions you wrote.

## Test case 2 - damage over time

### DunMa (event-driven burn, since the language has no turn-start event)

```dunma
unit Pyraxis {
    stat hp = 150;  stat atk = 11;  stat def = 4;  stat spd = 5;  stat burn = 0;
    passive EmberCrown on damaged limit 1 per turn { modify burn 1 to source; }
    ability Sear priority 1 { deal self.atk to target; modify burn 1 to target; }
}
unit Vess {
    stat hp = 46;  stat atk = 8;  stat def = 4;  stat spd = 8;  stat burn = 0;
    passive Shed on healed when self.burn > 0 limit 1 per turn { deal self.burn to self; heal 2 to self; }
}
```

### Godot

In Godot you'd model a `StatusEffect` resource with `duration`, `stacks` and a `tick()` callback, and call it from your turn manager:

```gdscript
class_name Burn extends StatusEffect
func on_turn_start(owner: Combatant) -> void:
    owner.stats.hp = maxi(0, owner.stats.hp - stacks)
    stacks -= 1
    if stacks <= 0:
        owner.statuses.erase(self)
```

**Takeaway:** Godot handles "over time" naturally because *you* own the turn loop. DunMa's loop is fixed, so DoT has to be encoded through events (as above) - fine for a prototype, but a real reason to extend the language or keep the runtime loop in Godot.

## Integration paths

1. **Design in DunMa, ship in Godot.** Author units and battles in the IDE, validate with `.dtest`, then either port the resolver to GDScript or run the compiled module data through your own Godot resolver. The IDE's *Build* target writes `build/<file>.dmc.json` (`dunma-compiled/1`) with engine, policies, units and battles - easy to load with `JSON.parse_string`.
2. **Keep the TS core as the rules oracle.** DunMa's `src/core` is UI-free. For a desktop/web RPG you can embed it directly; for Godot you can run it in a companion tool or webview to compare against the GDScript port.
3. **Use the IDE as the balance lab.** Run hundreds of seeded simulations, inspect the Logs trace, tweak numbers, re-run the suite - then move the settled numbers into Godot.

## Where each wins

| DunMa | Godot |
|---|---|
| Readable, reviewable character sheets | Full presentation layer |
| Built-in deterministic tests | Real input, audio, animation |
| Analyzer feedback on every edit | Mature scene/UI system |
| Zero setup combat simulator | Export to every platform |
| Fast balance iteration | Save systems, localization, tools |

## Honest limitations of the DunMa side

- No ally-targeted effects (only `self`, enemy `target`, `source`), no AoE.
- Passives only react to `damaged`, `healed`, `defeated` - no turn-start/end hooks.
- Statuses are numeric stats you invent; there is no status system.
- The interpreter implements a prototype subset of the reserved language.
- It renders nothing: the IDE's Play view is a prototyping surface, not a game UI.

## Recommendation

Prototype the mechanics in DunMa, lock the balance with `.dtest`, then build the game in Godot and consume the compiled module (or port the resolver). Keep the DunMa project as the living design document and regression harness - it catches balance breaks in seconds, which is exactly the part Godot does not give you for free.
