// @vitest-environment happy-dom
/**
 * The name the developer tools show for a “…Trouble” component on Halloween (`ui/lightbox/troubleDisplayName.ts`): set on
 * October 31 only, and without a trace in what the component shows.
 */
import { afterEach, describe, expect, it } from "vite-plus/test";
import { LightboxTrouble, setTroubleDisplayNameOnHalloween } from "../../../src/renderer/ui/index.ts";
import { mount } from "./ui-render.tsx";

let unmount = () => {};
afterEach(() => unmount());

describe("the Halloween name of a “…Trouble” component", () => {
  it.each`
    plainDateString | displayName
    ${"2026-10-31"} | ${"DoubleDoubleToilAndTrouble"}
    ${"2027-10-31"} | ${"DoubleDoubleToilAndTrouble"}
    ${"2026-10-30"} | ${undefined}
    ${"2026-11-01"} | ${undefined}
    ${"2026-01-31"} | ${undefined}
  `("on $plainDateString is $displayName", ({ plainDateString, displayName }) => {
    function SomeTrouble() {
      return null;
    }
    setTroubleDisplayNameOnHalloween(SomeTrouble, Temporal.PlainDate.from(plainDateString));
    expect((SomeTrouble as { displayName?: string }).displayName).toBe(displayName);
    expect(SomeTrouble.name).toBe("SomeTrouble");
  });

  it("changes nothing of what the component shows", async () => {
    // Given: what the sentence of a lightbox looks like on any day
    const createTrouble = () => <LightboxTrouble heading="C0002.MP4 lässt sich nicht abspielen." />;
    const displayNameBefore = (LightboxTrouble as { displayName?: string }).displayName;
    const usual = await mount(createTrouble());
    const usualHtml = usual.host.innerHTML;
    usual.unmount();

    try {
      // When: it is Halloween
      setTroubleDisplayNameOnHalloween(LightboxTrouble, Temporal.PlainDate.from("2026-10-31"));
      const onHalloween = await mount(createTrouble());
      unmount = onHalloween.unmount;

      // Then: the developer tools get the other name, the page is the same
      expect((LightboxTrouble as { displayName?: string }).displayName).toBe("DoubleDoubleToilAndTrouble");
      expect(onHalloween.host.innerHTML).toBe(usualHtml);
    } finally {
      (LightboxTrouble as { displayName?: string }).displayName = displayNameBefore;
    }
  });
});
