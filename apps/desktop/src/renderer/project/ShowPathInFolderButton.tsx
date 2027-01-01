/**
 * The icon button at the end of a row that shows the row's file or folder in the system's file manager, for recent
 * projects, backups and the folders of originals. For the original of a file of the session, use
 * `ShowSourceInFolderButton` in `files`: the UI does not know its path.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { getShowInFolderLabel } from "../commands/index.ts";
import { useErrorToast } from "../errors/index.ts";
import { usePlatform } from "../platform/index.ts";
import { IconButton } from "../ui/index.ts";

/**
 * The button that shows a path in the system's file manager. If nothing exists there, a message says so.
 *
 * @param props.path A path as received from the main process, which rejects any other.
 * @param props.shownName What the row is about. It is added to the button's accessible name (“Im Finder zeigen:
 *   Otter”), or the buttons of all rows would have the same one.
 * @param props.onFailed Called when the path could not be shown: reload the list, which is probably out of date.
 */
export function ShowPathInFolderButton(props: { path: string; shownName: string; onFailed?: () => void }) {
  const { i18n, t } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const showInFolderMutation = useMutation({
    mutationFn: () => platform.showInFolder(props.path),
    onError: (error) => {
      showErrorToast(error);
      props.onFailed?.();
    },
  });
  const showInFolderLabel = i18n._(getShowInFolderLabel());
  const { shownName } = props;
  return (
    <IconButton
      icon="folder"
      size="sm"
      label={t({
        comment:
          "Name of a button with only an icon; {showInFolderLabel}: “Im Finder zeigen”, or what it is called on Windows and Linux, {shownName}: name of a project, date of a backup or path of a folder",
        message: `${showInFolderLabel}: ${shownName}`,
      })}
      onClick={() => showInFolderMutation.mutate()}
    />
  );
}
