import { Trans, useLingui } from "@lingui/react/macro";
import type { SourceView } from "../../../../../../shared/api/index.ts";
import { formatDurationWithUnit } from "../../../../../i18n/index.ts";
import { type ConflictChoice, getChoiceDistanceMs } from "../../../model/index.ts";
import { isRecording } from "../../../../../model/index.ts";
import styles from "./DistanceLine.module.css";

/** “Abstand 7:28 Min. · das Video ist 7:28 Min. lang”: how far the times lie apart, beside the recording's length. */
export function DistanceLine({ source, choices }: { source: SourceView; choices: readonly ConflictChoice[] }) {
  const { i18n } = useLingui();
  const distanceMs = getChoiceDistanceMs(choices) || Math.abs(source.conflict.worstDifferenceMs);
  const distanceText = formatDurationWithUnit(distanceMs, i18n);
  const lengthText =
    isRecording(source) && source.durationMs !== null ? formatDurationWithUnit(source.durationMs, i18n) : null;
  return (
    <p className={styles.distanceLine}>
      {lengthText === null ? (
        <Trans comment="Sidebar of a contradiction, below the band of times; {distanceText}: like 7:28 Min.">
          Abstand {distanceText}
        </Trans>
      ) : source.sourceKind === "video" ? (
        <Trans comment="Sidebar of a contradiction of a video, below the band of times; {distanceText}, {lengthText}: like 7:28 Min.">
          Abstand {distanceText} · das Video ist {lengthText} lang
        </Trans>
      ) : (
        <Trans comment="Sidebar of a contradiction of a sound recording, below the band of times; {distanceText}, {lengthText}: like 7:28 Min.">
          Abstand {distanceText} · die Aufnahme ist {lengthText} lang
        </Trans>
      )}
    </p>
  );
}
