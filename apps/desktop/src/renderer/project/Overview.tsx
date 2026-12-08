/**
 * Overview of the project: field calendar and key figures of all sessions. Still a placeholder; it is built in a later
 * step of stage 2 of the implementation plan (#251).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Placeholder } from "../ui/index.ts";

/** Overview of the open project; still a placeholder. */
export function Overview() {
  const { t } = useLingui();
  return (
    <Placeholder heading="h2" title={t({ comment: "Heading of a placeholder", message: "Feldkalender und Kennwerte" })}>
      <Trans>Hier entsteht die Übersicht: der Feldkalender und die Kennwerte für den Methodenteil.</Trans>
    </Placeholder>
  );
}
