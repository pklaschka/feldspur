/**
 * The sentence in the middle of the task “Tagebuch” while the entries without a scan are shown (`ShownDiaryPlace`).
 */
import { Trans } from "@lingui/react/macro";
import styles from "./DiaryEntriesWithoutScanNote.module.css";

/**
 * “Diese Einträge haben keinen Rahmen auf einem Scan. …”: in the place of the scan page while the group “Ohne Scan” is
 * shown, saying where their time is entered and that their text is typed later.
 */
export function DiaryEntriesWithoutScanNote() {
  return (
    <p className={styles.diaryEntriesWithoutScanNote}>
      <Trans comment="In the place of the scan in the task “Tagebuch” while the diary entries without a scan are shown">
        Diese Einträge haben keinen Rahmen auf einem Scan. Trag rechts ein, wann sie notiert wurden; den Text tippst du
        später in der Transkription.
      </Trans>
    </p>
  );
}
