/**
 * The part after the `?` that only the task “Tagebuch” reads (`/session/<session>/timeline/diary`). The parameters the
 * whole room reads (`?source=`, `?diaryEntry=`, `?anchor=`) come from the room's route and are used alongside these.
 */
/** The values after the `?` that belong to the task “Tagebuch”. All optional: without them the task opens as usual. */
export interface DiaryTaskSearch {
  /** Id of the diary scan (the source) whose scan page is shown. */
  scan?: string;
  /**
   * Which scan page of that scan is shown, counted from 0 (`ScanPageView.scanPageIndex`); only together with `scan`.
   */
  scanPageIndex?: number;
  /** Whether the task was opened from elsewhere to come back there (“Du kommst vom Abtippen.”). */
  returnTo?: DiaryReturnTarget;
}

/**
 * Where “← Zurück zum Abtippen” leads back to, each with the room it opens. Only the transcription sends someone to
 * the diary to straighten a frame and expects them back.
 */
const DIARY_RETURN_ROOMS = {
  /** From typing up an entry in “Transkription”: back to that entry there. */
  transcription: "transcription",
} as const satisfies Record<string, string>;

/** A place the task “Tagebuch” leads back to: the keys of `DIARY_RETURN_ROOMS`. */
type DiaryReturnTarget = keyof typeof DIARY_RETURN_ROOMS;

/** Reads the values of the task “Tagebuch” out of the raw values after the `?`; whatever does not fit is dropped. */
export function parseDiaryTaskSearch(search: Record<string, unknown>): DiaryTaskSearch {
  const scan = typeof search.scan === "string" ? search.scan : undefined;
  const scanPageIndex = scan !== undefined && isScanPageIndex(search.scanPageIndex) ? search.scanPageIndex : undefined;
  return {
    ...(scan !== undefined && { scan }),
    ...(scanPageIndex !== undefined && { scanPageIndex }),
    ...(isDiaryReturnTarget(search.returnTo) && { returnTo: search.returnTo }),
  };
}

/** The room “← Zurück zum Abtippen” opens, as it is written in the address (`/session/<session>/<room>`). */
export function getDiaryReturnRoom(returnTo: DiaryReturnTarget): string {
  return DIARY_RETURN_ROOMS[returnTo];
}

function isScanPageIndex(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isDiaryReturnTarget(value: unknown): value is DiaryReturnTarget {
  return typeof value === "string" && Object.hasOwn(DIARY_RETURN_ROOMS, value);
}
