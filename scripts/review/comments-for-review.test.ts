import { describe, expect, it } from "vite-plus/test";
import { getComments, getCommentsForReview } from "./comments-for-review.ts";

describe("Comments for the review", () => {
  it("finds line comments, doc comments and comments beside code, but no text that only looks like one", () => {
    const code = `// One\n// two.\nrun("// no comment"); /* Three. */\n/**\n * Four\n * five.\n */\nstop();\n`;
    expect(getComments({ path: "run.ts", code })).toEqual([
      { path: "run.ts", lineNumber: 1, commentText: "One\ntwo." },
      { path: "run.ts", lineNumber: 3, commentText: "Three." },
      { path: "run.ts", lineNumber: 4, commentText: "Four\nfive." },
    ]);
  });

  it("finds the comments of a stylesheet", () => {
    const code = ".tab {\n  /* Why. */\n  margin: 0;\n}\n";
    expect(getComments({ path: "Tab.css", code })).toEqual([{ path: "Tab.css", lineNumber: 2, commentText: "Why." }]);
  });

  it("lists a new wording, but not a comment that only moved or was wrapped differently", () => {
    const baseFile = { path: "old.ts", code: "// Starts the\n// player.\nstart();\n// The old wording.\nstop();\n" };
    const changedFile = { path: "new.ts", code: "// The new wording.\nstop();\n// Starts the player.\nstart();\n" };
    expect(getCommentsForReview([baseFile], [changedFile])).toEqual([
      { path: "new.ts", lineNumber: 1, commentText: "The new wording." },
    ]);
  });
});
