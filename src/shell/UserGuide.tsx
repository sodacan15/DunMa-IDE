/** In-app user guide: quick start, language, analyzers, simulation and unique features. */
import { BookOpen, Braces, Gamepad2, Keyboard, ShieldCheck, Sparkles, TerminalSquare } from "lucide-react";

const SHORTCUTS: [string, string][] = [
  ["Ctrl+N / Ctrl+O", "New file / open file or project"],
  ["Ctrl+S / Ctrl+Shift+S", "Save / save all"],
  ["F9", "Validate the active file"],
  ["F6 / Alt+F6", "Run the battle / run the test suite"],
  ["F11 / Shift+F11", "Build / clean and build"],
  ["Ctrl+F5 · F5 · F8", "Debug · continue · step"],
  ["Alt+Shift+F", "Format document"],
  ["Ctrl+F", "Find / replace"],
];

export function UserGuide() {
  return (
    <div className="nb-guide">
      <section>
        <h3><Sparkles size={15} /> Unique features</h3>
        <ul>
          <li><b>Declarative combat rules.</b> Characters are described, not scripted - passives are event → condition → action rules.</li>
          <li><b>Deterministic by design.</b> The same declarations plus the same seed produce the exact same event trace, so tests and replays are reproducible.</li>
          <li><b>One pipeline, three analyzers.</b> The lexical, syntax and semantic windows all read the same core, so what you see matches what runs.</li>
          <li><b>Logs vs Play.</b> One live session can be inspected event-by-event in Logs or played like a game in Play.</li>
          <li><b>Self-contained toolchain.</b> Editor, debugger, tests, versioning and terminal ship in one offline app.</li>
        </ul>
      </section>

      <section>
        <h3><BookOpen size={15} /> Quick start</h3>
        <ol>
          <li>Open a <code>.dunma</code> file from <b>Projects</b>, or press <kbd>Ctrl+N</kbd>.</li>
          <li>Press <kbd>F9</kbd> to validate, <kbd>F6</kbd> to simulate the selected battle.</li>
          <li>Open <b>Simulated Play</b> from the toolbar and switch between <b>Logs</b> (full event log) and <b>Play</b> (game view).</li>
          <li>Press <kbd>Alt+F6</kbd> to run the <code>.dtest</code> suite, <kbd>F11</kbd> to build.</li>
        </ol>
      </section>

      <section>
        <h3><Braces size={15} /> The DunMa language in brief</h3>
        <pre className="nb-guide-code">{`engine { vital: hp; initiative: spd; attack: atk; }
policy { order: priority, specific, declared; }

unit Knight {
    stat hp = 40;  stat atk = 12;  stat def = 5;  stat spd = 6;
    passive Thorns on damaged limit 1 per turn { deal 2 to source; }
    ability Smash priority 1 { deal self.atk - target.def to target; }
}

battle Skirmish { team A: Knight; team B: Goblin, Goblin; seed 42; }
run Skirmish;`}</pre>
        <p><b>Units</b> declare stats, passives and abilities. <b>Passives</b> react to <code>damaged</code>, <code>healed</code> or <code>defeated</code>. <b>Abilities</b> are chosen by priority, with optional <code>unlock when</code> conditions. Effects are <code>deal</code>, <code>heal</code> and <code>modify</code>, aimed at <code>self</code>, <code>target</code> or <code>source</code>.</p>
      </section>

      <section>
        <h3><TerminalSquare size={15} /> Output windows</h3>
        <ul>
          <li><b><Braces size={13} /> Analyzers</b> - one dock tab with sub-tabs: <b>Lexical</b> (token stream), <b>Syntax</b> (AST tree) and <b>Semantic</b> (engine roles, symbol tables, stat references).</li>
          <li><b>Problems</b> - all lexical, syntax and semantic issues across the project, filterable by severity, stage and file. Select a row for the full message and an explanation of the code.</li>
          <li><b>Terminal</b>, <b>Debugger</b>, <b>Test Results</b>, <b>Versioning</b> - as their names suggest.</li>
        </ul>
        <p>Layout controls: <b>View → Focus Mode</b> (<kbd>Ctrl+Shift+M</kbd>) hides both docks, <b>Compact UI</b> tightens spacing, and double-clicking a splitter collapses that panel. The Projects/Navigator split is draggable too.</p>
      </section>

      <section>
        <h3><Gamepad2 size={15} /> Logs &amp; Play</h3>
        <p><b>Logs</b> is the analyst view: every event with its round, turn, chain depth and stat deltas, filterable by action, passive or system, plus the turn-input rail. <b>Play</b> is strictly the game: arena, turn order, commands and targets. Both drive the same battle session, so switching tabs keeps the fight going.</p>
      </section>

      <section>
        <h3><ShieldCheck size={15} /> Testing a battle</h3>
        <pre className="nb-guide-code">{`# tests/skirmish.dtest
use src/skirmish.dunma
test valid
test winner Skirmish B
test rounds Skirmish <= 30
test fires Skirmish Thorns
test events Skirmish > 5
test survivors Skirmish B >= 1
test stat Skirmish Knight hp >= 0
test no-chain-limit Skirmish

# tests/errors.dtest - error cases
use tests/fixtures/errors_semantic.dunma
test invalid
test diagnostic SEM-008`}</pre>
        <p>Supported assertions: <code>valid</code>, <code>invalid</code>, <code>diagnostic</code>, <code>no-diagnostic</code>, <code>winner</code>, <code>rounds</code>, <code>no-cycles</code>, <code>no-conflicts</code>, <code>fires</code>, <code>events</code>, <code>survivors</code>, <code>stat</code> and <code>no-chain-limit</code>.</p>
      </section>

      <section>
        <h3><Keyboard size={15} /> Shortcuts</h3>
        <table className="nb-table">
          <tbody>
            {SHORTCUTS.map(([keys, label]) => <tr key={keys}><td className="nb-mono" style={{ width: 190 }}>{keys}</td><td>{label}</td></tr>)}
          </tbody>
        </table>
        <p className="nb-dim">Help → Keyboard Shortcuts lists everything.</p>
      </section>

      <section>
        <h3>Project &amp; packaging</h3>
        <p>Workspace files live in the app's local storage - use <b>File → Export Project…</b> for a portable <code>.dunmaproj.json</code> backup. The Windows build is a folder app: keep the <code>.exe</code> beside its DLLs and <code>resources</code> folder. The folder can live anywhere (including the Desktop); nothing depends on the source tree.</p>
      </section>
    </div>
  );
}
