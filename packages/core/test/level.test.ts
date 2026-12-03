/**
 * Loudness matching (`packages/core/src/level.ts`): measure the speech level from the envelope and determine the gain
 * per source from it.
 */
import { describe, expect, it } from "vite-plus/test";
import { COMPRESSOR, effectiveGainDb, LEVEL_TARGET_DB, levelActive, speechLevelDb } from "../src/level.ts";

const setting = (patch: Partial<Parameters<typeof effectiveGainDb>[0]> = {}) => ({
  levelMode: "auto" as const,
  levelGainDb: 0,
  levelCompress: true,
  ...patch,
});

describe("Sprachpegel", () => {
  it("measures what is spoken, long pauses barely change it", () => {
    // Given: 1000 measuring points of speech at −30 dB, plus 9000 measuring points of pause at −75 dB
    const talk = Array.from({ length: 1000 }, () => -30);
    const pause = Array.from({ length: 9000 }, () => -75);
    // Then: with and without the pause the speech level stays at −30 dB
    expect(speechLevelDb(talk)).toBeCloseTo(-30, 1);
    expect(speechLevelDb([...talk, ...pause])).toBeCloseTo(-30, 1);
  });

  it("leaves out quiet noise next to loud speech", () => {
    const db = [...Array.from({ length: 500 }, () => -20), ...Array.from({ length: 5000 }, () => -50)];
    expect(speechLevelDb(db)).toBeCloseTo(-20, 1);
  });

  it("returns null for silence", () => {
    expect(speechLevelDb(Array.from({ length: 100 }, () => -100))).toBeNull();
  });
});

describe("gain", () => {
  it.each`
    sprachpegelDb | verstaerkungDb          | fall
    ${-38}        | ${LEVEL_TARGET_DB + 38} | ${"auf den Zielpegel"}
    ${-8}         | ${-12}                  | ${"lautes Gespräch leiser"}
    ${-80}        | ${30}                   | ${"höchstens 30 dB lauter"}
    ${null}       | ${0}                    | ${"bei Stille gar nicht"}
  `("gleicht automatisch an: $fall", ({ sprachpegelDb, verstaerkungDb }) => {
    expect(effectiveGainDb(setting(), sprachpegelDb)).toBe(verstaerkungDb);
  });

  it("by hand the set value applies up to 40 dB, switched off nothing", () => {
    expect(effectiveGainDb(setting({ levelMode: "manual", levelGainDb: 7.5 }), -60)).toBe(7.5);
    expect(effectiveGainDb(setting({ levelMode: "manual", levelGainDb: 99 }), null)).toBe(40);
    expect(effectiveGainDb(setting({ levelMode: "off" }), -60)).toBe(0);
  });

  it("the level takes effect as soon as it is on and amplifies or compresses", () => {
    expect(levelActive(setting({ levelMode: "off" }), 0)).toBe(false);
    expect(levelActive(setting({ levelCompress: false }), 0)).toBe(false);
    expect(levelActive(setting(), 0)).toBe(true);
  });

  it("makeup gain as in Web Audio: (1 / gain at 0 dBFS)^0.6", () => {
    const at0 = COMPRESSOR.thresholdDb - COMPRESSOR.thresholdDb / COMPRESSOR.ratio;
    expect(COMPRESSOR.makeupDb).toBeCloseTo(-0.6 * at0, 1);
  });
});
