/**
 * What a file without a time of day offers right in its row (`FileRow.tsx`), so the two ways out need no menu.
 */
import { contextKey } from "@feldspur/core/resolve";
import { Trans, useLingui } from "@lingui/react/macro";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { LinkButton, showToast } from "../../ui/index.ts";
import { getContextChoice, acceptsTimeEvidence } from "./fileTasks.ts";
import { material } from "./store.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";

/**
 * The two ways out for a file without a time of day, as links in the column “Zeitbeleg” of its row: “Uhrzeit
 * eintragen” opens the dialog for a time by hand, “Als Kontext führen” keeps the file beside the chronology at once.
 * Each appears only where the file allows it; a recording cannot become context. Renders nothing when neither does.
 */
export function UntimedLinks(props: { source: SourceView; sessionView: SessionView }) {
  const { i18n } = useLingui();
  const { source, sessionView } = props;
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const offerTimeEntry = acceptsTimeEvidence(source);
  const offerContext = getContextChoice(source, sessionView) === "offer";
  return (
    <>
      {offerTimeEntry && (
        <LinkButton
          onClick={() =>
            material.send({ type: "openFileDialog", dialog: { kind: "timeEntryDialog", sourceIds: [source.id] } })
          }
        >
          <Trans comment="Link in the row of a file without a time of day: opens the dialog to enter one by hand">
            Uhrzeit eintragen
          </Trans>
        </LinkButton>
      )}
      {offerContext && (
        <LinkButton
          onClick={() =>
            sessionChangeMutation.mutate((platform) => platform.setContext(contextKey.source(source.id), true), {
              onError: (error) => showToast({ tone: "bad", text: formatErrorLine(error, i18n) }),
            })
          }
        >
          <Trans comment="Link in the row of a file without a time of day: keeps it beside the chronology">
            Als Kontext führen
          </Trans>
        </LinkButton>
      )}
    </>
  );
}
