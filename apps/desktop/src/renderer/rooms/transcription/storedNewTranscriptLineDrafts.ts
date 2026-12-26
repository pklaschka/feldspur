/**
 * The begun texts of new transcript lines on this machine (`localStorage`), so that a sentence typed halfway survives
 * closing the window: it is not a line yet, and the project file knows only lines. The key of a draft is the
 * recording's id, which no other project has.
 */
import { readStored, writeStored } from "../../platform/index.ts";
import type { NewTranscriptLineDraft } from "./store.ts";

/** Drafts by the recording's id. */
type NewTranscriptLineDrafts = Readonly<Record<string, NewTranscriptLineDraft>>;

/** Under which name the drafts lie in `localStorage`. */
const DRAFTS_STORAGE_KEY = "feldspur.transcription.newTranscriptLineDrafts";

/** Whether a stored value is a draft with a text. */
function isDraftWithText(value: unknown): value is NewTranscriptLineDraft {
  if (typeof value !== "object" || value === null) return false;
  const { speaker, text, atMediaMs } = value as Partial<Record<keyof NewTranscriptLineDraft, unknown>>;
  return (
    typeof speaker === "string" &&
    typeof text === "string" &&
    text.trim() !== "" &&
    (atMediaMs === null || (typeof atMediaMs === "number" && Number.isFinite(atMediaMs)))
  );
}

/** Keeps what is worth it: without a text, the speaker label alone starts afresh. */
const getDraftsWithText = (drafts: object): NewTranscriptLineDrafts =>
  Object.fromEntries(Object.entries(drafts).filter(([, draft]) => isDraftWithText(draft)));

/** The drafts in a stored text; anything damaged in it is left out. */
export function parseStoredNewTranscriptLineDrafts(storedText: string | null): NewTranscriptLineDrafts {
  try {
    return getDraftsWithText((JSON.parse(storedText ?? "{}") as object | null) ?? {});
  } catch {
    return {};
  }
}

/** The drafts left on this machine. */
export const readNewTranscriptLineDrafts = (): NewTranscriptLineDrafts =>
  parseStoredNewTranscriptLineDrafts(readStored(DRAFTS_STORAGE_KEY));

/** Remembers the drafts that have a text. */
export const writeNewTranscriptLineDrafts = (drafts: NewTranscriptLineDrafts): void =>
  writeStored(DRAFTS_STORAGE_KEY, JSON.stringify(getDraftsWithText(drafts)));
