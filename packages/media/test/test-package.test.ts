/**
 * Alignment with the invented test package (market day 14.09.2026), which is outside the repository. Runs only if
 * FELDSPUR_TEST_PACKAGE points to the folder `1_Rohquellen`:
 *
 *   FELDSPUR_TEST_PACKAGE=/path/1_Rohquellen pnpm test
 *
 * Expected values come from the package's companion log.
 */
import { existsSync } from "node:fs";
import { toPlainTimeString, createPlainDateTimeMs, ProjectStore, resolveTimeline } from "@feldspur/core";
import { describe, expect, it } from "vite-plus/test";
import { analyzeSession, getSessionEpisodes } from "../src/analysis/analyze.ts";
import { applyImport, scanPaths } from "../src/import/import.ts";

const folder = process.env.FELDSPUR_TEST_PACKAGE;

describe.skipIf(!folder || !existsSync(folder))("Testpaket Markttag", () => {
  it("places all sources as in the companion log", async () => {
    // Given: the test package is collected
    const plan = await scanPaths([folder!]);
    const store = ProjectStore.open(":memory:");
    const session = store.addSession({ title: "Testmarkt", date: "2026-09-14" });
    const { sources } = applyImport(store, session.id, plan);
    const findSource = (fileName: string) => sources.find((source) => source.fileName === fileName)!;

    expect(findSource("ZOOM0004.m4a").sha256).toBe("1d4aa2011a2e5b54774409ea1c1bd432e4d366a2a848d52749a1a8074b64ed8f");
    expect(findSource("C0012.MP4").sha256).toBe("7f5b5af0b4b034c1e0821b60ca049d0dcfc298654479f53b71b6aad4c2e82bdb");

    // When: reference, phone offset, sharp sound and diary times are entered as in the companion log
    store.setReferenceDevice(findSource("ZOOM0004.m4a").deviceId!);
    store.updateDevice(findSource("IMG_0231.jpg").deviceId!, {
      clockOffsetMs: 4_000,
      clockOffsetUncertaintyMs: 1_000,
      offsetBasis: "manual",
    });
    // Sharp sound at 10:16:20: audio at 1:20, clip 1 at 0:20.
    store.addAnchor({
      sessionId: session.id,
      kind: "sharp-sound",
      a: { sourceId: findSource("ZOOM0004.m4a").id, atMediaMs: 80_000 },
      b: { sourceId: findSource("C0012.MP4").id, atMediaMs: 20_000 },
    });
    const getPlainDateTimeMsAt = (hours: number, minutes: number) => createPlainDateTimeMs(2026, 9, 14, hours, minutes);
    store.addDiaryEntry({
      sessionId: session.id,
      frames: [{ sourceId: findSource("Tagebuch_S01.jpg").id }],
      notedAtPlainDateTimeMs: getPlainDateTimeMsAt(10, 12),
      lookbackMs: 7 * 60_000,
    });
    store.addDiaryEntry({
      sessionId: session.id,
      frames: [{ sourceId: findSource("Tagebuch_S02.jpg").id }],
      notedAtPlainDateTimeMs: getPlainDateTimeMsAt(10, 25),
      lookbackMs: 8 * 60_000,
    });

    // Then: all sources are placed as in the companion log
    const timeline = resolveTimeline(store.loadResolveInput(session.id));
    const formatStartOf = (fileName: string) =>
      toPlainTimeString(timeline.placements.get(findSource(fileName).id)!.startPlainDateTimeMs);
    expect({
      "T-01": formatStartOf("Tagebuch_S01.jpg"),
      "F-001": formatStartOf("IMG_0231.jpg"),
      "A-01": formatStartOf("ZOOM0004.m4a"),
      "V-01": formatStartOf("C0012.MP4"),
      "F-002": formatStartOf("IMG_0232.jpg"),
      "T-02": formatStartOf("Tagebuch_S02.jpg"),
      "V-02": formatStartOf("C0013.MP4"),
      "F-003": formatStartOf("IMG_20260914_104050.jpg"),
    }).toEqual({
      "T-01": "10:05:00",
      "F-001": "10:12:30",
      "A-01": "10:15:00",
      "V-01": "10:16:00",
      "F-002": "10:16:45",
      "T-02": "10:17:00",
      "V-02": "10:40:10",
      "F-003": "10:40:50",
    });
    store.close();
  });

  it("finds the camera offset itself via the sharp sound and splits the day into episodes", async () => {
    // Given: the test package is collected, the recorder is reference
    const store = ProjectStore.open(":memory:");
    const session = store.addSession({ title: "Testmarkt", date: "2026-09-14" });
    const { sources } = applyImport(store, session.id, await scanPaths([folder!]));
    const findSource = (fileName: string) => sources.find((source) => source.fileName === fileName)!;
    store.setReferenceDevice(findSource("ZOOM0004.m4a").deviceId!);

    // When: analysed, then two reliable sharp sound proposals with +2:47
    const result = await analyzeSession(store, session.id);
    expect(
      result.proposals.map((proposal) => [proposal.method, proposal.confidence, proposal.impliedDeviceOffsetMs]),
    ).toEqual([
      ["sharp-sound", "high", 167_000],
      ["sharp-sound", "high", 167_000],
    ]);
    // When: both are confirmed, then the second clip is placed correctly and the day splits into two episodes
    for (const anchor of store.listAnchors(session.id)) store.confirmAnchor(anchor.id);

    const timeline = resolveTimeline(store.loadResolveInput(session.id));
    expect(toPlainTimeString(timeline.placements.get(findSource("C0013.MP4").id)!.startPlainDateTimeMs)).toBe(
      "10:40:10",
    );

    const { episodes } = getSessionEpisodes(store, session.id);
    expect(
      episodes.map(
        (episode) =>
          `${toPlainTimeString(episode.startPlainDateTimeMs)}–${toPlainTimeString(episode.endPlainDateTimeMs)}`,
      ),
    ).toEqual(["10:15:00–10:17:00", "10:39:50–10:41:30"]);
    // Watchdog: the single sound at 10:36 in the silence is reported.
    const zoom = store
      .listAudioAnalyses(session.id)
      .find((analysis) => analysis.sourceId === findSource("ZOOM0004.m4a").id)!;
    expect(zoom.loudInIdle.some((loudEvent) => loudEvent.atMediaMs === 1_260_000)).toBe(true);
    store.close();
  });
});
