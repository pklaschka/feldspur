/** The citation of a moment of the session that the card “Der Ordner steht.” offers (`citationText.ts`). */
import { useQuery } from "@tanstack/react-query";
import type { LastSessionExport, SessionExportOverview, SessionView } from "../../../shared/api.ts";
import {
  getLastViewedInPreviewPlainDateTimeMsQuery,
  getProjectOverviewQuery,
  usePlatform,
} from "../../platform/index.ts";
import { type CitedMoment, formatMomentCitation } from "./citationText.ts";

/**
 * The citation of the moment looked at last in the room “Vorschau”; while none was looked at since the project was
 * opened, of the first line of the session transcript. The creators are those of the session's dataset details,
 * otherwise the project's.
 *
 * @param shownExport The export the room shows (`getShownExport`); its montage ID is cited.
 * @returns `citation`, and `citedMoment`: which moment it names, `null` for none (no line has a time of day).
 */
export function useCitation(
  sessionView: SessionView,
  sessionExportOverview: SessionExportOverview,
  shownExport: LastSessionExport | null,
) {
  const platform = usePlatform();
  const { session } = sessionView;
  const lastViewedInPreviewPlainDateTimeMs =
    useQuery(getLastViewedInPreviewPlainDateTimeMsQuery(session.id)).data ?? null;
  const { data: projectOverview } = useQuery(getProjectOverviewQuery(platform));
  const { firstSessionTranscriptLinePlainDateTimeMs } = sessionExportOverview;
  const citation = formatMomentCitation({
    creators: session.dataset?.creators || projectOverview?.dataset?.creators,
    sessionPlainDateString: session.isDateAwaitingMaterial ? null : session.date,
    sessionTitle: session.title,
    montageId: shownExport?.montageId || sessionExportOverview.montageId,
    plainDateTimeMs: lastViewedInPreviewPlainDateTimeMs ?? firstSessionTranscriptLinePlainDateTimeMs,
  });
  const citedMoment: CitedMoment | null =
    lastViewedInPreviewPlainDateTimeMs !== null
      ? "lastViewedInPreview"
      : firstSessionTranscriptLinePlainDateTimeMs !== null
        ? "firstSessionTranscriptLine"
        : null;
  return { citation, citedMoment };
}
