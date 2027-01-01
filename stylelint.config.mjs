/**
 * Stylelint for the stylesheets of the UI (`apps/desktop/src/renderer`), run by `vp run check`. It enforces what the
 * CSS Modules of the UI are based on: values the design fixes are written out in `styles/tokens.css` only, classes are
 * named in camelCase after what they are, a module is in its layer. The rules and their reasons:
 * `apps/desktop/src/renderer/README.md`; the own rules: `scripts/lint/stylelint-feldspur.mjs`.
 */
import recessOrder from "stylelint-config-recess-order/groups";
import feldspur from "./scripts/lint/stylelint-feldspur.mjs";

/** A length or time written out, as opposed to a variable, a keyword, `0`, a percentage or a relative unit. */
const RAW_LENGTH = /\d(px|rem|pt)\b/;
const RAW_TIME = /\d(ms|s)\b/;
const COLOR_FUNCTIONS = ["rgb", "rgba", "hsl", "hsla", "hwb", "lab", "lch", "oklab", "oklch", "color"];

const whyToken = (what) =>
  `${what} written out. It comes from a variable in styles/tokens.css, so the design stays right in one place; ` +
  `if no variable fits, a new one belongs there.`;

export default {
  plugins: [...feldspur, "stylelint-order"],
  rules: {
    // Sound CSS.
    "block-no-empty": true,
    "declaration-block-no-duplicate-properties": true,
    "no-duplicate-selectors": true,
    "property-no-unknown": true,
    "unit-no-unknown": true,
    "selector-pseudo-class-no-unknown": [true, { ignorePseudoClasses: ["global"] }],
    "selector-pseudo-element-no-unknown": true,
    "max-nesting-depth": [4, { ignoreAtRules: ["layer", "media", "container", "supports", "starting-style"] }],
    "feldspur/known-tokens": true,
    // One order in every block, fixed by `vp run fix`: variables, then properties, then nested selectors.
    "order/order": ["custom-properties", "declarations", "rules"],
    // Recess sorts properties from layout to looks. It knows neither the descriptors of `@property` nor the newest
    // properties; those go last, by name.
    "order/properties-order": [
      [...recessOrder, { properties: ["syntax", "inherits", "initial-value"] }],
      { unspecified: "bottomAlphabetical" },
    ],
    // One empty line between variables and properties, none among the properties: sorting would carry it elsewhere.
    "feldspur/empty-lines": true,
    // Comments are written in English, not translated from German (AGENTS.md, “Auf Englisch denken”).
    "feldspur/comment-words": true,
  },
  overrides: [
    {
      // Everything but the tokens themselves: no value the design fixes is written out.
      files: ["**/*.css"],
      ignoreFiles: ["**/styles/tokens.css"],
      rules: {
        "color-no-hex": [true, { message: whyToken("Color") }],
        "color-named": ["never", { message: whyToken("Color") }],
        "function-disallowed-list": [COLOR_FUNCTIONS, { message: whyToken("Color") }],
        "declaration-property-value-disallowed-list": [
          {
            "font-size": [RAW_LENGTH],
            "/radius/": [RAW_LENGTH],
            "/^(transition|animation)(-duration|-delay)?$/": [RAW_TIME],
          },
          { message: whyToken("Font size, rounding or duration") },
        ],
      },
    },
    {
      files: ["**/*.module.css"],
      rules: {
        "selector-class-pattern": [
          "^[a-z][a-zA-Z0-9]*$",
          { message: "Class names are camelCase, so code reads `styles.hitList`. States and variants are attributes." },
        ],
        "declaration-property-value-allowed-list": [
          { "user-select": ["text", "none"] },
          {
            message:
              "The app's controls cannot be selected (styles/base.css). A module only opens content worth copying " +
              "(`text`: a path, a checksum, an error) or closes a control inside such content (`none`).",
          },
        ],
        "feldspur/module-shape": true,
        "feldspur/named-lengths": true,
      },
    },
  ],
};
