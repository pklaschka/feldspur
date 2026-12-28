/**
 * The order of the cascade layers (`apps/desktop/src/renderer/styles.css`): it only holds if that file is loaded
 * before any CSS Module, because the first mention of a layer fixes its place. A module loaded earlier would put
 * its layer below the reset, and its building block would lose padding and border. Also that the filters for the kinds
 * of files are told apart by their colours, and that the states of the originals do not break, which no test that draws
 * without a layout can see.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";

describe("order of the layers", () => {
  it.each`
    entry                 | sheet
    ${"main.tsx"}         | ${"./styles.css"}
    ${"gallery/main.tsx"} | ${"../styles.css"}
  `("$entry imports the stylesheet before anything else", ({ entry, sheet }) => {
    const first = /import\s[^;]*;/.exec(stripComments(read(entry)))?.[0];
    expect(first).toBe(`import "${sheet}";`);
  });

  it("names all layers in the first statement of the stylesheet", () => {
    expect(stripComments(read("styles.css")).trimStart()).toMatch(/^@layer reset, base, ui, app;/);
  });
});

describe("filter chips for the kinds of files", () => {
  it.each`
    sourceKind
    ${"video"}
    ${"audio"}
    ${"photo"}
    ${"diary"}
  `("a chip for $sourceKind has the soft ground of its kind, its border and icon the full colour", ({ sourceKind }) => {
    const chipRule = read("ui/FilterChips.module.css").split(`&[data-source-kind="${sourceKind}"]`)[1]!.split("}")[0];
    expect(chipRule).toContain(`--chip-ground-color: var(--kind-${sourceKind}-soft);`);
    expect(chipRule).toContain(`--chip-tone-color: var(--kind-${sourceKind});`);
  });
});

describe("table of the folders with originals", () => {
  it.each`
    state               | className
    ${"“Größe stimmt”"} | ${"sizeOnlyState"}
    ${"“unverändert”"}  | ${"unchangedState"}
  `("$state stays on one line", ({ className }) => {
    const stateRule = read("project/OriginalFolders.module.css").split(`.${className} {`)[1]!.split("}")[0];
    expect(stateRule).toContain("white-space: nowrap;");
  });
});

function read(file: string) {
  return readFileSync(new URL(`../src/renderer/${file}`, import.meta.url), "utf8");
}
function stripComments(text: string) {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}
