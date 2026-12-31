/** Door of `fileDialogs`: what you do with a file in a dialog. */
export { ChoiceDialog } from "./ChoiceDialog.tsx";
export { FileDialogs } from "./FileDialogs.tsx";
export {
  canReadOriginal,
  findLargeViewDialogKey,
  getChosenPhotoStack,
  getChosenSources,
  getKindToSwitchAllTo,
  getPages,
  getPhotosToStackOnto,
  getPredecessors,
  isImage,
} from "./fileTasks.ts";
export { useShowFileLargeCommand } from "./useShowFileLargeCommand.ts";
