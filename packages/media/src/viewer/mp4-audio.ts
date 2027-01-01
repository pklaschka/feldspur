/**
 * Read audio tracks of an MP4 file: name, format and where each audio packet is stored in the file. With this the
 * viewer plays the device tracks individually (WebCodecs), because Chrome and Firefox only play the first audio track
 * of a video.
 *
 * Runs in the browser (embedded in the viewer) and in Node (tests). Therefore entirely without imports and without
 * references to the outside: the viewer embeds the function via Function#toString.
 *
 * Context: part of the viewer that is written next to the montage video by the export. `getViewerScript`
 * (`packages/media/src/viewer/html.ts`) embeds `readMp4Audio`; it is called in `grantTracks`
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
  /** E.g. “mp4a.40.2” (AAC-LC). */
  codec: string;
  /** AudioSpecificConfig from esds, for AudioDecoder.configure({ description }). */
  audioSpecificConfig: Uint8Array | null;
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

/** Result of `readMp4Audio`. The viewer compares comment, duration and number of audio tracks with what it expects. */
export interface Mp4AudioInfo {
  /** Length of the movie in seconds (from mvhd). */
  durationSeconds: number;
  /** Total number of tracks (image and audio). */
  trackCount: number;
  /** The comment of the file (`formatChapterFile` writes the montage ID into it); empty if it has none. */
  comment: string;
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
  const readUint32 = (bytes: Uint8Array, offset: number) =>
    ((bytes[offset]! << 24) | (bytes[offset + 1]! << 16) | (bytes[offset + 2]! << 8) | bytes[offset + 3]!) >>> 0;
  const readUint16 = (bytes: Uint8Array, offset: number) => (bytes[offset]! << 8) | bytes[offset + 1]!;
  const readUint64 = (bytes: Uint8Array, offset: number) =>
    readUint32(bytes, offset) * 4294967296 + readUint32(bytes, offset + 4);
  const readInt32 = (bytes: Uint8Array, offset: number) => readUint32(bytes, offset) | 0;
  const readBoxType = (bytes: Uint8Array, offset: number) =>
    String.fromCharCode(bytes[offset]!, bytes[offset + 1]!, bytes[offset + 2]!, bytes[offset + 3]!);

  // An MP4 file consists of nested boxes: 4 bytes length, 4 bytes type, then the content.
  // Length 1 means: the real length follows as a 64-bit number; length 0: the box reaches to the end.
  // Top level: read only headers until moov is found (with +faststart it is at the front).
  let position = 0;
  let moov: Uint8Array | null = null;
  while (position + 8 <= size) {
    const header = await read(position, Math.min(16, size - position));
    let boxLength = readUint32(header, 0);
    let head = 8;
    if (boxLength === 1) {
      boxLength = readUint64(header, 8);
      head = 16;
    } else if (boxLength === 0) boxLength = size - position;
    if (boxLength < head) throw new Error("Not a valid MP4 file");
    if (readBoxType(header, 4) === "moov") {
      moov = await read(position + head, boxLength - head);
      break;
    }
    position += boxLength;
  }
  if (!moov) throw new Error("Not an MP4 file (moov missing)");

  /** Children of a box: [type, start of content, end]. */
  const getChildBoxes = (bytes: Uint8Array, from: number, to: number): [string, number, number][] => {
    const out: [string, number, number][] = [];
    let cursor = from;
    while (cursor + 8 <= to) {
      let length = readUint32(bytes, cursor);
      let head = 8;
      if (length === 1) {
        length = readUint64(bytes, cursor + 8);
        head = 16;
      } else if (length === 0) length = to - cursor;
      if (length < head || cursor + length > to) break;
      out.push([readBoxType(bytes, cursor + 4), cursor + head, cursor + length]);
      cursor += length;
    }
    return out;
  };
  /** Content of the box at the end of a path like ["mdia", "hdlr"]: [start, end], or null. */
  const findBox = (bytes: Uint8Array, from: number, to: number, path: string[]): [number, number] | null => {
    let range: [number, number] = [from, to];
    for (const name of path) {
      const child = getChildBoxes(bytes, range[0], range[1]).find((childBox) => childBox[0] === name);
      if (!child) return null;
      range = [child[1], child[2]];
    }
    return range;
  };

  const moovBytes = moov;
  const topBoxes = getChildBoxes(moovBytes, 0, moovBytes.length);
  // Time unit of the whole movie (steps per second). Each track also has its own (`scale` from mdhd).
  const mvhd = topBoxes.find((topBox) => topBox[0] === "mvhd");
  let movieScale = 1000;
  let durationSeconds = 0;
  if (mvhd) {
    const mvhdStart = mvhd[1];
    const version = moovBytes[mvhdStart]!;
    movieScale = version === 1 ? readUint32(moovBytes, mvhdStart + 20) : readUint32(moovBytes, mvhdStart + 12);
    durationSeconds =
      (version === 1 ? readUint64(moovBytes, mvhdStart + 24) : readUint32(moovBytes, mvhdStart + 16)) / movieScale;
  }

  // Comment: udta → meta (4 bytes version before its boxes) → ilst → ©cmt → data (8 bytes type and language, then text).
  const meta = findBox(moovBytes, 0, moovBytes.length, ["udta", "meta"]);
  const commentData = meta && findBox(moovBytes, meta[0] + 4, meta[1], ["ilst", "\u00a9cmt", "data"]);
  const comment = commentData ? new TextDecoder().decode(moovBytes.subarray(commentData[0] + 8, commentData[1])) : "";

  const traks = topBoxes.filter((topBox) => topBox[0] === "trak");
  const audio: Mp4AudioTrack[] = [];
  for (const [, from, to] of traks) {
    const hdlr = findBox(moovBytes, from, to, ["mdia", "hdlr"]);
    if (!hdlr || readBoxType(moovBytes, hdlr[0] + 8) !== "soun") continue;
    // Name: null-terminated after 24 bytes (for QuickTime with a length byte before it).
    let nameBytes = moovBytes.subarray(hdlr[0] + 24, hdlr[1]);
    if (nameBytes.length && nameBytes[0] === nameBytes.length - 1) nameBytes = nameBytes.subarray(1);
    const zero = nameBytes.indexOf(0);
    const title = new TextDecoder().decode(zero >= 0 ? nameBytes.subarray(0, zero) : nameBytes).trim();

    const tkhd = findBox(moovBytes, from, to, ["tkhd"]);
    const trackId = tkhd ? readUint32(moovBytes, tkhd[0] + (moovBytes[tkhd[0]]! === 1 ? 20 : 12)) : 0;
    const mdhd = findBox(moovBytes, from, to, ["mdia", "mdhd"]);
    if (!mdhd) continue;
    const scale = moovBytes[mdhd[0]]! === 1 ? readUint32(moovBytes, mdhd[0] + 20) : readUint32(moovBytes, mdhd[0] + 12);

    // Edit list: empty entries shift backwards, media_time cuts off at the front (AAC priming).
    // The duration of an entry counts in the movie's time unit, media_time in the track's; −1 means “empty”.
    // Only evaluated up to the first non-empty entry.
    let delaySeconds = 0;
    let mediaStart = 0;
    const elst = findBox(moovBytes, from, to, ["edts", "elst"]);
    if (elst) {
      const version = moovBytes[elst[0]]!;
      const entryCount = readUint32(moovBytes, elst[0] + 4);
      let entryOffset = elst[0] + 8;
      for (let entryIndex = 0; entryIndex < entryCount; entryIndex++) {
        const segmentDuration = version === 1 ? readUint64(moovBytes, entryOffset) : readUint32(moovBytes, entryOffset);
        const mediaTime =
          version === 1
            ? readUint64(moovBytes, entryOffset + 8) - (moovBytes[entryOffset + 8]! & 0x80 ? 2 ** 64 : 0)
            : readInt32(moovBytes, entryOffset + 4);
        entryOffset += version === 1 ? 20 : 12;
        if (mediaTime === -1) delaySeconds += segmentDuration / movieScale;
        else {
          mediaStart = mediaTime;
          break;
        }
      }
    }

    const stbl = findBox(moovBytes, from, to, ["mdia", "minf", "stbl"]);
    if (!stbl) continue;
    const findSampleTableBox = (name: string): [number, number] | undefined => {
      const child = getChildBoxes(moovBytes, stbl[0], stbl[1]).find((childBox) => childBox[0] === name);
      return child ? [child[1], child[2]] : undefined;
    };

    // Format from stsd: mp4a with esds → AudioSpecificConfig.
    let codec = "";
    let audioSpecificConfig: Uint8Array | null = null;
    let sampleRate = 0;
    let channels = 0;
    const stsd = findSampleTableBox("stsd");
    if (stsd) {
      const entryStart = stsd[0] + 8;
      const entryEnd = entryStart + readUint32(moovBytes, entryStart);
      const format = readBoxType(moovBytes, entryStart + 4);
      const version = readUint16(moovBytes, entryStart + 16);
      channels = readUint16(moovBytes, entryStart + 24);
      sampleRate = readUint32(moovBytes, entryStart + 32) >>> 16;
      const childFrom = entryStart + 36 + (version === 1 ? 16 : version === 2 ? 36 : 0);
      codec = format;
      if (format === "mp4a") {
        const esds = getChildBoxes(moovBytes, childFrom, entryEnd).find((childBox) => childBox[0] === "esds");
        if (esds) {
          let cursor = esds[1] + 4;
          const readDescriptorLength = () => {
            let value = 0;
            for (let byteIndex = 0; byteIndex < 4; byteIndex++) {
              const byte = moovBytes[cursor++]!;
              value = (value << 7) | (byte & 0x7f);
              if (!(byte & 0x80)) break;
            }
            return value;
          };
          // Nested descriptors in esds: 0x03 track, 0x04 decoder (containing the format identifier `oti`,
          // 0x40 = AAC), 0x05 the AudioSpecificConfig. The first two are only skipped up to their content.
          let objectType = 0;
          while (cursor < esds[2]) {
            const tag = moovBytes[cursor++]!;
            const descriptorLength = readDescriptorLength();
            if (tag === 0x03) {
              const flags = moovBytes[cursor + 2]!;
              cursor += 3;
              if (flags & 0x80) cursor += 2;
              if (flags & 0x40) cursor += 1 + moovBytes[cursor]!;
              if (flags & 0x20) cursor += 2;
            } else if (tag === 0x04) {
              objectType = moovBytes[cursor]!;
              cursor += 13;
            } else if (tag === 0x05) {
              audioSpecificConfig = moovBytes.slice(cursor, cursor + descriptorLength);
              break;
            } else cursor += descriptorLength;
          }
          const audioObjectType = audioSpecificConfig && audioSpecificConfig.length ? audioSpecificConfig[0]! >> 3 : 2;
          codec = `mp4a.${objectType.toString(16)}.${audioObjectType}`;
        }
      }
    }

    // Location of the packets: sizes (stsz), chunks (stsc + stco/co64), times (stts).
    const stsz = findSampleTableBox("stsz");
    const stsc = findSampleTableBox("stsc");
    const co64 = findSampleTableBox("co64");
    const stco = findSampleTableBox("stco") ?? co64;
    const stts = findSampleTableBox("stts");
    if (!stsz || !stsc || !stco || !stts) continue;
    const fixedSize = readUint32(moovBytes, stsz[0] + 4);
    const sampleCount = readUint32(moovBytes, stsz[0] + 8);
    const sizes = new Uint32Array(sampleCount);
    for (let index = 0; index < sampleCount; index++)
      sizes[index] = fixedSize || readUint32(moovBytes, stsz[0] + 12 + 4 * index);

    // stsc groups chunks with equally many packets into runs; a run lasts until the start of the
    // next. Within a chunk the packets are stored back to back without gaps.
    const hasWideOffsets = stco === co64;
    const chunkCount = readUint32(moovBytes, stco[0] + 4);
    const getChunkOffset = (chunkIndex: number) =>
      hasWideOffsets
        ? readUint64(moovBytes, stco[0] + 8 + 8 * chunkIndex)
        : readUint32(moovBytes, stco[0] + 8 + 4 * chunkIndex);
    const runCount = readUint32(moovBytes, stsc[0] + 4);
    const offsets = new Float64Array(sampleCount);
    let sampleIndex = 0;
    for (let runIndex = 0; runIndex < runCount; runIndex++) {
      const runEntry = stsc[0] + 8 + 12 * runIndex;
      const firstChunk = readUint32(moovBytes, runEntry) - 1;
      const samplesPerChunk = readUint32(moovBytes, runEntry + 4);
      const endChunk = runIndex + 1 < runCount ? readUint32(moovBytes, runEntry + 12) - 1 : chunkCount;
      for (let chunkIndex = firstChunk; chunkIndex < endChunk && sampleIndex < sampleCount; chunkIndex++) {
        let packetOffset = getChunkOffset(chunkIndex);
        for (
          let chunkSampleIndex = 0;
          chunkSampleIndex < samplesPerChunk && sampleIndex < sampleCount;
          chunkSampleIndex++
        ) {
          offsets[sampleIndex] = packetOffset;
          packetOffset += sizes[sampleIndex]!;
          sampleIndex++;
        }
      }
    }

    const times = new Float64Array(sampleCount);
    const durations = new Float64Array(sampleCount);
    const entryCount = readUint32(moovBytes, stts[0] + 4);
    let trackTime = 0;
    sampleIndex = 0;
    for (let entryIndex = 0; entryIndex < entryCount; entryIndex++) {
      const samplesInEntry = readUint32(moovBytes, stts[0] + 8 + 8 * entryIndex);
      const sampleDuration = readUint32(moovBytes, stts[0] + 12 + 8 * entryIndex);
      for (
        let entrySampleIndex = 0;
        entrySampleIndex < samplesInEntry && sampleIndex < sampleCount;
        entrySampleIndex++
      ) {
        times[sampleIndex] = delaySeconds + (trackTime - mediaStart) / scale;
        durations[sampleIndex] = sampleDuration / scale;
        trackTime += sampleDuration;
        sampleIndex++;
      }
    }

    audio.push({
      index: audio.length,
      trackId,
      title,
      codec,
      audioSpecificConfig,
      sampleRate,
      channels,
      offsets,
      sizes,
      times,
      durations,
    });
  }
  return { durationSeconds, trackCount: traks.length, comment, audio };
}
