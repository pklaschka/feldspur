/** What the viewer is built from besides the session transcript (`html.ts` and its pieces). */
import type { Id } from "@feldspur/core";
import type { Envelope } from "../analysis/index.ts";
import type { Still } from "../montage/index.ts";
import type { SessionTranscriptContext, SessionTranscriptEntry } from "../session-transcript/index.shared.ts";

/** What `exportSession` (`packages/media/src/export/export.ts`) gives the viewer besides the session transcript. */
export interface ViewerOptions {
  /** File name of the montage video in the same folder. */
  mediaFileName: string;
  /**
   * Images per line (photos, diary scans) as JPEG, in the order of `entry.images`. They are embedded;
   * `null` or missing means: not embedded, the page then refers to the original file.
   */
  stills: Map<SessionTranscriptEntry, (Still | null)[]>;
  /** The same for the context items (`transcript.context`). */
  contextStills?: Map<SessionTranscriptContext, (Still | null)[]>;
  /** Audio tracks in the montage video, in their order (track 1: mix). Without this only the mix. */
  audioTracks?: { title: string; deviceId?: Id }[];
  /** Envelopes of the recordings (audio analysis), per source. From them the waveform in the device tracks. */
  envelopes?: Map<Id, Envelope>;
  /** Frames per second of the montage video (issue #250); the device tracks follow the same frame boundaries. */
  fps?: number;
  /**
   * Version for the app (room “Vorschau” (preview), issue #131): instead of the montage video the app plays the
   * originals, images it loads itself (`ViewerParts.images`), every line with an origin gets the pencil that leads to
   * where the line is made, and “Stelle kopieren” (copy position) is dropped, because citing happens only from the
   * export. What the app shows itself or does not show at all is missing or `hidden` (title of the keys dialog, menu
   * “Ansicht” (view), details above the first line, full screen button, the head with the title); the look is the
   * same as the file's (`style.ts`).
   */
  app?: boolean;
  /**
   * Only with `app`: sources whose position Feldspur only assumes (status “prüfen”, `PlacementStatus` "check"). Their
   * photo and start lines say so and offer the way to the clock of their device.
   */
  uncertainPlacementSourceIds?: ReadonlySet<Id>;
  /**
   * Only with `app`: the label of each diary entry as the app writes it elsewhere (“T-02 · 2”: the second entry on the
   * scan T-02), by the entry's id. The app's lines are short (`short-line.ts`); an entry without a label here keeps the
   * full wording.
   */
  diaryEntryLabelById?: ReadonlyMap<Id, string>;
}
