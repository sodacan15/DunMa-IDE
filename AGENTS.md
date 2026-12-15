# Architecture
- Keep Simulated Play battlefield rendering in features/play/BattleArena.tsx and derive feedback from existing session events; visual changes must not alter combat rules.
- Scope play-test styles in styles/play.css and import them after existing styles so the rest of the IDE retains its theme.
- Use PlayButton for play-test command controls to keep their HTML behavior consistent.
