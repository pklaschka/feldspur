/**
 * Stylelint rules for Feldspur's stylesheets (`apps/desktop/src/renderer`), the counterpart of `feldspur.mjs` for
 * CSS. Included in `stylelint.config.mjs`, explained in `apps/desktop/src/renderer/README.md`, tested in
 * `scripts/lint/stylelint-feldspur.test.ts`.
 *
 * - `feldspur/known-tokens`: a `var(--name)` names a variable from `styles/tokens.css` or one the file sets itself.
 * - `feldspur/module-shape`: a CSS Module stands in its layer, has a class named after its building block, no class
 *   repeats that name as a prefix, and no element needs two classes.
 * - `feldspur/named-lengths`: a length in a CSS Module is a variable with a name, either a token or one the module
 *   sets at the top of its rule; only the hairline `1px` and zero stay written out, and a calculation combines names
 *   only.
 */
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import stylelint from "stylelint";

const TOKENS = new URL("../../apps/desktop/src/renderer/styles/tokens.css", import.meta.url);
const DECLARED = /(--[\w-]+)\s*:/g;
const USED = /var\(\s*(--[\w-]+)/g;

let tokens;
/** Names of all variables `tokens.css` declares; read once per run. */
function knownTokens() {
  tokens ??= new Set([...readFileSync(TOKENS, "utf8").matchAll(DECLARED)].map((match) => match[1]));
  return tokens;
}

const knownTokensRule = "feldspur/known-tokens";
const knownTokensMessages = stylelint.utils.ruleMessages(knownTokensRule, {
  unknown: (name) =>
    `Unknown variable ${name}. A value the design fixes is a token in styles/tokens.css; a variable only this file ` +
    `needs must be set in this file. A misspelt name would silently fall back to nothing.`,
});

/** Reports `var(--x)` where `--x` is neither a token nor set anywhere in the same file. */
const knownTokensPlugin = stylelint.createPlugin(knownTokensRule, (on) => (root, result) => {
  if (!on) return;
  const own = new Set();
  root.walkDecls(/^--/, (decl) => own.add(decl.prop));
  root.walkAtRules("property", (rule) => own.add(rule.params.trim()));
  root.walkDecls((decl) => {
    for (const [, name] of decl.value.matchAll(USED)) {
      if (own.has(name) || knownTokens().has(name)) continue;
      stylelint.utils.report({
        result,
        ruleName: knownTokensRule,
        node: decl,
        message: knownTokensMessages.unknown(name),
      });
    }
  });
});
knownTokensPlugin.rule.ruleName = knownTokensRule;
knownTokensPlugin.rule.messages = knownTokensMessages;

const CLASS = /\.(-?[_a-zA-Z][\w-]*)/g;

/** The class every module must have: the file's name with a small first letter (`HitList.module.css` → `hitList`). */
export function mainClassOf(file) {
  const name = basename(file).replace(/\.module\.css$/, "");
  return name.charAt(0).toLowerCase() + name.slice(1);
}

/** The layer a module belongs to: building blocks in `ui`, everything else (pages, frame, rooms) in `app`. */
export function layerOf(file) {
  return file.replaceAll("\\", "/").includes("/renderer/ui/") ? "ui" : "app";
}

const moduleShapeRule = "feldspur/module-shape";
const moduleShapeMessages = stylelint.utils.ruleMessages(moduleShapeRule, {
  layer: (layer) =>
    `Everything in this module belongs inside \`@layer ${layer} { … }\`. Without its layer a rule would win over ` +
    `every layered one, and a page could no longer adjust a building block without raising the specificity.`,
  main: (name) =>
    `This module has no class \`.${name}\`. The file is the block: its outermost element carries the class named ` +
    `after it, the parts are named after their role (\`.label\`, \`.row\`).`,
  prefix: (name, main) =>
    `\`.${name}\` repeats the name of its module. The file already says which block this is: name the part after ` +
    `its role (\`.${name.charAt(main.length).toLowerCase()}${name.slice(main.length + 1)}\`).`,
  compound: () =>
    "Two classes on one element. A class says what the element is; a variant or state is an attribute " +
    "(`data-variant`, `aria-current`, `:disabled`), so what assistive technology hears and what the eye sees " +
    "have one source.",
});

/** A class joined to another class or to the nesting selector: `.a.b`, `&.b`. */
const COMPOUND = /(?:&|\.[\w-]+)\.[_a-zA-Z]/;

/** Checks layer, main class, prefixes and compound classes of a `*.module.css`. */
const moduleShapePlugin = stylelint.createPlugin(moduleShapeRule, (on) => (root, result) => {
  const file = root.source?.input.file;
  if (!on || !file?.endsWith(".module.css")) return;
  const report = (node, message) => stylelint.utils.report({ result, ruleName: moduleShapeRule, node, message });
  const layer = layerOf(file);
  const main = mainClassOf(file);
  for (const node of root.nodes) {
    if (node.type === "comment") continue;
    if (node.type === "atrule" && node.name === "layer" && node.params.trim() === layer) continue;
    report(node, moduleShapeMessages.layer(layer));
  }
  let hasMain = false;
  root.walkRules((rule) => {
    if (COMPOUND.test(rule.selector)) report(rule, moduleShapeMessages.compound());
    for (const [, name] of rule.selector.matchAll(CLASS)) {
      if (name === main) hasMain = true;
      else if (name.startsWith(main) && /[A-Z]/.test(name.charAt(main.length)))
        report(rule, moduleShapeMessages.prefix(name, main));
    }
  });
  if (!hasMain) report(root, moduleShapeMessages.main(main));
});
moduleShapePlugin.rule.ruleName = moduleShapeRule;
moduleShapePlugin.rule.messages = moduleShapeMessages;

/**
 * A length written out (`12px`, `4.25rem`, `70vh`). Not counted: `em`, which scale with the text
 * (`letter-spacing: 0.01em`); zero, the hairline and the whole window are let through by `mayStay`.
 */
const LENGTH = /(?<![\w.#-])-?(\d*\.?\d+)(px|rem|ch|vh|vw|vb|vi)\b/g;

/** Whether a written length may stay: zero, the hairline of a border or a press, or the whole window (`100vw`). */
const mayStay = (number, unit) =>
  Number(number) === 0 || (number === "1" && unit === "px") || (number === "100" && unit.startsWith("v"));

const namedLengthsRule = "feldspur/named-lengths";
const namedLengthsMessages = stylelint.utils.ruleMessages(namedLengthsRule, {
  raw: (length) =>
    `\`${length}\` written out. A measure gets a name that says what it is: a token from styles/tokens.css if the ` +
    `design fixes it, otherwise a variable at the top of this module's rule (\`--thumb: 16px;\`), so a reader sees ` +
    `what the number stands for and which measures belong together.`,
  computed: (length) =>
    `\`${length}\` inside a calculation. A value written out is a plain declaration with a name ` +
    `(\`--border: var(--hairline);\`, \`--gap: 6px;\`); a calculation then combines names only, so it reads as what ` +
    `it means (\`calc(var(--head-line) + var(--border))\`).`,
});

/** A value that computes: there every length is a name, the hairline included. */
const COMPUTES = /\b(calc|clamp|min|max)\(/;

/** Reports lengths written out in a CSS Module's declarations; setting a named variable is where they belong. */
const namedLengthsPlugin = stylelint.createPlugin(namedLengthsRule, (on) => (root, result) => {
  const file = root.source?.input.file;
  if (!on || !file?.endsWith(".module.css")) return;
  root.walkDecls((decl) => {
    if (decl.parent?.type === "atrule" && decl.parent.name === "property") return;
    const computes = COMPUTES.test(decl.value);
    // Setting a variable is where a written length belongs, unless the variable is itself computed.
    if (decl.prop.startsWith("--") && !computes) return;
    for (const [length, number, unit] of decl.value.matchAll(LENGTH)) {
      const hairline = number === "1" && unit === "px";
      if (mayStay(number, unit) && !(computes && hairline)) continue;
      const message = computes ? namedLengthsMessages.computed(length) : namedLengthsMessages.raw(length);
      stylelint.utils.report({ result, ruleName: namedLengthsRule, node: decl, message });
    }
  });
});
namedLengthsPlugin.rule.ruleName = namedLengthsRule;
namedLengthsPlugin.rule.messages = namedLengthsMessages;

export default [knownTokensPlugin, moduleShapePlugin, namedLengthsPlugin];
