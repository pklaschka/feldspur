/**
 * The column “Letzte Änderungen in diesem Stand” of the list of backups (`Backups.tsx`): what a backup holds that the
 * one before it does not, as a short line.
 */
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import type { BackupChangeSummary } from "../../../shared/api/index.ts";
import { formatStepName } from "../../i18n/index.ts";

/**
 * The newest changes in a backup as one line: the newest step and how many more came since the backup before it
 * (“Zeitbeleg gewählt und 11 weitere Änderungen”), or that none came. The values come from the main process
 * (`ListedBackup.changeSummary`); the step is named as the change log names it.
 */
export function BackupChangeSummarySentence(props: { changeSummary: BackupChangeSummary }) {
  const { i18n, t } = useLingui();
  const { stepCount, newestStep } = props.changeSummary;
  if (stepCount === 0)
    return t({
      comment: "Backups: the backup holds no change that the backup before it does not hold",
      message: "keine Änderung seit der Sicherung davor",
    });
  if (!newestStep)
    return t({
      comment: "Backups: the backup is older than the first step in the change log",
      message: "älter als das Änderungsprotokoll",
    });
  const stepLabel = formatStepName(newestStep, i18n);
  if (stepCount === null || stepCount === 1) return stepLabel;
  const moreCount = stepCount - 1;
  return t({
    comment: "Backups: the newest change a backup holds ({stepLabel}, as the change log names it) and how many more",
    message: plural(moreCount, {
      one: `${stepLabel} und eine weitere Änderung`,
      other: `${stepLabel} und # weitere Änderungen`,
    }),
  });
}
