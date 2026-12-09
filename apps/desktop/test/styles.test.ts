/**
 * The order of the cascade layers (`apps/desktop/src/renderer/styles.css`): it only holds if that file is loaded
 * before any CSS Module, because the first mention of a layer fixes its place. A module loaded earlier would put
 * its layer below the reset, and its building block would lose padding and border.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";

const read = (file: string) => readFileSync(new URL(`../src/renderer/${file}`, import.meta.url), "utf8");
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

describe("order of the layers", () => {
  it.each`
    entry                 | sheet
    ${"main.tsx"}         | ${"./styles.css"}
    ${"gallery/main.tsx"} | ${"../styles.css"}
  `("$entry imports the stylesheet before anything else", ({ entry, sheet }) => {
    const first = /import\s[^;]*;/.exec(code(read(entry)))?.[0];
    expect(first).toBe(`import "${sheet}";`);
  });

  it("names all layers in the first statement of the stylesheet", () => {
    expect(code(read("styles.css")).trimStart()).toMatch(/^@layer theme, reset, base, components, ui, app, utilities;/);
  });
});
