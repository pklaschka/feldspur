/** Texte zum Einsammeln (Issue #197, `apps/desktop/src/renderer/importText.ts`). */
import { describe, expect, it } from "vite-plus/test";
import type { ScanTally } from "../src/shared/api.ts";
import { doneSentence, kindCounts, readingLine, spanText } from "../src/renderer/importText.ts";

const t = (when: string) => Date.parse(`2026-09-${when}:00Z`);
const tally = (p: Partial<ScanTally>): ScanTally => ({
  kinds: {},
  devices: 0,
  fromMs: null,
  toMs: null,
  durationMs: 0,
  ...p,
});

describe("Einsammeln zählt mit", () => {
  it("zählt nur Arten, die vorkamen, in fester Reihenfolge", () => {
    expect(kindCounts(tally({ kinds: { photo: 24, video: 12, diary: 1 } }))).toEqual([
      { kind: "video", n: 12, word: "Videos" },
      { kind: "photo", n: 24, word: "Fotos" },
      { kind: "diary", n: 1, word: "Tagebuchseite" },
    ]);
  });

  it.each`
    von           | bis           | text
    ${"14T09:57"} | ${"14T13:42"} | ${"von 09:57 bis 13:42"}
    ${"14T22:10"} | ${"15T01:30"} | ${"von 14.09. 22:10 bis 15.09. 01:30"}
    ${"14T10:00"} | ${"14T10:00"} | ${"um 10:00"}
  `("Spanne $von bis $bis heißt „$text“", ({ von, bis, text }) => {
    expect(spanText(tally({ fromMs: t(von), toMs: t(bis) }))).toBe(text);
  });

  it("nennt beim Lesen Geräte und Spanne laut Gerätezeit", () => {
    expect(readingLine(tally({ devices: 4, fromMs: t("14T09:57"), toMs: t("14T13:42") }))).toBe(
      "Bisher 4 Geräte erkannt, Aufnahmen laut Gerätezeit von 09:57 bis 13:42.",
    );
    expect(readingLine(tally({}))).toBeNull();
  });

  it("fasst den Tag danach in einem Satz zusammen", () => {
    const found = tally({ devices: 5, fromMs: t("14T09:57"), toMs: t("14T13:42"), durationMs: (6 * 60 + 12) * 60_000 });
    expect(doneSentence({ added: 126, duplicates: 0, relinked: 0, found })).toEqual({
      head: "126 Quellen von 5 Geräten übernommen.",
      detail: "Aufnahmen von 09:57 bis 13:42, zusammen 6 Std. 12 Min.",
    });
  });

  it("meldet, was schon vorhanden war, auch wenn nichts dazukam", () => {
    // Auch wenn die Zahlen etwas enthielten: Ohne neue Quelle nennt die Meldung keine Zeiten und keine Länge.
    const found = tally({ devices: 2, fromMs: t("14T09:57"), toMs: t("14T13:42"), durationMs: 60_000 });
    expect(doneSentence({ added: 0, duplicates: 3, relinked: 1, found })).toEqual({
      head: "0 Quellen übernommen.",
      detail: "3 schon vorhanden, 1 fehlende Originaldatei neu verknüpft.",
    });
  });
});
