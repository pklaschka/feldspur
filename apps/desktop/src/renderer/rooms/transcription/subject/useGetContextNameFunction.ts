/** The name of a context text, as the list and the references of a diary entry write it. */
import type { ContextView, SessionView } from "../../../../shared/api/index.ts";
import { useLingui } from "@lingui/react/macro";

/** How a context item is called in its row: its title, for a file without one its file name, else “ohne Titel”. */
export function useGetContextNameFunction(sessionView: SessionView): (context: ContextView) => string {
  const { t } = useLingui();
  return (context) =>
    context.title ||
    sessionView.sources.find((source) => source.id === context.sourceId)?.fileName ||
    t({
      comment: "Name of a context item without a title in the list of the room “Transkription”",
      message: "ohne Titel",
    });
}
