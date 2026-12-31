import { useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { OriginalsCheck, SessionView } from "../../../../../shared/api/index.ts";
import { getMismatchText } from "../../../../errors/index.ts";
import styles from "./OriginalsFinding.module.css";

/**
 * One group of originals the check found something about, in the card “Die Ausgabe hält an.”: a heading (`children`)
 * and below it the originals, one per line: short label, file name and what is wrong.
 *
 * @param props.sourceIds The originals of this group, in the order they are listed.
 */
export function OriginalsFinding(props: {
  sourceIds: readonly string[];
  originalsCheck: OriginalsCheck;
  sessionView: SessionView;
  children: ReactNode;
}) {
  const { t } = useLingui();
  return (
    <section className={styles.originalsFinding}>
      <h3 className={styles.heading}>{props.children}</h3>
      <ul className={styles.findingList}>
        {props.sourceIds.map((sourceId) => {
          const source = props.sessionView.sources.find(({ id }) => id === sourceId);
          const mismatch = props.originalsCheck.checks.find((check) => check.sourceId === sourceId)?.mismatch;
          return (
            <li key={sourceId}>
              <strong>{source?.label ?? sourceId}</strong> {source?.fileName}
              {mismatch && `: ${t(getMismatchText(mismatch))}`}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
