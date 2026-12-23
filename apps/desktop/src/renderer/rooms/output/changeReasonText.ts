/**
 * The lines below “Seitdem geändert” in the room “Ausgabe”: why the last export no longer matches. The main process
 * says each reason as keys and values (`ExportChangeReason`); the sentence is written here.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { ExportChangeReason, ExportSettingChange, ExportSettings } from "../../../shared/api.ts";
import { formatLabelList, formatStepName } from "../../i18n/index.ts";
import { EXPORT_FILE_ROWS } from "./exportFileRows.ts";
import { formatMontageCut, formatVideoHeight, MONTAGE_QUALITY_TEXT } from "./outputTexts.ts";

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
  const settingName = i18n._(SETTING_NAME[settingChange.setting]);
  const beforeValue = formatSettingValue(settingChange.setting, settingChange.before, i18n);
  const nowValue = formatSettingValue(settingChange.setting, settingChange.now, i18n);
  return i18n._(
    msg({
      comment:
        "Room “Ausgabe”, “Seitdem geändert”: a default of the export changed; {settingName}: like “Auflösung”; {beforeValue}, {nowValue}: like “720p”",
      message: `Vorgabe geändert: ${settingName}, damals ${beforeValue}, jetzt ${nowValue}`,
    }),
  );
}

/** The reasons a kind can stand for; two kinds share one shape (`originalsChanged`, `originalsMissing`). */
type ChangeReasonOfKind<Kind extends ExportChangeReason["kind"]> = ExportChangeReason extends infer Reason
  ? Reason extends { kind: infer ReasonKind }
    ? Kind extends ReasonKind
      ? Reason
      : never
    : never
  : never;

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
  sourcesAddedOrRemoved: ({ addedCount, removedCount }, i18n) =>
    i18n._(
      msg({
        comment: "Room “Ausgabe”, “Seitdem geändert”: files came into the session or left it; both are counts",
        message: `${plural(addedCount, { one: "# Datei dazugekommen", other: "# Dateien dazugekommen" })}, ${removedCount} entfernt`,
      }),
    ),
} as const satisfies {
  [Kind in ExportChangeReason["kind"]]: (reason: ChangeReasonOfKind<Kind>, i18n: I18n) => string;
};

/** The line of one reason below “Seitdem geändert”. */
export function formatChangeReason(changeReason: ExportChangeReason, i18n: I18n): string {
  // The table holds one function per kind; TypeScript cannot follow the kind through the lookup.
  const formatReason = REASON_TEXT[changeReason.kind] as (reason: ExportChangeReason, i18n: I18n) => string;
  return formatReason(changeReason, i18n);
}

/** “Im Ordner fehlen 2 Dateien der letzten Ausgabe.” */
export function formatMissingFiles(missingFileCount: number, i18n: I18n): string {
  return i18n._(
    msg({
      comment: "Room “Ausgabe”, “Seitdem geändert”: files of the last export are no longer in the folder",
      message: plural(missingFileCount, {
        one: "Im Ordner fehlt eine Datei der letzten Ausgabe.",
        other: "Im Ordner fehlen # Dateien der letzten Ausgabe.",
      }),
    }),
  );
}
