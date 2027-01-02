/**
 * Look of the viewer: one look for the exported HTML file and for the room “Vorschau” (preview) of the app, which
 * shows the same skeleton in a frame. Both take `VIEWER_CSS` from here; nothing else styles the viewer.
 *
 * Two cascade layers. `skeleton` (`skeleton.css`) holds what the skeleton needs to work at all: how its parts are laid
 * out, what the script switches via `data-` attributes and variables (`--font-scale`, `--zoom-offset`, `--zoom-width`,
 * `--label-width`, `--track-width`), and the dialogs. `design` (`style/*.css`) lays the approved design over it
 * (`docs/redesign/entwurf/mock.html?s=vorschau`, `?s=vorschau-kontext`): a later layer wins whatever the specificity,
 * so a plain selector there restyles any part. (`!important` runs the other way round.)
 *
 * The values come from the app's tokens (`apps/desktop/src/renderer/styles/tokens.css`). The app's frame loads that
 * file itself; the HTML file carries a copy (`tokens.css` here, kept equal by a test) as
 * `STANDALONE_VIEWER_TOKENS_CSS`. Both are outside the layers.
 *
 * What only one of the two shows hangs on `data-viewer-variant` at the root (`standalone` or `embedded`): the head with
 * title, day and place, the hint for a missing video, one column on a phone, print (`style/standalone.css`).
 */
import SKELETON_CSS from "./skeleton.css?raw";
import COLUMNS_CSS from "./style/columns.css?raw";
import CONTEXT_CSS from "./style/context.css?raw";
import GROUND_CSS from "./style/ground.css?raw";
import LINE_PICTURES_CSS from "./style/linePictures.css?raw";
import PLAYBACK_ACTION_SIGN_CSS from "./style/playbackActionSign.css?raw";
import PLAYBACK_BAR_CSS from "./style/playbackBar.css?raw";
import SESSION_TRANSCRIPT_BAR_CSS from "./style/sessionTranscriptBar.css?raw";
import STAGE_TAGS_CSS from "./style/stageTags.css?raw";
import STANDALONE_CSS from "./style/standalone.css?raw";
import TIMELINE_CSS from "./style/timeline.css?raw";
import TIMELINE_MARKS_CSS from "./style/timelineMarks.css?raw";
import TOOLTIPS_CSS from "./style/tooltips.css?raw";
import TRANSCRIPT_LINES_CSS from "./style/transcriptLines.css?raw";
import TOKENS_CSS from "./tokens.css?raw";

/** The files of the layer `design`, in the order of the cascade. */
const DESIGN_CSS_FILES = [
  GROUND_CSS,
  COLUMNS_CSS,
  STAGE_TAGS_CSS,
  PLAYBACK_ACTION_SIGN_CSS,
  PLAYBACK_BAR_CSS,
  TIMELINE_CSS,
  TIMELINE_MARKS_CSS,
  SESSION_TRANSCRIPT_BAR_CSS,
  TRANSCRIPT_LINES_CSS,
  LINE_PICTURES_CSS,
  CONTEXT_CSS,
  TOOLTIPS_CSS,
  STANDALONE_CSS,
];

/** The rules of the viewer, both layers; the tokens they name are not in it. */
export const VIEWER_CSS = compactCSS(
  `@layer skeleton, design;\n@layer skeleton {\n${SKELETON_CSS}\n}\n${DESIGN_CSS_FILES.join("\n")}`,
);

/** What the app's tokens call the dark colors: the body of this block is taken over. */
const DARK_TOKENS_PATTERN = /@media \(prefers-color-scheme: dark\) \{\s*:root \{([\s\S]*?)\}\s*\}/;

/** The first block of the app's tokens: every value, with the light colors. */
const LIGHT_TOKENS_PATTERN = /^:root \{([\s\S]*?)^\}/m;

/** The tokens as the HTML file carries them, before `VIEWER_CSS`. */
export const STANDALONE_VIEWER_TOKENS_CSS = formatStandaloneTokensCSS();

/**
 * The tokens for the HTML file. Two things differ from the app: the dark colors also follow the choice in the menu
 * “Ansicht” (`data-theme` at the root, set by the script), and the fonts are the fixed cuts the file embeds
 * (`fonts.ts`) instead of the app's variable ones.
 */
function formatStandaloneTokensCSS(): string {
  const darkTokens = DARK_TOKENS_PATTERN.exec(TOKENS_CSS)?.[1];
  if (darkTokens === undefined) throw new Error("tokens.css: no block for the dark color scheme");
  const tokensFollowingChoice = TOKENS_CSS.replace(
    DARK_TOKENS_PATTERN,
    `@media (prefers-color-scheme: dark) {\n:root:not([data-theme="light"]) {${darkTokens}}\n}\n` +
      `:root[data-theme="dark"] {${darkTokens}}`,
  );
  // On paper always the light colors, whatever the system or the menu says: dark ones would print pale on white.
  const lightTokens = LIGHT_TOKENS_PATTERN.exec(TOKENS_CSS)?.[1];
  if (lightTokens === undefined) throw new Error("tokens.css: no block for the light color scheme");
  const darkTokenNames = new Set(getDeclarations(darkTokens).map(getDeclaredName));
  const lightTokensForPaper = getDeclarations(lightTokens)
    .filter((declaration) => darkTokenNames.has(getDeclaredName(declaration)))
    .join(";\n");
  return compactCSS(`${tokensFollowingChoice}
@media print {\n:root:root {\n${lightTokensForPaper};\n}\n}
:root {
  --font-ui: "Source Sans 3", system-ui, -apple-system, "Segoe UI", sans-serif;
  --font-reading: "Source Serif 4", Charter, Georgia, serif;
}`);
}

/**
 * Takes out of a stylesheet what only its writers read: comments, indentation, line breaks and the space behind a
 * property's colon. Every exported file carries the text. No rule of the viewer holds a comment sign inside a string.
 */
function compactCSS(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((line) => line.trim().replace(/^([a-z-]+): /, "$1:"))
    .filter(Boolean)
    .map((line) => (/[{};,]$/.test(line) ? line : `${line} `))
    .join("");
}

/** The declarations of a block, “name: value” each, without the comments between them. */
function getDeclarations(block: string): string[] {
  return block
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split(";")
    .map((declaration) => declaration.trim())
    .filter(Boolean);
}

/** The property a declaration sets. */
function getDeclaredName(declaration: string): string {
  return declaration.slice(0, declaration.indexOf(":")).trim();
}
