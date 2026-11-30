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
  const a = (id: string) => line(id, "a");
  const b = (id: string) => line(id, "b");
  it.each([
    { fall: "keine neue Zeile", zeilen: [a("alt")], notizen: [], neu: [], bilanz: null },
    {
      fall: "nur Zeilen dieser Sitzung, offene Notizen",
      zeilen: [a("alt"), a("n1"), a("n2")],
      notizen: [note("a", false), note("a", true)],
      neu: ["n1", "n2"],
      bilanz: "2 Zeilen in dieser Sitzung zu A-01, 1 Notiz offen.",
    },
    {
      fall: "gelöschte Zeile zählt nicht",
      zeilen: [a("n1")],
      notizen: [],
      neu: ["n1", "weg"],
      bilanz: "1 Zeile in dieser Sitzung zu A-01.",
    },
    {
      fall: "Wechsel der Tonquelle",
      zeilen: [a("n1"), b("n2"), b("n3")],
      notizen: [],
      neu: ["n1", "n2", "n3"],
      bilanz: "1 Zeile in dieser Sitzung zu A-01 und 2 zu A-02.",
    },
  ])("$fall: $bilanz", ({ zeilen, notizen, neu, bilanz }) => {
    expect(sessionSummary(view(zeilen, notizen), new Set(neu))).toBe(bilanz);
  });
});
