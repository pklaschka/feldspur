/** The text of the link that folds and unfolds the long row of a device's photos (`DeviceCard.tsx`). */
import { Plural, Trans } from "@lingui/react/macro";
import type { DeviceGroup } from "../model/index.ts";

/**
 * The text of the link below a device's folded table (`DeviceCard`): how many photos or other files it would show, or
 * that it folds them again.
 */
export function FoldLabel(props: { group: DeviceGroup }) {
  const { files, foldedCount, isUnfolded } = props.group;
  if (isUnfolded)
    return <Trans comment="Link below a device's table: folds the long row of photos again">Weniger zeigen</Trans>;
  // Everything left out is a photo; when the table shows none of them, the link can say so.
  const photoCount = files.filter((file) => file.source.sourceKind === "photo").length;
  return foldedCount === photoCount ? (
    <Plural
      comment="Link below a device's table: shows the device's photos, which the list leaves out by default"
      value={foldedCount}
      one="# Foto zeigen"
      other="# Fotos zeigen"
    />
  ) : (
    <Plural
      comment="Link below a device's table: shows the files the list leaves out by default"
      value={foldedCount}
      one="# weitere zeigen"
      other="# weitere zeigen"
    />
  );
}
