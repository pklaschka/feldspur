/**
 * “Im Finder zeigen” (named by the operating system, `getShowInFolderLabel`) for a file of the session: as a menu entry
 * where the file has a menu, otherwise as a button with only an icon. Both are here because they differ only in looks.
 */
import { useLingui } from "@lingui/react";
import { getShowInFolderLabel } from "../commands/index.ts";
import { useErrorToast } from "../errors/index.ts";
import { IconButton, MenuItem } from "../ui/index.ts";
import { useShowSourceInFolderMutation } from "./useShowSourceInFolderMutation.ts";

/** Properties of `ShowSourceInFolderMenuItem` and `ShowSourceInFolderButton`. */
export interface ShowSourceInFolderProps {
  sessionId: string;
  /** The file whose original is shown. */
  sourceId: string;
}

/**
 * The entry in a file's menu that shows its original, marked, in the system's file manager. It is there for a missing
 * original too: a message then says where the file was and how to choose it again. Not for a menu within a dialog,
 * where messages wait.
 */
export function ShowSourceInFolderMenuItem(props: ShowSourceInFolderProps) {
  const { i18n } = useLingui();
  const showSourceInFolder = useShowSourceInFolderFunction(props);
  return <MenuItem onSelect={showSourceInFolder}>{i18n._(getShowInFolderLabel())}</MenuItem>;
}

/**
 * The quiet button with a folder that shows a file's original, marked, in the system's file manager; for a view that
 * names the file and has no menu for it. It is there for a missing original too: a message then says where the file was
 * and how to choose it again. Not for a dialog, where messages wait.
 *
 * @param props.className Class for the button, such as its place at the end of a line.
 */
export function ShowSourceInFolderButton(props: ShowSourceInFolderProps & { className?: string }) {
  const { i18n } = useLingui();
  const showSourceInFolder = useShowSourceInFolderFunction(props);
  return (
    <IconButton
      icon="folder"
      size="sm"
      className={props.className}
      label={i18n._(getShowInFolderLabel())}
      onClick={showSourceInFolder}
    />
  );
}

/** Gives the function that shows the file in the file manager, and in a message why that failed. */
function useShowSourceInFolderFunction({ sessionId, sourceId }: ShowSourceInFolderProps): () => void {
  const showErrorToast = useErrorToast();
  const showSourceInFolderMutation = useShowSourceInFolderMutation(sessionId);
  return () => showSourceInFolderMutation.mutate(sourceId, { onError: showErrorToast });
}
