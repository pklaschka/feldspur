// @vitest-environment happy-dom
/**
 * Room “Zeitachse” (`apps/desktop/src/renderer/rooms/timeline`): the foot of the legend leads on to the handbook,
 * through the help's command, without the room knowing the shell.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { click, closeApps, openApp } from "./shell-app.tsx";

afterEach(closeApps);

describe("legend of the time axis", () => {
  it("opens the handbook at the section on the time axis from its foot", async () => {
    // Given
    const openCitationLink = vi.fn(async () => {});
    await openApp(`/session/${SESSION_ID}/timeline`, PROJECT, {
      getSession: async () => VIEW as SessionView,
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
