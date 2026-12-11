/**
 * What can be done with one file of the session, worked out from the session's view: which files it can hang on, and
 * whether it can leave the chronology. Pure functions; the menu (`FileMenu.tsx`) and the dialogs (`FileDesks.tsx`)
 * only show what these return.
 */
import type { SessionView, SourceRow } from "../../../shared/api.ts";

const IMAGE: ReadonlySet<SourceRow["kind"]> = new Set(["photo", "diary"]);
const RECORDING: ReadonlySet<SourceRow["kind"]> = new Set(["audio", "video"]);

/** Whether a file is an image: a photo or a scanned diary page. Only images join to pages. */
export const isImage = (row: SourceRow) => IMAGE.has(row.kind);

/** Whether a file is a recording: sound or video. Only recordings continue one another. */
export const isRecording = (row: SourceRow) => RECORDING.has(row.kind);

/** The pages an image can be a further image of: other images that are not themselves a further image. */
export function pagesFor(row: SourceRow, view: SessionView): SourceRow[] {
  return view.rows.filter((other) => other.id !== row.id && isImage(other) && !other.partOf);
}

/**
 * The recordings a recording can continue: those of known length that nothing continues yet, the ones of the same
 * device first (a recorder splits its own files).
 */
export function predecessorsFor(row: SourceRow, view: SessionView): SourceRow[] {
  const taken = new Set(view.rows.map((other) => other.follows));
  return view.rows
    .filter((other) => other.id !== row.id && isRecording(other) && other.durationMs !== null && !taken.has(other.id))
    .toSorted((a, b) => Number(b.deviceId === row.deviceId) - Number(a.deviceId === row.deviceId));
}

/** Which choice about context (= „Kontext“) the menu of a file offers, by how the file stands to the chronology. */
export const CONTEXT_CHOICE = {
  /** It is context now and can come back. */
  back: "back",
  /** It can be kept as context. */
  offer: "offer",
  /** A recording: it goes into the montage video and needs its time of day. */
  recording: "recording",
  /** A diary page with dated entries: only single entries can become context, while typing the page. */
  dated: "dated",
  /** A further image of a page: it goes where its page goes. */
  none: "none",
} as const satisfies Record<string, string>;

/** Which choice about context the menu of `row` offers: one of the keys of `CONTEXT_CHOICE`. */
export function contextChoiceFor(row: SourceRow, view: SessionView): keyof typeof CONTEXT_CHOICE {
  if (row.partOf) return "none";
  if (row.status === "context") return "back";
  if (isRecording(row)) return "recording";
  const dated =
    row.kind === "diary" &&
    view.diary.some(
      (entry) =>
        entry.role === "timeline" && entry.notedAt && entry.regions.some((region) => region.sourceId === row.id),
    );
  return dated ? "dated" : "offer";
}
