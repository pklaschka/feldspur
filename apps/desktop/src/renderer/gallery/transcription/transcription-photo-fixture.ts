/** The session of the gallery's photo states: photos with and without a description, one on top of a stack. */
import type { SessionView, SourceView } from "../../../shared/api/index.ts";
import { DIARY_TRANSCRIPTION_VIEW } from "./transcription-diary-fixture.ts";

/** A photo with a description, F-002. */
export const DESCRIBED_PHOTO_ID = "f2";
/** The photo after it in time, without a description. */
export const UNDESCRIBED_PHOTO_ID = "f3";
/** What the described photo shows. */
export const PHOTO_DESCRIPTION =
  "Der Eingang von der Kasse aus. Links die Schlange bis zur Straße, rechts zwei Mitarbeitende am Drehkreuz.";
/** A description that takes more than a few lines. */
export const LONG_PHOTO_DESCRIPTION = `${PHOTO_DESCRIPTION} Über dem Drehkreuz hängt ein handgeschriebenes Schild: „Heute nur Kartenzahlung“. Eine Familie mit Kinderwagen wartet am Rand, weil der breite Durchgang abgeschlossen ist.

Im Hintergrund stehen die Bollerwagen zum Ausleihen, fünf von zwölf sind noch da.`;
/** The photos below in the stack of the photo `UNDESCRIBED_PHOTO_ID`. */
export const STACKED_PHOTO_IDS = ["f3-2", "f3-3"] as const;

/** The session with a description on two photos. */
export const PHOTO_VIEW: SessionView = getViewWithChangedSources(DIARY_TRANSCRIPTION_VIEW, {
  [DESCRIBED_PHOTO_ID]: { imageDescription: PHOTO_DESCRIPTION },
  f5: { imageDescription: "Aushang mit den Fütterungszeiten" },
});

/** The same session where the photo without a description is on top of a stack of three photos. */
export const VIEW_WITH_STACKED_PHOTOS: SessionView = {
  ...PHOTO_VIEW,
  sources: [
    ...PHOTO_VIEW.sources,
    ...STACKED_PHOTO_IDS.map((photoId, photoIndex) => ({
      ...PHOTO_VIEW.sources.find((source) => source.id === UNDESCRIBED_PHOTO_ID)!,
      id: photoId,
      label: `F-1${photoIndex + 1}`,
      mainImageId: UNDESCRIBED_PHOTO_ID,
    })),
  ],
};

/** The same session with 300 photos more, taken every ten seconds. */
export const VIEW_WITH_MANY_PHOTOS: SessionView = {
  ...PHOTO_VIEW,
  sources: [
    ...PHOTO_VIEW.sources,
    ...Array.from({ length: 300 }, (_unused, photoIndex): SourceView => {
      const photo = PHOTO_VIEW.sources.find((source) => source.id === DESCRIBED_PHOTO_ID)!;
      const startPlainDateTimeMs = photo.startPlainDateTimeMs! + (photoIndex + 1) * 10_000;
      return {
        ...photo,
        id: `f-extra-${photoIndex}`,
        label: `F-${100 + photoIndex}`,
        startPlainDateTimeMs,
        endPlainDateTimeMs: startPlainDateTimeMs,
        imageDescription: photoIndex % 3 === 0 ? "Besuchende am Gehege" : "",
      };
    }),
  ],
};

/** Changes some files of a session. */
export function getViewWithChangedSources(
  sessionView: SessionView,
  changesBySourceId: Readonly<Record<string, Partial<SourceView>>>,
): SessionView {
  return {
    ...sessionView,
    sources: sessionView.sources.map((source) => ({ ...source, ...changesBySourceId[source.id] })),
  };
}
