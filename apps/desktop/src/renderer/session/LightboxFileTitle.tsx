import { Trans } from "@lingui/react/macro";
import type { SourceView } from "../../shared/api.ts";

/** The heading of a file shown large (“Groß ansehen”): its short label and its name, “V-02 · C0002.MP4”. */
export function LightboxFileTitle({ source }: { source: Pick<SourceView, "label" | "fileName"> }) {
  const { label: fileLabel, fileName } = source;
  return (
    <Trans comment="Heading of a file's picture or video shown large: its short label like V-02 and its file name">
      {fileLabel} · {fileName}
    </Trans>
  );
}
