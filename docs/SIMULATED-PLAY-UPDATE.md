# Simulated Play — visual update (v2)

## What changed
- A battlefield with stylized combatants, team formations, live health meters, active-turn labels, and clickable enemy targets.
- Attack and hit motion, damage/healing numbers derived from the existing action/passive events, defeat states, and a match winner overlay.
- Flat GitHub-inspired light surfaces, subtle gray borders, green player accents and blue opponent accents. No decorative gradients or glows in Simulated Play. The surrounding IDE theme is unchanged.
- Existing manual turns, AI turns, pace selection, pause/resume, restart, stat lookup, and event feed remain available.
- Reduced-motion preferences disable animation.

## Open and play
Unzip the Windows download and open `DunMa IDE.exe`. Click the game-controller toolbar icon (Simulated Play), choose a battle, and click **Start battle** or **Run AI test**. On your turn, click an enemy on the battlefield, choose an action, and execute it. Use **Pause test** / **Resume test** to control automatic playback.

## Scope and accuracy
Characters are stylized stand-ins based on unit names; appearance does not create unit classes or change combat behavior. Health values, damage/healing numbers and passive feedback come from the existing session data. Effects within a turn resolve together; this is turn visualization, not a separate real-time game engine. The original prototype's AI and combat rules are unchanged.

## Verification
Verified in Chromium: starting Skirmish, stepping AI turns, damage (-7) and Thorns (-2) feedback, clicking an arena enemy, executing a player action, pause/resume, full AI playback to B wins, restart, and smaller-window scrolling. No browser runtime errors were observed. Windows packaging completed; the native Windows executable was not run on this Linux host.

## Source organization
`features/play/BattleArena.tsx` contains the battlefield and character drawing; `features/play/PlayButton.tsx` centralizes play controls; `styles/play.css` contains the scoped palette and animation. The lexer, parser and engine were not changed.
