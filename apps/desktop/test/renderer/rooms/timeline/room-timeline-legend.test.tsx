// @vitest-environment happy-dom
/**
 * Room “Zeitachse” (`apps/desktop/src/renderer/rooms/timeline`): the legend names the contradiction, the axis hangs its
 * sign at the file concerned, and the footer of the legend leads on to the handbook, through the help's command,
 * without the room knowing the shell.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { click, closeApps, openApp } from "../../shell/shell-app.tsx";

afterEach(closeApps);

describe("legend of the time axis", () => {
  it("names the contradiction between two pieces of time evidence and where it is settled", async () => {
    await openApp(`/session/${SESSION_ID}/timeline`, PROJECT, { getSession: async () => SESSION_VIEW });
    const legendTerms = [...document.querySelectorAll<HTMLElement>("main dialog dt")];
    const conflictTerm = legendTerms.find((legendTerm) => legendTerm.textContent === "Widerspruch");
    expect(conflictTerm?.nextElementSibling?.textContent).toBe(
      "Zwei Zeitbelege nennen verschiedene Uhrzeiten. Steht unter „Zu entscheiden“.",
    );
  });

  it("hangs the legend's sign for a contradiction at the file on the axis whose contradiction is open, and names it", async () => {
    // Given: V-03, whose metadata and file name give different times; nothing is decided yet
    await openApp(`/session/${SESSION_ID}/timeline`, PROJECT, { getSession: async () => SESSION_VIEW });
    const getAxisItem = (sourceId: string) => document.querySelector<HTMLElement>(`main [data-item-id="${sourceId}"]`)!;

    // Then: the file carries the same sign beside it, and its name says what the sign means
    const conflictItem = getAxisItem("v3");
    expect(conflictItem.getAttribute("aria-label")).toBe(
      "V-03, PXL_20260914_102412.mp4, 10:24:12 bis 10:31:40, Widerspruch zwischen Zeitbelegen",
    );
    const axisSign = conflictItem.nextElementSibling!.querySelector("i")!;
    expect(axisSign.className).toBe(
      [...document.querySelectorAll<HTMLElement>("main dialog dt")]
        .find((legendTerm) => legendTerm.textContent === "Widerspruch")!
        .querySelector("i")!.className,
    );
    // And: a file without a contradiction carries none
    const otherItem = getAxisItem("v2");
    expect(otherItem.getAttribute("aria-label")).not.toContain("Widerspruch");
    expect(otherItem.nextElementSibling?.querySelector("i") ?? null).toBeNull();
  });

  it("carries no sign once the contradiction is decided", async () => {
    // Given: the same session with the contradiction of V-03 decided
    const decidedView = {
      ...SESSION_VIEW,
      sources: SESSION_VIEW.sources.map((source) =>
        source.id === "v3" ? { ...source, conflict: { ...source.conflict, state: "decided" as const } } : source,
      ),
    };

    // When
    await openApp(`/session/${SESSION_ID}/timeline`, PROJECT, { getSession: async () => decidedView });

    // Then
    const decidedItem = document.querySelector<HTMLElement>('main [data-item-id="v3"]')!;
    expect(decidedItem.getAttribute("aria-label")).toBe("V-03, PXL_20260914_102412.mp4, 10:24:12 bis 10:31:40");
  });

  it("opens the handbook at the section on the time axis from its footer", async () => {
    // Given
    const openCitationLink = vi.fn(async () => {});
    await openApp(`/session/${SESSION_ID}/timeline`, PROJECT, {
      getSession: async () => SESSION_VIEW,
      openCitationLink,
    });
    const legend = document.querySelector<HTMLElement>("main dialog")!;
    const link = [...legend.querySelectorAll("button")].find(
      (button) => button.textContent === "Handbuch, Abschnitt Zeitachse",
    )!;

    // When
    await click(link);

    // Then
    expect(legend.querySelector("p")?.textContent).toBe("Mehr dazu im Handbuch, Abschnitt Zeitachse.");
    expect(openCitationLink).toHaveBeenCalledWith("https://purl.archive.org/feldspur#sec-abgleichen");
  });
});
