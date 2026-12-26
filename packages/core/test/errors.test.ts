/**
 * Errors with code, module, kind and values (`packages/core/src/errors.ts`): register, throw, recognize and the
 * transfer from the main process to the UI.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  createBugError,
  CAUSE_DEPTH,
  toCauseInfo,
  decodeWire,
  defineErrors,
  encodeWire,
  FeldspurError,
  restoreFromWire,
  defineInputError,
  defineOutsideError,
  toFeldspurError,
  toWire,
  UNEXPECTED,
} from "../src/errors.ts";

const E = defineErrors("main/session", {
  titleEmpty: defineInputError(),
  dateFormat: defineInputError<{ given: string }>(),
  diskFull: defineOutsideError(),
});

describe("registering and throwing errors", () => {
  it("carries code, module, kind and values, but no sentence for people using the app", () => {
    const error = E.dateFormat({ given: "12.3." });
    expect(error).toBeInstanceOf(FeldspurError);
    expect(error).toMatchObject({
      code: "main/session.dateFormat",
      origin: "main/session",
      kind: "input",
      errorParams: { given: "12.3." },
      message: 'main/session.dateFormat {"given":"12.3."}',
    });
  });

  it("takes cause and addition for development along", () => {
    const cause = new Error("ENOSPC: no space left");
    const error = E.diskFull({}, { cause, detail: "while writing a.mp4" });
    expect(error).toMatchObject({
      message: "main/session.diskFull: while writing a.mp4",
      detail: "while writing a.mp4",
      cause,
      causeText: "Error: ENOSPC: no space left",
    });
  });

  it("recognizes its own error and no other", () => {
    expect(E.titleEmpty.is(E.titleEmpty())).toBe(true);
    expect(E.titleEmpty.is(E.dateFormat({ given: "x" }))).toBe(false);
    expect(E.titleEmpty.is(new Error("main/session.titleEmpty"))).toBe(false);
    expect(E.titleEmpty.code).toBe("main/session.titleEmpty");
  });
});

describe("Unexpected errors", () => {
  it("bug() names the module and the state that should not exist", () => {
    expect(createBugError("main/context", "Unknown context item: k-17")).toMatchObject({
      code: UNEXPECTED,
      origin: "main/context",
      kind: "bug",
      message: "unexpected: Unknown context item: k-17",
    });
  });

  it.each`
    scenario                 | thrown
    ${"foreign error"}       | ${new TypeError("x is not a function")}
    ${"a string"}            | ${"kaputt"}
    ${"nothing (undefined)"} | ${undefined}
  `("$scenario becomes an unexpected error from the module that caught it", ({ thrown }) => {
    const error = toFeldspurError(thrown, "main/ipc");
    expect(error).toMatchObject({ code: UNEXPECTED, origin: "main/ipc", kind: "bug" });
    expect(error.message).toContain(thrown instanceof Error ? thrown.message : String(thrown));
  });

  it("keeps the stack of a foreign error and leaves one of our own as it is", () => {
    const foreign = new TypeError("x is not a function");
    expect(toFeldspurError(foreign, "main/ipc").stack).toBe(foreign.stack);
    const own = E.titleEmpty();
    expect(toFeldspurError(own, "main/ipc")).toBe(own);
  });
});

describe("transfer", () => {
  it("arrives on the other side with everything, plus the channel", () => {
    const sent = E.diskFull({}, { cause: new Error("ENOSPC") });
    const got = restoreFromWire(JSON.parse(JSON.stringify(toWire(sent, "export:run"))));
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

  it("brings the whole cause chain, including the errors of an AggregateError", () => {
    // Given: ffmpeg fails because the disk is full, and two deletion attempts fail during cleanup
    const disk = Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" });
    const ffmpeg = new Error("ffmpeg exited with 1", { cause: disk });
    const cleanup = new AggregateError([new Error("EBUSY a.mp4"), "b.mp4 gesperrt"], "cleanup", { cause: ffmpeg });
    // When: the error travels over IPC
    const got = restoreFromWire(JSON.parse(JSON.stringify(toWire(E.diskFull({}, { cause: cleanup })))));
    // Then: all links arrive, with the system's code and the errors in the AggregateError
    expect(got.causeChain).toMatchObject({
      name: "AggregateError",
      message: "cleanup",
      errors: [
        { name: "Error", message: "EBUSY a.mp4" },
        { name: "string", message: "b.mp4 gesperrt" },
      ],
      cause: { message: "ffmpeg exited with 1", cause: { message: disk.message, code: "ENOSPC" } },
    });
    expect(got.causeText).toBe("AggregateError: cleanup");
  });

  it("stops at cycles and chains that are too long", () => {
    const errorA = new Error("a");
    const errorB = new Error("b", { cause: errorA });
    Object.assign(errorA, { cause: errorB });
    expect(toCauseInfo(errorA)).toMatchObject({ message: "a", cause: { message: "b", cause: { message: /Kreis/ } } });

    // The same cause in two branches is not a cycle
    const shared = new Error("gemeinsam");
    const twice = toCauseInfo(new AggregateError([shared, new Error("y", { cause: shared })], "beide"));
    expect(twice.errors).toMatchObject([{ message: "gemeinsam" }, { message: "y", cause: { message: "gemeinsam" } }]);

    let deep: Error = new Error("Grund");
    for (let level = 0; level < CAUSE_DEPTH + 5; level++) deep = new Error(`Stufe ${level}`, { cause: deep });
    let links = 0;
    for (let causeInfo = toCauseInfo(deep); causeInfo; causeInfo = causeInfo.cause!) links++;
    expect(links).toBe(CAUSE_DEPTH + 1);

    // An already transferred chain inside an error of our own counts towards the depth too
    const carried = restoreFromWire(toWire(E.diskFull({}, { cause: deep })));
    let wrapped: Error = carried;
    for (let level = 0; level < 3; level++) wrapped = new Error(`outer ${level}`, { cause: wrapped });
    links = 0;
    for (let causeInfo = toCauseInfo(wrapped); causeInfo; causeInfo = causeInfo.cause!) links++;
    expect(links).toBe(CAUSE_DEPTH + 1);
  });

  it("does not throw itself if a cause cannot be turned into text", () => {
    const error = E.diskFull({}, { cause: new Error("x", { cause: Object.create(null) }) });
    expect(error.causeChain?.cause).toMatchObject({ name: "object", message: "[object Object]" });
  });

  it("survives the bridge as text in a plain Error", () => {
    const wire = toWire(E.dateFormat({ given: "„12.3.“" }), "session:update");
    // contextBridge passes on only `message` of an error, Electron puts its own prefix in front
    const bridged = new Error(`Error invoking remote method 'session:update': Error: ${encodeWire(wire)}`);
    expect(decodeWire(bridged)).toMatchObject({ code: "main/session.dateFormat", errorParams: { given: "„12.3.“" } });
  });

  it("does not take a plain Error for a transferred one", () => {
    expect(decodeWire(new Error("irgendwas"))).toBeNull();
    expect(decodeWire(new Error("feldspur-error:{kaputt"))).toBeNull();
  });
});

describe("Aggregate errors", () => {
  const importErrors = defineErrors("media/import", {
    filesSkipped: defineOutsideError<{ count: number; total: number }>(),
    fileUnreadable: defineOutsideError<{ fileName: string }>(),
  });

  it("carries its individual errors; anything foreign in it becomes an unexpected error from the module", () => {
    const one = importErrors.fileUnreadable({ fileName: "a.wav" }, { cause: new Error("EACCES") });
    const error = importErrors.filesSkipped({ count: 2, total: 40 }, { errors: [one, new TypeError("kaputt")] });
    expect(error.message).toBe('media/import.filesSkipped {"count":2,"total":40} [2 Einzelfehler]');
    expect(error.errors[0]).toBe(one);
    expect(error.errors[1]).toMatchObject({ code: UNEXPECTED, origin: "media/import", kind: "bug" });
  });

  it("arrives over IPC with all individual errors including causes", () => {
    const sent = importErrors.filesSkipped(
      { count: 1, total: 3 },
      { errors: [importErrors.fileUnreadable({ fileName: "a.wav" }, { cause: new Error("EACCES") })] },
    );
    const got = restoreFromWire(JSON.parse(JSON.stringify(toWire(sent, "session:import"))));
    expect(got.errors).toHaveLength(1);
    expect(got.errors[0]).toBeInstanceOf(FeldspurError);
    expect(got.errors[0]).toMatchObject({ code: "media/import.fileUnreadable", errorParams: { fileName: "a.wav" } });
    expect(got.errors[0]!.causeText).toBe("Error: EACCES");
    expect(toWire(E.titleEmpty()).errors).toBeUndefined();
  });
});
