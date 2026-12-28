/** Which place of a text a search hit selects (`platform/searchedPlace.ts`). */
import { describe, expect, it } from "vite-plus/test";
import { findBestSearchedPlace } from "../src/renderer/platform/index.ts";

describe("the place of a text with the most searched words side by side", () => {
  it.each`
    searchedText            | text                                               | selectedText
    ${"farben der tür"}     | ${"Die Tür. Dann die Farben der Tür im Hof."}      | ${"Farben der Tür"}
    ${"tür der farben"}     | ${"Die Tür. Dann die Farben der Tür im Hof."}      | ${"Farben der Tür"}
    ${"FARBEN TUR"}         | ${"Farben, Tür"}                                   | ${"Farben, Tür"}
    ${"farbe der tür"}      | ${"Die Farben der Tür"}                            | ${"Farben der Tür"}
    ${"straße links"}       | ${"links. Strasse\nlinks"}                         | ${"links. Strasse"}
    ${"farben der tür"}     | ${"Tür zu, wieder die Farben. Die Klinke der Tür"} | ${"der Tür"}
    ${"der farben der tür"} | ${"Von der Farben der Tür"}                        | ${"der Farben der Tür"}
    ${"farben der tür"}     | ${"Wieder Farben der Tür"}                         | ${"Farben der Tür"}
    ${"tür brunnen"}        | ${"Am Brunnen steht eine Tür"}                     | ${"Brunnen"}
    ${"tür"}                | ${"Haustür und Tür"}                               | ${"Tür"}
    ${"tür"}                | ${"Türen und Tür"}                                 | ${"Tür"}
    ${"in der"}             | ${"Kinder in der Halle"}                           | ${"in der"}
    ${"weiter ging er"}     | ${"Er blieb. Weiter ging er dann"}                 | ${"Weiter ging er"}
    ${"er ging weiter"}     | ${"dann ging er weiter"}                           | ${"ging er weiter"}
    ${"menü"}               | ${"Das Menu\u0308 liegt aus"}                      | ${"Menu\u0308"}
    ${'sagte "hallo"'}      | ${"Er sagte „Hallo“ und ging"}                     | ${"sagte „Hallo"}
    ${"sagte „hallo“"}      | ${'Er sagte "Hallo" und ging'}                     | ${'sagte "Hallo'}
    ${"hallo und"}          | ${"Er sagte „Hallo“ und ging"}                     | ${"Hallo“ und"}
    ${"(farben der tür),"}  | ${"Die Farben der Tür"}                            | ${"Farben der Tür"}
    ${"geht's"}             | ${"Wie geht’s dir"}                                | ${"geht’s"}
    ${"ton-bild"}           | ${"Der Ton–Bild\u00ADabgleich"}                    | ${"Ton–Bild"}
    ${"brunnen – tür"}      | ${"Brunnen, Tür"}                                  | ${"Brunnen, Tür"}
    ${"gros"}               | ${"Der große Hof"}                                 | ${"groß"}
  `("“$searchedText” in “$text” is “$selectedText”", ({ searchedText, text, selectedText }) => {
    const { startIndex, endIndex } = findBestSearchedPlace(text, searchedText)!;
    expect(text.slice(startIndex, endIndex)).toBe(selectedText);
  });

  it("takes the first of several places that are as good", () => {
    expect(findBestSearchedPlace("Tür auf, Tür zu", "tür")).toMatchObject({ startIndex: 0, searchedWordCount: 1 });
  });

  it.each(["brunnen", "  ", ""])("is none for “%s”, which the text does not hold", (searchedText) => {
    expect(findBestSearchedPlace("Farben der Tür", searchedText)).toBeNull();
  });
});
