// @vitest-environment happy-dom
/**
 * The overlays of the montage video (`apps/desktop/src/renderer/montage`): which texts are drawn where, how large the
 * pictures are, and that the color scheme of the computer does not matter. happy-dom draws nothing, so the canvas is a
 * stand-in that records the texts; every character is 10 pixels wide.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { toPlainDateTimeMs } from "@feldspur/core/time";
import type { OverlayFrame, OverlayHeader } from "@feldspur/media";
import { DEFAULT_FORMAT, getMontageLayout, getVideoTiles, RESOLUTIONS } from "@feldspur/media/layout";
import { renderMontageOverlayPNGs } from "../../../../src/renderer/montage/index.ts";
import { createMontageOverlayPainter } from "../../../../src/renderer/montage/montageOverlay.ts";

const CHARACTER_WIDTH = 10;
const LAYOUT = getMontageLayout();
const HEADER: OverlayHeader = {
  title: "Wochenmarkt",
  montageId: "FS-53SQ-NM6H",
  montageModeLabel: "Echtzeit",
  timeZone: "Europe/Berlin",
};
const CAMERA = { label: "V-02 Kamera Stativ", fileName: "C0002.MP4", atMediaMs: 754_900 };
const RECORDER = { label: "A-01 Rekorder", fileName: "ZOOM0001.WAV", atMediaMs: 3_600_000 };

describe("the bar at the top", () => {
  it("names day and time, episode, session and montage ID", () => {
    expect(getTexts({})).toEqual(
      expect.arrayContaining(["14.09.2026, 10:41:07 MESZ", "Episode 1", "Wochenmarkt · Echtzeit", "FS-53SQ-NM6H"]),
    );
  });

  it("gives the time of a card only roughly", () => {
    expect(getTexts({ kind: "card", title: "Zwischenzeit" })).toContain("14.09.2026, ≈ 10:41 MESZ");
  });

  it.each`
    plainDateTime            | timeZone              | momentText
    ${"2026-09-14T23:59:59"} | ${"Europe/Berlin"}    | ${"14.09.2026, 23:59:59 MESZ"}
    ${"2026-09-15T00:00:30"} | ${"Europe/Berlin"}    | ${"15.09.2026, 00:00:30 MESZ"}
    ${"2026-12-24T00:00:00"} | ${"Europe/Berlin"}    | ${"24.12.2026, 00:00:00 MEZ"}
    ${"2026-09-15T00:00:30"} | ${"America/New_York"} | ${"15.09.2026, 00:00:30 GMT-4"}
  `("names the day the moment lies on: $momentText", ({ plainDateTime, timeZone, momentText }) => {
    const plainDateTimeMs = toPlainDateTimeMs(Temporal.PlainDateTime.from(plainDateTime));
    expect(getTexts({ plainDateTimeMs }, { ...HEADER, timeZone })).toContain(momentText);
  });

  it("keeps the montage ID whole and cuts off a long title of the session", () => {
    const texts = getTexts({}, { ...HEADER, title: "Wochenmarkt ".repeat(20) });
    expect(texts).toContain("FS-53SQ-NM6H");
    expect(texts.filter((text) => text.startsWith("Wochenmarkt"))).toEqual([expect.stringMatching(/… · Echtzeit$/)]);
  });

  it("cuts off a title so long that it would run into the montage ID, and keeps of the session only the kind of montage", () => {
    const texts = getTexts({ title: "Episode ".repeat(40) });
    expect(texts).toContain("FS-53SQ-NM6H");
    expect(texts.filter((text) => text.startsWith("Episode"))).toEqual([expect.stringMatching(/…$/)]);
    expect(texts.join()).not.toContain("Wochenmarkt");
    expect(texts).toContain("Echtzeit");
  });

  it.each(RESOLUTIONS)("says at %i lines whether the montage is in real time, and nothing overlaps", (height) => {
    // Given: a character is half as wide as the text is high
    const writtenTexts: { text: string; startX: number; endX: number; y: number }[] = [];
    const context2D = {
      font: "",
      measureText: (text: string) => ({
        width: [...text].length * (Number(/([\d.]+)px/.exec(context2D.font)![1]) / 2),
      }),
      clearRect: () => {},
      fillRect: () => {},
      fillText: (text: string, startX: number, baselineY: number) =>
        writtenTexts.push({ text, startX, endX: startX + context2D.measureText(text).width, y: baselineY }),
    };
    const montageLayout = getMontageLayout({ ...DEFAULT_FORMAT, height });
    // When: a card with a long title is drawn
    createMontageOverlayPainter(
      context2D as unknown as OffscreenCanvasRenderingContext2D,
      { ...HEADER, title: "Wochenmarkt, zweiter Besuch" },
      montageLayout,
    )(createOverlayFrame({ kind: "card", title: "Zwischenzeit übersprungen" }));
    // Then
    const topBarTexts = writtenTexts.filter(({ y }) => y < montageLayout.top.height);
    expect(topBarTexts.some(({ text }) => text.endsWith("Echtzeit"))).toBe(true);
    const textsFromLeft = topBarTexts.toSorted((a, b) => a.startX - b.startX);
    for (const [index, { endX }] of textsFromLeft.slice(0, -1).entries())
      expect(endX).toBeLessThanOrEqual(textsFromLeft[index + 1]!.startX);
  });
});

describe("the main area and the bar at the bottom", () => {
  it("labels each video in its cell with file and position, cut off to whole seconds", () => {
    const labels = getWrittenTexts({ tiles: [CAMERA, { ...CAMERA, label: "V-03 Handy" }] }).filter(({ text }) =>
      text.startsWith("V-"),
    );
    expect(labels.map(({ text }) => text)).toEqual([
      "V-02 Kamera Stativ · C0002.MP4 · 0:12:34",
      "V-03 Handy · C0002.MP4 · 0:12:34",
    ]);
    // And: each is at the left of its own cell
    const cells = getVideoTiles(2, LAYOUT);
    expect(labels.map(({ x }) => x)).toEqual(cells.map((cell) => cell.x + 14));
  });

  it("gives up the device before file and position where a cell is too narrow", () => {
    const longLabel = `V-02 ${"Kamera am Eingang ".repeat(5)}`;
    const tiles = [
      { ...CAMERA, label: longLabel },
      { ...CAMERA, label: longLabel, fileName: `${"Marktplatz_".repeat(8)}.MP4` },
    ];
    const [shortLabel, cutLabel] = getTexts({ tiles }).filter((text) => text.startsWith("V-"));
    expect(shortLabel).toBe("V-02 · C0002.MP4 · 0:12:34");
    expect(cutLabel).toMatch(/^V-02 · Marktplatz_.*… · 0:12:34$/);
    expect(cutLabel!.length * CHARACTER_WIDTH).toBeLessThanOrEqual(getVideoTiles(2, LAYOUT)[0]!.width);
  });

  it("names each of many audio sources by short label, file and position", () => {
    const sounds = ["A-01", "A-02", "A-03"].map((shortLabel) => ({ ...RECORDER, label: `${shortLabel} Rekorder` }));
    expect(getTexts({ sounds })).toContain(
      "A-01 · ZOOM0001.WAV · 1:00:00   ·   A-02 · ZOOM0001.WAV · 1:00:00   ·   A-03 · ZOOM0001.WAV · 1:00:00",
    );
  });

  it.each`
    situation                    | wholeFileNames                      | fileNames
    ${"many sources"}            | ${[]}                               | ${["ZOOM0001.WAV", "ZOOM0002.WAV", "ZOOM0003.WAV", "ZOOM0004.WAV", "ZOOM0005.WAV"]}
    ${"long names of the files"} | ${[]}                               | ${[1, 2, 3].map((part) => `2026-09-14_Wochenmarkt_Interview_Standbetreiberin_Teil-${part}_final.wav`)}
    ${"one long name"}           | ${["ZOOM0001.WAV", "ZOOM0003.WAV"]} | ${["ZOOM0001.WAV", `${"Marktplatz_".repeat(12)}.wav`, "ZOOM0003.WAV"]}
  `(
    "keeps short label and position of every audio source where the bar is too narrow for $situation",
    ({ fileNames, wholeFileNames }: { fileNames: string[]; wholeFileNames: string[] }) => {
      // Given: more than the bar holds, also without the devices
      const sounds = fileNames.map((fileName, soundIndex) => ({
        label: `A-0${soundIndex + 1} Rekorder`,
        fileName,
        atMediaMs: (soundIndex + 1) * 60_000,
      }));
      const roomWidth = LAYOUT.bottom.width - 16 - 52;
      const shortTextLength = sounds.map(({ fileName }) => `A-01 · ${fileName} · 0:01:00`).join("   ·   ").length;
      expect(shortTextLength * CHARACTER_WIDTH).toBeGreaterThan(roomWidth);
      // When
      const soundsText = getTexts({ sounds }).find((text) => text.startsWith("A-01"))!;
      // Then: only names of files are cut off, and the line fits
      const soundTexts = soundsText.split("   ·   ");
      expect(soundTexts).toHaveLength(sounds.length);
      for (const [soundIndex, soundText] of soundTexts.entries()) {
        expect(soundText.startsWith(`A-0${soundIndex + 1} · `)).toBe(true);
        expect(soundText.endsWith(` · 0:0${soundIndex + 1}:00`)).toBe(true);
      }
      expect(soundsText.length * CHARACTER_WIDTH).toBeLessThanOrEqual(roomWidth);
      // Then: a name that fits into its share of the line stays whole
      for (const fileName of wholeFileNames) expect(soundsText).toContain(` · ${fileName} · `);
    },
  );

  it.each`
    situation                     | overlayFrame                               | message             | soundText
    ${"only sound runs"}          | ${{ sounds: [RECORDER] }}                  | ${"Nur Ton"}        | ${"A-01 Rekorder · ZOOM0001.WAV · 1:00:00"}
    ${"nothing runs"}             | ${{ kind: "gap" }}                         | ${"Keine Aufnahme"} | ${"Kein Ton"}
    ${"only the video has sound"} | ${{ tiles: [CAMERA] }}                     | ${null}             | ${"Ton aus den Videos"}
    ${"both run"}                 | ${{ tiles: [CAMERA], sounds: [RECORDER] }} | ${null}             | ${"A-01 Rekorder · ZOOM0001.WAV · 1:00:00"}
  `("say what runs when $situation", ({ overlayFrame, message, soundText }) => {
    const texts = getTexts(overlayFrame);
    expect(texts).toContain(soundText);
    expect(texts.find((text) => ["Nur Ton", "Keine Aufnahme"].includes(text)) ?? null).toBe(message);
  });

  it("break the text of a card into at most six lines", () => {
    const word = "Zwischenzeit";
    const lines = getTexts({ kind: "card", title: "Pause", body: `${word} `.repeat(200) }).filter((text) =>
      text.startsWith(word),
    );
    expect(lines).toHaveLength(6);
    for (const line of lines) expect(line.length * CHARACTER_WIDTH).toBeLessThanOrEqual(LAYOUT.main.width - 240);
  });
});

describe("the pictures for the montage video", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(RESOLUTIONS.map((height) => ({ height })))(
    "are one PNG per moment in the size of the video at $height lines, drawn once the typeface is there",
    async ({ height }) => {
      // Given: a canvas that notes its size, and a typeface that is noted when it is loaded
      const steps: string[] = [];
      const { context2D, writtenTexts } = createNotingContext2D();
      vi.stubGlobal(
        "OffscreenCanvas",
        class {
          constructor(
            readonly width: number,
            readonly height: number,
          ) {
            steps.push(`canvas ${width} × ${height}`);
          }
          getContext = () => context2D;
          convertToBlob = async ({ type }: { type: string }) => new Blob([writtenTexts.at(-1)!.text], { type });
        },
      );
      const load = async (_font: string, text: string) => void steps.push(`font with ś: ${text.includes("ś")}`);
      Object.defineProperty(document, "fonts", { configurable: true, value: { load } });

      // When: two moments are asked for
      const overlayPNGs = await renderMontageOverlayPNGs(
        { ...HEADER, title: "Środa, coś" },
        [createOverlayFrame({ sounds: [] }), createOverlayFrame({ tiles: [CAMERA] })],
        { ...DEFAULT_FORMAT, height },
      );

      // Then: both come back in order
      expect(overlayPNGs.map((png) => new TextDecoder().decode(png))).toEqual(["Kein Ton", "Ton aus den Videos"]);
      // And: the typeface was loaded for the characters of the title too, before anything was drawn
      const { width } = getMontageLayout({ ...DEFAULT_FORMAT, height });
      expect(steps).toEqual(["font with ś: true", `canvas ${width} × ${height}`]);
    },
  );

  it("have the same colors in light and dark: the dark scheme changes none of the tokens they are made of", () => {
    const tokens = readFileSync(join(import.meta.dirname, "../../../../src/renderer/styles/tokens.css"), "utf8");
    const darkTokens = tokens.slice(tokens.indexOf("@media (prefers-color-scheme: dark)"));
    const overlayColors = [...tokens.matchAll(/(--montage-overlay-[\w-]+):\s*([^;]+);/g)];
    expect(overlayColors).toHaveLength(6);
    for (const [, token, value] of overlayColors) {
      const usedTokens = [...value!.matchAll(/var\((--[\w-]+)\)/g)].map(([, usedToken]) => usedToken);
      for (const name of [token, ...usedTokens]) expect(darkTokens).not.toMatch(new RegExp(`${name}\\s*:`));
    }
  });
});

function getTexts(...given: Parameters<typeof getWrittenTexts>) {
  return getWrittenTexts(...given).map(({ text }) => text);
}

function getWrittenTexts(overlayFrame: Partial<OverlayFrame>, header = HEADER) {
  const { context2D, writtenTexts } = createNotingContext2D();
  createMontageOverlayPainter(context2D, header, LAYOUT)(createOverlayFrame(overlayFrame));
  return writtenTexts;
}

function createOverlayFrame(overlayFrame: Partial<OverlayFrame>): OverlayFrame {
  return {
    montageMs: 0,
    plainDateTimeMs: toPlainDateTimeMs(Temporal.PlainDateTime.from("2026-09-14T10:41:07")),
    kind: "episode",
    title: "Episode 1",
    body: "",
    tiles: [],
    sounds: [],
    ...overlayFrame,
  };
}

/** A canvas that notes what is written on it. */
function createNotingContext2D() {
  const writtenTexts: { text: string; x: number; y: number }[] = [];
  const context2D = {
    measureText: (text: string) => ({ width: [...text].length * CHARACTER_WIDTH }),
    clearRect: () => {},
    fillRect: () => {},
    fillText: (text: string, startX: number, middleY: number) => writtenTexts.push({ text, x: startX, y: middleY }),
  } as unknown as OffscreenCanvasRenderingContext2D;
  return { context2D, writtenTexts };
}
