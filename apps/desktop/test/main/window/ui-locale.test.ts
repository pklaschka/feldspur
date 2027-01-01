/**
 * The language Chromium starts in (`apps/desktop/src/main/window/ui-locale.ts`): native date fields write dates in it, so the
 * main process keeps the UI's language for the next start.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const appendSwitch = vi.fn();

let userData = "";

vi.mock("electron", () => ({ app: { getPath: () => userData, commandLine: { appendSwitch } } }));
const { applyRememberedUILocale, rememberUILocale } = await import("../../../src/main/window/ui-locale.ts");

beforeEach(() => {
  userData = mkdtempSync(join(tmpdir(), "feldspur-ui-locale-"));
  appendSwitch.mockClear();
});
afterEach(() => rmSync(userData, { recursive: true, force: true }));

describe("the language Chromium starts in", () => {
  it("is German before the UI ever said which language it shows", () => {
    applyRememberedUILocale();
    expect(appendSwitch).toHaveBeenCalledWith("lang", "de");
  });

  it("is the language the UI reported last", () => {
    // Given: the UI switched to English and back again, then to English
    rememberUILocale("en");
    rememberUILocale("de");
    rememberUILocale("en");
    // When: the app starts again
    applyRememberedUILocale();
    // Then: Chromium starts in English
    expect(appendSwitch).toHaveBeenCalledWith("lang", "en");
  });

  it.each`
    reported           | scenario
    ${"en-US; rm -rf"} | ${"something that is no language code"}
    ${""}              | ${"nothing"}
  `("stays as it was when the UI sends $scenario", ({ reported }) => {
    rememberUILocale("en");
    rememberUILocale(reported);
    applyRememberedUILocale();
    expect(appendSwitch).toHaveBeenCalledWith("lang", "en");
  });

  it("is German when the kept file cannot be read", () => {
    writeFileSync(join(userData, "sprache.json"), "{ not json");
    applyRememberedUILocale();
    expect(appendSwitch).toHaveBeenCalledWith("lang", "de");
  });
});
