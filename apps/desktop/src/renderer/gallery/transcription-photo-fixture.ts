/** The session of the gallery's photo states: photos with and without a description, one with further images. */
import type { SessionView, SourceView } from "../../shared/api.ts";
import { DIARY_TRANSCRIPTION_VIEW } from "./transcription-diary-fixture.ts";

/** A photo with a description, F-002. */
export const DESCRIBED_PHOTO_ID = "f2";
/** The photo after it in time, without a description. */
export const UNDESCRIBED_PHOTO_ID = "f3";
/** What the described photo shows. */
export const PHOTO_DESCRIPTION =
  "Der Eingang von der Kasse aus. Links die Schlange bis zur Straße, rechts zwei Mitarbeitende am Drehkreuz.";
/** The further images of the photo without a description. */
export const FURTHER_IMAGE_IDS = ["f3-2", "f3-3"] as const;

/** Changes some files of a session. */
export const getViewWithChangedSources = (
  sessionView: SessionView,
  changesBySourceId: Readonly<Record<string, Partial<SourceView>>>,
): SessionView => ({
  ...sessionView,
  sources: sessionView.sources.map((source) => ({ ...source, ...changesBySourceId[source.id] })),
});

/** The session with a description on two photos. */
export const PHOTO_VIEW: SessionView = getViewWithChangedSources(DIARY_TRANSCRIPTION_VIEW, {
  [DESCRIBED_PHOTO_ID]: { imageDescription: PHOTO_DESCRIPTION },
  f5: { imageDescription: "Aushang mit den Fütterungszeiten" },
});

/** The same session where the photo without a description has two further images, the first of them described. */
export const VIEW_WITH_FURTHER_IMAGES: SessionView = {
  ...PHOTO_VIEW,
  sources: [
    ...PHOTO_VIEW.sources,
    ...FURTHER_IMAGE_IDS.map((imageId, imageIndex) => ({
      ...PHOTO_VIEW.sources.find((source) => source.id === UNDESCRIBED_PHOTO_ID)!,
      id: imageId,
      label: `F-1${imageIndex + 1}`,
      partOf: UNDESCRIBED_PHOTO_ID,
      imageDescription: imageIndex === 0 ? "Dasselbe Gehege von rechts" : "",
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
