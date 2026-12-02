/**
 * Fehler mit Kennung, Modul, Art und Werten (`packages/core/src/errors.ts`): anmelden, werfen, wiedererkennen und
 * die Übertragung vom Hauptprozess in die Oberfläche.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  bug,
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
