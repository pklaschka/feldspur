/**
 * The project's output folder as a field that only shows it, with the button that asks for another one: on the page
 * “Vorgaben für die Ausgabe” and in the dialog “Alle Einsätze ausgeben”. Stands in a `Field`, which names it.
 */
import { useLingui } from "@lingui/react/macro";
import { shortenHomeDir } from "../../shared/folder.ts";
import { Button, cx, Icon, TextInput } from "../ui/index.ts";
import styles from "./OutputDirControl.module.css";

/** The places the control stands in, each with the size of its button and whether it shows the folder's icon. */
const OUTPUT_DIR_PLACES = {
  /** The page “Vorgaben für die Ausgabe”. */
  page: { buttonSize: "md", hasIcon: true },
  /** The dialog “Alle Einsätze ausgeben”, where the folder steps back behind the sessions. */
  dialog: { buttonSize: "sm", hasIcon: false },
} as const;

/**
 * The path of the output folder and “Ändern…” beside it; without a folder “noch keiner gewählt” and “Wählen…”.
 *
 * @param props.outputDir The folder, `null` while none is chosen.
 * @param props.place Where the control stands (`OUTPUT_DIR_PLACES`).
 * @param props.isChanging Whether the folder is being chosen or saved right now: the button is off.
 * @param props.onChoose Opens the system's folder dialog.
 */
export function OutputDirControl(props: {
  outputDir: string | null;
  place: keyof typeof OUTPUT_DIR_PLACES;
  isChanging: boolean;
  onChoose: () => void;
}) {
  const { t } = useLingui();
  const { buttonSize, hasIcon } = OUTPUT_DIR_PLACES[props.place];
  const { outputDir } = props;
  return (
    <div className={styles.outputDirControl}>
      <span className={cx(styles.pathField, hasIcon && styles.withIcon)}>
        {hasIcon && <Icon name="folder" />}
        <TextInput
          readOnly
          value={outputDir ? shortenHomeDir(outputDir) : ""}
          title={outputDir ?? undefined}
          placeholder={t({
            comment: "In the field of the output folder while the project has none",
            message: "noch keiner gewählt",
          })}
        />
      </span>
      <Button size={buttonSize} disabled={props.isChanging} onClick={props.onChoose}>
        {outputDir
          ? t({ comment: "Button beside the output folder: opens the system's folder dialog", message: "Ändern…" })
          : t({
              comment: "Button beside the output folder while none is chosen: opens the system's folder dialog",
              message: "Wählen…",
            })}
      </Button>
    </div>
  );
}
