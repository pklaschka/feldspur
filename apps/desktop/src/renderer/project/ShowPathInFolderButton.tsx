/**
 * The quiet button with a folder at the end of a row that shows the row's file or folder in the system's file manager:
 * the same for recent projects, backups and the folders of originals. For the original of a file of the session, whose
 * path only the main process knows, see `ShowSourceInFolderButton` in `files`.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { getShowInFolderLabel } from "../commands/index.ts";
import { useErrorToast } from "../errors/index.ts";
import { usePlatform } from "../platform/index.ts";
import { IconButton } from "../ui/index.ts";

/**
 * The button that shows a path in the system's file manager. If nothing is there any more, a message says so.
 *
 * @param props.path A path as the main process named it in a list; it refuses any other.
 * @param props.detail What the row is about, as part of the button's name (“Im Finder zeigen: Otter”): the buttons of
 *   all rows would be called the same otherwise.
 * @param props.onFailed Reads the list again, so the row no longer claims what is gone.
 */
export function ShowPathInFolderButton(props: { path: string; detail: string; onFailed?: () => void }) {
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
  const { detail: shownName } = props;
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
