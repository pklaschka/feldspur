// @vitest-environment happy-dom
/**
 * The draft of a field that saves when it is left (`apps/desktop/src/renderer/session/useDraft.ts`): what is typed
 * is not lost to a slow or failed save.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { useDraft } from "../../../src/renderer/session/index.ts";
import { interact, mount } from "../ui/ui-render.tsx";

let unmountField = () => {};
afterEach(() => unmountField());

describe("the draft of a field", () => {
  it("is saved once while the save is on its way", async () => {
    const save = vi.fn(() => new Promise(() => {}));
    const field = await mountField("Lageplan", save);
    await field.typeOn();
    await field.save();
    await field.save();
    expect(save).toHaveBeenCalledExactlyOnceWith("Lageplan!");
  });

  it("can be saved again unchanged after a save failed", async () => {
    const save = vi.fn((_text: string): Promise<unknown> => Promise.reject(new TypeError("disk full")));
    const field = await mountField("Lageplan", save);
    await field.typeOn();
    await field.save();
    await field.save();
    expect(save.mock.calls).toEqual([["Lageplan!"], ["Lageplan!"]]);
    expect(field.getDraft()).toBe("Lageplan!");
  });

  it("keeps what is typed on while the save is on its way", async () => {
    const field = await mountField("Lageplan", async () => {});
    // Given: “Lageplan!” is sent and one types on
    await field.typeOn();
    await field.save();
    await field.typeOn();
    // When: the project answers with what was sent
    await field.showSavedText("Lageplan!");
    // Then: the field keeps the newer text
    expect(field.getDraft()).toBe("Lageplan!!");
  });

  it("gives way to a value changed elsewhere, also when it is one that was sent before", async () => {
    const field = await mountField("Lageplan", async () => {});
    await field.typeOn();
    await field.save();
    await field.showSavedText("Lageplan!");
    // When: undone and redone, then the field follows
    await field.showSavedText("Lageplan");
    expect(field.getDraft()).toBe("Lageplan");
    await field.showSavedText("Lageplan!");
    expect(field.getDraft()).toBe("Lageplan!");
  });
});

/** A field with the hook, saving its text on “Save”. */
function DraftField(props: { savedText: string; save: (text: string) => Promise<unknown> }) {
  const [draft, changeDraft, , saveOnce] = useDraft(props.savedText);
  return (
    <>
      <output>{draft}</output>
      <button onClick={() => changeDraft(`${draft}!`)}>Type on</button>
      <button onClick={() => saveOnce(draft, () => props.save(draft))}>Save</button>
    </>
  );
}

async function mountField(savedText: string, save: (text: string) => Promise<unknown>) {
  const { host, update, unmount } = await mount(<DraftField savedText={savedText} save={save} />);
  unmountField = unmount;
  const [typeOnButton, saveButton] = host.querySelectorAll("button");
  return {
    getDraft: () => host.querySelector("output")!.textContent,
    typeOn: () => interact(() => typeOnButton!.click()),
    save: () => interact(() => saveButton!.click()),
    showSavedText: (nextSavedText: string) => update(<DraftField savedText={nextSavedText} save={save} />),
  };
}
