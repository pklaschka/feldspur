/** “Uhr” behind the times of day Feldspur writes (`src/session-transcript/clock-word.shared.ts`), in the Word file and on the screen. */
import { describe, expect, it } from "vite-plus/test";
import {
  toContextDetailsWithClockWord,
  toLineTextWithClockWord,
  toTextWithClockWord,
} from "../../src/session-transcript/clock-word.shared.ts";

describe("“Uhr” behind times of day", () => {
  it.each`
    text                                               | documentText                                               | screenText
    ${"10:41:09"}                                      | ${"10:41:09 Uhr"}                                          | ${"10:41:09 Uhr"}
    ${"10:27–10:42"}                                   | ${"10:27–10:42 Uhr"}                                       | ${"10:27–10:42 Uhr"}
    ${"10:27:00–10:42:30"}                             | ${"10:27:00–10:42:30 Uhr"}                                 | ${"10:27:00–10:42:30 Uhr"}
    ${"10:24, 10:30, 11:05"}                           | ${"10:24 Uhr, 10:30 Uhr, 11:05 Uhr"}                       | ${"10:24, 10:30, 11:05 Uhr"}
    ${"10:42 (notiert, bezieht sich auf 10:27–10:42)"} | ${"10:42 Uhr (notiert, bezieht sich auf 10:27–10:42 Uhr)"} | ${"10:42 Uhr (notiert, bezieht sich auf 10:27–10:42 Uhr)"}
    ${""}                                              | ${""}                                                      | ${""}
  `("“$text” reads “$screenText” on the screen", ({ text, documentText, screenText }) => {
    expect(toTextWithClockWord(text as string, "document")).toBe(documentText);
    expect(toTextWithOrdinarySpaces(toTextWithClockWord(text as string, "screen"))).toBe(screenText);
  });

  it("does not break from its time on the screen", () => {
    expect(toTextWithClockWord("10:41", "screen")).toBe("10:41\u00a0Uhr");
  });

  it.each`
    sessionTranscriptKind | body                                                               | screenText
    ${"line"}             | ${"B1: Um 11:00 kommt sie, 10:30 war es leer."}                    | ${"B1: Um 11:00 kommt sie, 10:30 war es leer."}
    ${"diary"}            | ${"Volltext: 11:00 Fütterung"}                                     | ${"Volltext: 11:00 Fütterung"}
    ${"card"}             | ${"42:00 ohne Episode. Prüfhinweis: laut um 10:41:09, 10:42:10"}   | ${"42:00 ohne Episode. Prüfhinweis: laut um 10:41:09, 10:42:10 Uhr"}
    ${"episode"}          | ${"10:41:00–10:55:00, Quellen: A-01"}                              | ${"10:41:00–10:55:00 Uhr, Quellen: A-01"}
    ${"photo"}            | ${"um 10:40.jpg. Zeit: Entschieden: Metadaten gelten (10:41:09)."} | ${"um 10:40.jpg. Zeit: Entschieden: Metadaten gelten (10:41:09 Uhr)."}
  `(
    "a line of the kind $sessionTranscriptKind keeps what people wrote and reads “$screenText”",
    ({ sessionTranscriptKind, body, screenText }) => {
      expect(toTextWithOrdinarySpaces(toLineTextWithClockWord({ kind: sessionTranscriptKind, body }, "screen"))).toBe(
        screenText,
      );
    },
  );

  it("stands in the details of a context item only behind the times at their end", () => {
    const details = " · Plan von 10:00 · notiert 10:05 · erwähnt um 10:24, 10:30";
    expect(toTextWithOrdinarySpaces(toContextDetailsWithClockWord(details, "screen"))).toBe(
      " · Plan von 10:00 · notiert 10:05 Uhr · erwähnt um 10:24, 10:30 Uhr",
    );
  });
});

/** The text with ordinary spaces, to compare the wording alone. */
function toTextWithOrdinarySpaces(text: string) {
  return text.replaceAll("\u00a0", " ");
}
