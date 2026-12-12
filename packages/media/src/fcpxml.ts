/**
 * Edit list for DaVinci Resolve (and Final Cut Pro): the same montage as FCPXML 1.9.
 * Resolve then renders itself (with the graphics card). Included are videos (simultaneous ones side by side),
 * audio per device on its own track and markers for episodes, cards, photos, diary and transcript.
 * The overlays (time of day, origin) are missing; the time of day is in the markers.
 *
 * Context: “Ausgeben” (export) step, only with the option “Schnittliste für Resolve” (edit list for Resolve).
 * `exportSession` (`packages/media/src/export.ts`) calls `montageFcpxml` with the same pieces the montage video is made
 * from (`planPieces`, `packages/media/src/montage-video.ts`). The file refers to the original files at their current
 * location; it contains no material itself.
 */
import { pathToFileURL } from "node:url";
import { DEFAULT_FORMAT, montageLayout, videoTiles, type Box, type MontageFormat } from "./layout.ts";
import type { Piece } from "./montage-video.ts";
import { entryText, type SessionTranscript } from "./session-transcript.ts";
import { xmlEscape } from "./xml.ts";

/**
 * Name of the format as Final Cut Pro and Resolve know it. Only for the formats that exist there under a name; the
 * others (640 × 360, 960 × 540, 10 and 15 frames/s) describe dimensions and frame duration alone.
 */
const formatName = (format: MontageFormat) =>
  (format.height === 720 || format.height === 1080) && (format.fps === 25 || format.fps === 30)
    ? ` name="FFVideoFormat${format.height}p${format.fps}"`
    : "";

export interface FcpxmlOptions {
  projectName: string;
  /** Audio as in the montage video: all running devices (default) or only the main source. */
  audioMix?: "all" | "main";
  /**
   * Resolution and frame rate of the sequence, as for the montage video; `pieces` must be planned with the same frame
   * rate.
   */
  format?: MontageFormat;
}

/**
 * FCPXML text of the montage. Per piece (`Piece`) one clip on the main track: the first video or, without video, a gap
 * (`gap`). Further videos lie on tracks above (lane 1, 2, …), audio on tracks below (lane −1, …).
 */
export function montageFcpxml(transcript: SessionTranscript, pieces: Piece[], options: FcpxmlOptions): string {
  const format = options.format ?? DEFAULT_FORMAT;
  const layout = montageLayout(format);
  const { w: W, h: H, fps } = layout;
  /** Rational time in frames of the sequence. */
  const t = (frames: number) => (frames === 0 ? "0s" : `${frames}/${fps}s`);
  /** Milliseconds → frames of the sequence (rounded). */
  const msFrames = (ms: number) => Math.round((ms * fps) / 1000);
  /**
   * Place an image into a cell: centre in FCPXML units (frame height = 100, origin in the middle,
   * y upwards), scale relative to the whole frame.
   */
  const transform = (b: Box, scale = Math.min(b.w / W, b.h / H)) => {
    const x = (((b.x + b.w / 2 - W / 2) / H) * 100).toFixed(2);
    const y = (((H / 2 - (b.y + b.h / 2)) / H) * 100).toFixed(2);
    return `<adjust-transform position="${x} ${y}" scale="${scale.toFixed(3)} ${scale.toFixed(3)}"/>`;
  };
  const assets = new Map<string, { id: string; xml: string }>();
  // Each original file once under <resources>; ones used several times get the same id (r1 is the format).
  const asset = (path: string, name: string, kind: "av" | "audio", durationMs: number | null) => {
    const got = assets.get(path);
    if (got) return got.id;
    const id = `a${assets.size + 2}`;
    const durationText = t(msFrames(durationMs ?? 0));
    const flags =
      kind === "audio"
        ? `hasAudio="1" audioSources="1" audioChannels="2"`
        : `hasVideo="1" hasAudio="1" format="r1" audioSources="1" audioChannels="2"`;
    assets.set(path, {
      id,
      xml: `    <asset id="${id}" name="${xmlEscape(name)}" start="0s" duration="${durationText}" ${flags}>\n      <media-rep kind="original-media" src="${xmlEscape(pathToFileURL(path).href)}"/>\n    </asset>`,
    });
    return id;
  };

  // Marker per line of the session transcript, at the matching position in the matching piece.
  const markersIn = (p: Piece, localStart: number) =>
    transcript.entries
      .filter((e) => e.kind !== "end" && msFrames(e.montageMs) >= p.f0 && msFrames(e.montageMs) < p.f1)
      .map((entry) => {
        const at = localStart + msFrames(entry.montageMs) - p.f0;
        const kind = entry.kind === "episode" || entry.kind === "card" ? "chapter-marker" : "marker";
        return `          <${kind} start="${t(at)}" duration="${t(1)}" value="${xmlEscape(entryText(entry).slice(0, 250))}"/>`;
      });

  const spine: string[] = [];
  for (const p of pieces) {
    const length = p.f1 - p.f0;
    const children: string[] = [];
    const [main, ...more] = p.videos;
    // Connected clips live in the time of the main track clips: for the video from its start position.
    const base = main ? msFrames(main.fromMs) : 0;
    const tiles = videoTiles(p.videos.length, layout);
    more.forEach((v, k) => {
      const id = asset(v.source.originalPath, v.source.fileName, "av", v.source.durationMs);
      children.push(
        `          <asset-clip ref="${id}" lane="${k + 1}" offset="${t(base)}" start="${t(msFrames(v.fromMs))}" duration="${t(length)}" srcEnable="video" name="${xmlEscape(v.label)}">\n            ${transform(tiles[k + 1]!)}\n          </asset-clip>`,
      );
    });
    // Audio of every running source on its own track, so it can be adjusted individually in Resolve.
    const sounds = options.audioMix === "main" ? p.audios.slice(0, 1) : p.audios;
    sounds.forEach((a, k) => {
      const source = a.source;
      const id = asset(
        source.originalPath,
        source.fileName,
        source.kind === "video" ? "av" : "audio",
        source.durationMs,
      );
      children.push(
        `          <asset-clip ref="${id}" lane="${-(k + 1)}" offset="${t(base)}" start="${t(msFrames(a.fromMs))}" duration="${t(length)}" srcEnable="audio" name="${xmlEscape(a.label)}"/>`,
      );
    });
    children.push(...markersIn(p, base));
    if (main) {
      const id = asset(main.source.originalPath, main.source.fileName, "av", main.source.durationMs);
      const own = more.length ? [`          ${transform(tiles[0]!)}`] : [];
      spine.push(
        `        <asset-clip ref="${id}" offset="${t(p.f0)}" start="${t(base)}" duration="${t(length)}" name="${xmlEscape(p.title ? `${p.title} · ${main.label}` : main.label)}" srcEnable="video">\n${[...own, ...children].join("\n")}\n        </asset-clip>`,
      );
    } else {
      spine.push(
        `        <gap name="${xmlEscape(p.title)}" offset="${t(p.f0)}" start="0s" duration="${t(length)}">\n${children.join("\n")}\n        </gap>`,
      );
    }
  }

  const total = pieces.at(-1)?.f1 ?? 0;
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<fcpxml version="1.9">
  <resources>
    <format id="r1"${formatName(format)} frameDuration="1/${fps}s" width="${W}" height="${H}"/>
${[...assets.values()].map((a) => a.xml).join("\n")}
  </resources>
  <library>
    <event name="Feldspur">
      <project name="${xmlEscape(options.projectName)}">
        <sequence format="r1" duration="${t(total)}" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k">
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
