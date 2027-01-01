/**
 * Where the pencil at a line of the session transcript leads (`rooms/preview/model/editAddress.ts`): to the place where the
 * line comes into being.
 */
import type { PlainDateTimeMs } from "@feldspur/core/time";
import { describe, expect, it } from "vite-plus/test";
import {
  getDecisionsTaskAddress,
  getDeviceClockSyncAddress,
  getEditAddress,
} from "../../../../src/renderer/rooms/preview/model/editAddress.ts";
import type { SessionTranscriptEntryOrigin } from "../../../../src/shared/api/index.ts";

const SESSION_ID = "session-1";
const plainDateTimeMs: PlainDateTimeMs = 0;
const TRANSCRIPTION = { to: "/session/$sessionId/$room", params: { sessionId: SESSION_ID, room: "transcription" } };
const DEVICE_CLOCKS_TASK = { to: "/session/$sessionId/timeline/clocks", params: { sessionId: SESSION_ID } };

describe("the pencil at a line of the session transcript", () => {
  it.each<{ line: string; origin: SessionTranscriptEntryOrigin; place: object; search: object }>([
    {
      line: "a transcript line",
      origin: { kind: "line", id: "v2", atMediaMs: 502_000, plainDateTimeMs },
      place: TRANSCRIPTION,
      search: { source: "v2", at: 502_000 },
    },
    {
      line: "a diary entry",
      origin: { kind: "diary", id: "entry-2", plainDateTimeMs },
      place: TRANSCRIPTION,
      search: { diaryEntry: "entry-2" },
    },
    {
      line: "a photo",
      origin: { kind: "source", id: "f10", isPhoto: true, plainDateTimeMs },
      place: TRANSCRIPTION,
      search: { source: "f10" },
    },
    {
      line: "the start of a recording",
      origin: { kind: "source", id: "v2", isPhoto: false, plainDateTimeMs },
      place: DEVICE_CLOCKS_TASK,
      search: { source: "v2" },
    },
    {
      line: "a sync signal",
      origin: { kind: "sync", id: "a1", atMediaMs: 4_000, plainDateTimeMs },
      place: DEVICE_CLOCKS_TASK,
      search: { source: "a1", at: 4_000 },
    },
    {
      line: "the head of an episode",
      origin: { kind: "episode", episodeNumber: 2, plainDateTimeMs, endPlainDateTimeMs: plainDateTimeMs },
      place: DEVICE_CLOCKS_TASK,
      search: { episode: 2 },
    },
  ])("at $line leads to where it is edited", ({ origin, place, search }) => {
    expect(getEditAddress(SESSION_ID, origin)).toEqual({ ...place, search });
  });
});

describe("the ways to settle an uncertain place", () => {
  it("“Uhr abgleichen” leads to the file in the task “Uhren” of the time axis", () => {
    expect(getDeviceClockSyncAddress(SESSION_ID, "f10")).toEqual({ ...DEVICE_CLOCKS_TASK, search: { source: "f10" } });
  });

  it("“Auf der Zeitachse prüfen” leads to the task “Zu entscheiden”", () => {
    expect(getDecisionsTaskAddress(SESSION_ID)).toEqual({
      to: "/session/$sessionId/timeline/decisions",
      params: { sessionId: SESSION_ID },
    });
  });
});
