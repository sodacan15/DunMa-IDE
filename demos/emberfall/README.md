# Emberfall · Cinder Court

A small, interactive card RPG built on **DunMa**, the turn-based combat DSL
from the DunMa IDE. Units, stats, abilities, passives, unlocks, auras, buffs and
encounters are declared in [`rules/emberfall.dunma`](rules/emberfall.dunma).
The interface is JavaScript: you choose a match or build a loadout, then pick
what each fighter does and watch the DunMa events resolve.

Open [`index.html`](index.html).

![the encounter](shot-battle.png)

## The two layers

| Layer | Language | Responsibility |
| --- | --- | --- |
| Units, skills, combat design | **DunMa** | Declares the roster, assists, bosses, abilities/passives, stat interactions, encounters and seeds. |
| Resolution engine | **TypeScript → JavaScript** | `src/play-engine.ts` is adapted from DunMa's own Simulated Play resolver: unlocks, passives, limits, trigger chains, turn order, assists and victory. Compiled to `vendor/play-engine.js`. |
| Interface engine + scenario handler | **JavaScript** | Draws the court, cards, meters, damage numbers and slashes; assembles matches and custom loadouts; maps DunMa events to the stage. |

The interface never invents combat math. When DunMa says `hp 42 → 27`, the stage
only animates `-15` and moves the bar to 27.

## Lobby

- **Three sample matches** for quick play: *Cinder Court*, *Oni Vigil* and
  *Tide & Mask*.
- **Build a loadout**: pick exactly **3 party members**, **1 assist** and
  **1 artifact**, choose an enemy contract, then enter the court.
- Hover a roster card for its dossier; click a selected party slot to remove it.
- A `?play=1&match=cinder` URL starts the first sample automatically.

### Stage

Three backdrops can be selected in the loadout panel:

- **Ember Court** - teal ruins
- **Cinder Cathedral** - gold and ash
- **Moonlit Marsh** - blue fog

The stage changes the arena palette immediately; sample matches bring their own
stage.

### Artifact slot

One artifact is equipped per run and its bonuses are applied to every party
member's DunMa stats before the battle starts:

| Artifact | Bonus |
| --- | --- |
| **EmberSigil** | +2 ATK, +1 ember |
| **WardenKnot** | +2 DEF, +1 ward |
| **MoonLedger** | +1 range, +1 move |
| **ChoirBell** | +8 HP, +1 combo |
| **GildedSpur** | +1 move, +1 might |

## Roster and archetypes

Each character has a role specialization. Their DunMa kits are built around it.

| Character | Archetype | Role |
| --- | --- | --- |
| **Kaelen** | Duelist | Combo striker; builds heat and might |
| **Vespera** | Hexer | Aura/reaction damage; stacks hex and frost |
| **Aurel** | Oracle | Party healing, wards and radiance |
| **Ciel** | Guardian | Tank/support with party wards |
| **Sol** | Vanguard | Bruiser who buffs might and takes hits |
| **Fen** | Berserker | Glass cannon; grows stronger when wounded |
| **Lumi** | Trickster | Speed, reactions and moon-blessed support |
| **Orin** | Artificer | Support / aura setup; tonic and ignition |
| **Sable** | Fencer | Melee counters and combo |
| **Tamsin** | Summoner | Healing, bells and party buffs |
| **Baph** | Juggernaut | Ward tank; damage scales with ward |
| **Korr** | Berserker | Reckless damage; hurts himself for burst |
| **Hexa** | Witch | Venom weaving and hex payoffs |
| **Dominique** | Dominatrix | Commands allies and turns combo into spotlight damage |
| **Lyko** | Lycanthrope | Builds gloom, then shifts into a lunar burst |
| **Mochi** | Familiar | Assist; mischief and ember |
| **Nilla** | Hound | Assist; healing and wards |
| **Pip** | Wisp | Assist; fire support and seals |
| **Glim** | Moth | Assist; debuffs and radiance |
| **Tuff** | Sentinel | Assist; wards and stone |
| **Morrow** | Omen | Assist; gloom and buffs |
| **Mawscale** | Beast | Boss |
| **Coinmaw** | Mimic | Boss |
| **Curator** | Warden | Boss |
| **Raiga** | Ravager | Oni boss |
| **Marrow** | Conductor | Hollow Choir boss |
| **Auroch** | Juggernaut | Gilded Bull boss |
| **Lumen** | Archivist | Star Archivist boss |

### Signature mechanics

- **Baph** - `Gore` and `Skyfall` add his current **ward** to damage; `HornGuard`
  keeps feeding that ward.
- **Korr** - `RecklessSwing` damages the target *and* himself, which feeds
  `Bloodrage` and `PainFuel`.
- **Hexa** - stacks **venom** on foes, then spends it through `CurseWeave`,
  `Blight` and `SoulLantern`.
- **Dominique** - `Command` buffs an ally, while `StagePresence` and `Encore`
  build the combo she turns into `Spotlight`.
- **Lyko** - builds **gloom** from wounds, then spends it on `LunarShift` for a
  stat surge or `MoonRend` for a finisher.

## Combat mechanics

### Board, range and movement

The battlefield is a **50 × 50 board** (2,500 cells) viewed through a camera
that follows the active fighter. Each DunMa unit declares `range` and
`move` stats, scaled for the larger field:

- **melee** units have range 1 (Kaelen, Sol, Fen, Raiga, Mawscale, Coinmaw),
- **ranged** units have range 3–4 (Vespera, Aurel, Ciel, Lumi, Mochi, Nilla),
- the Curator and Marrow sit in between.

The camera centers on whoever is acting, so the 50 × 50 field stays readable
while leaving room to flank, kite and retreat.

On your turn, highlighted cells are legal moves. Move up to your `move` value,
then act. Attack and support cards only reach targets inside your range; far
targets dim and their cards show **RANGE**. Enemies advance toward the party
and pick a target among the characters actually in reach.

### Combo meter, follow-ups and chains

The orb and five pips beside the hand show the active fighter's **combo**.
Abilities can build combo; after acting, a unit with combo may chain **one
follow-up**:

- play another card for the **same fighter**, or
- press **Chain** and choose another living ally to act immediately in their
  place.

A follow-up spends 1 combo and resolves without advancing the turn order again.
The hand switches to a follow-up hand, so you choose the chain or press **End**.
Enemies chain automatically.

### Free assist summons and resonance

When a fighter reaches **2 combo** on your turn, an assist card appears for
free. Summoning the assist:

- costs no action and does not end your turn,
- resolves one declared DunMa ability from your chosen assist,
- spends 2 combo (or consumes a full **Resonance** meter instead),
- can be used once per turn.

**Resonance** is the thin bar under the combo pips. It fills from resolved
actions and enemy turns. At 100 it glows, and the next assist is free even if
your combo is empty. Mochi brings mischief and ember; Nilla brings healing and
wards; Pip brings candle-fire seals; Glim brings moth-dust debuffs.

### Stack counter and skill fusions

Each fighter's name plate carries a **Σ stack counter** - the total of its
elemental auras and might/ward buffs. Stacks glow when they are active.

Skill pairs can also fuse. After two compatible skills resolve, a named fusion
fires as a free DunMa action:

| Skill 1 | Skill 2 | Fusion |
| --- | --- | --- |
| CinderFist | GraveBolt | **Steam Veil** - heal + ward |
| Lunge | Parry | **Riposte Ring** - damage + self ward |
| BellToll | LanternBlast | **Radiant Ignition** - damage + ember + radiance |
| MoonKiss | Chime | **Sanctum Chime** - bigger heal + ward |
| CinderFist | Howl | **Blood Ember** - damage + might |
| Dropkick | Tonic | **Crowd Tonic** - heal + might |

The fusion effects are declared on the `Fusion` unit in
`rules/emberfall.dunma`; the interface only detects the pair and resolves it.

### Enemy intents

On your turn, each enemy that can actually reach someone shows an intent chip:
the ability it is likely to use and the character it is aiming at. Reposition
out of range, raise a ward, or heal the marked ally before ending your turn.

### Elemental auras and reactions

Six auras are ordinary DunMa stats: **ember**, **frost**, **radiance**,
**gale**, **venom** and **gloom**. Reaction abilities are abilities whose unlock
condition asks for two auras:

| Reaction | Setup | Payoff |
| --- | --- | --- |
| **Meltdown** | ember + frost on a foe | Kaelen deals bonus damage and consumes both |
| **Soul Shatter** | frost + radiance on a foe | Vespera deals bonus damage and heals |
| **Prism Ward** | frost + radiance on an ally | Aurel heals, raises DEF and consumes both |
| **Solar Purge** | ember on a foe | Aurel burns the aura for bonus damage |
| **Sky Swell** | frost on a foe | Ciel turns the chill into damage |
| **Starfall** | frost + radiance on a foe | Lumi drops a star |
| **Storm Break** | gale on a foe | Baph turns the wind into a horn strike |
| **Blight** | venom + frost on a foe | Hexa corrodes the target |
| **Eclipse** | gloom + radiance on a foe | Dominique consumes both for damage and might |
| **Moon Rend** | gloom on a foe | Lyko tears the shadow open |

Auras appear as coloured E/F/R/G/V/G badges under the HP bar; only active auras
are shown.

### Buffing

**Might** and **ward** are buff stats used by the kits and damage formulas:

- might adds to several attacks (`self.might`),
- ward subtracts from incoming enemy damage (`target.ward`),
- buff abilities such as **Aegis**, **Crowd Roar**, **Tidal Hug** and
  **Propeller** raise them,
- active buffs appear as MGT / WRD badges; zero values fade out,
- the interactive resolver caps might and ward at 6 so a tank cannot become
  literally invincible.

### Party healing and support

Support abilities target allies. When a support card is in the hand, allies get
a dashed target ring; click an ally to change the target. Aurel, Ciel, Lumi,
Sol and Nilla all bring different flavours of healing or buffing.

### Randomized skillsets

`PlayEngine.randomSkillset()` keeps a random subset of each combatant's DunMa
abilities and occasionally puts a passive to sleep. Every unit keeps at least
one offensive option, and a combo source when it has one. Dormant abilities are
stamped **DORMANT**; locked ones show **LOCKED**. **REROLL** draws a new set.

### Seeded enemy targeting

Enemy AI picks targets with DunMa-style seeded randomness derived from the
battle seed, round and turn. It is random per decision but reproducible for a
run. The threatened character gets a red **◭** marker.

## Controls

- Click a card to act; click an enemy to change the attack target.
- Click an ally to change a support target.
- Scroll over the arena to zoom; arrow keys pan the 50 × 50 map. The camera
  recenters on the active fighter at the start of each turn.
- **AUTO** lets the interface choose for your party.
- **1× / 2× / 4×** changes playback speed.
- **REROLL** randomizes the skillset; **RESTART** keeps it.
- The result screen offers a new skillset, the same skillset, or a return to the
  lobby.

## Layout

```text
Emberfall/
├── index.html                 stage + lobby markup
├── styles.css                 all visual styling
├── game.js                    interface engine, scenario handler, roster
├── rules/
│   └── emberfall.dunma        units, abilities, auras, buffs, battles
├── src/
│   └── play-engine.ts         interactive DunMa resolver, assists, randomizer
├── rules-source.js            generated: the .dunma source as a JS string
├── vendor/
│   ├── dunma-core.js          generated: DunMa lexer/parser/engine bundle
│   └── play-engine.js         generated: interactive resolver bundle
└── tools/
    ├── build-rules.mjs        .dunma -> rules-source.js
    ├── build-core.ps1         rebuild the DunMa core bundle
    ├── balance-test.mjs       headless win-rate / round-count sweep
    └── sim-test.ts            full DunMa auto-battle trace
```

## Rebuilding

```powershell
powershell -ExecutionPolicy Bypass -File tools/build-core.ps1
node tools/build-rules.mjs
& "..\Educ\Dunma\DunMa-IDE\node_modules\.bin\esbuild.cmd" .\src\play-engine.ts --bundle --format=iife --global-name=PlayEngine --platform=browser --outfile=.\vendor\play-engine.js
```

Balance sweep:

```powershell
node tools/balance-test.mjs
```

## Notes

- Self-contained and offline: no server, account or network needed.
- Turn order is seeded from the DunMa battle seed; the randomized skillset uses
  its own run seed.
- Over-healing is possible in DunMa; HP bars clamp at full while the number can
  rise above the base maximum.
- The card/action presentation is a stage over the resolver, but every choice
  you make is resolved by the DunMa semantics above.
