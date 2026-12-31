/**
 * The shots of the montage (= „Einstellungen“): stretches in which the same recordings run, on whole frames, and the
 * devices that get an audio track. Pure. The basis of the montage video (`montage-video.ts`), the preview
 * (`montage-preview.ts`), the Resolve edit list (`fcpxml.ts`) and the viewer (`viewer/viewer-data.ts`).
 */
import { type Id, type Placement, type Source } from "@feldspur/core";
import { SECOND_DURATION_MS, type PlainDateTimeMs } from "@feldspur/core/time";
import { DEFAULT_FORMAT, MAX_TILES } from "./layout.shared.ts";
import type { SessionTranscript } from "../session-transcript/index.shared.ts";

/** episode: episode; gap: interval in real time; card: short card for a skipped interval. */
export type MontageShotKind = "episode" | "gap" | "card";

/** A recording running in a shot, with the position at which the shot begins in it. */
export interface MediaRef {
  source: Source;
  /** Position in the file at the start of the shot. */
  fromMediaMs: number;
  /** Short label and device, e.g. “V-01 Kamera Stativ”. */
  label: string;
}

/**
 * Shot of the montage: a period in which the same recordings run throughout, or a card. Within a shot the frame
 * layout does not change (which videos in which cell, which audio sources).
 */
export interface MontageShot {
  /** Boundaries in frames from the start of the montage; `endFrame` no longer belongs to the shot. */
  startFrame: number;
  endFrame: number;
  kind: MontageShotKind;
  /** Time point at the start of the shot in session time (`plainDateTimeMs`); it runs along except in cards. */
  startPlainDateTimeMs: PlainDateTimeMs;
  title: string;
  body: string;
  /** Simultaneously running videos (at most MAX_TILES), side by side in the main area. */
  videos: MediaRef[];
  /** Running audio sources, the main source first (reference device, otherwise the longest). */
  audios: MediaRef[];
}

/** One audio track of its own per device in the montage video. */
export interface DeviceTrack {
  deviceId: Id;
  /** Name of the track as players show it: the device, e.g. “Audiorekorder ZOOM”. */
  title: string;
  /** Short labels of this device's recordings in the montage, e.g. ["A-01", "A-02"]. */
  labels: string[];
}

/**
 * Devices with audio in the montage, in track order: the reference device first, then as in the session.
 * Whether a video file really has audio only ffprobe knows; here every audio and video source counts.
 */
export function getDeviceTracks(
  sessionTranscript: SessionTranscript,
  shots: MontageShot[] = planShots(sessionTranscript),
): DeviceTrack[] {
  const sounding = new Map<Id, Set<string>>();
  for (const shot of shots)
    for (const audio of shot.audios) {
      const id = audio.source.deviceId;
      if (!id) continue;
      if (!sounding.has(id)) sounding.set(id, new Set());
      sounding.get(id)!.add(audio.source.label);
    }
  return sessionTranscript.timelineInput.devices
    .filter((device) => sounding.has(device.id))
    .toSorted((a, b) => Number(b.isReference) - Number(a.isReference))
    .map((device) => ({ deviceId: device.id, title: device.label, labels: [...sounding.get(device.id)!].sort() }));
}

/** Duration of one frame in ms at `fps` frames per second. */
export function getFrameDurationMs(fps: number) {
  return SECOND_DURATION_MS / fps;
}

/** Shots of the montage: boundaries where a recording begins or ends, in frames at `fps` frames per second. */
export function planShots(sessionTranscript: SessionTranscript, fps: number = DEFAULT_FORMAT.fps): MontageShot[] {
  const { timelineInput, resolvedTimeline, plan } = sessionTranscript;
  const devices = new Map(timelineInput.devices.map((device) => [device.id, device]));
  const place = (id: Id) => resolvedTimeline.placements.get(id);
  const recordings = timelineInput.sources.filter(
    (source) => (source.sourceKind === "audio" || source.sourceKind === "video") && place(source.id),
  );
  const refDevice = timelineInput.devices.find((device) => device.isReference)?.id;
  const toFrame = (montageMs: number) => Math.round(montageMs / getFrameDurationMs(fps));
  const isCovering = (source: Source, plainDateTimeMs: PlainDateTimeMs) => {
    const placement = place(source.id)!;
    return plainDateTimeMs >= placement.startPlainDateTimeMs && plainDateTimeMs < placement.endPlainDateTimeMs;
  };
  const formatSourceName = (source: Source) => {
    const device = source.deviceId ? devices.get(source.deviceId) : undefined;
    return `${source.label} ${device?.label ?? ""}`.trim();
  };

  const shots: MontageShot[] = [];
  for (const seg of plan.segments) {
    // Short card for a skipped interval.
    if (seg.kind === "card" && plan.montageMode !== "realtime") {
      const card = sessionTranscript.entries.find(
        (entry) => entry.kind === "card" && entry.montageMs === seg.montageStartMs,
      );
      shots.push({
        startFrame: toFrame(seg.montageStartMs),
        endFrame: toFrame(seg.montageStartMs + seg.montageMs),
        kind: "card",
        startPlainDateTimeMs: seg.startPlainDateTimeMs,
        title: seg.tail ? "Nachlauf" : "Zwischenzeit übersprungen",
        body: card ? `${card.plainTimeString}\n${card.body}` : "",
        videos: [],
        audios: [],
      });
      continue;
    }

    // Episode (or interval in real time): cut points at the start and end of every recording.
    const from = seg.startPlainDateTimeMs;
    const to = seg.endPlainDateTimeMs;
    const toMontageMs = (plainDateTimeMs: PlainDateTimeMs) => seg.montageStartMs + (plainDateTimeMs - from);
    const cuts = new Set<number>([from, to]);
    for (const recording of recordings) {
      const recordingPlacement = place(recording.id)!;
      if (recordingPlacement.startPlainDateTimeMs > from && recordingPlacement.startPlainDateTimeMs < to)
        cuts.add(recordingPlacement.startPlainDateTimeMs);
      if (recordingPlacement.endPlainDateTimeMs > from && recordingPlacement.endPlainDateTimeMs < to)
        cuts.add(recordingPlacement.endPlainDateTimeMs);
    }
    const sorted = [...cuts].sort((a, b) => a - b);
    for (let index = 0; index + 1 < sorted.length; index++) {
      const cutPlainDateTimeMs = sorted[index]!;
      const nextCutPlainDateTimeMs = sorted[index + 1]!;
      const startFrame = toFrame(toMontageMs(cutPlainDateTimeMs));
      const endFrame = toFrame(toMontageMs(nextCutPlainDateTimeMs));
      if (endFrame <= startFrame) continue;
      // Between two cut points the same runs everywhere; the middle avoids edge cases exactly on the boundary.
      const mid = (cutPlainDateTimeMs + nextCutPlainDateTimeMs) / 2;
      const running = recordings.filter((recording) => isCovering(recording, mid));
      const videos = running
        .filter((recording) => recording.sourceKind === "video")
        .sort((a, b) => place(a.id)!.startPlainDateTimeMs - place(b.id)!.startPlainDateTimeMs)
        .slice(0, MAX_TILES);
      const audioOnly = running.filter((recording) => recording.sourceKind === "audio");
      // Main source: the audio recording of the reference device, otherwise the longest audio recording, otherwise the
      // first video.
      const mainAudio =
        audioOnly.find((recording) => recording.deviceId === refDevice) ??
        audioOnly.toSorted((a, b) => getPlacementLength(place(b.id)!) - getPlacementLength(place(a.id)!))[0] ??
        videos[0];
      const sounding = running.filter(
        (recording) => recording.sourceKind === "audio" || recording.sourceKind === "video",
      );
      const audios = mainAudio ? [mainAudio, ...sounding.filter((recording) => recording !== mainAudio)] : sounding;
      const toMediaRef = (source: Source): MediaRef => ({
        source,
        fromMediaMs: cutPlainDateTimeMs - place(source.id)!.startPlainDateTimeMs,
        label: formatSourceName(source),
      });
      shots.push({
        startFrame,
        endFrame,
        kind: seg.kind === "episode" ? "episode" : "gap",
        startPlainDateTimeMs: cutPlainDateTimeMs,
        title: !sessionTranscript.episodes
          ? ""
          : seg.kind === "episode"
            ? `Episode ${seg.episode.index}`
            : seg.tail
              ? "Nachlauf"
              : "Zwischenzeit",
        body: "",
        videos: videos.map(toMediaRef),
        audios: audios.map(toMediaRef),
      });
    }
  }
  // Make gapless (rounding): every shot ends where the next begins.
  shots.sort((a, b) => a.startFrame - b.startFrame);
  for (let index = 0; index + 1 < shots.length; index++) shots[index]!.endFrame = shots[index + 1]!.startFrame;
  return shots.filter((shot) => shot.endFrame > shot.startFrame);
}

function getPlacementLength(placement: Placement) {
  return placement.endPlainDateTimeMs - placement.startPlainDateTimeMs;
}
