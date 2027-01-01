/** What a device holds, in the head of its sheet (`DeviceCard.tsx`). */
import { useLingui } from "@lingui/react/macro";
import type { SourceView } from "../../../../shared/api/index.ts";
import { formatDurationShort, SOURCE_KIND_COUNT } from "../../../i18n/index.ts";
import { getDeviceTally } from "../model/index.ts";

/**
 * What a device holds, as parts of the line below its name: its files per kind (“3 Videos”) and the summed length of
 * its recordings. Each part is a `<span>`, so the line parts them with dots.
 */
export function DeviceTally(props: { sources: readonly SourceView[] }) {
  const { i18n } = useLingui();
  const { sourceKindCounts, durationMs } = getDeviceTally(props.sources);
  return (
    <>
      {sourceKindCounts.map(({ sourceKind, count }) => (
        // plain: one of several facts in a line; the CSS sets a dot between them
        <span key={sourceKind}>{i18n._(SOURCE_KIND_COUNT[sourceKind](count))}</span>
      ))}
      {durationMs > 0 && (
        // plain: one of several facts in a line; the CSS sets a dot between them
        <span>{formatDurationShort(durationMs, i18n.locale)}</span>
      )}
    </>
  );
}
