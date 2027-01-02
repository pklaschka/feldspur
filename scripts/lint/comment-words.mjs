/**
 * Words that comments in the code do not use, because they are German taken word for word (AGENTS.md, “Auf Englisch
 * denken”). `feldspur/comment-words` reports them: in TypeScript as a rule of `feldspur.mjs`, in stylesheets as one of
 * `stylelint-feldspur.mjs`. What is quoted, in backticks or in “…”, is left out, so a comment can still name them.
 *
 * When Zuri turns down another word in a comment, it gets a line here in the same PR.
 */

/**
 * The words with what to write instead. Each pattern leaves out the common English uses of its word, such as “stands
 * for” or “lay out”.
 */
const COMMENT_WORDS = [
  {
    pattern: /\b(?:hears|hear of)\b/i,
    advice: "code “listens to”, “receives” or “is told”; for a person, “is heard” or “is read out”",
  },
  {
    pattern: /\b(?:stand|stands|stood)\b(?!-| (?:for|in for|out|alone|by)\b)/i,
    advice: "“is”, or what exactly happens: “is shown”, “is stored”, “is written”, “stops at”",
  },
  {
    pattern: /\b(?:lie|lies)\b|\blay\b(?! (?:out|down|over)\b)/i,
    advice: "“is”, or what exactly is meant: “is stored in”, “falls in”, “is placed at”",
  },
  { pattern: /\banew\b/i, advice: "“again”, or a verb that says it: “recreate”, “reload”, “from scratch”" },
  {
    pattern: /\bof more,?(?: only)? the\b/i,
    advice: "“for more, only the first and the last”, or an example of each case",
  },
  { pattern: /\bfoot\b/i, advice: "“footer”, or “at the bottom of” where only the position is meant" },
  {
    pattern: /\b(?:a|an|the|its|this|that|old|new) medium\b(?! (?:size|value|volume|level|length|width)\b)/i,
    advice: "“media element”, as the element is called in the code",
  },
];

/**
 * Finds the first word of `COMMENT_WORDS` in a comment.
 *
 * @param commentText The comment as the parser gives it, without its delimiters; line breaks and leading `*` are fine.
 * @returns The message for the report; `null` when the wording is fine.
 * @example
 * findCommentWordProblem("The file lies in the folder.") // "“lies” is German taken word for word: write “is”, …"
 * findCommentWordProblem("UTC stands for the time zone.") // null
 * findCommentWordProblem("Says “lies” in quotes.") // null
 */
export function findCommentWordProblem(commentText) {
  const unquotedText = commentText
    .replace(/\n\s*\*?/g, " ")
    .replace(/`[^`]*`|“[^”]*”|„[^“”]*[“”]|"[^"]*"/g, "“…”")
    .replace(/\s+/g, " ");
  for (const { pattern, advice } of COMMENT_WORDS) {
    const word = unquotedText.match(pattern)?.[0];
    if (word)
      return `“${word}” is German taken word for word: write ${advice} (AGENTS.md, “Auf Englisch denken”; scripts/lint/comment-words.mjs).`;
  }
  return null;
}
