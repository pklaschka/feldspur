/**
 * “Ton hören von” in the room “Transkription” and below a video of the time axis shown large: which recordings can lend
 * their sound, and whether one runs at a moment (`apps/desktop/src/renderer/session/audioSources.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import { TRANSCRIPTION_VIEW } from "../src/renderer/gallery/transcription-fixture.ts";
import {
  getAudioSourceCandidates,
  getAudioSourceCandidatesOfSession,
  isRecordingCovering,
} from "../src/renderer/session/audioSources.ts";
import { getPlayableRecordings } from "../src/renderer/session/index.ts";

const PLAYABLE_RECORDINGS = getPlayableRecordings(TRANSCRIPTION_VIEW);

describe("recordings whose sound can be heard with the open one", () => {
  it.each`
    situation                                                     | sourceId | candidateIds
    ${"a video inside the recorder's long recording"}             | ${"v2"}  | ${["a1"]}
    ${"the long recording: those within it that have their file"} | ${"a1"}  | ${["v1", "v3", "v2"]}
    ${"a recording that runs alone"}                              | ${"a2"}  | ${[]}
  `("$situation", ({ sourceId, candidateIds }) => {
    expect(getCandidateIds(sourceId)).toEqual(candidateIds);
  });

  it("offers nothing for a recording without a place on the time axis", () => {
    const unplacedSource = { ...findSource("v2"), startPlainDateTimeMs: null, endPlainDateTimeMs: null };
    expect(getAudioSourceCandidates(unplacedSource, PLAYABLE_RECORDINGS)).toEqual([]);
  });

  it("does not offer a recording that only touches the open one at its edge", () => {
    const openSource = { id: "open", startPlainDateTimeMs: 1000, endPlainDateTimeMs: 2000 };
    const touching = {
      sourceId: "touching",
      startPlainDateTimeMs: 2000,
      endPlainDateTimeMs: 3000,
      appliedVolume: null,
    };
    expect(getAudioSourceCandidates(openSource, [touching])).toEqual([]);
  });
});

describe("whether a recording runs at a moment", () => {
  const recording = { startPlainDateTimeMs: 1000, endPlainDateTimeMs: 2000 };

  it.each`
    situation                          | plainDateTimeMs | isCovering
    ${"before it"}                     | ${999}          | ${false}
    ${"at its start"}                  | ${1000}         | ${true}
    ${"inside it"}                     | ${1500}         | ${true}
    ${"at its end"}                    | ${2000}         | ${false}
    ${"a point without a time of day"} | ${null}         | ${false}
  `("$situation", ({ plainDateTimeMs, isCovering }) => {
    expect(isRecordingCovering(recording, plainDateTimeMs)).toBe(isCovering);
  });
});

function getCandidateIds(sourceId: string) {
  return getAudioSourceCandidatesOfSession(TRANSCRIPTION_VIEW, findSource(sourceId)).map(
    (recording) => recording.sourceId,
  );
}

function findSource(sourceId: string) {
  return TRANSCRIPTION_VIEW.sources.find((source) => source.id === sourceId)!;
}
