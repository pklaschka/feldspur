/** What a device holds, in the head of its sheet (`DeviceCard.tsx`). */
import { useLingui } from "@lingui/react/macro";
import type { SourceView } from "../../../shared/api.ts";
import { formatDurationShort, KIND_COUNT } from "../../i18n/index.ts";
import { getDeviceTally } from "./devices.ts";

/**
 * What a device holds, as parts of the line below its name: its files per kind (“3 Videos”) and the summed length of
 * its recordings. Each part is a `<span>`, so the line parts them with dots.
 */
export function DeviceTally(props: { sources: readonly SourceView[] }) {
  const { i18n } = useLingui();
  const { sourceKindCounts, durationMs } = getDeviceTally(props.sources);
  return (
    <>
      {sourceKindCounts.map(({ kind, count }) => (
        // plain: a fact of its own, so the line it stands in parts it from the next with a dot
        <span key={kind}>{i18n._(KIND_COUNT[kind](count))}</span>
      ))}
      {durationMs > 0 && (
        // plain: as above
        <span>{formatDurationShort(durationMs, i18n.locale)}</span>
      )}
    </>
  );
}
