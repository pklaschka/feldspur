/**
 * Fehler in Feldspur: eine Klasse (`FeldspurError`) und die Art, Fehler anzumelden (`defineErrors`).
 *
 * Ein Fehler trägt zwei getrennte Dinge:
 *
 * - Für Menschen an der App: eine feste Kennung (`code`) und die Werte dazu (`params`). Den Satz, den jemand liest,
 *   schlägt die Oberfläche unter der Kennung in ihrem Katalog nach (`apps/desktop/src/renderer/errors/`), in der
 *   Sprache der Oberfläche. Im Fehler selbst steht kein Satz für Menschen an der App.
 * - Für die Entwicklung: `message` (Kennung, Werte, bei Bedarf ein Zusatz), `origin` (das Modul, das den Fehler
 *   angemeldet hat), `cause` und der Stapel. Das steht im Protokoll und in den „Einzelheiten“ der Meldung.
 *
 * Angemeldet wird im Modul, das den Fehler wirft:
 *
 * ```ts
 * const E = defineErrors("main/session", {
 *   titleEmpty: input(),
 *   dateFormat: input<{ given: string }>(),
 * });
 * throw E.dateFormat({ given: patch.date });
 * ```
 *
 * Die Kennung ist dann `main/session.dateFormat`. Der Typ der Werte hängt an der Kennung; die Oberfläche muss für
 * jede Kennung einen Text haben, sonst übersetzt sie nicht (`ErrorTexts` dort).
 *
 * Diese Datei läuft im Hauptprozess und in der Oberfläche und bindet deshalb nichts ein.
 */

/**
 * Art des Fehlers. Sie sagt der Oberfläche, wie sie ihn zeigt, nicht, was genau passiert ist:
 *
 * - `input`: Eine Eingabe passt nicht. Steht am Feld; Einzelheiten braucht niemand.
 * - `state`: Die Handlung passt nicht zum Stand (schon vorhanden, anderer Einsatz, inzwischen geändert).
 * - `busy`: Etwas anderes läuft gerade. Später noch einmal.
 * - `missing`: Etwas ist nicht (mehr) da: ein Eintrag, eine Datei.
 * - `outside`: Die Umgebung spielt nicht mit: Laufwerk, ffmpeg, Netz, fremde Datei.
 * - `bug`: Damit hat der Code nicht gerechnet. Die Oberfläche zeigt einen allgemeinen Text und die Einzelheiten zum
 *   Weitergeben.
 */
export type ErrorKind = "input" | "state" | "busy" | "missing" | "outside" | "bug";

/** Werte, die ein Fehler mitbringt. Nur, was sich per IPC übertragen und in einen Satz einsetzen lässt. */
export type ErrorParams = Record<string, string | number>;

/** Kennung für alles, womit niemand gerechnet hat (`bug`, `toFeldspurError`). */
export const UNEXPECTED = "unexpected";

/** So reist ein Fehler vom Hauptprozess in die Oberfläche (`apps/desktop/src/main/ipc/handle.ts`). */
export interface WireError {
  code: string;
  origin: string;
  kind: ErrorKind;
  params: ErrorParams;
  /** Text für die Entwicklung. */
  message: string;
  stack?: string | undefined;
  /** Ursache als Text (`cause`), falls es eine gab. */
  cause?: string | undefined;
  /** IPC-Kanal, auf dem der Fehler zurückkam. */
  channel?: string | undefined;
}

interface FeldspurErrorInit {
  code: string;
  origin: string;
  kind: ErrorKind;
  params?: ErrorParams | undefined;
  /** Zusatz für die Entwicklung, hinter Kennung und Werten. */
  detail?: string | undefined;
  cause?: unknown;
  channel?: string | undefined;
}

/** Jeder Fehler, den Feldspur selbst wirft. Aufbau und Gebrauch im Kopf dieser Datei. */
export class FeldspurError extends Error {
  override name = "FeldspurError";
  /** Feste Kennung, `<Modul>.<Name>`; unter ihr steht der Text für Menschen im Katalog der Oberfläche. */
  readonly code: string;
  /** Modul, das den Fehler angemeldet hat, etwa `core/db` oder `main/session`. */
  readonly origin: string;
  readonly kind: ErrorKind;
  readonly params: ErrorParams;
  /** Zusatz für die Entwicklung, etwa die ersten Zeilen der Fehlerausgabe von ffmpeg. */
  readonly detail: string | undefined;
  /** IPC-Kanal, falls der Fehler aus dem Hauptprozess kam. */
  readonly channel: string | undefined;
  /** Ursache als Text, wenn der Fehler übertragen wurde (dann gibt es `cause` nicht mehr als Objekt). */
  readonly causeText: string | undefined;

  constructor(init: FeldspurErrorInit) {
    super(devMessage(init), init.cause === undefined ? undefined : { cause: init.cause });
    this.code = init.code;
    this.origin = init.origin;
    this.kind = init.kind;
    this.params = init.params ?? {};
    this.detail = init.detail;
    this.channel = init.channel;
    this.causeText = init.cause === undefined ? undefined : causeText(init.cause);
  }
}

function devMessage(init: FeldspurErrorInit): string {
  const params = init.params && Object.keys(init.params).length ? ` ${JSON.stringify(init.params)}` : "";
  return `${init.code}${params}${init.detail ? `: ${init.detail}` : ""}`;
}

function causeText(cause: unknown): string {
  return cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause);
}

/** Was beim Werfen neben den Werten mitgegeben werden kann. */
export interface ThrowOptions {
  cause?: unknown;
  /** Zusatz für die Entwicklung; erscheint nie an der Oberfläche außer in den Einzelheiten. */
  detail?: string;
}

/** Anmeldung eines Fehlers: seine Art und, nur als Typ, seine Werte. */
export interface ErrorDef<P extends ErrorParams = ErrorParams> {
  readonly kind: ErrorKind;
  /** Trägt nur den Typ der Werte; zur Laufzeit leer. */
  readonly params?: P;
}

const def =
  (kind: ErrorKind) =>
  <P extends ErrorParams = {}>(): ErrorDef<P> => ({ kind });

/** Eine Eingabe passt nicht. */
export const input = def("input");
/** Die Handlung passt nicht zum Stand. */
export const state = def("state");
/** Etwas anderes läuft gerade. */
export const busy = def("busy");
/** Etwas ist nicht (mehr) da. */
export const missing = def("missing");
/** Die Umgebung spielt nicht mit. */
export const outside = def("outside");

/** Ein angemeldeter Fehler: aufrufen erzeugt ihn, `code` nennt die Kennung, `is` erkennt ihn wieder. */
export interface ErrorFactory<C extends string, P extends ErrorParams> {
  (...args: {} extends P ? [params?: P, options?: ThrowOptions] : [params: P, options?: ThrowOptions]): FeldspurError;
  readonly code: C;
  /** Trägt nur den Typ der Werte (für `ErrorsOf`); zur Laufzeit nicht vorhanden. */
  readonly paramsType?: P;
  /** Ist `e` dieser Fehler? Gilt auch nach der Übertragung in die Oberfläche. */
  is(e: unknown): e is FeldspurError;
}

type Factories<O extends string, D extends Record<string, ErrorDef>> = {
  readonly [K in keyof D & string]: ErrorFactory<`${O}.${K}`, D[K] extends ErrorDef<infer P> ? P : never>;
};

/**
 * Fehler eines Moduls anmelden. `origin` ist der Ort im Code (`core/db`, `media/export`, `main/session`); die
 * Kennung jedes Fehlers ist `<origin>.<Name>`.
 */
export function defineErrors<const O extends string, const D extends Record<string, ErrorDef>>(
  origin: O,
  defs: D,
): Factories<O, D> {
  const out: Record<string, unknown> = {};
  for (const [name, { kind }] of Object.entries(defs)) {
    const code = `${origin}.${name}`;
    const make = (params?: ErrorParams, options?: ThrowOptions) =>
      new FeldspurError({ code, origin, kind, params, detail: options?.detail, cause: options?.cause });
    out[name] = Object.assign(make, { code, is: (e: unknown) => e instanceof FeldspurError && e.code === code });
  }
  return out as Factories<O, D>;
}

/** Kennungen und ihre Werte aus einer Anmeldung, für die Liste aller Fehler (`ErrorTexts` in der Oberfläche). */
export type ErrorsOf<F> = {
  [K in keyof F as F[K] extends { readonly code: infer C extends string } ? C : never]: F[K] extends {
    readonly paramsType?: infer P;
  }
    ? Exclude<P, undefined>
    : never;
};

/**
 * Fehler für „damit rechnet der Code nicht“: ein Zustand, den es nicht geben dürfte. `detail` ist für die
 * Entwicklung; an der Oberfläche steht ein allgemeiner Text.
 */
export function bug(origin: string, detail: string, options?: { cause?: unknown }): FeldspurError {
  return new FeldspurError({ code: UNEXPECTED, origin, kind: "bug", detail, cause: options?.cause });
}

/** Macht aus allem, was gefangen wurde, einen `FeldspurError`; Fremdes wird ein unerwarteter Fehler aus `origin`. */
export function toFeldspurError(e: unknown, origin: string): FeldspurError {
  if (e instanceof FeldspurError) return e;
  const detail = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  const out = new FeldspurError({ code: UNEXPECTED, origin, kind: "bug", detail, cause: e });
  if (e instanceof Error && e.stack) out.stack = e.stack;
  return out;
}

/** Fehler für die Übertragung per IPC verpacken. */
export function toWire(e: FeldspurError, channel?: string): WireError {
  return {
    code: e.code,
    origin: e.origin,
    kind: e.kind,
    params: e.params,
    message: e.message,
    stack: e.stack,
    cause: e.causeText,
    channel: channel ?? e.channel,
  };
}

/** Übertragenen Fehler wieder zu einem `FeldspurError` machen; `message` und Stapel bleiben die des Ursprungs. */
export function fromWire(w: WireError): FeldspurError {
  const e = new FeldspurError({ code: w.code, origin: w.origin, kind: w.kind, params: w.params, channel: w.channel });
  e.message = w.message;
  if (w.stack) e.stack = w.stack;
  Object.defineProperty(e, "causeText", { value: w.cause });
  return e;
}

const WIRE_MARK = "feldspur-error:";

/**
 * Für die Brücke (`preload.ts`): Über `contextBridge` kommt von einem geworfenen Fehler nur `message` an. Der
 * übertragene Fehler reist deshalb als Text in `message` und wird in `platform/bridge.ts` wieder ausgepackt.
 */
export function encodeWire(w: WireError): string {
  return WIRE_MARK + JSON.stringify(w);
}

/** Gegenstück zu `encodeWire`; null, wenn `e` kein so verpackter Fehler ist. */
export function decodeWire(e: unknown): FeldspurError | null {
  const text = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  const at = text.indexOf(WIRE_MARK);
  if (at < 0) return null;
  try {
    return fromWire(JSON.parse(text.slice(at + WIRE_MARK.length)) as WireError);
  } catch {
    return null;
  }
}
