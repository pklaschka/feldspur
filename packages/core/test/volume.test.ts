/**
 * Volume (`packages/core/src/volume.ts`): measure the volume level from the envelope and determine the gain
 * per source from it.
 */
import { describe, expect, it } from "vite-plus/test";
import { COMPRESSOR, getAppliedGainDb, VOLUME_TARGET_DB, getAppliedVolume, getVolumeLevelDb } from "../src/volume.ts";

describe("Volume level", () => {
  it("measures what is spoken, long pauses barely change it", () => {
    // Given: 1000 measuring points of speech at −30 dB, plus 9000 measuring points of pause at −75 dB
    const talk = Array.from({ length: 1000 }, () => -30);
    const pause = Array.from({ length: 9000 }, () => -75);
    // Then: with and without the pause the volume level stays at −30 dB
    expect(getVolumeLevelDb(talk)).toBeCloseTo(-30, 1);
    expect(getVolumeLevelDb([...talk, ...pause])).toBeCloseTo(-30, 1);
  });

  it("leaves out quiet noise next to loud speech", () => {
    const db = [...Array.from({ length: 500 }, () => -20), ...Array.from({ length: 5000 }, () => -50)];
    expect(getVolumeLevelDb(db)).toBeCloseTo(-20, 1);
  });

  it("returns null for silence", () => {
    expect(getVolumeLevelDb(Array.from({ length: 100 }, () => -100))).toBeNull();
  });
});

describe("gain", () => {
  it.each`
    volumeLevelDb | gainDb                   | scenario
    ${-38}        | ${VOLUME_TARGET_DB + 38} | ${"to the target level"}
    ${-8}         | ${-12}                   | ${"loud conversation quieter"}
    ${-80}        | ${30}                    | ${"at most 30 dB louder"}
    ${null}       | ${0}                     | ${"not at all in silence"}
  `("adjusts automatically: $scenario", ({ volumeLevelDb, gainDb }) => {
    expect(getAppliedGainDb(createSetting(), volumeLevelDb)).toBe(gainDb);
  });

  it("by hand the set value applies up to 40 dB, switched off nothing", () => {
    expect(getAppliedGainDb(createSetting({ volumeMode: "manual", volumeManualGainDb: 7.5 }), -60)).toBe(7.5);
    expect(getAppliedGainDb(createSetting({ volumeMode: "manual", volumeManualGainDb: 99 }), null)).toBe(40);
    expect(getAppliedGainDb(createSetting({ volumeMode: "off" }), -60)).toBe(0);
  });

  it("the setting takes effect as soon as it is on and amplifies or compresses", () => {
    // -20 dBFS is the level “automatisch” matches to: no gain there, so only the compressor can be left to apply.
    expect(getAppliedVolume(createSetting({ volumeMode: "off" }), -40)).toBeNull();
    expect(getAppliedVolume(createSetting({ isVolumeCompressed: false }), VOLUME_TARGET_DB)).toBeNull();
    expect(getAppliedVolume(createSetting(), VOLUME_TARGET_DB)).toEqual({ gainDb: 0, isVolumeCompressed: true });
    expect(getAppliedVolume(createSetting({ isVolumeCompressed: false }), -40)).toEqual({
      gainDb: 20,
      isVolumeCompressed: false,
    });
  });

  it("makeup gain as in Web Audio: (1 / gain at 0 dBFS)^0.6", () => {
    const at0 = COMPRESSOR.thresholdDb - COMPRESSOR.thresholdDb / COMPRESSOR.ratio;
    expect(COMPRESSOR.makeupDb).toBeCloseTo(-0.6 * at0, 1);
  });
});

function createSetting(patch: Partial<Parameters<typeof getAppliedGainDb>[0]> = {}) {
  return {
    volumeMode: "auto" as const,
    volumeManualGainDb: 0,
    isVolumeCompressed: true,
    ...patch,
  };
}
