/**
 * Fehler mit Kennung, Modul, Art und Werten (`packages/core/src/errors.ts`): anmelden, werfen, wiedererkennen und
 * die Übertragung vom Hauptprozess in die Oberfläche.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  bug,
  CAUSE_DEPTH,
  describeCause,
  decodeWire,
  defineErrors,
  encodeWire,
  FeldspurError,
  fromWire,
  input,
  outside,
  toFeldspurError,
  toWire,
  UNEXPECTED,
} from "../src/errors.ts";

const E = defineErrors("main/session", {
  titleEmpty: input(),
  dateFormat: input<{ given: string }>(),
  diskFull: outside(),
});

describe("Fehler anmelden und werfen", () => {
  it("trägt Kennung, Modul, Art und Werte, aber keinen Satz für Menschen an der App", () => {
    const e = E.dateFormat({ given: "12.3." });
    expect(e).toBeInstanceOf(FeldspurError);
    expect(e).toMatchObject({
      code: "main/session.dateFormat",
      origin: "main/session",
      kind: "input",
      params: { given: "12.3." },
      message: 'main/session.dateFormat {"given":"12.3."}',
    });
  });

  it("nimmt Ursache und Zusatz für die Entwicklung mit", () => {
    const cause = new Error("ENOSPC: no space left");
    const e = E.diskFull({}, { cause, detail: "beim Schreiben von a.mp4" });
    expect(e).toMatchObject({
      message: "main/session.diskFull: beim Schreiben von a.mp4",
      detail: "beim Schreiben von a.mp4",
      cause,
      causeText: "Error: ENOSPC: no space left",
    });
  });

  it("erkennt den eigenen Fehler wieder und keinen anderen", () => {
    expect(E.titleEmpty.is(E.titleEmpty())).toBe(true);
    expect(E.titleEmpty.is(E.dateFormat({ given: "x" }))).toBe(false);
    expect(E.titleEmpty.is(new Error("main/session.titleEmpty"))).toBe(false);
    expect(E.titleEmpty.code).toBe("main/session.titleEmpty");
  });
});

describe("Unerwartetes", () => {
  it("bug() nennt das Modul und den Zustand, den es nicht geben dürfte", () => {
    expect(bug("main/context", "Unbekanntes Kontextstück: k-17")).toMatchObject({
      code: UNEXPECTED,
      origin: "main/context",
      kind: "bug",
      message: "unexpected: Unbekanntes Kontextstück: k-17",
    });
  });

  it.each`
    fall                    | geworfen
    ${"fremder Fehler"}     | ${new TypeError("x is not a function")}
    ${"eine Zeichenkette"}  | ${"kaputt"}
    ${"nichts (undefined)"} | ${undefined}
  `("$fall wird ein unerwarteter Fehler aus dem Modul, das ihn fing", ({ geworfen }) => {
    const e = toFeldspurError(geworfen, "main/ipc");
    expect(e).toMatchObject({ code: UNEXPECTED, origin: "main/ipc", kind: "bug" });
    expect(e.message).toContain(geworfen instanceof Error ? geworfen.message : String(geworfen));
  });

  it("behält bei einem fremden Fehler dessen Stapel und lässt einen eigenen, wie er ist", () => {
    const foreign = new TypeError("x is not a function");
    expect(toFeldspurError(foreign, "main/ipc").stack).toBe(foreign.stack);
    const own = E.titleEmpty();
    expect(toFeldspurError(own, "main/ipc")).toBe(own);
  });
});

describe("Übertragung", () => {
  it("kommt auf der anderen Seite mit allem an, dazu der Kanal", () => {
    const sent = E.diskFull({}, { cause: new Error("ENOSPC") });
    const got = fromWire(JSON.parse(JSON.stringify(toWire(sent, "export:run"))));
    expect(got).toBeInstanceOf(FeldspurError);
    expect(got).toMatchObject({
      code: "main/session.diskFull",
      origin: "main/session",
      kind: "outside",
      message: sent.message,
      stack: sent.stack,
      causeText: "Error: ENOSPC",
      channel: "export:run",
    });
    expect(E.diskFull.is(got)).toBe(true);
  });

  it("bringt die ganze Ursachenkette mit, auch die Fehler eines AggregateError", () => {
    // Angenommen: ffmpeg scheitert, weil die Platte voll ist, und beim Aufräumen scheitern zwei Löschversuche
    const disk = Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" });
    const ffmpeg = new Error("ffmpeg beendet mit 1", { cause: disk });
    const cleanup = new AggregateError([new Error("EBUSY a.mp4"), "b.mp4 gesperrt"], "Aufräumen", { cause: ffmpeg });
    // Wenn: der Fehler über IPC reist
    const got = fromWire(JSON.parse(JSON.stringify(toWire(E.diskFull({}, { cause: cleanup })))));
    // Dann: kommen alle Glieder an, mit Kennung des Systems und den Fehlern im AggregateError
    expect(got.causeChain).toMatchObject({
      name: "AggregateError",
      message: "Aufräumen",
      errors: [
        { name: "Error", message: "EBUSY a.mp4" },
        { name: "string", message: "b.mp4 gesperrt" },
      ],
      cause: { message: "ffmpeg beendet mit 1", cause: { message: disk.message, code: "ENOSPC" } },
    });
    expect(got.causeText).toBe("AggregateError: Aufräumen");
  });

  it("hält bei Kreisen und zu langen Ketten an", () => {
    const a = new Error("a");
    const b = new Error("b", { cause: a });
    Object.assign(a, { cause: b });
    expect(describeCause(a)).toMatchObject({ message: "a", cause: { message: "b", cause: { message: /Kreis/ } } });

    // Dieselbe Ursache in zwei Zweigen ist kein Kreis
    const shared = new Error("gemeinsam");
    const twice = describeCause(new AggregateError([shared, new Error("y", { cause: shared })], "beide"));
    expect(twice.errors).toMatchObject([{ message: "gemeinsam" }, { message: "y", cause: { message: "gemeinsam" } }]);

    let deep: Error = new Error("Grund");
    for (let i = 0; i < CAUSE_DEPTH + 5; i++) deep = new Error(`Stufe ${i}`, { cause: deep });
    let links = 0;
    for (let c = describeCause(deep); c; c = c.cause!) links++;
    expect(links).toBe(CAUSE_DEPTH + 1);

    // Auch eine schon übertragene Kette in einem eigenen Fehler zählt zur Tiefe
    const carried = fromWire(toWire(E.diskFull({}, { cause: deep })));
    let wrapped: Error = carried;
    for (let i = 0; i < 3; i++) wrapped = new Error(`außen ${i}`, { cause: wrapped });
    links = 0;
    for (let c = describeCause(wrapped); c; c = c.cause!) links++;
    expect(links).toBe(CAUSE_DEPTH + 1);
  });

  it("wirft selbst nicht, wenn sich eine Ursache nicht in Text verwandeln lässt", () => {
    const e = E.diskFull({}, { cause: new Error("x", { cause: Object.create(null) }) });
    expect(e.causeChain?.cause).toMatchObject({ name: "object", message: "[object Object]" });
  });

  it("übersteht die Brücke als Text in einem gewöhnlichen Error", () => {
    const wire = toWire(E.dateFormat({ given: "„12.3.“" }), "session:update");
    // contextBridge reicht von einem Fehler nur `message` weiter, Electron stellt seinen eigenen Vorsatz davor
    const bridged = new Error(`Error invoking remote method 'session:update': Error: ${encodeWire(wire)}`);
    expect(decodeWire(bridged)).toMatchObject({ code: "main/session.dateFormat", params: { given: "„12.3.“" } });
  });

  it("hält einen gewöhnlichen Error nicht für einen übertragenen", () => {
    expect(decodeWire(new Error("irgendwas"))).toBeNull();
    expect(decodeWire(new Error("feldspur-error:{kaputt"))).toBeNull();
  });
});

describe("Sammelfehler", () => {
  const S = defineErrors("media/import", {
    filesSkipped: outside<{ count: number; total: number }>(),
    fileUnreadable: outside<{ fileName: string }>(),
  });

  it("trägt seine Einzelfehler; Fremdes darin wird ein unerwarteter Fehler aus dem Modul", () => {
    const one = S.fileUnreadable({ fileName: "a.wav" }, { cause: new Error("EACCES") });
    const e = S.filesSkipped({ count: 2, total: 40 }, { errors: [one, new TypeError("kaputt")] });
    expect(e.message).toBe('media/import.filesSkipped {"count":2,"total":40} [2 Einzelfehler]');
    expect(e.errors[0]).toBe(one);
    expect(e.errors[1]).toMatchObject({ code: UNEXPECTED, origin: "media/import", kind: "bug" });
  });

  it("kommt mit allen Einzelfehlern samt Ursachen über IPC an", () => {
    const sent = S.filesSkipped(
      { count: 1, total: 3 },
      { errors: [S.fileUnreadable({ fileName: "a.wav" }, { cause: new Error("EACCES") })] },
    );
    const got = fromWire(JSON.parse(JSON.stringify(toWire(sent, "session:import"))));
    expect(got.errors).toHaveLength(1);
    expect(got.errors[0]).toBeInstanceOf(FeldspurError);
    expect(got.errors[0]).toMatchObject({ code: "media/import.fileUnreadable", params: { fileName: "a.wav" } });
    expect(got.errors[0]!.causeText).toBe("Error: EACCES");
    expect(toWire(E.titleEmpty()).errors).toBeUndefined();
  });
});
