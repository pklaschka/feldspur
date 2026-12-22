// @vitest-environment happy-dom
/**
 * The overlays of the montage (`apps/desktop/src/renderer/session/montage/montageOverlay.ts`): which texts stand where.
 * happy-dom draws nothing, so the canvas is a stand-in that notes the texts; every character is 10 pixels wide.
 */
import { describe, expect, it } from "vite-plus/test";
import { toPlainDateTimeMs } from "@feldspur/core/time";
import type { OverlayFrame } from "@feldspur/media";
import { getMontageLayout, getVideoTiles } from "@feldspur/media/layout";
import { drawMontageOverlay, getMontageIdBox } from "../src/renderer/session/index.ts";

const CHARACTER_WIDTH = 10;
const LAYOUT = getMontageLayout();
const HEADER = { title: "Wochenmarkt", date: "2026-09-14", montageId: "FS-53SQ-NM6H", modeLabel: "Echtzeit" };
const CAMERA = { label: "V-02 Kamera Stativ", fileName: "C0002.MP4", atMediaMs: 754_900 };
const RECORDER = { label: "A-01 Rekorder", fileName: "ZOOM0001.WAV", atMediaMs: 3_600_000 };

const createOverlayFrame = (overlayFrame: Partial<OverlayFrame>): OverlayFrame => ({
  montageMs: 0,
  plainDateTimeMs: toPlainDateTimeMs(Temporal.PlainDateTime.from("2026-09-14T10:41:07")),
  kind: "episode",
  title: "Episode 1",
  body: "",
  tiles: [],
  sounds: [],
  ...overlayFrame,
});

/** A canvas that notes what is written on it, characters of one line that stand side by side as one text. */
function createNotingContext2D() {
  const writtenTexts: { text: string; x: number; y: number }[] = [];
  const context2D = {
    measureText: (text: string) => ({ width: [...text].length * CHARACTER_WIDTH }),
    clearRect: () => {},
    fillRect: () => {},
    fillText: (text: string, startX: number, middleY: number) => {
      const previousText = writtenTexts.at(-1);
      const continuesPreviousText =
        text.length === 1 &&
        previousText?.y === middleY &&
        previousText.x + previousText.text.length * CHARACTER_WIDTH === startX;
      if (continuesPreviousText) previousText.text += text;
      else writtenTexts.push({ text, x: startX, y: middleY });
    },
  } as unknown as CanvasRenderingContext2D;
  return { context2D, writtenTexts };
}

function getWrittenTexts(overlayFrame: Partial<OverlayFrame>, header = HEADER) {
  const { context2D, writtenTexts } = createNotingContext2D();
  drawMontageOverlay(context2D, header, createOverlayFrame(overlayFrame), LAYOUT);
  return writtenTexts;
}
const getTexts = (...given: Parameters<typeof getWrittenTexts>) => getWrittenTexts(...given).map(({ text }) => text);

describe("the bar at the top", () => {
  it("names time, episode, session and montage ID", () => {
    expect(getTexts({})).toEqual(
      expect.arrayContaining(["10:41:07", "Episode 1", "Wochenmarkt · 14.09.2026 · Echtzeit", "FS-53SQ-NM6H"]),
    );
  });

  it("gives the time of a card only roughly", () => {
    expect(getTexts({ kind: "card", title: "Zwischenzeit" })).toContain("≈ 10:41");
  });

  it("keeps the montage ID whole and cuts off a long title of the session", () => {
    const texts = getTexts({}, { ...HEADER, title: "Wochenmarkt ".repeat(20) });
    expect(texts).toContain("FS-53SQ-NM6H");
    expect(texts.filter((text) => text.startsWith("Wochenmarkt"))).toEqual([expect.stringMatching(/…$/)]);
  });

  it("cuts off a title so long that it would run into the montage ID, and leaves the session out", () => {
    const texts = getTexts({ title: "Episode ".repeat(40) });
    expect(texts).toContain("FS-53SQ-NM6H");
    expect(texts.filter((text) => text.startsWith("Episode"))).toEqual([expect.stringMatching(/…$/)]);
    expect(texts.join()).not.toContain("Wochenmarkt");
  });

  it("says where the montage ID stands, for the explanation over it", () => {
    const montageIdText = getWrittenTexts({}).find(({ text }) => text === HEADER.montageId)!;
    const montageIdBox = getMontageIdBox(createNotingContext2D().context2D, HEADER.montageId, LAYOUT);
    expect(montageIdBox).toEqual({ x: montageIdText.x, y: 0, width: 120, height: LAYOUT.top.height });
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
    // And: each stands at the left of its own cell
    const cells = getVideoTiles(2, LAYOUT);
    expect(labels.map(({ x }) => x)).toEqual(cells.map((cell) => cell.x + 14));
  });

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
