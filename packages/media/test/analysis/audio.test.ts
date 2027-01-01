/**
 * Computing core of the audio analysis (`packages/media/src/analysis/audio.ts`): idle gaps, sharp sounds and the offset
 * between two recordings, on hand-built envelopes, without files and without ffmpeg.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  DB_FLOOR,
  detectIdle,
  detectTransients,
  estimateOffset,
  getStoredPercentile,
  packEnvelope,
  unpackEnvelope,
  type Envelope,
} from "../../src/analysis/audio.ts";

describe("Idle gaps", () => {
  it("finds long silence and reports loud spots in it", () => {
    // Given: 1 min conversation, 10 min silence with a sharp sound at 5:00, 1 min conversation
    const envelope = getEnvelopeWithSharpSound(
      createEnvelope([
        [60, -25],
        [600, -55],
        [60, -25],
      ]),
      300,
    );
    // When: idle gaps are searched
    const idleAnalysis = detectIdle(envelope);
    // Then: one idle gap from about 1:00 to 11:00, the sharp sound in it is reported
    expect(idleAnalysis.idle).toHaveLength(1);
    expect(idleAnalysis.idle[0]!.startMediaMs).toBeGreaterThanOrEqual(60_000);
    expect(idleAnalysis.idle[0]!.startMediaMs).toBeLessThanOrEqual(65_000);
    expect(idleAnalysis.idle[0]!.endMediaMs).toBeGreaterThanOrEqual(655_000);
    expect(idleAnalysis.idle[0]!.endMediaMs).toBeLessThanOrEqual(660_000);
    expect(idleAnalysis.loudInIdle.map((loudEvent) => loudEvent.atMediaMs)).toEqual([300_000]);
  });

  it("short silence is no idle gap", () => {
    // Two minutes of silence between conversations are too short
    expect(
      detectIdle(
        createEnvelope([
          [60, -25],
          [120, -55],
          [60, -25],
        ]),
      ).idle,
    ).toEqual([]);
  });
});

describe("Sharp sounds", () => {
  it("recognizes sharp sounds, but not even speech", () => {
    // Given: 30 s silence with a sharp sound at 0:10, then 30 s of even speech
    const envelope = getEnvelopeWithSharpSound(
      createEnvelope([
        [30, -55],
        [30, -25],
      ]),
      10,
    );
    // Then: only the sharp sound is found
    expect(detectTransients(envelope).map((transient) => transient.atMediaMs)).toEqual([10_000]);
  });
});

describe("Audio track comparison", () => {
  it("finds the offset of two recordings of the same conversation", () => {
    // Given: a 5 min conversation on device A
    const envelopeA = createTalk(300, 42);
    // B starts 73.4 s after A and is 60 s long, somewhat quieter.
    const envelopeB: Envelope = { rate: 100, db: envelopeA.db.slice(7340, 13340).map((db) => db - 6) };
    // When: B is compared against A
    const estimate = estimateOffset(envelopeA, envelopeB)!;
    // Then: 73.4 s offset to within 10 ms, with a clear peak
    expect(estimate.lagMs).toBeGreaterThanOrEqual(73_390);
    expect(estimate.lagMs).toBeLessThanOrEqual(73_410);
    expect(estimate.distinctness).toBeGreaterThan(1.5);
  });

  it("with a known expectation searches only in the window", () => {
    // Given: B starts 200 s after A
    const envelopeA = createTalk(300, 7);
    const envelopeB: Envelope = { rate: 100, db: envelopeA.db.slice(20_000, 26_000) };
    // Then: with an expectation of 190 s ± 30 s the comparison finds 200 s
    expect(estimateOffset(envelopeA, envelopeB, { expectedLagMs: 190_000, searchDurationMs: 30_000 })!.lagMs).toBe(
      200_000,
    );
  });
});

it("packing and unpacking the envelope loses at most 0.2 dB, silence stays silence", () => {
  const envelope = createEnvelope([[2, -37.3]]);
  const back = unpackEnvelope(packEnvelope(envelope));
  for (let index = 0; index < envelope.db.length; index++)
    expect(Math.abs(back.db[index]! - envelope.db[index]!)).toBeLessThanOrEqual(0.21);
  expect(unpackEnvelope(packEnvelope({ rate: 100, db: Float32Array.of(DB_FLOOR) })).db[0]).toBe(DB_FLOOR);
});

describe("getStoredPercentile", () => {
  it.each([0, 0.1, 0.5, 0.98, 1])("finds the same value as sorting a stored envelope, at %f", (fraction) => {
    const stored = unpackEnvelope(
      packEnvelope(
        createEnvelope([
          [30, -62],
          [12, -31],
          [2, -9],
        ]),
      ),
    );
    const sorted = stored.db.toSorted();
    const expectedDb = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))];
    expect(getStoredPercentile(stored, fraction)).toBe(expectedDb);
  });
});

/** Build an envelope from sections: [seconds, dB]. */
function createEnvelope(parts: [number, number][]): Envelope {
  const db: number[] = [];
  for (const [seconds, level] of parts)
    for (let index = 0; index < seconds * 100; index++) db.push(level + ((index * 7919) % 13) / 13 - 0.5);
  return { rate: 100, db: Float32Array.from(db) };
}

function getEnvelopeWithSharpSound(envelope: Envelope, atSec: number): Envelope {
  const db = Float32Array.from(envelope.db);
  const sharpSoundStartFrame = Math.round(atSec * 100);
  [-10, -14, -22, -30, -38, -44].forEach(
    (sharpSoundDb, sharpSoundFrame) => (db[sharpSoundStartFrame + sharpSoundFrame] = sharpSoundDb),
  );
  return { rate: envelope.rate, db };
}

/** Pseudo-random speech pattern, so the correlation has a clear peak. */
function createTalk(seconds: number, seed: number): Envelope {
  const db: number[] = [];
  let randomState = seed;
  let level = -55;
  for (let index = 0; index < seconds * 100; index++) {
    if (index % 25 === 0) {
      randomState = (randomState * 1103515245 + 12345) % 2 ** 31;
      level = randomState % 3 === 0 ? -55 : -30 + (randomState % 10);
    }
    db.push(level);
  }
  return { rate: 100, db: Float32Array.from(db) };
}
