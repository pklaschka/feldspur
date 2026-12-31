/**
 * Edit list for DaVinci Resolve (and Final Cut Pro): the same montage as FCPXML 1.9.
 * Resolve then renders itself (with the graphics card). Included are videos (simultaneous ones side by side),
 * audio per device on its own track and markers for episodes, cards, photos, diary and transcript.
 * The overlays (time of day, origin) are missing; the time of day is in the markers.
 *
 * Context: export of a session, only with the option “Schnittliste für Resolve” (edit list for Resolve).
 * `export-writers.ts` calls `createMontageFcpxml` with the same shots the montage video is
 * made from (`planShots`, `packages/media/src/montage/montage-shots.ts`). The file refers to the original files at their
 * current location; it contains no material itself. `src` keeps the whole path on purpose, although it names folders of
 * the computer (the LIESMICH says so): with less, Resolve finds none of the originals and every clip is offline.
 */
import { type MontageShot } from "./montage-shots.ts";
import { pathToFileURL } from "node:url";
import {
  type AudioMixSetting,
  type Box,
  DEFAULT_FORMAT,
  getMontageLayout,
  getVideoTiles,
  type MontageFormat,
} from "./layout.shared.ts";
import { formatEntryText, type SessionTranscript } from "../session-transcript/index.shared.ts";
import { escapeXml } from "../xml.shared.ts";

export interface FcpxmlOptions {
  projectName: string;
  /** Audio as in the montage video: all running devices (default) or only the main source. */
  audioMixSetting?: AudioMixSetting;
  /**
   * Resolution and frame rate of the sequence, as for the montage video; `shots` must be planned with the same frame
   * rate.
   */
  format?: MontageFormat;
}

/**
 * FCPXML text of the montage. Per shot (`MontageShot`) one clip on the main track: the first video or, without video, a
 * gap (`gap`). Further videos lie on tracks above (lane 1, 2, …), audio on tracks below (lane −1, …).
 */
export function createMontageFcpxml(
  sessionTranscript: SessionTranscript,
  shots: MontageShot[],
  options: FcpxmlOptions,
): string {
  const format = options.format ?? DEFAULT_FORMAT;
  const layout = getMontageLayout(format);
  const { width: frameWidth, height: frameHeight, fps } = layout;
  /** Rational time in frames of the sequence. */
  const formatFrameTime = (frames: number) => (frames === 0 ? "0s" : `${frames}/${fps}s`);
  /** Milliseconds → frames of the sequence (rounded). */
  const toFrames = (montageMs: number) => Math.round((montageMs * fps) / 1000);
  /**
   * Place an image into a cell: centre in FCPXML units (frame height = 100, origin in the middle,
   * y upwards), scale relative to the whole frame.
   */
  const transform = (box: Box, scale = Math.min(box.width / frameWidth, box.height / frameHeight)) => {
    const xPercent = (((box.x + box.width / 2 - frameWidth / 2) / frameHeight) * 100).toFixed(2);
    const yPercent = (((frameHeight / 2 - (box.y + box.height / 2)) / frameHeight) * 100).toFixed(2);
    return `<adjust-transform position="${xPercent} ${yPercent}" scale="${scale.toFixed(3)} ${scale.toFixed(3)}"/>`;
  };
  const assets = new Map<string, { id: string; xml: string }>();
  // Each original file once under <resources>; ones used several times get the same id (r1 is the format).
  const getAssetId = (path: string, name: string, kind: "av" | "audio", durationMs: number | null) => {
    const got = assets.get(path);
    if (got) return got.id;
    const id = `a${assets.size + 2}`;
    const durationText = formatFrameTime(toFrames(durationMs ?? 0));
    const flags =
      kind === "audio"
        ? `hasAudio="1" audioSources="1" audioChannels="2"`
        : `hasVideo="1" hasAudio="1" format="r1" audioSources="1" audioChannels="2"`;
    assets.set(path, {
      id,
      xml: `    <asset id="${id}" name="${escapeXml(name)}" start="0s" duration="${durationText}" ${flags}>\n      <media-rep kind="original-media" src="${escapeXml(pathToFileURL(path).href)}"/>\n    </asset>`,
    });
    return id;
  };

  // Marker per line of the session transcript, at the matching position in the matching shot.
  const formatMarkersIn = (shot: MontageShot, localStart: number) =>
    sessionTranscript.entries
      .filter(
        (entry) =>
          entry.kind !== "end" &&
          toFrames(entry.montageMs) >= shot.startFrame &&
          toFrames(entry.montageMs) < shot.endFrame,
      )
      .map((entry) => {
        const at = localStart + toFrames(entry.montageMs) - shot.startFrame;
        const kind = entry.kind === "episode" || entry.kind === "card" ? "chapter-marker" : "marker";
        return `          <${kind} start="${formatFrameTime(at)}" duration="${formatFrameTime(1)}" value="${escapeXml(formatEntryText(entry).slice(0, 250))}"/>`;
      });

  const spine: string[] = [];
  for (const shot of shots) {
    const length = shot.endFrame - shot.startFrame;
    const children: string[] = [];
    const [main, ...more] = shot.videos;
    // Connected clips live in the time of the main track clips: for the video from its start position.
    const base = main ? toFrames(main.fromMediaMs) : 0;
    const tiles = getVideoTiles(shot.videos.length, layout);
    more.forEach((video, index) => {
      const id = getAssetId(video.source.originalPath, video.source.fileName, "av", video.source.durationMs);
      children.push(
        `          <asset-clip ref="${id}" lane="${index + 1}" offset="${formatFrameTime(base)}" start="${formatFrameTime(toFrames(video.fromMediaMs))}" duration="${formatFrameTime(length)}" srcEnable="video" name="${escapeXml(video.label)}">\n            ${transform(tiles[index + 1]!)}\n          </asset-clip>`,
      );
    });
    // Audio of every running source on its own track, so it can be adjusted individually in Resolve.
    const sounds = options.audioMixSetting === "main" ? shot.audios.slice(0, 1) : shot.audios;
    sounds.forEach((audio, index) => {
      const source = audio.source;
      const id = getAssetId(
        source.originalPath,
        source.fileName,
        source.sourceKind === "video" ? "av" : "audio",
        source.durationMs,
      );
      children.push(
        `          <asset-clip ref="${id}" lane="${-(index + 1)}" offset="${formatFrameTime(base)}" start="${formatFrameTime(toFrames(audio.fromMediaMs))}" duration="${formatFrameTime(length)}" srcEnable="audio" name="${escapeXml(audio.label)}"/>`,
      );
    });
    children.push(...formatMarkersIn(shot, base));
    if (main) {
      const id = getAssetId(main.source.originalPath, main.source.fileName, "av", main.source.durationMs);
      const own = more.length ? [`          ${transform(tiles[0]!)}`] : [];
      spine.push(
        `        <asset-clip ref="${id}" offset="${formatFrameTime(shot.startFrame)}" start="${formatFrameTime(base)}" duration="${formatFrameTime(length)}" name="${escapeXml(shot.title ? `${shot.title} · ${main.label}` : main.label)}" srcEnable="video">\n${[...own, ...children].join("\n")}\n        </asset-clip>`,
      );
    } else {
      spine.push(
        `        <gap name="${escapeXml(shot.title)}" offset="${formatFrameTime(shot.startFrame)}" start="0s" duration="${formatFrameTime(length)}">\n${children.join("\n")}\n        </gap>`,
      );
    }
  }

  const total = shots.at(-1)?.endFrame ?? 0;
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<fcpxml version="1.9">
  <resources>
    <format id="r1"${formatName(format)} frameDuration="1/${fps}s" width="${frameWidth}" height="${frameHeight}"/>
${[...assets.values()].map((asset) => asset.xml).join("\n")}
  </resources>
  <library>
    <event name="Feldspur">
      <project name="${escapeXml(options.projectName)}">
        <sequence format="r1" duration="${formatFrameTime(total)}" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k">
          <spine>
${spine.join("\n")}
          </spine>
        </sequence>
      </project>
    </event>
  </library>
</fcpxml>
`;
}

/**
 * Name of the format as Final Cut Pro and Resolve know it. Only for the formats that exist there under a name; the
 * others (640 × 360, 960 × 540, 10 and 15 frames/s) describe dimensions and frame duration alone.
 */
function formatName(format: MontageFormat) {
  return (format.height === 720 || format.height === 1080) && (format.fps === 25 || format.fps === 30)
    ? ` name="FFVideoFormat${format.height}p${format.fps}"`
    : "";
}
