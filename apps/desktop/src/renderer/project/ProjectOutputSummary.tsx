/** The sum at the foot of the dialog “Alle Einsätze ausgeben” (`ProjectOutputDialog.tsx`). */
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { ProjectOutputSession } from "../../shared/api.ts";
import { formatDurationShort, formatOutputSize } from "../i18n/index.ts";
import styles from "./ProjectOutputSummary.module.css";

/** Adds up what is known of every session; `null` as soon as one value is missing. */
const sumIfKnown = (values: readonly (number | null)[]): number | null =>
  values.reduce<number | null>((sum, value) => (sum === null || value === null ? null : sum + value), 0);

/**
 * “2 Einsätze, etwa 3,4 GB, etwa 25 Min.”, or why nothing can start right now. The duration only stands there once this
 * computer has rendered a montage video.
 *
 * @param props.isOutputRunning Whether an export runs already.
 */
export function ProjectOutputSummary(props: {
  chosenSessions: readonly ProjectOutputSession[];
  isOutputRunning: boolean;
}) {
  // The paragraph stays and only its text changes, so screen readers announce the new sum.
  return (
    <p role="status" className={styles.projectOutputSummary}>
      {props.isOutputRunning ? (
        <Trans comment="Dialog that exports all sessions: why the main button is off">
          Es läuft schon eine Ausgabe.
        </Trans>
      ) : (
        props.chosenSessions.length > 0 && <ChosenSum chosenSessions={props.chosenSessions} />
      )}
    </p>
  );
}

/** How many sessions are chosen, how large their exports become and, where known, how long they take. */
function ChosenSum(props: { chosenSessions: readonly ProjectOutputSession[] }) {
  const { i18n, t } = useLingui();
  const { chosenSessions } = props;
  const chosenCount = chosenSessions.length;
  const chosenCountText = t({
    comment: "Dialog that exports all sessions: how many are chosen; size and duration follow after a comma",
    message: plural(chosenCount, { one: "# Einsatz", other: "# Einsätze" }),
  });
  const sizeBytes = sumIfKnown(chosenSessions.map((session) => session.sizeBytes)) ?? 0;
  const sizeText = formatOutputSize(sizeBytes, i18n.locale);
  const exportDurationMs = sumIfKnown(chosenSessions.map((session) => session.exportDurationMs));
  if (exportDurationMs === null) {
    return (
      <Trans comment="{chosenCountText}: “2 Einsätze”; {sizeText}: estimated size, such as “3,4 GB”">
        {chosenCountText}, etwa {sizeText}
      </Trans>
    );
  }
  const durationText = formatDurationShort(exportDurationMs, i18n.locale);
  return (
    <Trans comment="{chosenCountText}: “2 Einsätze”; {sizeText}, {durationText}: estimates, such as “3,4 GB” and “25 Min.”">
      {chosenCountText}, etwa {sizeText}, etwa {durationText}
    </Trans>
  );
}
