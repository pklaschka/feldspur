/**
 * The lines below “Seitdem geändert” in the room “Ausgabe” for what changed in the session itself since its last
 * export: each says what came of the changes (“Transkript von V-02 (12 Zeilen neu)”, “Uhr von Kamera Stativ (2:47 vor
 * statt 2:45)”, “Lautstärke von A-01”, “Zeitbelege (2 neu)”), however many steps it took, and never the name of a step.
 * The main process counts (`apps/desktop/src/main/export/stale-export-reasons.ts`); the other reasons are written in
 * `staleReasonText.ts`.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { ChangedFileDetail, ChangedSessionPart, StaleExportReason } from "../../../../../shared/api/index.ts";
import { formatDurationDigitsWithDays, formatLabelList, isClockRight } from "../../../../i18n/index.ts";

/** The shape of a reason by its `staleReasonKind`; two kinds share one (`originalsChanged`, `originalsMissing`). */
export type StaleReasonOfKind<StaleReasonKind extends StaleExportReason["staleReasonKind"]> =
  StaleExportReason extends infer Reason
    ? Reason extends { staleReasonKind: infer ReasonKind }
      ? StaleReasonKind extends ReasonKind
        ? Reason
        : never
      : never
    : never;

/**
 * The parts of a session of which only one thing can change, each with its whole line: counting rows would say nothing
 * (“1 geändert”).
 */
const UNCOUNTED_SESSION_PART_TEXT = {
  // lingui-set comment="Room “Ausgabe”, “Seitdem geändert”: a part of the session that changed since the last export, with what came of it in brackets"
  projectDetails: msg`Angaben zum Projekt (geändert)`,
  sessionDetails: msg`Einsatzdaten (geändert)`,
  episodes: msg`Episoden (von Hand angepasst)`,
  // lingui-reset
} as const satisfies Partial<Record<ChangedSessionPart, MessageDescriptor>>;

/** The parts of a session whose line counts what is new, changed and gone, each with its name in the plural. */
const COUNTED_SESSION_PART_NAME = {
  // lingui-set comment="Room “Ausgabe”, “Seitdem geändert”: name of a part of the session, in the plural, in front of counts in brackets like “(2 neu, 1 geändert)”"
  researchers: msg`Forschende des Projekts`,
  researchersInField: msg`Forschende im Feld`,
  devices: msg`Geräte`,
  files: msg`Dateien`,
  timeEvidence: msg`Zeitbelege`,
  diaryEntries: msg`Tagebucheinträge`,
  scanPages: msg`Scanseiten`,
  // lingui-reset
  // A context of its own: “Anker” is singular elsewhere (“Anchor”), here it names several (“Anchors”).
  anchors: msg({
    context: "several anchors",
    comment:
      "Room “Ausgabe”, “Seitdem geändert”: name of a part of the session, in the plural, in front of counts in brackets like “(2 neu, 1 geändert)”",
    message: "Anker",
  }),
} as const satisfies Record<Exclude<ChangedSessionPart, keyof typeof UNCOUNTED_SESSION_PART_TEXT>, MessageDescriptor>;

/** The line of each detail of files that can change, with the short labels of the files. */
const FILE_DETAIL_TEXT = {
  // lingui-set comment="Room “Ausgabe”, “Seitdem geändert”: a detail of one or more files that was changed since the last export; {sourceLabelList}: their short labels like “A-01 und V-02”"
  volume: (sourceLabelList) => msg`Lautstärke von ${sourceLabelList}`,
  imageDescription: (sourceLabelList) => msg`Bildbeschreibung von ${sourceLabelList}`,
  sourceKind: (sourceLabelList) => msg`Art von ${sourceLabelList}`,
  device: (sourceLabelList) => msg`Gerät von ${sourceLabelList}`,
  context: (sourceLabelList) => msg`Kontext bei ${sourceLabelList}`,
  // lingui-reset
} as const satisfies Record<ChangedFileDetail, (sourceLabelList: string) => MessageDescriptor>;

/**
 * The parts of a session whose things are deleted for good (“Eintrag löschen”, “Zeitbeleg gelöscht”). The others are
 * taken out of the session with a file or a person and go on existing elsewhere: “entfernt”.
 */
const DELETABLE_SESSION_PARTS: ReadonlySet<ChangedSessionPart> = new Set(["diaryEntries", "anchors", "timeEvidence"]);

/** “Transkript von V-02 (12 Zeilen neu, 1 Zeile geändert)”: what became of the lines of a recording's transcript. */
export function formatTranscriptLinesChange(
  { sourceLabel, ...lineCounts }: StaleReasonOfKind<"transcriptLinesChanged">,
  i18n: I18n,
): string {
  const lineCountText = formatLineCounts(lineCounts, i18n);
  return i18n._(
    msg({
      comment:
        "Room “Ausgabe”, “Seitdem geändert”: the transcript of a recording changed; {sourceLabel}: its short label like V-02; {lineCountText}: like “12 Zeilen neu, 1 Zeile geändert”",
      message: `Transkript von ${sourceLabel} (${lineCountText})`,
    }),
  );
}

/** “Uhr von Kamera Stativ (2:47 vor statt 2:45)”: how a device clock set by hand differs from the one at the export. */
export function formatDeviceClockChange(
  { deviceLabel, beforeOffsetMs, nowOffsetMs }: StaleReasonOfKind<"deviceClockChanged">,
  i18n: I18n,
): string {
  const clockChangeText = formatManualClockOffsetChange(beforeOffsetMs, nowOffsetMs, i18n);
  return i18n._(
    msg({
      comment:
        "Room “Ausgabe”, “Seitdem geändert”: the clock of a device was set anew by hand; {deviceLabel}: like “Kamera Stativ”; {clockChangeText}: like “2:47 vor statt 2:45”",
      message: `Uhr von ${deviceLabel} (${clockChangeText})`,
    }),
  );
}

/** “Uhr von Kamera Stativ (2 Anker neu, 1 Anker gelöscht)”: what became of the anchors that set a device clock. */
export function formatDeviceClockAnchorsChange(
  { deviceLabel, ...anchorCounts }: StaleReasonOfKind<"deviceClockAnchorsChanged">,
  i18n: I18n,
): string {
  const anchorCountText = formatAnchorCounts(anchorCounts, i18n);
  return i18n._(
    msg({
      comment:
        "Room “Ausgabe”, “Seitdem geändert”: the anchors that set the clock of a device changed; {deviceLabel}: like “Kamera Stativ”; {anchorCountText}: like “2 Anker neu, 1 Anker gelöscht”",
      message: `Uhr von ${deviceLabel} (${anchorCountText})`,
    }),
  );
}

/** “Lautstärke von A-01 und V-02”: a detail of files that is set differently than at the export. */
export function formatFileDetailChange(
  { fileDetail, sourceLabels }: StaleReasonOfKind<"fileDetailChanged">,
  i18n: I18n,
): string {
  const sourceLabelList = formatLabelList(sourceLabels, i18n.locale);
  return i18n._(FILE_DETAIL_TEXT[fileDetail](sourceLabelList));
}

/**
 * “Zeitbelege (2 neu, 1 geändert)”, “Einsatzdaten (geändert)”: what became of another part of the session, counted
 * where it holds several things.
 */
export function formatSessionPartChange(
  { sessionPart, ...itemCounts }: StaleReasonOfKind<"sessionPartChanged">,
  i18n: I18n,
): string {
  if (isUncountedSessionPart(sessionPart)) return i18n._(UNCOUNTED_SESSION_PART_TEXT[sessionPart]);
  const sessionPartName = i18n._(COUNTED_SESSION_PART_NAME[sessionPart]);
  const itemCountText = formatSessionPartItemCounts(sessionPart, itemCounts, i18n);
  return i18n._(
    msg({
      comment:
        "Room “Ausgabe”, “Seitdem geändert”: a part of the session changed; {sessionPartName}: like “Zeitbelege” or “Geräte”; {itemCountText}: like “2 neu, 1 geändert”",
      message: `${sessionPartName} (${itemCountText})`,
    }),
  );
}

/**
 * The counts of a line in one text, separated by commas: “2 neu, 1 geändert”.
 *
 * @param countTexts One text per count; `false` for a count of 0, which is left out.
 */
export function joinCountTexts(countTexts: readonly (MessageDescriptor | false)[], i18n: I18n): string {
  return countTexts.flatMap((countText) => (countText ? [i18n._(countText)] : [])).join(", ");
}

/** How many lines of a transcript are new, changed and gone: “12 Zeilen neu, 1 Zeile geändert”. */
function formatLineCounts(
  lineCounts: Pick<
    StaleReasonOfKind<"transcriptLinesChanged">,
    "addedLineCount" | "changedLineCount" | "removedLineCount"
  >,
  i18n: I18n,
): string {
  const { addedLineCount, changedLineCount, removedLineCount } = lineCounts;
  const countTexts = [
    addedLineCount > 0 &&
      msg({
        comment: "Room “Ausgabe”, “Seitdem geändert”: lines added to a transcript, inside brackets",
        message: plural(addedLineCount, { one: "# Zeile neu", other: "# Zeilen neu" }),
      }),
    changedLineCount > 0 &&
      msg({
        comment: "Room “Ausgabe”, “Seitdem geändert”: lines of a transcript that changed, inside brackets",
        message: plural(changedLineCount, { one: "# Zeile geändert", other: "# Zeilen geändert" }),
      }),
    removedLineCount > 0 &&
      msg({
        comment: "Room “Ausgabe”, “Seitdem geändert”: lines deleted from a transcript, inside brackets",
        message: plural(removedLineCount, { one: "# Zeile gelöscht", other: "# Zeilen gelöscht" }),
      }),
  ];
  return joinCountTexts(countTexts, i18n);
}

/** How many anchors of a device clock are new, changed and gone: “2 Anker neu, 1 Anker gelöscht”. */
function formatAnchorCounts(
  anchorCounts: Pick<
    StaleReasonOfKind<"deviceClockAnchorsChanged">,
    "addedAnchorCount" | "changedAnchorCount" | "removedAnchorCount"
  >,
  i18n: I18n,
): string {
  const { addedAnchorCount, changedAnchorCount, removedAnchorCount } = anchorCounts;
  const countTexts = [
    addedAnchorCount > 0 &&
      msg({
        comment: "Room “Ausgabe”, “Seitdem geändert”: anchors added for a device clock, inside brackets",
        message: plural(addedAnchorCount, { one: "# Anker neu", other: "# Anker neu" }),
      }),
    changedAnchorCount > 0 &&
      msg({
        comment: "Room “Ausgabe”, “Seitdem geändert”: anchors of a device clock that changed, inside brackets",
        message: plural(changedAnchorCount, { one: "# Anker geändert", other: "# Anker geändert" }),
      }),
    removedAnchorCount > 0 &&
      msg({
        comment: "Room “Ausgabe”, “Seitdem geändert”: anchors of a device clock that were deleted, inside brackets",
        message: plural(removedAnchorCount, { one: "# Anker gelöscht", other: "# Anker gelöscht" }),
      }),
  ];
  return joinCountTexts(countTexts, i18n);
}

/** How many items of a part of the session are new, changed and gone: “2 neu, 1 geändert, 1 gelöscht”. */
function formatSessionPartItemCounts(
  sessionPart: ChangedSessionPart,
  itemCounts: Pick<StaleReasonOfKind<"sessionPartChanged">, "addedItemCount" | "changedItemCount" | "removedItemCount">,
  i18n: I18n,
): string {
  const { addedItemCount, changedItemCount, removedItemCount } = itemCounts;
  // lingui-set comment="Room “Ausgabe”, “Seitdem geändert”: how many things of a part of the session, inside brackets after its name like “Zeitbelege” or “Geräte”"
  const countTexts = [
    addedItemCount > 0 && msg`${addedItemCount} neu`,
    changedItemCount > 0 && msg`${changedItemCount} geändert`,
    removedItemCount > 0 &&
      (DELETABLE_SESSION_PARTS.has(sessionPart)
        ? msg`${removedItemCount} gelöscht`
        : msg`${removedItemCount} entfernt`),
  ];
  // lingui-reset
  return joinCountTexts(countTexts, i18n);
}

/** Whether the line of a part of the session is a whole sentence of its own, without counts. */
function isUncountedSessionPart(
  sessionPart: ChangedSessionPart,
): sessionPart is keyof typeof UNCOUNTED_SESSION_PART_TEXT {
  return Object.hasOwn(UNCOUNTED_SESSION_PART_TEXT, sessionPart);
}

/**
 * How a clock set by hand differs from the one at the export, as a phrase inside brackets: “2:47 vor statt 2:45”;
 * where it was not set by hand then, or is not any more, that is said instead.
 *
 * @param beforeOffsetMs At the export; `null`: not set by hand then.
 * @param nowOffsetMs Now; `null`: not set by hand any more.
 */
function formatManualClockOffsetChange(beforeOffsetMs: number | null, nowOffsetMs: number | null, i18n: I18n): string {
  if (nowOffsetMs === null)
    return i18n._(
      msg({
        comment:
          "Room “Ausgabe”, “Seitdem geändert”, inside brackets after “Uhr von Kamera Stativ”: the clock was set by hand at the last export and follows its time evidence again",
        message: "nicht mehr von Hand gestellt",
      }),
    );
  const nowOffset = formatClockOffset(nowOffsetMs, i18n);
  if (beforeOffsetMs === null)
    return i18n._(
      msg({
        comment:
          "Room “Ausgabe”, “Seitdem geändert”, inside brackets after “Uhr von Kamera Stativ”: the clock is set by hand now and was not at the last export; {nowOffset}: like “2:47 vor”",
        message: `jetzt von Hand gestellt: ${nowOffset}`,
      }),
    );
  const beforeOffset =
    // “2:47 vor statt 2:45”: the direction is said once where it stayed.
    Math.sign(nowOffsetMs) === Math.sign(beforeOffsetMs) && !isClockRight(beforeOffsetMs)
      ? formatDurationDigitsWithDays(beforeOffsetMs, i18n.locale)
      : formatClockOffset(beforeOffsetMs, i18n);
  return i18n._(
    msg({
      comment:
        "Room “Ausgabe”, “Seitdem geändert”, inside brackets after “Uhr von Kamera Stativ”: how far the clock is off now and was at the last export; {nowOffset}: like “2:47 vor”; {beforeOffset}: like “2:45” or “0:10 nach”",
      message: `${nowOffset} statt ${beforeOffset}`,
    }),
  );
}

/** How far a clock is off, as a phrase inside brackets: “2:47 vor”, “0:10 nach”, “richtig”. */
function formatClockOffset(offsetMs: number, i18n: I18n): string {
  const clockOffsetDigits = formatDurationDigitsWithDays(offsetMs, i18n.locale);
  if (isClockRight(offsetMs))
    return i18n._(
      msg({
        comment:
          "Room “Ausgabe”, “Seitdem geändert”: a clock that shows the right time, as in “2:47 vor statt richtig”",
        message: "richtig",
      }),
    );
  return offsetMs > 0
    ? i18n._(
        msg({
          comment: "Room “Ausgabe”, “Seitdem geändert”: a clock runs ahead by {clockOffsetDigits} (m:ss)",
          message: `${clockOffsetDigits} vor`,
        }),
      )
    : i18n._(
        msg({
          comment: "Room “Ausgabe”, “Seitdem geändert”: a clock runs behind by {clockOffsetDigits} (m:ss)",
          message: `${clockOffsetDigits} nach`,
        }),
      );
}
