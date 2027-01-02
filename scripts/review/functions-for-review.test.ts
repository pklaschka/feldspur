/** The list of functions that could be in a model (`functions-for-review.ts`): what it finds in a file and in a diff. */
import { describe, expect, it } from "vite-plus/test";
import { createSimilarFunctionSearch, getChangedLineNumbers, getFunctions } from "./functions-for-review.ts";

const FILE_LABELS = `/** Lists labels for the name of a step. */
function formatFileLabels(store: ProjectStore, sourceIds: readonly string[]): string {
  const fileLabels = sourceIds.map((sourceId) => store.getSource(sourceId).label);
  return fileLabels.length <= 2 ? fileLabels.join(", ") : \`\${fileLabels[0]} bis \${fileLabels.at(-1)}\`;
}
`;

const RECORDING_LABELS = `import { LIMIT } from "./limit.ts";

export function formatRecordingLabels(recordings: readonly SourceView[]): string {
  const labels = recordings.map((recording) => recording.label);
  return labels.length <= LIMIT ? labels.join(", ") : \`\${labels[0]} bis \${labels.at(-1)}\`;
}

function toPercent(fraction: number) {
  return Math.round(fraction * 100);
}
`;

describe("Functions for the review", () => {
  it("finds the functions of a file with their lines and the comment above", () => {
    const [fileLabels] = getFunctions("labels.ts", FILE_LABELS);
    expect(fileLabels).toMatchObject({ name: "formatFileLabels", startLineNumber: 2, endLineNumber: 5 });
    expect(fileLabels!.comment).toBe("/** Lists labels for the name of a step. */");
    expect(getFunctions("recordings.ts", RECORDING_LABELS).map(({ name }) => name)).toEqual([
      "formatRecordingLabels",
      "toPercent",
    ]);
  });

  it("reads the changed lines of each file from a diff, none where lines were only removed", () => {
    const diff = `--- a/one.ts\n+++ b/one.ts\n@@ -1 +1,2 @@ x\n@@ -9,2 +10,0 @@\n--- a/two.ts\n+++ b/two.ts\n@@ -3 +4 @@\n`;
    const changedLineNumbers = getChangedLineNumbers(diff);
    expect([...changedLineNumbers.get("one.ts")!]).toEqual([1, 2]);
    expect([...changedLineNumbers.get("two.ts")!]).toEqual([4]);
  });

  it("finds the function elsewhere that does nearly the same, and not the function itself", () => {
    const codeFunctions = [
      ...getFunctions("labels.ts", FILE_LABELS),
      ...getFunctions("recordings.ts", RECORDING_LABELS),
      ...getFunctions("other.ts", "function isOpen(door: Door) { return door.open; }"),
    ];
    const similarFunctions = createSimilarFunctionSearch(codeFunctions)(codeFunctions[0]!);
    expect(similarFunctions.map(({ codeFunction }) => codeFunction.name)).toEqual(["formatRecordingLabels"]);
  });
});
