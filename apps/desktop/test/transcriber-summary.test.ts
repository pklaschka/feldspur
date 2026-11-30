/** Bilanz nach „Fertig“ im Mitschreiben (Issue #198, `apps/desktop/src/renderer/transcriber/summary.ts`). */
import { describe, expect, it } from "vite-plus/test";
import type { SessionView } from "../src/shared/api.ts";
import { sessionSummary } from "../src/renderer/transcriber/summary.ts";

const line = (id: string, sourceId: string) => ({ id, sourceId, atMs: 0, speaker: "", text: "x" });
const note = (sourceId: string, done: boolean) => ({
  id: `n-${sourceId}-${done}`,
  sourceId,
  fromMs: 0,
  toMs: null,
  text: "?",
  done,
});
function view(transcript: ReturnType<typeof line>[], notes: ReturnType<typeof note>[] = []): SessionView {
  return {
    rows: [
      { id: "a", label: "A-01" },
      { id: "b", label: "A-02" },
    ],
    transcript,
    notes,
  } as unknown as SessionView;
}

describe("Bilanz nach „Fertig“", () => {
  it("nennt nichts, wenn in der Sitzung keine Zeile entstand", () => {
    expect(sessionSummary(view([line("alt", "a")]), new Set())).toBeNull();
  });

  it("zählt nur Zeilen dieser Sitzung und die offenen Notizen", () => {
    const v = view([line("alt", "a"), line("n1", "a"), line("n2", "a")], [note("a", false), note("a", true)]);
    expect(sessionSummary(v, new Set(["n1", "n2"]))).toBe("2 Zeilen in dieser Sitzung zu A-01, 1 Notiz offen.");
  });

  it("zählt gelöschte Zeilen nicht mit", () => {
    expect(sessionSummary(view([line("n1", "a")]), new Set(["n1", "weg"]))).toBe("1 Zeile in dieser Sitzung zu A-01.");
  });

  it("nennt jede Aufnahme, nach einem Wechsel der Tonquelle", () => {
    const v = view([line("n1", "a"), line("n2", "b"), line("n3", "b")]);
    expect(sessionSummary(v, new Set(["n1", "n2", "n3"]))).toBe("1 Zeile in dieser Sitzung zu A-01 und 2 zu A-02.");
  });
});
