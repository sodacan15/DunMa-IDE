/**
 * Breakpoint gutter + current-execution-line highlight for the debugger.
 * Breakpoint state is owned by React (per file); the editor is told about it
 * through a StateEffect so the gutter re-renders.
 */
import { RangeSet, StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, GutterMarker, gutter, type DecorationSet } from "@codemirror/view";

export const setBreakpointsEffect = StateEffect.define<number[]>();
export const setExecLineEffect = StateEffect.define<number | null>();

const bpMarker = new (class extends GutterMarker {
  toDOM() {
    const el = document.createElement("span");
    el.className = "nb-bp-dot";
    return el;
  }
})();

const breakpointField = StateField.define<number[]>({
  create: () => [],
  update(value, tr) {
    for (const e of tr.effects) if (e.is(setBreakpointsEffect)) return e.value;
    return value;
  },
});

const execField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    for (const e of tr.effects) {
      if (e.is(setExecLineEffect)) {
        if (e.value === null || e.value > tr.state.doc.lines) return Decoration.none;
        const line = tr.state.doc.line(e.value);
        return Decoration.set([Decoration.line({ class: "nb-exec-line" }).range(line.from)]);
      }
    }
    return value.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

export function breakpointGutter(onToggle: (line: number) => void) {
  return [
    breakpointField,
    execField,
    gutter({
      class: "nb-bp-gutter",
      markers: (view) => {
        const lines = view.state.field(breakpointField);
        const marks = lines.filter((l) => l <= view.state.doc.lines).sort((a, b) => a - b).map((l) => bpMarker.range(view.state.doc.line(l).from));
        return RangeSet.of(marks);
      },
      initialSpacer: () => bpMarker,
      domEventHandlers: {
        mousedown(view, block) {
          onToggle(view.state.doc.lineAt(block.from).number);
          return true;
        },
      },
    }),
  ];
}
