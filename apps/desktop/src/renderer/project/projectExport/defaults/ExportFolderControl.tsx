/**
 * The project's export folder as a field that only shows it, with the button that asks for another one: on the page
 * “Vorgaben für die Ausgabe” and in the dialog “Alle Einsätze ausgeben”. Goes in a `Field`, which names it.
 */
import { useLingui } from "@lingui/react/macro";
import { shortenHomeFolder } from "../../../../shared/folder.ts";
import { Button, cx, getSharedTooltipProps, Icon, TextInput } from "../../../ui/index.ts";
import styles from "./ExportFolderControl.module.css";

/** How the control looks in each place it is used in: the size of its button and whether it shows the folder's icon. */
const APPEARANCE_BY_PLACE = {
  /** The page “Vorgaben für die Ausgabe”. */
  page: { buttonSize: "md", hasIcon: true },
  /** The dialog “Alle Einsätze ausgeben”, where the folder steps back behind the sessions. */
  dialog: { buttonSize: "sm", hasIcon: false },
} as const;

/**
 * The path of the export folder and “Ändern…” beside it; without a folder “noch keiner gewählt” and “Wählen…”.
 *
 * @param props.exportFolder The folder, `null` while none is chosen.
 * @param props.place Where the control is used (`APPEARANCE_BY_PLACE`).
 * @param props.isChanging Whether the folder is being chosen or saved right now: the button is off.
 * @param props.onChoose Opens the system's folder dialog.
 */
export function ExportFolderControl(props: {
  exportFolder: string | null;
  place: keyof typeof APPEARANCE_BY_PLACE;
  isChanging: boolean;
  onChoose: () => void;
}) {
  const { t } = useLingui();
  const { buttonSize, hasIcon } = APPEARANCE_BY_PLACE[props.place];
  const { exportFolder } = props;
  return (
    <div className={styles.exportFolderControl}>
      <span className={cx(styles.pathField, hasIcon && styles.withIcon)}>
        {hasIcon && <Icon name="folder" />}
        <TextInput
          readOnly
          value={exportFolder ? shortenHomeFolder(exportFolder) : ""}
          {...getSharedTooltipProps(exportFolder ?? undefined)}
          placeholder={t({
            comment: "In the field of the export folder while the project has none",
            message: "noch keiner gewählt",
          })}
        />
      </span>
      <Button size={buttonSize} disabled={props.isChanging} onClick={props.onChoose}>
        {exportFolder
          ? t({ comment: "Button beside the export folder: opens the system's folder dialog", message: "Ändern…" })
          : t({
              comment: "Button beside the export folder while none is chosen: opens the system's folder dialog",
              message: "Wählen…",
            })}
      </Button>
    </div>
  );
}
