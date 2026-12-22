/**
 * The way out of the room “Vorschau” to the place where something is edited or settled: the pencil at a line, “Uhr
 * abgleichen”, “Auf der Zeitachse prüfen”. The room is left so that the way back finds the same place.
 */
import { useNavigate, type NavigateOptions } from "@tanstack/react-router";
import { preview } from "./store.ts";

/**
 * Gives the function that leaves the room for another address of the app. Before the change it writes the place that
 * is seen into the room's own address (`?plainDateTimeMs=`, replacing the entry), so going back in the history
 * (Alt + ←) leads to this very place; the playing position itself is never written there while one watches. It also
 * notes that the room was left to edit: when it opens again, the focus goes to the current line.
 *
 * @returns `leaveToEdit(address)`; `address` in the shape the router's `navigate` takes (`editAddress.ts`).
 */
export function useLeaveToEditFunction(): (address: NavigateOptions) => void {
  const navigate = useNavigate();
  return (address) => {
    const leave = async () => {
      const { rememberedPreviewView } = preview.get();
      if (rememberedPreviewView)
        await navigate({
          to: ".",
          search: { plainDateTimeMs: rememberedPreviewView.positionPlainDateTimeMs },
          replace: true,
        });
      preview.send({ type: "leaveToEdit" });
      await navigate(address);
    };
    void leave();
  };
}
