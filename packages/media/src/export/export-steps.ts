/**
 * Work steps of an export, in the order they run, as the export reports them on the way (`ExportOptions.onProgress`;
 * in the app `ExportProgress.exportStep`). They travel as keys, not as names: the UI writes the name of a step in its
 * language. The comment of each entry says what `done` and `total` count in it.
 */
export const EXPORT_STEPS = {
  /**
   * Check of the originals against their checksums, before anything is written; counts bytes read. Only the app runs
   * it (`apps/desktop/src/main/originals/originals.ts`).
   */
  originalsCheck: true,
  /**
   * Measuring missing volume levels; counts sources. The app runs it before writing; `exportSession` runs it again
   * before writing for what was still unreadable then, so the step can be reported twice.
   */
  volumeLevelMeasurement: true,
  /** Stills for the lines of the session transcript that show images; counts those lines. */
  stills: true,
  /** The session transcript (.docx), then document variables and companion log; 0 of 1. */
  sessionTranscript: true,
  /**
   * The montage video; counts the work of rendering it (`montage-render-work.ts`), without the segments taken from the
   * cache. 0 of 0 if all of them are.
   */
  montageVideo: true,
  /** The viewer (.html) next to the montage video; 0 of 1. */
  viewer: true,
  /** Copies of the originals into `Originale/`; counts bytes copied. */
  originalsCopy: true,
  /**
   * The checksum list (`manifest-sha256.txt`); counts files. Also before anything is written, while files of the last
   * export whose stamp is off are read against the list in the folder (`findChangedFile` in `export-check.ts`).
   */
  checksumList: true,
  /** Everything is written; 1 of 1. */
  finished: true,
} as const satisfies Record<string, true>;

/** One work step of an export (`EXPORT_STEPS`). */
export type ExportStep = keyof typeof EXPORT_STEPS;
