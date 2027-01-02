/**
 * The sentences about collecting: what was taken over, said once at the end without judging it (#197), and what
 * reading could not find out about a file. Pure functions; the catalog is passed in.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import type { ImportWarningKind, ScanTally } from "@feldspur/media";
import type { ImportResult } from "../../../../shared/api/index.ts";
import { SOURCE_KIND_COUNT, SOURCE_KINDS } from "../../../i18n/index.ts";

/** What `importPaths` answers when files were taken over. */
type TakenOverResult = Exclude<ImportResult, { cancelled: unknown }>;

/** What reading could not find out about a file that was taken over all the same, as a sentence. */
export const WARNING_TEXT = {
  durationUnreadable: msg`Die Länge ließ sich nicht lesen.`,
  noTime: msg`Keine Uhrzeit gefunden. Trag sie auf der Zeitachse ein oder führ die Datei als Kontext.`,
  notShownInApp: msg({
    comment: "Behind a file in a format the app window cannot show or play (HEIC, AVI, ProRes …); it was taken over",
    message: "Feldspur kann dieses Format nicht zeigen oder abspielen, nimmt die Datei aber in die Ausgabe auf.",
  }),
} as const satisfies Record<ImportWarningKind, MessageDescriptor>;

/**
 * The message after collecting: how many files of which kinds were added, the time span they cover by the devices' own
 * clocks, how many were already there, and how many GoPro chapters were linked. Neutral in tone: it does not
 * congratulate the user.
 */
export function formatCollectedText(result: TakenOverResult, i18n: I18n): string {
  const { added, duplicates: duplicateCount, relinked: relinkedCount, found, goProChapterLinkCount } = result;
  const sentences: string[] = [];
  if (added === 0) {
    sentences.push(i18n._(msg`Nichts Neues eingesammelt.`));
  } else {
    const kindCountsText = formatTallyList(found, i18n);
    const [startPlainTimeString, endPlainTimeString] = [found.startPlainDateTimeMs, found.endPlainDateTimeMs].map(
      (plainDateTimeMs) =>
        plainDateTimeMs === null ? "" : toPlainTimeString(plainDateTimeMs, { smallestUnit: "minute" }),
    );
    sentences.push(
      found.startPlainDateTimeMs === null || found.endPlainDateTimeMs === null
        ? i18n._(
            msg({
              comment: "Message after collecting; {kindCountsText}: counts per kind, such as “2 Videos und 14 Fotos”",
              message: `Eingesammelt: ${kindCountsText}.`,
            }),
          )
        : i18n._(
            msg({
              comment:
                "Message after collecting; {kindCountsText}: counts per kind, such as “2 Videos und 14 Fotos”; {startPlainTimeString}, {endPlainTimeString}: times of day as hh:mm, read from the devices' own clocks",
              message: `Eingesammelt: ${kindCountsText}, von ${startPlainTimeString} bis ${endPlainTimeString} Uhr nach den Uhren der Geräte.`,
            }),
          ),
    );
  }
  if (duplicateCount > 0) {
    sentences.push(
      i18n._(
        msg({
          comment: "Message after collecting: files that are in the session already and were not added again",
          message: plural(duplicateCount, { one: "Eine Datei war schon da.", other: "# Dateien waren schon da." }),
        }),
      ),
    );
  }
  if (relinkedCount > 0) {
    sentences.push(
      i18n._(
        msg({
          comment: "Message after collecting: files whose original was missing and has now been found again",
          message: plural(relinkedCount, {
            one: "Ein fehlendes Original ist wieder da.",
            other: "# fehlende Originale sind wieder da.",
          }),
        }),
      ),
    );
  }
  if (goProChapterLinkCount > 0) sentences.push(formatGoProChaptersLinkedText(goProChapterLinkCount, i18n));
  return sentences.join(" ");
}

/** What was read, per kind, as a list in the reader's language: “2 Videos, 1 Tonaufnahme und 14 Fotos”. */
export function formatTallyList(found: ScanTally, i18n: I18n): string {
  const sourceKindCounts = SOURCE_KINDS.filter((sourceKind) => (found.fileCountBySourceKind[sourceKind] ?? 0) > 0).map(
    (sourceKind) => i18n._(SOURCE_KIND_COUNT[sourceKind](found.fileCountBySourceKind[sourceKind] ?? 0)),
  );
  return new Intl.ListFormat(i18n.locale, { type: "conjunction" }).format(sourceKindCounts);
}

/** Says that GoPro chapters were linked automatically, and how to undo it. */
function formatGoProChaptersLinkedText(goProChapterLinkCount: number, i18n: I18n): string {
  return i18n._(
    msg({
      comment:
        "Message after collecting: a GoPro splits a long recording into files (chapters), which Feldspur has linked; where that can be undone",
      message: plural(goProChapterLinkCount, {
        one: "Ein GoPro-Kapitel setzt jetzt das Kapitel davor fort. Falsch? Wähle beide aus und klick auf „Nicht mehr als Folgeaufnahmen markieren“.",
        other:
          "# GoPro-Kapitel setzen jetzt das Kapitel davor fort. Falsch? Wähle die Kapitel aus und klick auf „Nicht mehr als Folgeaufnahmen markieren“.",
      }),
    }),
  );
}
