/**
 * Doppelklick in „Durchsehen“: was ein Element der Zeitachse, der Kontext-Zeile oder von „Ohne Uhrzeit“ öffnet
 * (`apps/desktop/src/renderer/review/open.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import { openContext, openHint, openItem, openRow } from "../src/renderer/review/open.ts";
import type { Item } from "../src/renderer/timeline.ts";
import type { ContextRow, DiaryEntryRow, EpisodeRow, GapRow, SourceRow } from "../src/shared/api.ts";

// Erfundenes Beispiel, keine Forschungsdaten.
const row = (kind: SourceRow["kind"], o: Partial<SourceRow> = {}) =>
  ({ id: `q-${kind}`, kind, previewable: false, isPdf: false, ...o }) as SourceRow;
const clip = (r: SourceRow): Item => ({ type: "clip", row: r, track: 0, t0: 0, t1: 60_000 });
const point = (r: SourceRow): Item => ({ type: "point", row: r, track: 0, t0: 0, t1: 0 });

describe("openRow", () => {
  it.each`
    art        | vorschau | pdf      | ziel
    ${"video"} | ${false} | ${false} | ${{ kind: "transcribe", sourceId: "q-video" }}
    ${"audio"} | ${false} | ${false} | ${{ kind: "transcribe", sourceId: "q-audio" }}
    ${"diary"} | ${true}  | ${false} | ${{ kind: "diary", id: "q-diary" }}
    ${"photo"} | ${true}  | ${false} | ${{ kind: "preview", sourceId: "q-photo" }}
    ${"other"} | ${false} | ${true}  | ${{ kind: "preview", sourceId: "q-other" }}
    ${"photo"} | ${false} | ${false} | ${null}
    ${"note"}  | ${false} | ${false} | ${null}
    ${"gps"}   | ${false} | ${false} | ${null}
  `("$art (Vorschau: $vorschau, PDF: $pdf) öffnet $ziel", ({ art, vorschau, pdf, ziel }) => {
    expect(openRow(row(art, { previewable: vorschau, isPdf: pdf }))).toEqual(ziel);
  });
});

describe("openItem", () => {
  it("Audio und Video auf der Achse öffnen das Mitschreiben, Fotos die große Vorschau", () => {
    expect(openItem(clip(row("video")))).toEqual({ kind: "transcribe", sourceId: "q-video" });
    expect(openItem(point(row("photo", { previewable: true })))).toEqual({ kind: "preview", sourceId: "q-photo" });
  });

  it("ein Tagebuchbalken öffnet das Abtippen bei seinem Eintrag, nicht nur bei der Seite", () => {
    const entry = { id: "e-7" } as DiaryEntryRow;
    const it: Item = { type: "diary", row: row("diary"), track: 0, t0: 0, t1: 60_000, entry };
    expect(openItem(it)).toEqual({ kind: "diary", id: "e-7" });
  });

  it("Episoden und Zwischenzeiten zoomen auf ihre Länge, ohne Länge geschieht nichts", () => {
    const ep: Item = { type: "episode", ep: {} as EpisodeRow, t0: 1000, t1: 5000 };
    const gap: Item = { type: "gap", gap: {} as GapRow, t0: 5000, t1: 5000 };
    expect(openItem(ep)).toEqual({ kind: "zoom", fromMs: 1000, toMs: 5000 });
    expect(openItem(gap)).toBeNull();
  });
});

describe("openContext", () => {
  const ctx = (o: Partial<ContextRow>) =>
    ({ key: "k", entryId: null, sourceId: null, thumb: null, ...o }) as ContextRow;
  const thumb = { sourceId: "t-01", region: null, previewable: true, isPdf: false };

  it.each`
    stück                               | c                                                      | ziel
    ${"Eintrag auf einer Seite"}        | ${ctx({ entryId: "e-1", thumb })}                      | ${{ kind: "diary", id: "e-1" }}
    ${"Text ohne Scan"}                 | ${ctx({ entryId: "e-2" })}                             | ${null}
    ${"Foto als Kontext"}               | ${ctx({ key: "source:q-photo", sourceId: "q-photo" })} | ${{ kind: "preview", sourceId: "q-photo" }}
    ${"ganze Tagebuchseite"}            | ${ctx({ key: "source:q-diary", sourceId: "q-diary" })} | ${{ kind: "diary", id: "q-diary" }}
    ${"Quelle, die es nicht mehr gibt"} | ${ctx({ key: "source:weg", sourceId: "weg" })}         | ${null}
  `("$stück öffnet $ziel", ({ c, ziel }) => {
    const rows = [row("photo", { previewable: true }), row("diary", { previewable: true })];
    expect(openContext(c, rows)).toEqual(ziel);
  });
});

it("die Karte unter dem Mauszeiger nennt, was der Doppelklick tut", () => {
  expect(openHint({ kind: "transcribe", sourceId: "q" })).toBe("Doppelklick: mitschreiben");
  expect(openHint({ kind: "diary", id: "e" })).toBe("Doppelklick: im Tagebuch abtippen");
  expect(openHint(null)).toBeNull();
});
