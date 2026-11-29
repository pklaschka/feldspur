/**
 * Gemerkte Stelle in der Vorschau als Uhrzeit (`apps/desktop/src/renderer/watch/position.ts`): Beim Wechsel zwischen
 * Echtzeit und Episoden bleibt man am selben Moment des Einsatzes, nicht an derselben Sekunde der Montage.
 */
import { DEFAULT_FORMAT } from "@feldspur/media/layout";
import { describe, expect, it } from "vite-plus/test";
import { clockAt, montageAt } from "../src/renderer/watch/position.ts";
import type { MontagePreview, PreviewPiece } from "../src/shared/api.ts";

// Erfundenes Beispiel: Episode 10:00–10:05, Pause bis 11:00, Episode 11:00–11:10.
const H10 = 36_000_000;
const H11 = 39_600_000;
const piece = (fromMs: number, toMs: number, kind: PreviewPiece["kind"], clock0: number): PreviewPiece => ({
  fromMs,
  toMs,
  kind,
  clock0,
  title: "",
  body: "",
  videos: [],
  audios: [],
});
const plan = (pieces: PreviewPiece[]): MontagePreview => ({
  durationMs: pieces.at(-1)!.toMs,
  format: DEFAULT_FORMAT,
  header: { title: "Testmarkt", date: "2026-09-14", montageId: "FS-TEST-TEST", modeLabel: "Echtzeit" },
  pieces,
});
// Echtzeit: die Pause läuft in voller Länge (55 min).
const echtzeit = plan([
  piece(0, 300_000, "episode", H10),
  piece(300_000, 3_600_000, "gap", H10 + 300_000),
  piece(3_600_000, 4_200_000, "episode", H11),
]);
// Episoden: die Pause ist eine Tafel von 3 s.
const episoden = plan([
  piece(0, 300_000, "episode", H10),
  piece(300_000, 303_000, "card", H10 + 300_000),
  piece(303_000, 903_000, "episode", H11),
]);

describe("Stelle in der Vorschau als Uhrzeit", () => {
  it("bleibt beim Wechsel von Echtzeit zu Episoden am selben Moment", () => {
    // Angenommen: in Echtzeit bei 11:02 (1 h 2 min nach Beginn)
    const clock = clockAt(echtzeit, 3_720)!;
    expect(clock).toBe(H11 + 120_000);
    // Dann: steht man in den Episoden bei 11:02, also 2 min in der zweiten Episode
    expect(montageAt(episoden, clock)).toBe(423);
    // Und: zurück in Echtzeit wieder bei derselben Sekunde
    expect(montageAt(echtzeit, clockAt(episoden, 423)!)).toBe(3_720);
  });

  it("steht am Beginn der Tafel, wenn die Stelle in einer gekürzten Pause lag", () => {
    expect(montageAt(episoden, clockAt(echtzeit, 1_800)!)).toBe(300);
    // Eine Tafel zeigt den Beginn der Pause, egal wie weit sie gelaufen ist
    expect(clockAt(episoden, 302)).toBe(H10 + 300_000);
  });

  it("bleibt in den Grenzen der Montage", () => {
    expect(montageAt(echtzeit, H10 - 60_000)).toBe(0);
    expect(montageAt(echtzeit, H11 + 3_600_000)).toBe(4_200);
    expect(clockAt(plan([piece(0, 0, "episode", H10)]), 5)).toBe(H10);
    expect(clockAt({ ...echtzeit, pieces: [] }, 5)).toBeNull();
  });
});
