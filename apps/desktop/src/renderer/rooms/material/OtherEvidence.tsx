/**
 * The further time evidence of a file in the column “Zeitbeleg” of the files' table (`FileRow.tsx`).
 */
import { Plural, useLingui } from "@lingui/react/macro";
import { useId } from "react";
import type { SourceView } from "../../../shared/api.ts";
import { getTooltipProps, Tooltip } from "../../ui/index.ts";
import { BASIS_TEXT, getOtherBasisKinds } from "./basisText.ts";
import styles from "./OtherEvidence.module.css";

/**
 * “+1” after what a file's position rests on, when it has more evidence than that one (it was announced and continues
 * another recording, say): hovering, focusing or pressing it shows the others, one per line. Draws nothing for a file
 * with one piece of evidence. Which one counts and how they compare is the business of the timeline.
 *
 * @param props.other Short label of the file this one continues, for the words “setzt … fort”; empty when it continues
 *   none.
 */
export function OtherEvidence(props: { source: SourceView; other: string }) {
  const { i18n } = useLingui();
  const tooltipId = useId();
  const otherKinds = getOtherBasisKinds(props.source);
  const count = otherKinds.length;
  if (count === 0) return null;
  // The tooltip also opens on a press, so it can be read without a pointer that hovers (a toggletip).
  const toggle = { commandfor: tooltipId, command: "toggle-popover" };
  return (
    <>
      <button type="button" className={styles.otherEvidence} {...getTooltipProps(tooltipId, true)} {...toggle}>
        <span aria-hidden="true">+{count}</span>
        <span data-visually-hidden>
          <Plural
            comment="Name of the “+1” after the time evidence a file's position rests on; #: how many more it has"
            value={count}
            one="# weiterer Zeitbeleg"
            other="# weitere Zeitbelege"
          />
        </span>
      </button>
      <Tooltip id={tooltipId} describes>
        {otherKinds.map((kind) => (
          <span key={kind} className={styles.otherKind}>
            {i18n._(BASIS_TEXT[kind](props.other))}
          </span>
        ))}
      </Tooltip>
    </>
  );
}
