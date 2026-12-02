/**
 * Was zu sehen ist, solange Daten aus dem Hauptprozess noch nicht da sind. Steht an der Wurzel (`App.tsx`) und an
 * jeder Route (`router.tsx`), damit das Fenster beim Warten nie leer bleibt.
 */
import { Trans } from "@lingui/react/macro";
import { APP_NAME } from "../i18n/index.ts";
import { Placeholder } from "../ui/index.ts";

/** Platzhalter, solange Daten aus dem Hauptprozess noch nicht da sind. */
export function Pending() {
  return (
    <Placeholder title={APP_NAME}>
      <Trans comment="Platzhalter, solange ein Raum oder das Projekt geladen wird">Lädt …</Trans>
    </Placeholder>
  );
}
