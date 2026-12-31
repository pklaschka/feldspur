/** Door of `fileDialogs`: what you do with a file in a dialog. */
export { ChoiceDialog } from "./ChoiceDialog.tsx";
export { FileDialogs } from "./FileDialogs.tsx";
export {
  canReadOriginal,
  findLightboxDialogKey,
  getChosenPhotoStack,
  getChosenSources,
  getKindToSwitchAllTo,
  getPages,
  getPhotosToStackOnto,
  getPredecessors,
  isImage,
} from "./fileTasks.ts";
export { useOpenFileLightboxCommand } from "./useOpenFileLightboxCommand.ts";
