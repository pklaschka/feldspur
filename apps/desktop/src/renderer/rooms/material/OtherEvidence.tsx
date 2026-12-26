/**
 * The further time evidence of a file in the column “Zeitbeleg” of the files' table (`FileRow.tsx`).
 */
import { Plural, useLingui } from "@lingui/react/macro";
import { useId } from "react";
import type { SourceView } from "../../../shared/api.ts";
import { getTooltipProps, Tooltip } from "../../ui/index.ts";
import { BASIS_TEXT, getOtherBasisKinds } from "./basisText.ts";
import styles from "./OtherEvidence.module.css";
import { getInvokerProps } from "../../ui/index.ts";

/**
 * “+1” after what a file's position rests on, when it has more evidence than that one (it was announced and continues
 * another recording, say): hovering, focusing or pressing it shows the others, one per line. Draws nothing for a file
 * with one piece of evidence. Which one counts and how they compare is the business of the timeline.
 *
 * @param props.linkedFileLabel Short label of the file this one continues, for the words “setzt … fort”; empty when it
 *   continues none.
 */
export function OtherEvidence(props: { source: SourceView; linkedFileLabel: string }) {
  const { i18n } = useLingui();
  const tooltipId = useId();
  const otherKinds = getOtherBasisKinds(props.source);
  const otherKindCount = otherKinds.length;
  if (otherKindCount === 0) return null;
  // The tooltip also opens on a press, so it can be read without a pointer that hovers (a toggletip).
  return (
    <>
      <button
        type="button"
        className={styles.otherEvidence}
        {...getTooltipProps(tooltipId, true)}
        {...getInvokerProps(tooltipId, "toggle-popover")}
      >
        <span aria-hidden="true">+{otherKindCount}</span>
        <span data-visually-hidden>
          <Plural
            comment="Name of the “+1” after the time evidence a file's position rests on; #: how many more it has"
            value={otherKindCount}
            one="# weiterer Zeitbeleg"
            other="# weitere Zeitbelege"
          />
        </span>
      </button>
      <Tooltip id={tooltipId} describes>
        {otherKinds.map((basisKind) => (
          /* plain: one line of the tooltip, which is a `<span>` itself and so may hold neither list nor paragraphs */
          <span key={basisKind} className={styles.otherKind}>
            {i18n._(BASIS_TEXT[basisKind](props.linkedFileLabel))}
          </span>
        ))}
      </Tooltip>
    </>
  );
}
