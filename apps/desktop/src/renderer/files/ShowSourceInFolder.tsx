/**
 * “Im Finder zeigen” (the label depends on the operating system, `getShowInFolderLabel`) for a file of the session: a
 * menu entry where the file has a menu, otherwise an icon button.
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
 * The entry in a file's menu that shows its original in the system's file manager. It is also offered for a missing
 * original: a message then says where the file was and how to choose it again. Do not use it inside a dialog, because
 * messages are held back until the dialog closes.
 */
export function ShowSourceInFolderMenuItem(props: ShowSourceInFolderProps) {
  const { i18n } = useLingui();
  const showSourceInFolder = useShowSourceInFolderFunction(props);
  return <MenuItem onSelect={showSourceInFolder}>{i18n._(getShowInFolderLabel())}</MenuItem>;
}

/**
 * The icon button that shows a file's original in the system's file manager, for views that name the file but have no
 * menu for it. It behaves like `ShowSourceInFolderMenuItem`, so do not use it inside a dialog either.
 *
 * @param props.className Class for the button, such as for its position at the end of a line.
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

/** Returns a function that shows the file in the file manager, and a message if that fails. */
function useShowSourceInFolderFunction({ sessionId, sourceId }: ShowSourceInFolderProps): () => void {
  const showErrorToast = useErrorToast();
  const showSourceInFolderMutation = useShowSourceInFolderMutation(sessionId);
  return () => showSourceInFolderMutation.mutate(sourceId, { onError: showErrorToast });
}
