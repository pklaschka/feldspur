/**
 * The source catalog of the UI (`apps/desktop/src/renderer/i18n/locales/de.po`), read the way a translator reads it.
 * Rule from the review of #310 (AGENTS.md, “Lingui und Übersetzung”): placeholders have names, so a translator sees
 * what goes there. Whether a comment is needed as well stays with the review. Second rule: a sentence says “eine
 * Datei”, not “1 Datei”.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";

/** One message of the catalog: its id and where it is used. */
interface CatalogMessage {
  id: string;
  /** Where the message is used (`#:`), to point at the place in a failure. */
  places: string[];
}

const catalog = readCatalog(new URL("../src/renderer/i18n/locales/de.po", import.meta.url));

describe("source catalog for translators", () => {
  it("names every placeholder, so no message reads “{0}”", () => {
    // A placeholder gets a number when the macro is given an expression (`value={list.length}`, `{props.name}`):
    // put the value in a variable with a speaking name first.
    const numbered = catalog.filter((message) => getPlaceholders(message.id).some((name) => /^\d+$/.test(name)));
    expect(numbered.map(formatShown)).toEqual([]);
  });

  it("writes one thing as a word in a sentence, not as a figure", () => {
    // `one {# Datei fehlt.}` would read “1 Datei fehlt.”; tables, chips, buttons and short counts keep the figure.
    const withFigure = catalog.filter(
      (message) => isSentence(message.id) && getSingularForms(message.id).some((form) => form.includes("#")),
    );
    expect(withFigure.map(formatShown)).toEqual([]);
  });
});

/** The messages of a `.po` file; the header (empty id) is left out. */
function readCatalog(path: URL): CatalogMessage[] {
  return readFileSync(path, "utf8")
    .split(/\n\n+/)
    .map((block) => block.split("\n"))
    .map((lines) => ({
      id: lines.find((line) => line.startsWith("msgid "))?.slice('msgid "'.length, -1) ?? "",
      places: lines.filter((line) => line.startsWith("#: ")).map((line) => line.slice(3)),
    }))
    .filter((message) => message.id !== "");
}

/** The names of the placeholders of a message: `{name}`, and the value of `{count, plural, …}`. */
function getPlaceholders(id: string) {
  return [...id.matchAll(/\{(\w+)[,}]/g)].map((match) => match[1]!);
}

/** Whether a message is a sentence: it ends with a full stop, and is more than a count with its noun (“3 Treffer.”). */
function isSentence(id: string) {
  const text = id.replace(/[{}]+$/, "");
  return text.endsWith(".") && !getSingularForms(id).some((form) => /^# \p{L}+\.$/u.test(form));
}

/** What a message reads for a count of one: the insides of its `one {…}`. They hold no plural of their own. */
function getSingularForms(id: string) {
  return [...id.matchAll(/\bone \{((?:[^{}]|\{\w+\})*)\}/g)].map((match) => match[1]!);
}

/** How a message is named in a failure: its id and where it is used. */
function formatShown(message: CatalogMessage) {
  return `${message.id} (${message.places.join(", ")})`;
}
