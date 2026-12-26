/**
 * The source catalog of the UI (`apps/desktop/src/renderer/i18n/locales/de.po`), read the way a translator reads it.
 * Rule from the review of #310 (AGENTS.md, “Lingui und Übersetzung”): placeholders have names, so a translator sees
 * what goes there. Whether a comment is needed as well stays with the review.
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

/** How a message is named in a failure: its id and where it is used. */
function formatShown(message: CatalogMessage) {
  return `${message.id} (${message.places.join(", ")})`;
}
