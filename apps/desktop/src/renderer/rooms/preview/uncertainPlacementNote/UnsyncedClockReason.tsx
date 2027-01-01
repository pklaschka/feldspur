/**
 * Why files have an uncertain place when unsynced device clocks are the reason: the sentence in the tooltip of “Uhr
 * abgleichen” in the lead of the room “Vorschau” (`UncertainPlacementNote.tsx`). Every wording is a sentence of its
 * own, so it can be translated as a whole.
 */
import { Plural } from "@lingui/react/macro";
import type { UncertainPlacements } from "../model/index.ts";

/** What both sentences are worded by: how many files have an uncertain place, and what they are. */
type SentenceProps = Pick<UncertainPlacements, "count" | "fileKind">;

/** Names the one device whose clock is not synced, or says how many devices it is. */
export function UnsyncedClockReason({ uncertainPlacements }: { uncertainPlacements: UncertainPlacements }) {
  const { count, fileKind, unsyncedDevices } = uncertainPlacements;
  const sentenceProps = { count, fileKind };
  return unsyncedDevices.length > 1 ? (
    <SeveralClocksSentence {...sentenceProps} deviceCount={unsyncedDevices.length} />
  ) : (
    <OneClockSentence {...sentenceProps} deviceName={unsyncedDevices[0]?.label ?? ""} />
  );
}

/** “Die Fotos liegen unsicher, weil 2 Uhren nicht abgeglichen sind” */
function SeveralClocksSentence({ count, fileKind, deviceCount }: SentenceProps & { deviceCount: number }) {
  if (fileKind === "photos")
    return (
      <Plural
        comment="Tooltip of “Uhr abgleichen” in the room “Vorschau”; {deviceCount}: number of devices whose clock is not synced, always more than one"
        value={count}
        one={`Das Foto liegt unsicher, weil ${deviceCount} Uhren nicht abgeglichen sind`}
        other={`Die Fotos liegen unsicher, weil ${deviceCount} Uhren nicht abgeglichen sind`}
      />
    );
  if (fileKind === "recordings")
    return (
      <Plural
        comment="Tooltip of “Uhr abgleichen” in the room “Vorschau”; {deviceCount}: number of devices whose clock is not synced, always more than one"
        value={count}
        one={`Die Aufnahme liegt unsicher, weil ${deviceCount} Uhren nicht abgeglichen sind`}
        other={`Die Aufnahmen liegen unsicher, weil ${deviceCount} Uhren nicht abgeglichen sind`}
      />
    );
  return (
    <Plural
      comment="Tooltip of “Uhr abgleichen” in the room “Vorschau”; {deviceCount}: number of devices whose clock is not synced, always more than one"
      value={count}
      one={`Die Datei liegt unsicher, weil ${deviceCount} Uhren nicht abgeglichen sind`}
      other={`Die Dateien liegen unsicher, weil ${deviceCount} Uhren nicht abgeglichen sind`}
    />
  );
}

/** “Die Fotos liegen unsicher, weil die Uhr von Kamera Stativ nicht abgeglichen ist” */
function OneClockSentence({ count, fileKind, deviceName }: SentenceProps & { deviceName: string }) {
  if (fileKind === "photos")
    return (
      <Plural
        comment="Tooltip of “Uhr abgleichen” in the room “Vorschau”; {deviceName}: name of the device whose clock is not synced, such as “Fotos Marktstand”"
        value={count}
        one={`Das Foto liegt unsicher, weil die Uhr von ${deviceName} nicht abgeglichen ist`}
        other={`Die Fotos liegen unsicher, weil die Uhr von ${deviceName} nicht abgeglichen ist`}
      />
    );
  if (fileKind === "recordings")
    return (
      <Plural
        comment="Tooltip of “Uhr abgleichen” in the room “Vorschau”; {deviceName}: name of the device whose clock is not synced, such as “Kamera Stativ”"
        value={count}
        one={`Die Aufnahme liegt unsicher, weil die Uhr von ${deviceName} nicht abgeglichen ist`}
        other={`Die Aufnahmen liegen unsicher, weil die Uhr von ${deviceName} nicht abgeglichen ist`}
      />
    );
  return (
    <Plural
      comment="Tooltip of “Uhr abgleichen” in the room “Vorschau”; {deviceName}: name of the device whose clock is not synced"
      value={count}
      one={`Die Datei liegt unsicher, weil die Uhr von ${deviceName} nicht abgeglichen ist`}
      other={`Die Dateien liegen unsicher, weil die Uhr von ${deviceName} nicht abgeglichen ist`}
    />
  );
}
