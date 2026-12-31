/**
 * What a file's position rests on (“Zeitbeleg”), in words: one sentence per kind, for the column of the files' table
 * and the list of the further evidence beside it (`OtherEvidence`).
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { SourceView } from "../../../../shared/api/index.ts";

/**
 * What a file's position rests on, in words. `other` is the short label of the file it hangs on (“follows”, “part”);
 * the other kinds do not use it.
 */
export const PLACEMENT_BASIS_TEXT = {
  // lingui-set comment="Column “Zeitbeleg” of the files' table: what the file's place on the timeline rests on"
  metadata: () => msg`Metadaten der Datei`,
  filename: () => msg`Dateiname`,
  spoken: () => msg`Angesagte Uhrzeit`,
  anchor: () => msg`Anker`,
  manual: () => msg`Von Hand eingetragen`,
  checked: () => msg`Von dir geprüft`,
  diary: () => msg`Notierzeit im Tagebuch`,
  // lingui-reset
  follows: (linkedFileLabel) =>
    msg({
      comment:
        "Column “Zeitbeleg”: this recording continues another one; {linkedFileLabel}: its short label, e.g. V-04",
      message: `setzt ${linkedFileLabel} fort`,
    }),
  mainImage: (linkedFileLabel) =>
    msg({
      comment: "Column “Zeitbeleg”: this image shows the same page as another one; {linkedFileLabel}: its short label",
      message: `weiteres Bild zu ${linkedFileLabel}`,
    }),
} as const satisfies Record<
  NonNullable<SourceView["placementBasisKind"]>,
  (linkedFileLabel: string) => MessageDescriptor
>;

/** A kind of evidence the room has words for; the view types the kind of a piece of evidence only as text. */
export type PlacementBasisKind = keyof typeof PLACEMENT_BASIS_TEXT;

/** What the position of a file rests on, in words; `null` for a file without one. */
export function getPlacementBasisText(
  { placementBasisKind, sourceKind }: Pick<SourceView, "placementBasisKind" | "sourceKind">,
  linkedFileLabel: string,
): MessageDescriptor | null {
  if (placementBasisKind === null) return null;
  if (placementBasisKind === "mainImage" && sourceKind === "photo")
    return getStackedPhotoPlacementBasisText(linkedFileLabel);
  return PLACEMENT_BASIS_TEXT[placementBasisKind](linkedFileLabel);
}

/**
 * The kinds of evidence a file has besides the one its position rests on, each once: that it continues another
 * recording (where that is not what it rests on), then its switched-on pieces of evidence in the view's order. A
 * confirmation (“geprüft”) is no evidence of its own here: it only says which one counts.
 */
export function getOtherPlacementBasisKinds(source: SourceView): PlacementBasisKind[] {
  const evidenceKinds = source.evidence
    .filter((evidence) => evidence.enabled && !evidence.chosen && evidence.evidenceKind !== "checked")
    .map((evidence) => evidence.evidenceKind)
    .filter(isPlacementBasisKind);
  const continuesOther = source.continuesSourceId !== null && source.placementBasisKind !== "follows";
  const placementBasisKinds = continuesOther ? ["follows" as const, ...evidenceKinds] : evidenceKinds;
  return [...new Set(placementBasisKinds)].filter(
    (placementBasisKind) => placementBasisKind !== source.placementBasisKind,
  );
}

/** In place of `PLACEMENT_BASIS_TEXT.mainImage` for a photo: it lies in a stack of photos that show the same. */
function getStackedPhotoPlacementBasisText(linkedFileLabel: string) {
  return msg({
    comment:
      "Column “Zeitbeleg”: this photo lies in the stack of another one that shows the same; {linkedFileLabel}: its short label",
    message: `im Stapel von ${linkedFileLabel}`,
  });
}

/** Whether `placementBasisKind` is a kind of evidence the room has words for. */
function isPlacementBasisKind(placementBasisKind: string): placementBasisKind is PlacementBasisKind {
  return Object.hasOwn(PLACEMENT_BASIS_TEXT, placementBasisKind);
}
