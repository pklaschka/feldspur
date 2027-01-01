/**
 * “Ton hören von” in the room “Transkription” and below a video of the time axis in the lightbox: which recordings can lend
 * their sound, and whether one runs at a moment (`apps/desktop/src/renderer/model/playback/audioSources.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import { TRANSCRIPTION_VIEW } from "../../../src/renderer/gallery/transcription/transcription-fixture.ts";
import {
  getAudioSourceCandidates,
  getAudioSourceCandidatesOfSession,
  isAudioSourceAvailable,
} from "../../../src/renderer/model/playback/audioSources.ts";
import { getPlayableRecordings, isRecordingCovering } from "../../../src/renderer/model/playback/playableRecordings.ts";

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

describe("whether a recording can be heard with the open one", () => {
  it.each`
    situation                                     | audioSourceId | change                                                      | isAvailable
    ${"the open one itself"}                      | ${"v2"}       | ${{}}                                                       | ${true}
    ${"the open one, its original missing"}       | ${"v2"}       | ${{ file: "missing" }}                                      | ${false}
    ${"the open one without a place on the axis"} | ${"v2"}       | ${{ startPlainDateTimeMs: null, endPlainDateTimeMs: null }} | ${false}
    ${"another one at the same time"}             | ${"a1"}       | ${{}}                                                       | ${true}
    ${"another one, its original changed"}        | ${"a1"}       | ${{ file: "changed" }}                                      | ${true}
    ${"another one, its original missing"}        | ${"a1"}       | ${{ file: "missing" }}                                      | ${false}
    ${"another one, its original unreadable"}     | ${"a1"}       | ${{ file: "unreadable" }}                                   | ${false}
    ${"another one at another time"}              | ${"a2"}       | ${{}}                                                       | ${false}
    ${"one that is not in the session"}           | ${"gone"}     | ${{}}                                                       | ${false}
  `("$situation: $isAvailable", ({ audioSourceId, change, isAvailable }) => {
    const sources = TRANSCRIPTION_VIEW.sources.map((source) =>
      source.id === audioSourceId ? { ...source, ...change } : source,
    );
    const openSource = sources.find((source) => source.id === "v2")!;
    expect(isAudioSourceAvailable({ sources }, openSource, audioSourceId)).toBe(isAvailable);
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
