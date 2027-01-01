/**
 * A change the project file did not take because of where it is stored: the drive is gone, the file is read-only, the
 * drive is full, or another program holds the file locked. SQLite rolls such a change back as a whole, so nothing of it
 * is kept; the UI says so in its band „Nicht gespeichert“ and offers to run the change again
 * (`apps/desktop/src/renderer/shell/frame/useUnsavedChanges.ts`).
 *
 * `History.record` (`history.ts`) throws the error for every step whose write fails like that. Every other error of a
 * step (an input that does not fit, a row that is gone) stays as it is.
 *
 * Imports nothing that needs SQLite, so the UI can recognize the error (`findSaveFailure`). SQLite's errors are
 * recognized by their result code, as `checkProjectFile` does (`backup.ts`).
 */
import { defineErrors, FeldspurError, defineOutsideError, type ErrorsOf } from "../errors.ts";

/** What the error `changeNotSaved` carries (a type, not an interface, so it counts as `ErrorParams`). */
export type SaveFailure = {
  /** Label of the step that was not saved, as the history names it (“Gerät umbenannt”). */
  stepLabel: string;
  /** Path of the project file. */
  path: string;
  reason: SaveFailureReason;
};

/**
 * Why the storage refused a change, each with the SQLite result codes that say so (primary codes, which also cover
 * their extended codes such as `SQLITE_IOERR_WRITE`). Checked in this order: `SQLITE_READONLY_DBMOVED` (the file was
 * moved or deleted while open) is a gone file, not a read-only one.
 */
const SAVE_FAILURE_REASON_CODES = {
  /** The drive or the file cannot be reached: unplugged, network share lost, file moved or deleted. */
  unreachable: ["SQLITE_IOERR", "SQLITE_CANTOPEN", "SQLITE_READONLY_DBMOVED"],
  /** The file or its folder may only be read. */
  readOnly: ["SQLITE_READONLY"],
  /** The drive is full. */
  diskFull: ["SQLITE_FULL"],
  /** Another connection holds the file locked. */
  locked: ["SQLITE_BUSY", "SQLITE_LOCKED"],
} as const satisfies Record<string, readonly string[]>;

/** Why the storage refused a change: a key of `SAVE_FAILURE_REASON_CODES`. */
export type SaveFailureReason = keyof typeof SAVE_FAILURE_REASON_CODES;

const E = defineErrors("core/db/save", {
  changeNotSaved: defineOutsideError<SaveFailure>(),
});
/** Errors from this module; their texts are in `apps/desktop/src/renderer/errors/texts/`. */
export type SaveErrors = ErrorsOf<typeof E>;

/**
 * The values of a change the project file did not take, if `error` reports one (also after the trip over IPC); null
 * for any other error.
 */
export function findSaveFailure(error: unknown): SaveFailure | null {
  if (!E.changeNotSaved.is(error)) return null;
  const { stepLabel, path, reason } = error.params;
  return { stepLabel: String(stepLabel), path: String(path), reason: reason as SaveFailureReason };
}

/** Why the storage refused a write, read from the error SQLite threw; null for any other error. */
export function findSaveFailureReason(error: unknown): SaveFailureReason | null {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code !== "string") return null;
  for (const [reason, primaryCodes] of Object.entries(SAVE_FAILURE_REASON_CODES)) {
    if (isAmong(code, primaryCodes)) return reason as SaveFailureReason;
  }
  return null;
}

/**
 * The error a step throws when its write failed: `core/db/save.changeNotSaved` when the storage refused it, with the
 * step, the file and the reason as values and SQLite's error as the cause; any other error as it is.
 *
 * @param thrown What the step threw.
 * @param stepLabel Label of the step.
 * @param path Path of the project file.
 */
export function getStepError(thrown: unknown, stepLabel: string, path: string): unknown {
  if (thrown instanceof FeldspurError) return thrown;
  const reason = findSaveFailureReason(thrown);
  return reason ? E.changeNotSaved({ stepLabel, path, reason }, { cause: thrown }) : thrown;
}

/** Whether the SQLite result code `code` (primary or extended) belongs to one of `primaryCodes`. */
function isAmong(code: string, primaryCodes: readonly string[]): boolean {
  return primaryCodes.some((primaryCode) => code === primaryCode || code.startsWith(`${primaryCode}_`));
}
