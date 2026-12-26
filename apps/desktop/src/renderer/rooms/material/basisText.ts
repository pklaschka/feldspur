/**
 * What a file's position rests on (“Zeitbeleg”), in words: one sentence per kind, for the column of the files' table
 * and the list of the further evidence beside it (`OtherEvidence`).
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { SourceView } from "../../../shared/api.ts";

/**
 * What a file's position rests on, in words. `other` is the short label of the file it hangs on (“follows”, “part”);
 * the other kinds do not use it.
 */
export const BASIS_TEXT = {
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
} as const satisfies Record<NonNullable<SourceView["basisKind"]>, (linkedFileLabel: string) => MessageDescriptor>;

/** In place of `BASIS_TEXT.part` for a photo: it lies in a stack of photos that show the same. */
const getStackedPhotoBasisText = (linkedFileLabel: string) =>
  msg({
    comment:
      "Column “Zeitbeleg”: this photo lies in the stack of another one that shows the same; {linkedFileLabel}: its short label",
    message: `im Stapel von ${linkedFileLabel}`,
  });

/** What the position of a file rests on, in words; `null` for a file without one. */
export function getBasisText(
  { basisKind, sourceKind }: Pick<SourceView, "basisKind" | "sourceKind">,
  linkedFileLabel: string,
): MessageDescriptor | null {
  if (basisKind === null) return null;
  if (basisKind === "mainImage" && sourceKind === "photo") return getStackedPhotoBasisText(linkedFileLabel);
  return BASIS_TEXT[basisKind](linkedFileLabel);
}

/** A kind of evidence the room has words for; the view types the kind of a piece of evidence only as text. */
export type BasisKind = keyof typeof BASIS_TEXT;

/** Whether `basisKind` is a kind of evidence the room has words for. */
const isBasisKind = (basisKind: string): basisKind is BasisKind => Object.hasOwn(BASIS_TEXT, basisKind);

/**
 * The kinds of evidence a file has besides the one its position rests on, each once: that it continues another
 * recording (where that is not what it rests on), then its switched-on pieces of evidence in the view's order. A
 * confirmation (“geprüft”) is no evidence of its own here: it only says which one counts.
 */
export function getOtherBasisKinds(source: SourceView): BasisKind[] {
  const evidenceKinds = source.evidence
    .filter((evidence) => evidence.enabled && !evidence.chosen && evidence.evidenceKind !== "checked")
    .map((evidence) => evidence.evidenceKind)
    .filter(isBasisKind);
  const continuesOther = source.continuesSourceId !== null && source.basisKind !== "follows";
  const basisKinds = continuesOther ? ["follows" as const, ...evidenceKinds] : evidenceKinds;
  return [...new Set(basisKinds)].filter((basisKind) => basisKind !== source.basisKind);
}
