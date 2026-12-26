import { useLingui } from "@lingui/react/macro";
import styles from "./MontageIdText.module.css";

/**
 * The montage ID of a state, large and spaced, as the cards of the room “Ausgabe” show it. With `previousMontageId`
 * the blocks that differ from it stand in the accent colour, and screen readers are told which ones changed.
 *
 * @param props.previousMontageId The ID of the last export; empty or missing: nothing is marked.
 */
export function MontageIdText(props: { montageId: string; previousMontageId?: string }) {
  const [prefix = ""] = props.montageId.split("-");
  const previousBlocks = props.previousMontageId ? getMontageIdBlocks(props.previousMontageId) : null;
  const blocks = getMontageIdBlocks(props.montageId).map((block, blockIndex) => ({
    block,
    isChanged: previousBlocks !== null && previousBlocks[blockIndex] !== block,
  }));
  const changedBlockNumbers = blocks.flatMap(({ isChanged }, blockIndex) => (isChanged ? [blockIndex + 1] : []));
  return (
    <p className={styles.montageIdText}>
      {prefix}
      {blocks.map(({ block, isChanged }, blockIndex) => (
        // plain: a block of the ID, coloured where it changed; the announcement below says so to screen readers
        // The blocks of one ID keep their places.
        // oxlint-disable-next-line react/no-array-index-key
        <span key={blockIndex} className={styles.montageIdBlock} data-changed={isChanged || undefined}>
          -{block}
        </span>
      ))}
      <ChangedBlocksAnnouncement changedBlockNumbers={changedBlockNumbers} />
    </p>
  );
}

/** What screen readers say after the ID: “geändert: Block 2 und 3”; nothing while no block changed. */
function ChangedBlocksAnnouncement(props: { changedBlockNumbers: readonly number[] }) {
  const { i18n, t } = useLingui();
  if (props.changedBlockNumbers.length === 0) return null;
  const changedBlockList = new Intl.ListFormat(i18n.locale, { type: "conjunction" }).format(
    props.changedBlockNumbers.map(String),
  );
  return (
    <span data-visually-hidden>
      {" "}
      {t({
        comment:
          "Read out after a montage ID whose blocks differ from the last export; {changedBlockList}: numbers of the blocks like “2 und 3”",
        message: `geändert: Block ${changedBlockList}`,
      })}
    </span>
  );
}

/** The blocks of a montage ID after its prefix: `FS-53SQ-NM6H-MSXX` → `53SQ`, `NM6H`, `MSXX`. */
function getMontageIdBlocks(montageId: string) {
  return montageId.split("-").slice(1);
}
