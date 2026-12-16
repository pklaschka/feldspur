import { useLingui } from "@lingui/react/macro";
import { formatDurationShort } from "../../i18n/index.ts";
import { OBSERVED_TIME_PRECISION_MS, type ObservedTimePrecision } from "./anchorPoints.ts";

/** The choices of how exactly a time that is read or heard was typed, with their words. */
export function useObservedTimePrecisionOptions(): { value: ObservedTimePrecision; label: string }[] {
  const { t, i18n } = useLingui();
  const formatLabel = (observedTimePrecision: ObservedTimePrecision) => {
    const toleranceText = formatDurationShort(OBSERVED_TIME_PRECISION_MS[observedTimePrecision], i18n.locale);
    return t({
      comment:
        "Choice where a time read or heard is typed (“Anker setzen”, sidebar of a file): how exactly it is known; {toleranceText}: a length such as “1 Min.”",
      message: `auf ${toleranceText}`,
    });
  };
  return [
    { value: "exact", label: formatLabel("exact") },
    { value: "approx", label: formatLabel("approx") },
    { value: "near", label: formatLabel("near") },
  ];
}
