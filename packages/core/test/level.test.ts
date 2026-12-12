/**
 * Loudness matching (`packages/core/src/level.ts`): measure the speech level from the envelope and determine the gain
 * per source from it.
 */
import { describe, expect, it } from "vite-plus/test";
import { COMPRESSOR, getEffectiveGainDb, LEVEL_TARGET_DB, isLevelActive, getSpeechLevelDb } from "../src/level.ts";

const createSetting = (patch: Partial<Parameters<typeof getEffectiveGainDb>[0]> = {}) => ({
  levelMode: "auto" as const,
  levelGainDb: 0,
  levelCompress: true,
  ...patch,
});

describe("Speech level", () => {
  it("measures what is spoken, long pauses barely change it", () => {
    // Given: 1000 measuring points of speech at −30 dB, plus 9000 measuring points of pause at −75 dB
    const talk = Array.from({ length: 1000 }, () => -30);
    const pause = Array.from({ length: 9000 }, () => -75);
    // Then: with and without the pause the speech level stays at −30 dB
    expect(getSpeechLevelDb(talk)).toBeCloseTo(-30, 1);
    expect(getSpeechLevelDb([...talk, ...pause])).toBeCloseTo(-30, 1);
  });

  it("leaves out quiet noise next to loud speech", () => {
    const db = [...Array.from({ length: 500 }, () => -20), ...Array.from({ length: 5000 }, () => -50)];
    expect(getSpeechLevelDb(db)).toBeCloseTo(-20, 1);
  });

  it("returns null for silence", () => {
    expect(getSpeechLevelDb(Array.from({ length: 100 }, () => -100))).toBeNull();
  });
});

describe("gain", () => {
  it.each`
    speechLevelDb | gainDb                  | scenario
    ${-38}        | ${LEVEL_TARGET_DB + 38} | ${"to the target level"}
    ${-8}         | ${-12}                  | ${"loud conversation quieter"}
    ${-80}        | ${30}                   | ${"at most 30 dB louder"}
    ${null}       | ${0}                    | ${"not at all in silence"}
  `("adjusts automatically: $scenario", ({ speechLevelDb, gainDb }) => {
    expect(getEffectiveGainDb(createSetting(), speechLevelDb)).toBe(gainDb);
  });

  it("by hand the set value applies up to 40 dB, switched off nothing", () => {
    expect(getEffectiveGainDb(createSetting({ levelMode: "manual", levelGainDb: 7.5 }), -60)).toBe(7.5);
    expect(getEffectiveGainDb(createSetting({ levelMode: "manual", levelGainDb: 99 }), null)).toBe(40);
    expect(getEffectiveGainDb(createSetting({ levelMode: "off" }), -60)).toBe(0);
  });

  it("the level takes effect as soon as it is on and amplifies or compresses", () => {
    expect(isLevelActive(createSetting({ levelMode: "off" }), 0)).toBe(false);
    expect(isLevelActive(createSetting({ levelCompress: false }), 0)).toBe(false);
    expect(isLevelActive(createSetting(), 0)).toBe(true);
  });

  it("makeup gain as in Web Audio: (1 / gain at 0 dBFS)^0.6", () => {
    const at0 = COMPRESSOR.thresholdDb - COMPRESSOR.thresholdDb / COMPRESSOR.ratio;
    expect(COMPRESSOR.makeupDb).toBeCloseTo(-0.6 * at0, 1);
  });
});
