/**
 * Errors in Feldspur: one class (`FeldspurError`) and the way to register errors (`defineErrors`).
 *
 * An error carries two separate things:
 *
 * - For people using the app: a fixed code (`code`) and its values (`errorParams`). The UI looks up the sentence
 *   someone reads under the code in its catalog (`apps/desktop/src/renderer/errors/`), in the UI language. The error
 *   itself holds no sentence for people using the app.
 * - For development: `message` (code, values, an addition if needed), `origin` (the module that registered the error),
 *   `cause` and the stack. That goes into the log and into the “Einzelheiten” (details) of the message.
 *
 * Registration happens in the module that throws the error:
 *
 * ```ts
 * const E = defineErrors("main/session", {
 *   titleEmpty: defineInputError(),
 *   dateFormat: defineInputError<{ given: string }>(),
 * });
 * throw E.dateFormat({ given: patch.date });
 * ```
 *
 * The code is then `main/session.dateFormat`. The type of the values hangs on the code; the UI must have a text for
 * every code, otherwise it does not compile (`ErrorTexts` there).
 *
 * An error can also bring along:
 *
 * - its whole cause chain (`causeChain`): `cause` with its `cause` and so on, for `AggregateError` also its `errors`.
 *   It travels over IPC and appears in the “Einzelheiten” (details).
 * - individual errors (`errors`) if it is an aggregate error: an operation with many individual steps (collecting
 *   files, analysing audio tracks) reports one error at the end that says how many steps failed and contains each
 *   failed step as its own `FeldspurError`: `throw E.filesSkipped({ count, total }, { errors })`.
 *
 * This file runs in the main process and in the UI and therefore imports nothing.
 */

/**
 * Kind of error. It tells the UI how to show it, not what exactly happened:
 *
 * - `input`: an input does not fit. Shown at the field; nobody needs details.
 * - `state`: the action does not fit the state (already exists, other session, changed in the meantime).
 * - `busy`: something else is running right now. Try again later.
 * - `missing`: something is not (or no longer) there: an entry, a file.
 * - `outside`: the environment does not cooperate: drive, ffmpeg, network, foreign file.
 * - `bug`: the code did not expect this. The UI shows a general text and the details to pass on.
 */
export type ErrorKind = "input" | "state" | "busy" | "missing" | "outside" | "bug";

/** Values an error brings along. Only what can be transferred over IPC and inserted into a sentence. */
export type ErrorParams = Record<string, string | number>;

/** Code for everything nobody expected (`createBugError`, `toFeldspurError`). */
export const UNEXPECTED = "unexpected";

/** One link of the cause chain, in a form that can be transferred over IPC. For development, not translated. */
export interface CauseInfo {
  /** `name` of the error, such as `Error`, `TypeError`, `FeldspurError`; for something other than an error its type. */
  name: string;
  message: string;
  /** Code: for a `FeldspurError` its own, for Node errors the system's (`ENOENT`). */
  code?: string | undefined;
  stack?: string | undefined;
  /** The cause of this link. */
  cause?: CauseInfo | undefined;
  /** For `AggregateError` and aggregate errors: the errors inside. */
  errors?: CauseInfo[] | undefined;
}

/** A cause chain is followed this deep; beyond that there is only a note that it continues. */
export const CAUSE_DEPTH = 8;

/** How an error travels from the main process to the UI (`apps/desktop/src/main/ipc/handle.ts`). */
export interface WireError {
  code: string;
  origin: string;
  kind: ErrorKind;
  errorParams: ErrorParams;
  /** Text for development. */
  message: string;
  stack?: string | undefined;
  /** Cause chain (`cause`), if there was one. */
  cause?: CauseInfo | undefined;
  /** IPC channel on which the error came back. */
  channel?: string | undefined;
  /** Individual errors if this is an aggregate error. */
  errors?: WireError[] | undefined;
}

interface FeldspurErrorInit {
  code: string;
  origin: string;
  kind: ErrorKind;
  errorParams?: ErrorParams | undefined;
  /** Addition for development, after code and values. */
  detail?: string | undefined;
  cause?: unknown;
  channel?: string | undefined;
  errors?: readonly FeldspurError[] | undefined;
}

/** Every error Feldspur throws itself. Structure and usage at the top of this file. */
export class FeldspurError extends Error {
  override name = "FeldspurError";
  /** Fixed code, `<module>.<name>`; the text for people is stored under it in the UI's catalog. */
  readonly code: string;
  /** Module that registered the error, such as `core/db` or `main/session`. */
  readonly origin: string;
  readonly kind: ErrorKind;
  readonly errorParams: ErrorParams;
  /** Addition for development, such as the first lines of ffmpeg's error output. */
  readonly detail: string | undefined;
  /** IPC channel, if the error came from the main process. */
  readonly channel: string | undefined;
  /**
   * Cause chain, also after transfer over IPC (then `cause` no longer exists as an object). Written down on creation;
   * what changes on the cause afterwards is not in it.
   */
  readonly causeChain: CauseInfo | undefined;
  /** Individual errors if this is an aggregate error; empty otherwise. */
  readonly errors: readonly FeldspurError[];

  constructor(init: FeldspurErrorInit) {
    super(formatDevMessage(init), init.cause === undefined ? undefined : { cause: init.cause });
    this.code = init.code;
    this.origin = init.origin;
    this.kind = init.kind;
    this.errorParams = init.errorParams ?? {};
    this.detail = init.detail;
    this.channel = init.channel;
    this.errors = init.errors ?? [];
    this.causeChain = init.cause === undefined ? undefined : toCauseInfo(init.cause);
  }

  /** First link of the cause chain as one line (`Name: message`), e.g. for the log. */
  get causeText(): string | undefined {
    return this.causeChain && formatCauseLine(this.causeChain);
  }
}

function formatDevMessage(init: FeldspurErrorInit): string {
  const params = init.errorParams && Object.keys(init.errorParams).length ? ` ${JSON.stringify(init.errorParams)}` : "";
  const errors = init.errors?.length ? ` [${init.errors.length} Einzelfehler]` : "";
  return `${init.code}${params}${errors}${init.detail ? `: ${init.detail}` : ""}`;
}

/** One link as a line: `Name [code]: message`. */
export function formatCauseLine(cause: CauseInfo): string {
  return `${cause.name}${cause.code ? ` [${cause.code}]` : ""}: ${cause.message}`;
}

/**
 * Writes down a cause including its causes. Follows `cause` and, for `AggregateError` and aggregate errors, `errors`;
 * stops at `CAUSE_DEPTH` links and at cycles. Only an error that already occurred on the way here counts as a cycle;
 * the same error in two branches (such as a shared cause) appears in both.
 */
export function toCauseInfo(cause: unknown, depth = 0, path: Set<unknown> = new Set()): CauseInfo {
  if (!(cause instanceof Error)) {
    return { name: cause === null ? "null" : typeof cause, message: toSafeString(cause) };
  }
  if (path.has(cause)) return { name: cause.name, message: "(cycle: this error already appears further up)" };
  if (depth >= CAUSE_DEPTH) return { name: cause.name, message: "(chain continues, shortened here)" };
  path.add(cause);
  const own = (cause as { code?: unknown }).code;
  const nested =
    cause instanceof FeldspurError ? cause.errors : cause instanceof AggregateError ? (cause.errors as unknown[]) : [];
  const info: CauseInfo = {
    name: cause.name,
    message: cause.message,
    code: typeof own === "string" ? own : undefined,
    stack: cause.stack,
  };
  // An error already written down (e.g. transferred) brings its chain along; it counts towards the depth too.
  if (cause instanceof FeldspurError && cause.cause === undefined) {
    info.cause = cause.causeChain && trimChain(cause.causeChain, depth + 1);
  } else if (cause.cause !== undefined) info.cause = toCauseInfo(cause.cause, depth + 1, path);
  if (nested.length) info.errors = nested.map((nestedError) => toCauseInfo(nestedError, depth + 1, path));
  path.delete(cause);
  return info;
}

/** Shorten a finished chain from depth `depth` to `CAUSE_DEPTH`. */
function trimChain(cause: CauseInfo, depth: number): CauseInfo {
  if (depth >= CAUSE_DEPTH) return { name: cause.name, message: "(chain continues, shortened here)" };
  return {
    ...cause,
    cause: cause.cause && trimChain(cause.cause, depth + 1),
    errors: cause.errors?.map((nestedCause) => trimChain(nestedCause, depth + 1)),
  };
}

/** `String(x)` without throwing itself (objects without prototype, `toString` that throws). */
function toSafeString(value: unknown): string {
  try {
    return String(value);
  } catch {
    return Object.prototype.toString.call(value);
  }
}

/** What can be passed along with the values when throwing. */
export interface ThrowOptions {
  cause?: unknown;
  /** Addition for development; never appears in the UI except in the details. */
  detail?: string;
  /**
   * Individual errors: this makes the error an aggregate error. Anything foreign inside becomes an unexpected error
   * from the module that registered it (`toFeldspurError`).
   */
  errors?: readonly unknown[];
}

/** Registration of an error: its kind and, only as a type, its values. */
export interface ErrorDef<P extends ErrorParams = ErrorParams> {
  readonly kind: ErrorKind;
  /** Carries only the type of the values; empty at runtime. */
  readonly errorParams?: P;
}

const defineError =
  (kind: ErrorKind) =>
  <P extends ErrorParams = {}>(): ErrorDef<P> => ({ kind });

/** An input does not fit. */
export const defineInputError = defineError("input");
/** The action does not fit the state. */
export const defineStateError = defineError("state");
/** Something else is running right now. */
export const defineBusyError = defineError("busy");
/** Something is not (or no longer) there. */
export const defineMissingError = defineError("missing");
/** The environment does not cooperate. */
export const defineOutsideError = defineError("outside");

/** A registered error: calling it creates it, `code` names the code, `is` recognizes it. */
export interface ErrorFactory<C extends string, P extends ErrorParams> {
  (...args: {} extends P ? [params?: P, options?: ThrowOptions] : [params: P, options?: ThrowOptions]): FeldspurError;
  readonly code: C;
  /** Carries only the type of the values (for `ErrorsOf`); not present at runtime. */
  readonly paramsType?: P;
  /** Is `error` this error? Also holds after transfer to the UI. */
  is(error: unknown): error is FeldspurError;
}

type Factories<O extends string, D extends Record<string, ErrorDef>> = {
  readonly [K in keyof D & string]: ErrorFactory<`${O}.${K}`, D[K] extends ErrorDef<infer P> ? P : never>;
};

/**
 * Register a module's errors. `origin` is the place in the code (`core/db`, `media/export`, `main/session`); the code
 * of each error is `<origin>.<name>`.
 */
export function defineErrors<const O extends string, const D extends Record<string, ErrorDef>>(
  origin: O,
  defs: D,
): Factories<O, D> {
  const out: Record<string, unknown> = {};
  for (const [name, { kind }] of Object.entries(defs)) {
    const code = `${origin}.${name}`;
    const make = (params?: ErrorParams, options?: ThrowOptions) =>
      new FeldspurError({
        code,
        origin,
        kind,
        errorParams: params,
        detail: options?.detail,
        cause: options?.cause,
        errors: options?.errors?.map((nestedError) => toFeldspurError(nestedError, origin)),
      });
    out[name] = Object.assign(make, {
      code,
      is: (error: unknown) => error instanceof FeldspurError && error.code === code,
    });
  }
  return out as Factories<O, D>;
}

/** Codes and their values from a registration, for the list of all errors (`ErrorTexts` in the UI). */
export type ErrorsOf<F> = {
  [K in keyof F as F[K] extends { readonly code: infer C extends string } ? C : never]: F[K] extends {
    readonly paramsType?: infer P;
  }
    ? Exclude<P, undefined>
    : never;
};

/**
 * Error for “the code does not expect this”: a state that should not exist. `detail` is for development; the UI shows a
 * general text.
 */
export function createBugError(origin: string, detail: string, options?: { cause?: unknown }): FeldspurError {
  return new FeldspurError({ code: UNEXPECTED, origin, kind: "bug", detail, cause: options?.cause });
}

/** Turns anything caught into a `FeldspurError`; anything foreign becomes an unexpected error from `origin`. */
export function toFeldspurError(error: unknown, origin: string): FeldspurError {
  if (error instanceof FeldspurError) return error;
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  const out = new FeldspurError({ code: UNEXPECTED, origin, kind: "bug", detail, cause: error });
  if (error instanceof Error && error.stack) out.stack = error.stack;
  return out;
}

/** Pack an error for transfer over IPC. */
export function toWire(error: FeldspurError, channel?: string): WireError {
  return {
    code: error.code,
    origin: error.origin,
    kind: error.kind,
    errorParams: error.errorParams,
    message: error.message,
    stack: error.stack,
    cause: error.causeChain,
    channel: channel ?? error.channel,
    errors: error.errors.length ? error.errors.map((nestedError) => toWire(nestedError)) : undefined,
  };
}

/** Turn a transferred error back into a `FeldspurError`; `message` and stack stay those of the origin. */
export function restoreFromWire(wireError: WireError): FeldspurError {
  const error = new FeldspurError({
    code: wireError.code,
    origin: wireError.origin,
    kind: wireError.kind,
    errorParams: wireError.errorParams,
    channel: wireError.channel,
    errors: wireError.errors?.map(restoreFromWire),
  });
  error.message = wireError.message;
  // No stack without a transferred stack: the one created here only points to `restoreFromWire`.
  if (wireError.stack) error.stack = wireError.stack;
  else delete (error as { stack?: string }).stack;
  Object.defineProperty(error, "causeChain", { value: wireError.cause });
  return error;
}

const WIRE_MARK = "feldspur-error:";

/**
 * For the bridge (`preload.ts`): over `contextBridge` only `message` arrives from a thrown error. The transferred error
 * therefore travels as text in `message` and is unpacked again in `platform/bridge.ts`.
 */
export function encodeWire(wireError: WireError): string {
  return WIRE_MARK + JSON.stringify(wireError);
}

/** Counterpart of `encodeWire`; null if `error` is not an error packed that way. */
export function decodeWire(error: unknown): FeldspurError | null {
  const text = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const at = text.indexOf(WIRE_MARK);
  if (at < 0) return null;
  try {
    return restoreFromWire(JSON.parse(text.slice(at + WIRE_MARK.length)) as WireError);
  } catch {
    return null;
  }
}
