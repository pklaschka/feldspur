/**
 * The lines below “Seitdem geändert” in the room “Ausgabe”: why the last export no longer matches. The main process
 * says each reason as keys and values (`StaleExportReason`); the sentence is written here.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { StaleExportReason, ExportSettingChange, ExportSettings, LastSessionExport } from "../../../shared/api.ts";
import { formatDurationDigitsWithDays, formatLabelList, formatStepName } from "../../i18n/index.ts";
import { EXPORT_FILE_ROWS } from "./exportFileRows.ts";
import { formatVideoHeight, MONTAGE_QUALITY_TEXT } from "../../i18n/index.ts";
import { formatMontageCut } from "./exportTexts.ts";

/** The name of each setting of an export, as the list of files and the video settings name it. */
const SETTING_NAME = {
  video: EXPORT_FILE_ROWS.montageVideo.name,
  resolve: EXPORT_FILE_ROWS.editList.name,
  viewer: EXPORT_FILE_ROWS.viewer.name,
  readme: EXPORT_FILE_ROWS.readme.name,
  changeLog: EXPORT_FILE_ROWS.changeLog.name,
  manifest: EXPORT_FILE_ROWS.checksumList.name,
  roCrate: EXPORT_FILE_ROWS.roCrate.name,
  originals: EXPORT_FILE_ROWS.originals.name,
  // lingui-set comment="Room “Ausgabe”, “Seitdem geändert”: name of a setting of the export that changed"
  mixAudio: msg`Ton aller Geräte mischen`,
  deviceTracks: msg`Tonspur je Gerät`,
  realtime: msg`Schnitt`,
  videoHeight: msg`Auflösung`,
  videoFps: msg`Bilder je Sekunde`,
  videoQuality: msg`Qualität`,
  // lingui-reset
} as const satisfies Record<keyof ExportSettings, MessageDescriptor>;

/** A value of a setting as the room names it: a switch as “an”/“aus”, the others as their choice reads. */
function formatSettingValue(setting: keyof ExportSettings, value: ExportSettings[keyof ExportSettings], i18n: I18n) {
  if (setting === "realtime") return formatMontageCut(value === true, i18n);
  if (setting === "videoHeight") return formatVideoHeight(Number(value));
  if (setting === "videoQuality" && typeof value === "string" && Object.hasOwn(MONTAGE_QUALITY_TEXT, value))
    return i18n._(MONTAGE_QUALITY_TEXT[value as keyof typeof MONTAGE_QUALITY_TEXT]);
  if (typeof value === "boolean")
    return value
      ? i18n._(msg({ comment: "Room “Ausgabe”, “Seitdem geändert”: a switch of the export is on", message: "an" }))
      : i18n._(msg({ comment: "Room “Ausgabe”, “Seitdem geändert”: a switch of the export is off", message: "aus" }));
  return String(value);
}

/** “Vorgabe geändert: Auflösung, damals 720p, jetzt 540p”. */
function formatSettingChange(settingChange: ExportSettingChange, i18n: I18n): string {
  const settingName = i18n._(SETTING_NAME[settingChange.settingKey]);
  const beforeValue = formatSettingValue(settingChange.settingKey, settingChange.before, i18n);
  const nowValue = formatSettingValue(settingChange.settingKey, settingChange.now, i18n);
  return i18n._(
    msg({
      comment:
        "Room “Ausgabe”, “Seitdem geändert”: a default of the export changed; {settingName}: like “Auflösung”; {beforeValue}, {nowValue}: like “720p”",
      message: `Vorgabe geändert: ${settingName}, damals ${beforeValue}, jetzt ${nowValue}`,
    }),
  );
}

/** The shape of a reason by its `staleReasonKind`; two kinds share one (`originalsChanged`, `originalsMissing`). */
type StaleReasonOfKind<StaleReasonKind extends StaleExportReason["staleReasonKind"]> =
  StaleExportReason extends infer Reason
    ? Reason extends { staleReasonKind: infer ReasonKind }
      ? StaleReasonKind extends ReasonKind
        ? Reason
        : never
      : never
    : never;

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
  return countTexts.flatMap((countText) => (countText ? [i18n._(countText)] : [])).join(", ");
}

/** How far a clock is off, as a phrase inside brackets: “2:47 vor”, “0:10 nach”, “richtig”. */
function formatClockOffset(offsetMs: number, i18n: I18n): string {
  const clockOffsetDigits = formatDurationDigitsWithDays(offsetMs, i18n.locale);
  if (offsetMs === 0)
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

/** The sentence of each reason, by its kind. */
const REASON_TEXT = {
  olderVersion: (_reason, i18n) =>
    i18n._(
      msg({
        comment: "Room “Ausgabe”, “Seitdem geändert”: reason",
        message: "Die Ausgabe stammt aus einer älteren Fassung von Feldspur.",
      }),
    ),
  incomplete: (_reason, i18n) =>
    i18n._(
      msg({
        comment: "Room “Ausgabe”, “Seitdem geändert”: reason",
        message: "Die letzte Ausgabe ist nicht fertig geworden.",
      }),
    ),
  changeLogSteps: ({ newestStep, stepCount }, i18n) => {
    const stepName = formatStepName(newestStep, i18n);
    if (stepCount <= 1) return stepName;
    return i18n._(
      msg({
        comment:
          "Room “Ausgabe”, “Seitdem geändert”: a kind of change that happened several times; {stepName}: its name as in the change log; {stepCount}: how often",
        message: `${stepName} (${stepCount}-mal)`,
      }),
    );
  },
  transcriptLinesChanged: ({ sourceLabel, ...lineCounts }, i18n) => {
    const lineCountText = formatLineCounts(lineCounts, i18n);
    return i18n._(
      msg({
        comment:
          "Room “Ausgabe”, “Seitdem geändert”: the transcript of a recording changed; {sourceLabel}: its short label like V-02; {lineCountText}: like “12 Zeilen neu, 1 Zeile geändert”",
        message: `Transkript von ${sourceLabel} (${lineCountText})`,
      }),
    );
  },
  deviceClockChanged: ({ deviceLabel, beforeOffsetMs, nowOffsetMs }, i18n) => {
    const nowOffset = formatClockOffset(nowOffsetMs, i18n);
    const beforeOffset =
      // “2:47 vor statt 2:45”: the direction is said once where it stayed.
      Math.sign(nowOffsetMs) === Math.sign(beforeOffsetMs)
        ? formatDurationDigitsWithDays(beforeOffsetMs, i18n.locale)
        : formatClockOffset(beforeOffsetMs, i18n);
    return i18n._(
      msg({
        comment:
          "Room “Ausgabe”, “Seitdem geändert”: the clock of a device was set anew; {deviceLabel}: like “Kamera Stativ”; {nowOffset}: like “2:47 vor”; {beforeOffset}: like “2:45” or “0:10 nach”",
        message: `Uhr von ${deviceLabel} (${nowOffset} statt ${beforeOffset})`,
      }),
    );
  },
  moreChangeLogSteps: ({ stepCount }, i18n) =>
    i18n._(
      msg({
        comment: "Room “Ausgabe”, “Seitdem geändert”: last line when there are more changes than listed",
        message: plural(stepCount, { one: "und # weitere Änderung", other: "und # weitere Änderungen" }),
      }),
    ),
  contentChanged: (_reason, i18n) =>
    i18n._(
      msg({
        comment: "Room “Ausgabe”, “Seitdem geändert”: reason without a step of the change log that explains it",
        message: "Im Einsatz hat sich etwas geändert.",
      }),
    ),
  settingChanged: (settingChange, i18n) => formatSettingChange(settingChange, i18n),
  originalsChanged: ({ sourceLabels }, i18n) => {
    const sourceLabelList = formatLabelList(sourceLabels, i18n.locale);
    const originalCount = sourceLabels.length;
    return i18n._(
      msg({
        comment:
          "Room “Ausgabe”, “Seitdem geändert”: originals changed since the export; {sourceLabelList}: their short labels like “V-01 und V-02”",
        message: plural(originalCount, {
          one: `Eine Originaldatei wurde seitdem verändert: ${sourceLabelList}`,
          other: `# Originaldateien wurden seitdem verändert: ${sourceLabelList}`,
        }),
      }),
    );
  },
  originalsMissing: ({ sourceLabels }, i18n) => {
    const sourceLabelList = formatLabelList(sourceLabels, i18n.locale);
    const originalCount = sourceLabels.length;
    return i18n._(
      msg({
        comment:
          "Room “Ausgabe”, “Seitdem geändert”: originals are gone since the export; {sourceLabelList}: their short labels like “V-01 und V-02”",
        message: plural(originalCount, {
          one: `Feldspur findet eine Originaldatei nicht mehr: ${sourceLabelList}`,
          other: `Feldspur findet # Originaldateien nicht mehr: ${sourceLabelList}`,
        }),
      }),
    );
  },
  sourcesAddedOrRemoved: ({ addedCount, removedCount }, i18n) => {
    const countTexts = [
      addedCount > 0 &&
        msg({
          comment: "Room “Ausgabe”, “Seitdem geändert”: files came into the session since the last export",
          message: plural(addedCount, { one: "# Datei dazugekommen", other: "# Dateien dazugekommen" }),
        }),
      removedCount > 0 &&
        msg({
          comment: "Room “Ausgabe”, “Seitdem geändert”: files left the session since the last export",
          message: plural(removedCount, { one: "# Datei entfernt", other: "# Dateien entfernt" }),
        }),
    ];
    return countTexts.flatMap((countText) => (countText ? [i18n._(countText)] : [])).join(", ");
  },
} as const satisfies {
  [StaleReasonKind in StaleExportReason["staleReasonKind"]]: (
    reason: StaleReasonOfKind<StaleReasonKind>,
    i18n: I18n,
  ) => string;
};

/** The line of one reason below “Seitdem geändert”. */
export function formatStaleReason(staleReason: StaleExportReason, i18n: I18n): string {
  // The table holds one function per kind of reason; TypeScript cannot follow it through the lookup.
  const formatReason = REASON_TEXT[staleReason.staleReasonKind] as (reason: StaleExportReason, i18n: I18n) => string;
  return formatReason(staleReason, i18n);
}

/**
 * “Im Ordner fehlen 2 Dateien der letzten Ausgabe: a.docx und a.mp4”; once none is left, that the folder was probably
 * moved. Of many only the first are named.
 */
export function formatMissingFiles({ missingFileNames, fileCount }: LastSessionExport, i18n: I18n): string {
  const missingFileCount = missingFileNames.length;
  if (missingFileCount >= fileCount)
    return i18n._(
      msg`Feldspur findet keine Datei der letzten Ausgabe mehr. Vielleicht wurde der Ordner verschoben oder umbenannt.`,
    );
  const missingFileList = formatLabelList(missingFileNames, i18n.locale);
  return i18n._(
    msg({
      comment:
        "Room “Ausgabe”, “Seitdem geändert”: files of the last export are no longer in the folder; {missingFileList}: their names",
      message: plural(missingFileCount, {
        one: `Im Ordner fehlt eine Datei der letzten Ausgabe: ${missingFileList}`,
        other: `Im Ordner fehlen # Dateien der letzten Ausgabe: ${missingFileList}`,
      }),
    }),
  );
}
