/** The sum at the bottom of the dialog “Alle Einsätze ausgeben” (`ProjectExportDialog.tsx`). */
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { SessionInProjectExportOverview } from "../../../shared/api/index.ts";
import { formatDurationShort, formatExportSize } from "../../i18n/index.ts";
import styles from "./ProjectExportSummary.module.css";

/**
 * “2 Einsätze, etwa 3,4 GB, etwa 25 Min.”, or why nothing can start right now. The duration only stands there once this
 * computer has rendered a montage video.
 *
 * @param props.isExportRunning Whether an export runs already.
 */
export function ProjectExportSummary(props: {
  chosenSessions: readonly SessionInProjectExportOverview[];
  isExportRunning: boolean;
}) {
  // The element stays and only its text changes, so screen readers announce the new sum.
  return (
    <output className={styles.projectExportSummary}>
      {props.isExportRunning ? (
        <Trans comment="Dialog that exports all sessions: why the main button is off">
          Es läuft schon eine Ausgabe.
        </Trans>
      ) : (
        props.chosenSessions.length > 0 && <ChosenSum chosenSessions={props.chosenSessions} />
      )}
    </output>
  );
}

/** How many sessions are chosen, how large their exports become and, where known, how long they take. */
function ChosenSum(props: { chosenSessions: readonly SessionInProjectExportOverview[] }) {
  const { i18n, t } = useLingui();
  const { chosenSessions } = props;
  const chosenCount = chosenSessions.length;
  const chosenCountText = t({
    comment: "Dialog that exports all sessions: how many are chosen; size and duration follow after a comma",
    message: plural(chosenCount, { one: "# Einsatz", other: "# Einsätze" }),
  });
  const sizeBytes = chosenSessions.reduce((sum, session) => sum + (session.sizeBytes ?? 0), 0);
  const exportDurationMs = sumIfKnown(chosenSessions.map((session) => session.exportDurationMs));
  // Without montage video and originals only small files are written, whose size nobody estimates.
  if (sizeBytes === 0) return <SumWithoutSize chosenCountText={chosenCountText} exportDurationMs={exportDurationMs} />;
  const sizeText = formatExportSize(sizeBytes, i18n.locale);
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

/** The sum where the size is not known: “2 Einsätze, etwa 1 Min.”, without a duration only “2 Einsätze”. */
function SumWithoutSize(props: { chosenCountText: string; exportDurationMs: number | null }) {
  const { i18n } = useLingui();
  const { chosenCountText, exportDurationMs } = props;
  if (exportDurationMs === null) return chosenCountText;
  const durationText = formatDurationShort(exportDurationMs, i18n.locale);
  return (
    <Trans comment="{chosenCountText}: “2 Einsätze”; {durationText}: estimate, such as “25 Min.”">
      {chosenCountText}, etwa {durationText}
    </Trans>
  );
}

/** Adds up what is known of every session; `null` as soon as one value is missing. */
function sumIfKnown(values: readonly (number | null)[]): number | null {
  return values.reduce<number | null>((sum, value) => (sum === null || value === null ? null : sum + value), 0);
}
