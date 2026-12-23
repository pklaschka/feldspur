/** The citation of a place of the session that the card “Der Ordner steht.” offers (`citationText.ts`). */
import { useQuery } from "@tanstack/react-query";
import type { SessionOutputOverview, SessionView } from "../../../shared/api.ts";
import { getLastViewedPlainDateTimeMsQuery, getProjectOverviewQuery, usePlatform } from "../../platform/index.ts";
import { formatPlaceCitation } from "./citationText.ts";

/**
 * The citation of the place looked at last in the room “Vorschau”; while none was looked at since the project was
 * opened, of the beginning of the session's first file with a time, where the session transcript starts. The creators
 * are those of the session's dataset details, otherwise the project's.
 *
 * @returns `citation`, and `citesLastViewedPlace`: whether it is the place looked at last.
 */
export function useCitation(sessionView: SessionView, sessionOutputOverview: SessionOutputOverview) {
  const platform = usePlatform();
  const { session } = sessionView;
  const { data: lastViewedPlainDateTimeMs } = useQuery(getLastViewedPlainDateTimeMsQuery(session.id));
  const { data: projectOverview } = useQuery(getProjectOverviewQuery(platform));
  const firstPlainDateTimeMs =
    sessionView.sources.find((source) => source.startPlainDateTimeMs !== null)?.startPlainDateTimeMs ?? null;
  const citation = formatPlaceCitation({
    creators: session.dataset?.creators || projectOverview?.dataset?.creators,
    sessionPlainDateString: session.date,
    sessionTitle: session.title,
    montageId: sessionOutputOverview.lastExport?.montageId || sessionOutputOverview.montageId,
    plainDateTimeMs: lastViewedPlainDateTimeMs ?? firstPlainDateTimeMs ?? Number.NaN,
  });
  return { citation, citesLastViewedPlace: lastViewedPlainDateTimeMs !== null };
}
