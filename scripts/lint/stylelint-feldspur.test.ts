/**
 * The stylesheets' lint rules: the own ones in `scripts/lint/stylelint-feldspur.mjs` and what `stylelint.config.mjs`
 * sets up around them. Each case is a small stylesheet at a made-up path and the rules that must fire on it.
 */
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import stylelint from "stylelint";
import { describe, expect, it } from "vite-plus/test";
import config from "../../stylelint.config.mjs";
import { layerOf, mainClassOf } from "./stylelint-feldspur.mjs";

const RENDERER = join(dirname(fileURLToPath(import.meta.url)), "../../apps/desktop/src/renderer");

describe("Where a module belongs", () => {
  it.each`
    file                                | main         | layer
    ${"ui/Button.module.css"}           | ${"button"}  | ${"ui"}
    ${"shell/HitList.module.css"}       | ${"hitList"} | ${"app"}
    ${"rooms/material/Room.module.css"} | ${"room"}    | ${"app"}
  `("$file: class .$main in layer $layer", ({ file, main, layer }) => {
    expect(mainClassOf(join(RENDERER, file))).toBe(main);
    expect(layerOf(join(RENDERER, file))).toBe(layer);
  });
});

describe("Rules for stylesheets", () => {
  it.each`
    scenario                                 | file                      | code                                                                                                      | rules
    ${"a module as it should be"}            | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { color: var(--ink); & .label { margin: 0; } } }"}                                    | ${[]}
    ${"a color written out"}                 | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { color: #a4441f; } }"}                                                               | ${["color-no-hex"]}
    ${"a color function"}                    | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { color: rgb(1 2 3); } }"}                                                            | ${["function-disallowed-list"]}
    ${"mixing two tokens is fine"}           | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { color: color-mix(in oklab, var(--ink) 40%, transparent); } }"}                      | ${[]}
    ${"a font size written out"}             | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { font-size: 13px; } }"}                                                              | ${["declaration-property-value-disallowed-list", "feldspur/named-lengths"]}
    ${"a rounding written out"}              | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { border-radius: 6px; } }"}                                                           | ${["declaration-property-value-disallowed-list", "feldspur/named-lengths"]}
    ${"a duration written out"}              | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { transition: color 150ms; } }"}                                                      | ${["declaration-property-value-disallowed-list"]}
    ${"a variable nobody declares"}          | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { color: var(--ikn); } }"}                                                            | ${["feldspur/known-tokens"]}
    ${"a variable the file sets itself"}     | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { --gap: 1ch; gap: var(--gap); } }"}                                                  | ${[]}
    ${"the parameter of a function"}         | ${"styles/functions.css"} | ${"@function --twice(--part) { result: calc(2 * var(--part)); }"}                                         | ${[]}
    ${"a module outside its layer"}          | ${"ui/Tab.module.css"}    | ${".tab { margin: 0; }"}                                                                                  | ${["feldspur/module-shape"]}
    ${"a module in the wrong layer"}         | ${"shell/Tab.module.css"} | ${"@layer ui { .tab { margin: 0; } }"}                                                                    | ${["feldspur/module-shape"]}
    ${"a module without its main class"}     | ${"ui/Tab.module.css"}    | ${"@layer ui { .root { margin: 0; } }"}                                                                   | ${["feldspur/module-shape"]}
    ${"a part that repeats the module name"} | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { margin: 0; } .tabLabel { margin: 0; } }"}                                           | ${["feldspur/module-shape"]}
    ${"a class not in camelCase"}            | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { margin: 0; } .is-active { margin: 0; } }"}                                          | ${["selector-class-pattern"]}
    ${"two classes written together"}        | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { margin: 0; } .tab.active { margin: 0; } }"}                                         | ${["feldspur/module-shape"]}
    ${"a variant nested in its class"}       | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { margin: 0; &.small { margin: 0; } } }"}                                             | ${[]}
    ${"a length written out"}                | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { inline-size: 18px; } }"}                                                            | ${["feldspur/named-lengths"]}
    ${"a length with a name"}                | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { --box: 18px; inline-size: var(--box); } }"}                                         | ${[]}
    ${"a hairline and zero may stay"}        | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { margin: 0px; border: var(--hairline) solid var(--line); } }"}                       | ${[]}
    ${"a pixel written out"}                 | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { border: 1px solid var(--line); } }"}                                                | ${["feldspur/named-lengths"]}
    ${"a length written into a calculation"} | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { --inner: calc(var(--radius-control) - 1px); margin: var(--inner); } }"}             | ${["feldspur/named-lengths"]}
    ${"a calculation of names only"}         | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { --inner: calc(var(--radius-control) - var(--hairline)); margin: var(--inner); } }"} | ${[]}
    ${"looks before layout"}                 | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { user-select: none; display: block; } }"}                                            | ${["order/properties-order"]}
    ${"a variable below a property"}         | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { margin: var(--gap); --gap: 1ch; } }"}                                               | ${["order/order"]}
    ${"a property below a nested selector"}  | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { & .label { margin: 0; } margin: 0; } }"}                                            | ${["order/order"]}
    ${"a comment in translated German"}      | ${"ui/Tab.module.css"}    | ${"@layer ui { .tab { /* Lies at the foot. */ margin: 0; } }"}                                            | ${["feldspur/comment-words"]}
    ${"the tokens may write values out"}     | ${"styles/tokens.css"}    | ${":root { --accent: #a4441f; --text-body: 14.5px; --motion: 150ms; }"}                                   | ${[]}
  `("$scenario", async ({ file, code, rules }) => {
    expect(await getFiredRules(file, code)).toEqual(rules);
  });
});

describe("Empty lines in a block", () => {
  it.each`
    scenario                                  | given                                                   | fixed
    ${"variables, then a property"}           | ${["--gap: 1ch;", "gap: 0;"]}                           | ${["--gap: 1ch;", "", "gap: 0;"]}
    ${"a comment above the property"}         | ${["--gap: 1ch;", "/* Why. */", "gap: 0;"]}             | ${["--gap: 1ch;", "", "/* Why. */", "gap: 0;"]}
    ${"a comment beside the variable"}        | ${["--gap: 1ch; /* Why. */", "gap: 0;"]}                | ${["--gap: 1ch; /* Why. */", "", "gap: 0;"]}
    ${"an empty line among properties"}       | ${["gap: 0;", "", "margin: 0;"]}                        | ${["gap: 0;", "margin: 0;"]}
    ${"the same above a comment"}             | ${["gap: 0;", "", "/* Why. */", "margin: 0;"]}          | ${["gap: 0;", "/* Why. */", "margin: 0;"]}
    ${"a variable sorted to the top"}         | ${["gap: 0;", "/* Why. */", "margin: 0;", "--a: 1ch;"]} | ${["--a: 1ch;", "", "gap: 0;", "/* Why. */", "margin: 0;"]}
    ${"empty lines among variables may stay"} | ${["--a: 1ch;", "", "--b: 2ch;", "", "gap: 0;"]}        | ${["--a: 1ch;", "", "--b: 2ch;", "", "gap: 0;"]}
  `("$scenario", async ({ given, fixed }) => {
    const codeFilename = join(RENDERER, "styles/base.css");
    const { code } = await stylelint.lint({ code: writeBlock(given), codeFilename, config, fix: true });
    expect(code).toBe(writeBlock(fixed));
  });
});

/** A rule with these lines in its block. */
function writeBlock(lines: string[]): string {
  return ["body {", ...lines.map((line) => (line ? `  ${line}` : "")), "}", ""].join("\n");
}

/** Names of the rules that fire on this stylesheet, sorted. */
async function getFiredRules(file: string, code: string): Promise<string[]> {
  const { results } = await stylelint.lint({ code, codeFilename: join(RENDERER, file), config });
  return results.flatMap((result) => result.warnings.map((warning) => warning.rule)).sort();
}
