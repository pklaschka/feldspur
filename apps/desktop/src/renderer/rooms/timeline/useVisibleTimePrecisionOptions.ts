import { useLingui } from "@lingui/react/macro";
import { formatDurationShort } from "../../i18n/index.ts";
import { VISIBLE_TIME_PRECISION_MS, type VisibleTimePrecision } from "./anchorPoints.ts";

/** The choices of how exactly a time that is read or heard was typed, with their words. */
export function useVisibleTimePrecisionOptions(): { value: VisibleTimePrecision; label: string }[] {
  const { t, i18n } = useLingui();
  const formatLabel = (visibleTimePrecision: VisibleTimePrecision) => {
    const tolerance = formatDurationShort(VISIBLE_TIME_PRECISION_MS[visibleTimePrecision], i18n.locale);
    return t({
      comment:
        "Choice where a time read or heard is typed (“Anker setzen”, sidebar of a file): how exactly it is known; {tolerance}: a length such as “1 Min.”",
      message: `auf ${tolerance}`,
    });
  };
  return [
    { value: "exact", label: formatLabel("exact") },
    { value: "approx", label: formatLabel("approx") },
    { value: "near", label: formatLabel("near") },
  ];
}
