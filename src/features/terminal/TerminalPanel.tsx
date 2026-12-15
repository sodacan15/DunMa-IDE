/** Embedded terminal with history (↑/↓) backed by shell.ts. */
import { useEffect, useRef, useState } from "react";
import { out, type OutputLine } from "../compiler/compiler";
import { execute, type IdeShellContext } from "./shell";

export function TerminalPanel({ ctx, projectName }: { ctx: IdeShellContext; projectName: string }) {
  const [lines, setLines] = useState<OutputLine[]>([out("DunMa IDE terminal — type “help” for commands.", "muted")]);
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [cursor, setCursor] = useState(-1);
  const end = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => end.current?.scrollIntoView({ block: "end" }), [lines]);
  const prompt = `${projectName}$`;

  const submit = () => {
    const result = execute(input, ctx);
    if (result === "clear") setLines([]);
    else setLines((l) => [...l, out(`${prompt} ${input}`, "head"), ...result]);
    if (input.trim()) setHistory((h) => [input, ...h].slice(0, 50));
    setInput("");
    setCursor(-1);
  };

  return (
    <div className="nb-console nb-terminal" onClick={() => field.current?.focus()}>
      {lines.map((l, i) => <div key={i} className={`nb-out ${l.level}`}>{l.text}</div>)}
      <div className="nb-term-line">
        <span className="nb-out head">{prompt}</span>
        <input ref={field} aria-label="Terminal input" value={input} spellCheck={false} onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
            if (e.key === "ArrowUp") { const c = Math.min(cursor + 1, history.length - 1); setCursor(c); setInput(history[c] ?? ""); e.preventDefault(); }
            if (e.key === "ArrowDown") { const c = Math.max(cursor - 1, -1); setCursor(c); setInput(c < 0 ? "" : history[c]); e.preventDefault(); }
          }} />
      </div>
      <div ref={end} />
    </div>
  );
}
