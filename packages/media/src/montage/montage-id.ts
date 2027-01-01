/**
 * The montage ID (`FS-XXXX-XXXX-XXXX`), by which a citation finds the exact state of a montage: two blocks for the
 * video, a third for the text. The same state must always get the same ID (`test/stable-identifiers.test.ts`).
 */
import { type Id, type MontagePlan, type ResolveResult, type Source } from "@feldspur/core";
import { createHash } from "node:crypto";
import type { ImageRef } from "../session-transcript/index.shared.ts";

// Without easily confused characters (0/O, 1/I).
const ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/**
 * Field names of a frame as they go into the montage ID. Frames used to store `w` and `h`; since migration 19 of the
 * project file they are `width` and `height`, and since migration 26 the scan page is `scanPageIndex`, not `page`, and
 * the page number entered by hand is `diaryPageNumber`, not `pageNo`. The
 * montage ID hashes the frame with its field names, so the old names are put back here: a montage that someone already
 * cited keeps its ID. Order and values stay as they are.
 */
const FRAME_FIELD_IN_MONTAGE_ID: Record<string, string> = {
  scanPageIndex: "page",
  width: "w",
  height: "h",
  diaryPageNumber: "pageNo",
};

/**
 * The first two blocks of the montage ID: session, kind of montage and position of the sources. Sources go in with
 * their checksum, not with their internal identifier: the same files at the same position yield the same identifier
 * in the same session.
 */
export function getMontageId(
  sessionId: Id,
  plan: MontagePlan,
  named: boolean,
  sources: Source[],
  resolvedTimeline: ResolveResult,
): string {
  const id = toIdChars(
    {
      sessionId,
      mode: plan.montageMode,
      // Real time with named episodes as before; without episodes it is a different montage.
      ...(plan.montageMode === "realtime" && !named ? { episodes: false } : {}),
      durationMs: Math.round(plan.durationMs),
      sources: sources
        .filter((source) => resolvedTimeline.placements.has(source.id))
        .map((source) => [source.sha256, Math.round(resolvedTimeline.placements.get(source.id)!.startPlainDateTimeMs)])
        .sort(),
    },
    8,
  );
  return `FS-${id.slice(0, 4)}-${id.slice(4)}`;
}

/** The frame with the field names the montage ID has always used (see `FRAME_FIELD_IN_MONTAGE_ID`). */
export function toFrameAsInMontageId(
  diaryEntryFrame: NonNullable<ImageRef["diaryEntryFrame"]>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(diaryEntryFrame).map(([field, value]) => [FRAME_FIELD_IN_MONTAGE_ID[field] ?? field, value]),
  );
}

/**
 * Third block of the montage ID: everything that is in the session transcript (head, lines with time mark, images,
 * context). Changes with every word, but also when lines stand at a different position in the video.
 */
export function getTextBlock(content: unknown): string {
  return toIdChars(content, 4);
}

/** The first `length` bytes of a SHA-1 as characters from `ID_ALPHABET`. */
function toIdChars(json: unknown, length: number): string {
  const bytes = createHash("sha1").update(JSON.stringify(json)).digest();
  let id = "";
  for (let index = 0; index < length; index++) id += ID_ALPHABET[bytes[index]! % ID_ALPHABET.length];
  return id;
}
