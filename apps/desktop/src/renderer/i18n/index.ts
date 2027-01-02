/** Door of the `i18n` module: catalog and language of the UI. See `README.md` and `GLOSSAR.md`. */
export { formatDate, toIntlLocale } from "@feldspur/core/time";
export { I18nRoot } from "./I18nRoot.tsx";
export {
  formatBytes,
  formatDateTime,
  formatMonth,
  formatDurationDigits,
  formatDurationDigitsWithDays,
  formatDurationDigitsWithHours,
  formatDurationShort,
  formatDurationWithDaysAndUnit,
  formatDurationWithUnit,
  formatLabelList,
  formatExportSize,
  formatSecondsDigits,
  isClockRight,
} from "./format.ts";
export { formatChangeLogValue, formatFieldName, formatRowChange, formatStepName } from "./changeLogTexts.ts";
export { EXPORT_FOLDER_GONE_TEXT } from "./folderTexts.ts";
export { formatVideoHeight, MONTAGE_QUALITY_TEXT, VIEWER_NEEDS_VIDEO_TEXT } from "./montageVideoTexts.ts";
export { formatFileCount, SOURCE_KIND_COUNT, SOURCE_KIND_NAME, SOURCE_KINDS } from "./kinds.ts";
export { formatPrecisionChoice, formatUncertainty, getPrecisionChoices, PRECISION_QUESTION } from "./uncertainty.ts";
export { APP_NAME } from "./names.ts";
export { LOCALES, setLocale, type Locale } from "./locale.ts";
export { getTimeZones, formatUTCOffset, formatZoneName } from "./timeZones.ts";
