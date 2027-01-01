/**
 * Contradictions between pieces of time evidence: rounding, time zones, device offset, decisions.
 * All cases at the made-up test market (14.09.2026, Europe/Berlin).
 */
import { describe, expect, it } from "vite-plus/test";
import type { Decision, Device, TimeEvidence } from "../src/model.ts";
import {
  assessDeviation,
  formatPrecision,
  resolveTimeline,
  type EvidenceComparison,
  type Placement,
} from "../src/resolve.ts";
import {
  toPlainTimeString,
  createPlainDateTimeMs,
  convertPlainDateTimeMsToEpochMs,
  type PlainDateTimeMs,
} from "../src/time.ts";
import { getPlainDateTimeMsAt, createTestMarket } from "./scenario.ts";

type TestEvidence = Partial<TimeEvidence> & Pick<TimeEvidence, "id" | "evidenceKind" | "plainDateTimeMs">;

const known = { isReference: true, offsetBasis: "reference" } as const;

describe("rounding and uncertainty", () => {
  it("1: EXIF to the second, file name to the minute, fits", () => {
    const { of, placement } = createPhoto(
      [
        { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 7) },
        createMinuteNameEvidence(10, 32),
      ],
      known,
    );
    expect(getVerdict(of("exif"))).toBe("chosen");
    expect(getVerdict(of("name"))).toBe("agrees");
    expect(placement.status).toBe("ok");
  });

  it("2: a rounded-up minute is rounding, not a contradiction", () => {
    // When: the metadata fall in the same minute, the file name fits
    const ok = createPhoto(
      [
        { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 58) },
        createMinuteNameEvidence(10, 32),
      ],
      known,
    );
    expect(getVerdict(ok.of("name"))).toBe("agrees");
    // When: the metadata are 8 s after the minute, it is rounding, not a contradiction
    const scenario = createPhoto(
      [
        { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 33, 8) },
        createMinuteNameEvidence(10, 32),
      ],
      known,
    );
    expect(getVerdict(scenario.of("name"))).toBe("rounding");
    expect(scenario.placement.status).toBe("ok");
    expect(scenario.placement.conflict.state).toBe("none");
    expect(scenario.placement.notes.join()).not.toContain("Widerspruch");
  });

  it("3: above one minute it is a clear contradiction", () => {
    const { of, placement } = createPhoto(
      [
        { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 33, 35) },
        createMinuteNameEvidence(10, 32),
      ],
      known,
    );
    expect(of("name")).toMatchObject({ verdict: "conflict", severity: "clear" });
    expect(placement.status).toBe("check");
    expect(placement.conflict).toMatchObject({ state: "open", severity: "clear", count: 1 });
  });

  it("4: two values to the second: 4 s rounding, 9 s contradiction", () => {
    // When: 4 s apart, then rounding
    const roundingPhoto = createPhoto(
      [
        { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 7) },
        { id: "name", evidenceKind: "filename", plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 11) },
      ],
      known,
    );
    expect(getVerdict(roundingPhoto.of("name"))).toBe("rounding");
    // When: 9 s apart, then contradiction
    const conflictPhoto = createPhoto(
      [
        { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 7) },
        { id: "name", evidenceKind: "filename", plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 16) },
      ],
      known,
    );
    expect(conflictPhoto.of("name")).toMatchObject({ verdict: "conflict", severity: "clear" });
  });

  it("5: the boundary between clear and strong is at 5 minutes", () => {
    expect(assessDeviation(4 * 60_000 + 59_000, 2_000).severity).toBe("clear");
    expect(assessDeviation(5 * 60_000, 2_000).severity).toBe("strong");
  });

  it("6: a rough manual entry fits within the margin, no hours hint with large uncertainty", () => {
    const { of } = createPhoto(
      [
        { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 7) },
        {
          id: "hand",
          evidenceKind: "manual",
          plainDateTimeMs: getPlainDateTimeMsAt(10, 20),
          uncertaintyMs: 15 * 60_000,
        },
      ],
      known,
    );
    expect(getVerdict(of("exif"))).toBe("agrees");
    expect(assessDeviation(30 * 60_000, 15 * 60_000 + 1_000).hours).toBeUndefined();
  });

  it("7: same device clock: the uncertainty of the clock offset does not count twice", () => {
    const { of } = createPhoto(
      [
        { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 7) },
        { id: "name", evidenceKind: "filename", plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 47), uncertaintyMs: 500 },
      ],
      { offsetBasis: "manual", clockOffsetMs: 0, clockOffsetUncertaintyMs: 60_000 },
    );
    // The file name is used (± 0.5 s), the metadata contradict it by 40 s.
    expect(getVerdict(of("name"))).toBe("chosen");
    expect(of("exif")).toMatchObject({ verdict: "conflict", severity: "clear" });
  });
});

describe("time zones and UTC", () => {
  const getEpochMs = (
    hours: number,
    minutes: number,
    seconds: number,
    date: [number, number, number] = [2026, 9, 14],
  ) => convertPlainDateTimeMsToEpochMs(createPlainDateTimeMs(...date, hours, minutes, seconds), "UTC");
  const createStamp = (
    hours: number,
    minutes: number,
    seconds: number,
    date?: [number, number, number],
  ): TestEvidence => ({
    id: "meta",
    evidenceKind: "metadata",
    plainDateTimeMs: createPlainDateTimeMs(...(date ?? [2026, 9, 14]), hours, minutes, seconds),
    epochMs: getEpochMs(hours, minutes, seconds, date),
  });

  it("8: a stamp marked as UTC, converted correctly, fits the file name", () => {
    const { of } = createPhoto(
      [
        createStamp(8, 18, 47),
        { id: "name", evidenceKind: "filename", plainDateTimeMs: getPlainDateTimeMsAt(10, 18, 47) },
      ],
      {
        ...known,
        timestampsAreUTC: true,
      },
    );
    expect(of("meta").convertedFromUTC).toBe(true);
    expect(getVerdict(of("name"))).toBe("agrees");
  });

  it("9: in winter the gap is one hour", () => {
    const dateParts: [number, number, number] = [2026, 1, 14];
    const { of } = createPhoto(
      [
        createStamp(9, 18, 47, dateParts),
        { id: "name", evidenceKind: "filename", plainDateTimeMs: createPlainDateTimeMs(2026, 1, 14, 10, 18, 47) },
      ],
      { ...known, timestampsAreUTC: true },
      "2026-01-14",
    );
    expect(getVerdict(of("name"))).toBe("agrees");
  });

  it("10: wrong reading “Sind UTC” stays a strong contradiction with cause utc", () => {
    // Given: the stamp is already local time, but the device is set to “Sind UTC” (are UTC)
    const { of, placement, input } = createPhoto(
      [
        createStamp(10, 18, 47),
        { id: "name", evidenceKind: "filename", plainDateTimeMs: getPlainDateTimeMsAt(10, 18, 47) },
      ],
      {
        ...known,
        timestampsAreUTC: true,
      },
    );
    // Then: strong contradiction with cause utc
    const conflicting = placement.comparison.find((comparison) => comparison.verdict === "conflict")!;
    expect(conflicting).toMatchObject({ severity: "strong", cause: "utc", utcEvidenceId: "meta" });
    expect(placement.status).toBe("check");
    // Switched to “schon Ortszeit” (already local time): fits.
    // When: the device is switched to “schon Ortszeit” (already local time), it fits
    input.devices.find((device) => device.id === "cam")!.timestampsAreUTC = false;
    const after = resolveTimeline(input).placements.get("P.jpg")!;
    expect(after.conflict.state).toBe("none");
    void of;
  });

  it("11: the other way round: device reads as local time, stamp is true UTC", () => {
    const { placement } = createPhoto(
      [
        createStamp(8, 18, 47),
        { id: "name", evidenceKind: "filename", plainDateTimeMs: getPlainDateTimeMsAt(10, 18, 47) },
      ],
      known,
    );
    expect(placement.comparison.find((comparison) => comparison.verdict === "conflict")).toMatchObject({
      cause: "utc",
      utcEvidenceId: "meta",
    });
  });

  it("12: device clock in UTC: both pieces of evidence from the device clock are converted the same way", () => {
    const { of, placement } = createPhoto(
      [
        { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(8, 32, 7) },
        { id: "name", evidenceKind: "filename", plainDateTimeMs: getPlainDateTimeMsAt(8, 32, 7) },
        { id: "hand", evidenceKind: "manual", plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 0), uncertaintyMs: 30_000 },
      ],
      { ...known, timeZone: "UTC" },
    );
    expect(getVerdict(of("hand"))).toBe("chosen");
    expect(getVerdict(of("exif"))).toBe("agrees");
    expect(getVerdict(of("name"))).toBe("agrees");
    expect(placement.conflict.state).toBe("none");
  });

  it("13: even shift by hours against a manual entry", () => {
    const createPhotoAt = (hours: number, minutes: number) =>
      createPhoto(
        [
          { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 7) },
          { id: "hand", evidenceKind: "manual", plainDateTimeMs: getPlainDateTimeMsAt(hours, minutes, 0) },
        ],
        known,
      ).of("exif");
    // Then: whole hours off means cause “hours”, odd gaps cause “clock”
    expect(createPhotoAt(12, 32)).toMatchObject({ verdict: "conflict", severity: "strong", cause: "hours" });
    expect(createPhotoAt(11, 32)).toMatchObject({ cause: "hours" });
    expect(createPhotoAt(11, 40).cause).toBe("clock");
  });

  it("14: quarter-hour grid (e.g. 5:30 hours)", () => {
    // 5:30 hours and 4 s is an hour shift, 5:37 hours is not
    expect(assessDeviation(5.5 * 3_600_000 + 4_000, 2_000)).toMatchObject({ verdict: "conflict", hours: true });
    expect(assessDeviation(5.5 * 3_600_000 + 7 * 60_000, 2_000).hours).toBeUndefined();
  });

  it("15: the night of the clock change with a device clock in another zone computes without crashing", () => {
    const getClockChangeNightPlainDateTimeMs = (hours: number, minutes: number) =>
      createPlainDateTimeMs(2026, 10, 25, hours, minutes, 0);
    const { placement } = createPhoto(
      [
        { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getClockChangeNightPlainDateTimeMs(1, 30) },
        {
          id: "hand",
          evidenceKind: "manual",
          plainDateTimeMs: getClockChangeNightPlainDateTimeMs(2, 30),
          uncertaintyMs: 30_000,
        },
      ],
      { ...known, timeZone: "Europe/London" },
      "2026-10-25",
    );
    expect(Number.isFinite(placement.startPlainDateTimeMs)).toBe(true);
    expect(placement.comparison).toHaveLength(2);
  });

  it("16: more than one day apart is strong", () => {
    expect(assessDeviation(26 * 3_600_000, 2_000)).toMatchObject({ verdict: "conflict", severity: "strong" });
  });
});

describe("device offset", () => {
  const createManualEvidence = (plainDateTimeMs: PlainDateTimeMs): TestEvidence => ({
    id: "hand",
    evidenceKind: "manual",
    plainDateTimeMs,
  });

  it("17: a known offset is factored out, then it fits", () => {
    const { of } = createPhoto(
      [
        { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 34, 54) },
        createManualEvidence(getPlainDateTimeMsAt(10, 32, 7)),
      ],
      {
        offsetBasis: "manual",
        clockOffsetMs: 167_000,
      },
    );
    expect(getVerdict(of("exif"))).toBe("agrees");
  });

  it("18: unknown offset: expected gap, not a contradiction", () => {
    const { of, placement } = createPhoto([
      { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 34, 54) },
      createManualEvidence(getPlainDateTimeMsAt(10, 32, 7)),
    ]);
    expect(getVerdict(of("exif"))).toBe("unsynced");
    expect(placement.conflict.state).toBe("none");
    expect(placement.notes.join()).not.toContain("Widerspruch");
  });

  it("19: synced clock, manual entry 2:47 off: cause device clock", () => {
    const { of } = createPhoto(
      [
        { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 34, 54) },
        createManualEvidence(getPlainDateTimeMsAt(10, 32, 7)),
      ],
      known,
    );
    expect(of("exif")).toMatchObject({ verdict: "conflict", severity: "clear", cause: "clock" });
  });

  it("20: the gap between two pieces of evidence from the device clock stays the same when syncing", () => {
    const evidences: TestEvidence[] = [
      { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 7) },
      { id: "name", evidenceKind: "filename", plainDateTimeMs: getPlainDateTimeMsAt(10, 45, 30) },
    ];
    const before = createPhoto(evidences).of("name");
    const after = createPhoto(evidences, { offsetBasis: "manual", clockOffsetMs: 167_000 }).of("name");
    expect(before.differenceMs).toBe(after.differenceMs);
    expect(before.verdict).toBe("conflict");
  });

  it("the evidence used names the reason for its precedence", () => {
    // When: metadata and file name, the more precise value wins
    const { placement } = createPhoto(
      [
        { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 7) },
        createMinuteNameEvidence(10, 32),
      ],
      known,
    );
    expect(placement.basis.reason).toBe("genaueste Angabe (sekundengenau statt nur Minute)");
    // When: additionally by hand, the manual entry wins
    const hand = createPhoto(
      [
        { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 7) },
        createManualEvidence(getPlainDateTimeMsAt(10, 32, 7)),
      ],
      known,
    ).placement;
    expect(hand.basis.reason).toContain("von Hand");
    // When: only one piece of evidence, it applies as the only one
    const only = createPhoto(
      [{ id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 7) }],
      known,
    ).placement;
    expect(only.basis.reason).toBe("einziger Zeitbeleg");
  });

  it("switched-off evidence is compared but does not count", () => {
    const { of, placement } = createPhoto(
      [
        { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 7) },
        { id: "name", evidenceKind: "filename", plainDateTimeMs: getPlainDateTimeMsAt(10, 45, 30), enabled: false },
      ],
      known,
    );
    expect(of("name")).toMatchObject({ verdict: "conflict", enabled: false });
    expect(placement.conflict.state).toBe("none");
    expect(placement.status).toBe("ok");
  });
});

describe("Decisions", () => {
  const exif: TestEvidence = { id: "exif", evidenceKind: "metadata", plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 7) };
  const name: TestEvidence = {
    id: "name",
    evidenceKind: "filename",
    plainDateTimeMs: getPlainDateTimeMsAt(10, 45, 30),
    uncertaintyMs: 30_000,
  };
  const createDecision = (seen: Decision["seen"]): Decision => ({
    at: "2026-11-18T16:00:00.000Z",
    placementBasisId: "exif",
    placementBasisKind: "metadata",
    reason: "Datei beim Export umbenannt",
    seen,
  });
  const createCheckedEvidence = (decision: Decision | null): TestEvidence => ({
    id: "chk",
    evidenceKind: "checked",
    plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 7),
    decision,
  });
  const seenNow: Decision["seen"] = [
    { id: "exif", evidenceKind: "metadata", differenceMs: 0 },
    {
      id: "name",
      evidenceKind: "filename",
      differenceMs: getPlainDateTimeMsAt(10, 45, 30) - getPlainDateTimeMsAt(10, 32, 7),
    },
  ];
  const createState = (placement: Placement) => [placement.conflict.state, placement.status];

  it("decided: status certain, contradiction stays visible", () => {
    const { placement } = createPhoto([exif, name, createCheckedEvidence(createDecision(seenNow))], known);
    expect(createState(placement)).toEqual(["decided", "ok"]);
    expect(placement.conflict.severity).toBe("strong");
    expect(placement.basis.reason).toBe("deine Entscheidung vom 18.11.2026");
  });

  it("new contradicting evidence makes the decision stale", () => {
    const spoken: TestEvidence = {
      id: "ansage",
      evidenceKind: "spoken",
      plainDateTimeMs: getPlainDateTimeMsAt(10, 31, 10),
    };
    const { placement } = createPhoto([exif, name, spoken, createCheckedEvidence(createDecision(seenNow))], known);
    expect(createState(placement)).toEqual(["stale", "check"]);
    expect(placement.conflict.staleBecause).toEqual([
      {
        evidenceId: "ansage",
        decidedDifferenceMs: null,
        currentDifferenceMs: getPlainDateTimeMsAt(10, 31, 10) - getPlainDateTimeMsAt(10, 32, 7),
      },
    ]);
    expect(placement.notes).toContain("Entscheidung neu prüfen");
  });

  it("clock synced later: the decision moves along with its evidence (#117)", () => {
    // Decided “metadata applies”; afterwards the camera clock is synced by 2 min. The evidence was confirmed,
    // not a fixed time of day: the position follows the metadata, the decision stays valid.
    const { placement } = createPhoto([exif, name, createCheckedEvidence(createDecision(seenNow))], {
      offsetBasis: "manual",
      clockOffsetMs: 120_000,
    });
    expect(createState(placement)).toEqual(["decided", "ok"]);
    expect(toPlainTimeString(placement.startPlainDateTimeMs)).toBe("10:30:07");
  });

  it("a confirmation without contradiction also follows the newly synced clock (#117)", () => {
    const chk: TestEvidence = {
      ...createCheckedEvidence(createDecision([{ id: "exif", evidenceKind: "metadata", differenceMs: 0 }])),
      uncertaintyMs: 60_000,
    };
    const { placement } = createPhoto([exif, chk], {
      offsetBasis: "manual",
      clockOffsetMs: 20_000,
      clockOffsetUncertaintyMs: 500,
    });
    expect(toPlainTimeString(placement.startPlainDateTimeMs)).toBe("10:31:47");
    expect(placement.basis.kind).toBe("checked");
    expect(placement.status).toBe("ok");
  });

  it("a matching new piece of evidence and switched-off evidence change nothing", () => {
    // When: a matching announcement is added, the decision stays valid
    const fits: TestEvidence = {
      id: "ansage",
      evidenceKind: "spoken",
      plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 7),
    };
    expect(
      createState(createPhoto([exif, name, fits, createCheckedEvidence(createDecision(seenNow))], known).placement),
    ).toEqual(["decided", "ok"]);
    // When: the contradicting evidence is switched off, there is no contradiction
    const off = { ...name, enabled: false };
    expect(
      createPhoto([exif, off, createCheckedEvidence(createDecision(seenNow))], known).placement.conflict.state,
    ).toBe("none");
  });

  it("an old confirmation without decision never becomes stale", () => {
    const spoken: TestEvidence = {
      id: "ansage",
      evidenceKind: "spoken",
      plainDateTimeMs: getPlainDateTimeMsAt(10, 31, 10),
    };
    const { placement } = createPhoto([exif, name, spoken, createCheckedEvidence(null)], known);
    expect(createState(placement)).toEqual(["decided", "ok"]);
    expect(placement.basis.reason).toBe("von dir geprüft");
  });
});

describe("precision as text", () => {
  it.each`
    uncertaintyMs | text
    ${500}        | ${"sekundengenau"}
    ${30_000}     | ${"nur Minute"}
    ${5_000}      | ${"auf 5 Sekunden genau"}
    ${60_000}     | ${"auf 1 Minute genau"}
    ${61_000}     | ${"auf 1 Minute genau"}
    ${120_000}    | ${"auf 2 Minuten genau"}
  `("± $uncertaintyMs ms reads “$text”", ({ uncertaintyMs, text }) => {
    expect(formatPrecision(uncertaintyMs)).toBe(text);
  });
});

/** A photo “P.jpg” on a device of its own with the given evidence. */
function createPhoto(
  evidences: TestEvidence[],
  device: Partial<Device> = {},
  date = "2026-09-14",
  timeZone = "Europe/Berlin",
) {
  const input = createTestMarket();
  input.session = { ...input.session, date, timeZone };
  input.devices.push({ ...input.devices[1]!, id: "cam", label: "Kamera Stativ", ...device });
  input.sources.push({ ...input.sources[3]!, id: "P.jpg", label: "F-009", deviceId: "cam" });
  for (const evidence of evidences)
    input.evidence.push({
      sourceId: "P.jpg",
      clock:
        evidence.evidenceKind === "manual" || evidence.evidenceKind === "spoken" || evidence.evidenceKind === "checked"
          ? "reference"
          : "device",
      atMediaMs: 0,
      isDateUnknown: false,
      epochMs: null,
      uncertaintyMs: 1_000,
      detail: evidence.evidenceKind,
      raw: "",
      enabled: true,
      ...evidence,
    });
  const timeline = resolveTimeline(input);
  const placement = timeline.placements.get("P.jpg")!;
  return {
    input,
    res: timeline,
    placement,
    of: (id: string) => placement.comparison.find((comparison) => comparison.evidenceId === id)!,
  };
}

function getVerdict(comparison: EvidenceComparison) {
  return comparison.verdict;
}
function createMinuteNameEvidence(hours: number, minutes: number): TestEvidence {
  return {
    id: "name",
    evidenceKind: "filename",
    plainDateTimeMs: getPlainDateTimeMsAt(hours, minutes, 30),
    uncertaintyMs: 30_000,
  };
}
