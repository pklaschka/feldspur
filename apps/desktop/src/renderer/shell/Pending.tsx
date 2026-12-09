/**
 * What is shown while data from the main process has not arrived yet. The router shows it at every route (`router.tsx`)
 * once an answer takes noticeably long, so the window never stays empty while waiting.
 */
import { Trans } from "@lingui/react/macro";
import { APP_NAME } from "../i18n/index.ts";
import { Placeholder } from "../ui/index.ts";

/** Placeholder while data from the main process has not arrived yet. */
export function Pending() {
  return (
    <Placeholder title={APP_NAME}>
      <Trans comment="Placeholder while a room or the project is loading">Lädt …</Trans>
    </Placeholder>
  );
}
