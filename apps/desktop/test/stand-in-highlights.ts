/**
 * The browser's coloured text ranges (CSS Custom Highlight API), which the DOM stand-in lacks: it remembers what is
 * highlighted under which name. The viewer's search needs them.
 */
import { vi } from "vite-plus/test";

/** Puts the stand-in in place; `vi.unstubAllGlobals()` takes it away again. */
export function stubHighlights(): void {
  vi.stubGlobal(
    "Highlight",
    class extends Set<Range> {
      priority = 0;
      constructor(...ranges: Range[]) {
        super(ranges);
      }
    },
  );
  vi.stubGlobal("CSS", { highlights: new Map<string, Set<Range>>() });
}

/** The texts highlighted as `::highlight(name)`, in the order of the page. */
export function getHighlightedTexts(name: string): string[] {
  return [...((CSS.highlights as unknown as Map<string, Set<Range>>).get(name) ?? [])].map(String);
}
