/**
 * Read audio tracks of an MP4 file: name, format and where each audio packet lies in the file. With this the viewer
 * plays
 * the device tracks individually (WebCodecs), because Chrome and Firefox only play the first audio track of a video.
 *
 * Runs in the browser (embedded in the viewer) and in Node (tests). Therefore entirely without imports and without
 * references
 * to the outside: the viewer embeds the function via Function#toString.
 *
 * Context: part of the viewer that is written next to the montage video in the “Ausgeben” (export) step. `viewerScript`
 * (`packages/media/src/viewer/html.ts`) embeds `readMp4Audio`; it is called in `grant`
 * (`packages/media/src/viewer/runtime.ts`) as soon as someone grants access to the video for the “Erweiterte
 * Tonspurkontrolle” (advanced audio track control).
 * The app itself does not read media files with this, but with ffprobe.
 */

/**
 * An audio track of the montage video with the location of all its audio packets (samples): enough to play it oneself.
 */
export interface Mp4AudioTrack {
  /** Order of the audio tracks in the file, from 0. */
  index: number;
  /** Identifier of the track in the file (track_ID from tkhd), 0 if unknown. */
  trackId: number;
  /** Name of the track (handler_name), e.g. “Mischung aller Geräte” or “Audiorekorder ZOOM”. */
  title: string;
  /** z. B. „mp4a.40.2“ (AAC-LC). */
  codec: string;
  /** AudioSpecificConfig from esds, for AudioDecoder.configure({ description }). */
  config: Uint8Array | null;
  /** In Hz. */
  sampleRate: number;
  channels: number;
  /**
   * Per audio packet: location in the file and start in seconds of video time (edit list already included).
   * `offsets` and `sizes` in bytes, `times` in seconds; all four fields have one entry per packet.
   */
  offsets: Float64Array;
  sizes: Uint32Array;
  times: Float64Array;
  /** Length of a packet in seconds (the last one reaches up to here). */
  durations: Float64Array;
}

/** Result of `readMp4Audio`. The viewer compares duration and number of audio tracks with what it expects. */
export interface Mp4AudioInfo {
  /** Length of the movie in seconds (from mvhd). */
  durationS: number;
  /** Total number of tracks (image and audio). */
  trackCount: number;
  audio: Mp4AudioTrack[];
}

/**
 * Reads the moov box via `read(offset, length)` (in the browser: File#slice, in Node: Buffer#subarray).
 * Throws if the file is not an MP4 or has no moov.
 */
export async function readMp4Audio(
  read: (offset: number, length: number) => Promise<Uint8Array>,
  size: number,
): Promise<Mp4AudioInfo> {
  const u32 = (bytes: Uint8Array, o: number) =>
    ((bytes[o]! << 24) | (bytes[o + 1]! << 16) | (bytes[o + 2]! << 8) | bytes[o + 3]!) >>> 0;
  const u16 = (bytes: Uint8Array, o: number) => (bytes[o]! << 8) | bytes[o + 1]!;
  const u64 = (bytes: Uint8Array, o: number) => u32(bytes, o) * 4294967296 + u32(bytes, o + 4);
  const i32 = (bytes: Uint8Array, o: number) => u32(bytes, o) | 0;
  const type = (bytes: Uint8Array, o: number) =>
    String.fromCharCode(bytes[o]!, bytes[o + 1]!, bytes[o + 2]!, bytes[o + 3]!);

  // An MP4 file consists of nested boxes: 4 bytes length, 4 bytes type, then the content.
  // Length 1 means: the real length follows as a 64-bit number; length 0: the box reaches to the end.
  // Top level: read only headers until moov is found (with +faststart it is at the front).
  let position = 0;
  let moov: Uint8Array | null = null;
  while (position + 8 <= size) {
    const h = await read(position, Math.min(16, size - position));
    let boxLength = u32(h, 0);
    let head = 8;
    if (boxLength === 1) {
      boxLength = u64(h, 8);
      head = 16;
    } else if (boxLength === 0) boxLength = size - position;
    if (boxLength < head) throw new Error("Not a valid MP4 file");
    if (type(h, 4) === "moov") {
      moov = await read(position + head, boxLength - head);
      break;
    }
    position += boxLength;
  }
  if (!moov) throw new Error("Not an MP4 file (moov missing)");

  /** Children of a box: [type, start of content, end]. */
  const kids = (bytes: Uint8Array, from: number, to: number): [string, number, number][] => {
    const out: [string, number, number][] = [];
    let p = from;
    while (p + 8 <= to) {
      let length = u32(bytes, p);
      let head = 8;
      if (length === 1) {
        length = u64(bytes, p + 8);
        head = 16;
      } else if (length === 0) length = to - p;
      if (length < head || p + length > to) break;
      out.push([type(bytes, p + 4), p + head, p + length]);
      p += length;
    }
    return out;
  };
  /** Content of the box at the end of a path like ["mdia", "hdlr"]: [start, end], or null. */
  const find = (bytes: Uint8Array, from: number, to: number, path: string[]): [number, number] | null => {
    let range: [number, number] = [from, to];
    for (const name of path) {
      const k = kids(bytes, range[0], range[1]).find((x) => x[0] === name);
      if (!k) return null;
      range = [k[1], k[2]];
    }
    return range;
  };

  const m = moov;
  const top = kids(m, 0, m.length);
  // Time unit of the whole movie (steps per second). Each track also has its own (`scale` from mdhd).
  const mvhd = top.find((k) => k[0] === "mvhd");
  let movieScale = 1000;
  let durationS = 0;
  if (mvhd) {
    const o = mvhd[1];
    const v = m[o]!;
    movieScale = v === 1 ? u32(m, o + 20) : u32(m, o + 12);
    durationS = (v === 1 ? u64(m, o + 24) : u32(m, o + 16)) / movieScale;
  }

  const traks = top.filter((k) => k[0] === "trak");
  const audio: Mp4AudioTrack[] = [];
  for (const [, from, to] of traks) {
    const hdlr = find(m, from, to, ["mdia", "hdlr"]);
    if (!hdlr || type(m, hdlr[0] + 8) !== "soun") continue;
    // Name: null-terminated after 24 bytes (for QuickTime with a length byte before it).
    let nameBytes = m.subarray(hdlr[0] + 24, hdlr[1]);
    if (nameBytes.length && nameBytes[0] === nameBytes.length - 1) nameBytes = nameBytes.subarray(1);
    const zero = nameBytes.indexOf(0);
    const title = new TextDecoder().decode(zero >= 0 ? nameBytes.subarray(0, zero) : nameBytes).trim();

    const tkhd = find(m, from, to, ["tkhd"]);
    const trackId = tkhd ? u32(m, tkhd[0] + (m[tkhd[0]]! === 1 ? 20 : 12)) : 0;
    const mdhd = find(m, from, to, ["mdia", "mdhd"]);
    if (!mdhd) continue;
    const scale = m[mdhd[0]]! === 1 ? u32(m, mdhd[0] + 20) : u32(m, mdhd[0] + 12);

    // Edit list: empty entries shift backwards, media_time cuts off at the front (AAC priming).
    // The duration of an entry counts in the movie's time unit, media_time in the track's; −1 means “empty”.
    // Only evaluated up to the first non-empty entry.
    let delayS = 0;
    let mediaStart = 0;
    const elst = find(m, from, to, ["edts", "elst"]);
    if (elst) {
      const v = m[elst[0]]!;
      const n = u32(m, elst[0] + 4);
      let o = elst[0] + 8;
      for (let i = 0; i < n; i++) {
        const segDur = v === 1 ? u64(m, o) : u32(m, o);
        const mediaTime = v === 1 ? u64(m, o + 8) - (m[o + 8]! & 0x80 ? 2 ** 64 : 0) : i32(m, o + 4);
        o += v === 1 ? 20 : 12;
        if (mediaTime === -1) delayS += segDur / movieScale;
        else {
          mediaStart = mediaTime;
          break;
        }
      }
    }

    const stbl = find(m, from, to, ["mdia", "minf", "stbl"]);
    if (!stbl) continue;
    const box = (name: string): [number, number] | undefined => {
      const k = kids(m, stbl[0], stbl[1]).find((x) => x[0] === name);
      return k ? [k[1], k[2]] : undefined;
    };

    // Format from stsd: mp4a with esds → AudioSpecificConfig.
    let codec = "";
    let config: Uint8Array | null = null;
    let sampleRate = 0;
    let channels = 0;
    const stsd = box("stsd");
    if (stsd) {
      const e = stsd[0] + 8;
      const entryEnd = e + u32(m, e);
      const fmt = type(m, e + 4);
      const ver = u16(m, e + 16);
      channels = u16(m, e + 24);
      sampleRate = u32(m, e + 32) >>> 16;
      const childFrom = e + 36 + (ver === 1 ? 16 : ver === 2 ? 36 : 0);
      codec = fmt;
      if (fmt === "mp4a") {
        const esds = kids(m, childFrom, entryEnd).find((k) => k[0] === "esds");
        if (esds) {
          let p = esds[1] + 4;
          const readDescriptorLength = () => {
            let n = 0;
            for (let i = 0; i < 4; i++) {
              const c = m[p++]!;
              n = (n << 7) | (c & 0x7f);
              if (!(c & 0x80)) break;
            }
            return n;
          };
          // Nested descriptors in esds: 0x03 track, 0x04 decoder (containing the format identifier `oti`,
          // 0x40 = AAC), 0x05 the AudioSpecificConfig. The first two are only skipped up to their content.
          let oti = 0;
          while (p < esds[2]) {
            const tag = m[p++]!;
            const l = readDescriptorLength();
            if (tag === 0x03) {
              const flags = m[p + 2]!;
              p += 3;
              if (flags & 0x80) p += 2;
              if (flags & 0x40) p += 1 + m[p]!;
              if (flags & 0x20) p += 2;
            } else if (tag === 0x04) {
              oti = m[p]!;
              p += 13;
            } else if (tag === 0x05) {
              config = m.slice(p, p + l);
              break;
            } else p += l;
          }
          const aot = config && config.length ? config[0]! >> 3 : 2;
          codec = `mp4a.${oti.toString(16)}.${aot}`;
        }
      }
    }

    // Location of the packets: sizes (stsz), chunks (stsc + stco/co64), times (stts).
    const stsz = box("stsz");
    const stsc = box("stsc");
    const co64 = box("co64");
    const stco = box("stco") ?? co64;
    const stts = box("stts");
    if (!stsz || !stsc || !stco || !stts) continue;
    const fixed = u32(m, stsz[0] + 4);
    const count = u32(m, stsz[0] + 8);
    const sizes = new Uint32Array(count);
    for (let i = 0; i < count; i++) sizes[i] = fixed || u32(m, stsz[0] + 12 + 4 * i);

    // stsc groups chunks with equally many packets into runs; a run lasts until the start of the
    // next. Within a chunk the packets lie back to back without gaps.
    const wide = stco === co64;
    const chunkCount = u32(m, stco[0] + 4);
    const chunkOffset = (c: number) => (wide ? u64(m, stco[0] + 8 + 8 * c) : u32(m, stco[0] + 8 + 4 * c));
    const runs = u32(m, stsc[0] + 4);
    const offsets = new Float64Array(count);
    let s = 0;
    for (let r = 0; r < runs; r++) {
      const o = stsc[0] + 8 + 12 * r;
      const first = u32(m, o) - 1;
      const per = u32(m, o + 4);
      const last = r + 1 < runs ? u32(m, o + 12) - 1 : chunkCount;
      for (let c = first; c < last && s < count; c++) {
        let at = chunkOffset(c);
        for (let k = 0; k < per && s < count; k++) {
          offsets[s] = at;
          at += sizes[s]!;
          s++;
        }
      }
    }

    const times = new Float64Array(count);
    const durations = new Float64Array(count);
    const entries = u32(m, stts[0] + 4);
    let t = 0;
    s = 0;
    for (let i = 0; i < entries; i++) {
      const n = u32(m, stts[0] + 8 + 8 * i);
      const d = u32(m, stts[0] + 12 + 8 * i);
      for (let k = 0; k < n && s < count; k++) {
        times[s] = delayS + (t - mediaStart) / scale;
        durations[s] = d / scale;
        t += d;
        s++;
      }
    }

    audio.push({
      index: audio.length,
      trackId,
      title,
      codec,
      config,
      sampleRate,
      channels,
      offsets,
      sizes,
      times,
      durations,
    });
  }
  return { durationS, trackCount: traks.length, audio };
}
