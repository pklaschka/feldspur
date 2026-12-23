/** The citation of a place of the session that the card “Der Ordner steht.” offers (`citationText.ts`). */
import { useQuery } from "@tanstack/react-query";
import type { SessionOutputOverview, SessionView } from "../../../shared/api.ts";
import { getLastViewedPlainDateTimeMsQuery, getProjectOverviewQuery, usePlatform } from "../../platform/index.ts";
import { type CitedPlace, formatPlaceCitation } from "./citationText.ts";

/**
 * The citation of the place looked at last in the room “Vorschau”; while none was looked at since the project was
 * opened, of the first line of the session transcript. The creators are those of the session's dataset details, otherwise the project's.
 *
 * @returns `citation`, and `citedPlace`: which place it names, `null` for none (no line has a time of day).
 */
export function useCitation(sessionView: SessionView, sessionOutputOverview: SessionOutputOverview) {
  const platform = usePlatform();
  const { session } = sessionView;
  const { data: lastViewedPlainDateTimeMs = null } = useQuery(getLastViewedPlainDateTimeMsQuery(session.id));
  const { data: projectOverview } = useQuery(getProjectOverviewQuery(platform));
  const { firstLinePlainDateTimeMs } = sessionOutputOverview;
  const citation = formatPlaceCitation({
    creators: session.dataset?.creators || projectOverview?.dataset?.creators,
    sessionPlainDateString: session.date,
    sessionTitle: session.title,
    montageId: sessionOutputOverview.lastExport?.montageId || sessionOutputOverview.montageId,
    plainDateTimeMs: lastViewedPlainDateTimeMs ?? firstLinePlainDateTimeMs,
  });
  const citedPlace: CitedPlace | null =
    lastViewedPlainDateTimeMs !== null ? "lastViewed" : firstLinePlainDateTimeMs !== null ? "firstLine" : null;
  return { citation, citedPlace };
}
