import { Trans, useLingui } from "@lingui/react/macro";
import { useId } from "react";
import { getHandbookSectionUrl } from "../../../../shared/handbook.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { usePlatform } from "../../../platform/index.ts";
import { ExplanationPopover, getInvokerProps, LinkButton } from "../../../ui/index.ts";
import { NOT_SHOWN_MATERIAL_FORMATS, SHOWN_MATERIAL_FORMATS, SHOWN_VIDEO_CODEC_NAMES } from "./materialFormats.ts";
import styles from "./MaterialFormatsHelp.module.css";

/**
 * Anchor of the handbook's section on the formats Feldspur reads and the app window shows, and how to convert others.
 */
const FORMATS_HANDBOOK_ANCHOR = "sec-formate";

/**
 * “Welche Formate gehen?” in the empty room and below the files Feldspur cannot show: a link that opens a small sheet
 * with the formats it collects, those it cannot show, and the way to the handbook, which says how to convert them.
 */
export function MaterialFormatsHelp() {
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const formatsSheetId = useId();
  return (
    <>
      <LinkButton {...getInvokerProps(formatsSheetId, "toggle-popover")}>
        <Trans comment="Link in the room “Material”: opens a small sheet with the formats of files that can be collected">
          Welche Formate gehen?
        </Trans>
      </LinkButton>
      <ExplanationPopover
        id={formatsSheetId}
        heading={
          <Trans comment="Heading of the small sheet behind “Welche Formate gehen?”; the list of file formats follows">
            Unterstützte Formate
          </Trans>
        }
      >
        <ShownFormatsList />
        <NotShownFormatsSentence
          onOpenHandbook={() =>
            platform.openCitationLink(getHandbookSectionUrl(FORMATS_HANDBOOK_ANCHOR)).catch(showErrorToast)
          }
        />
      </ExplanationPopover>
    </>
  );
}

/** What Feldspur collects and shows, by what the files hold. */
function ShownFormatsList() {
  const { i18n } = useLingui();
  const videoFormatsText = SHOWN_MATERIAL_FORMATS.video.join(", ");
  const audioFormatsText = SHOWN_MATERIAL_FORMATS.audio.join(", ");
  const imageFormatsText = SHOWN_MATERIAL_FORMATS.image.join(", ");
  const noteFormatsText = SHOWN_MATERIAL_FORMATS.note.join(", ");
  const gpsFormatsText = SHOWN_MATERIAL_FORMATS.gps.join(", ");
  const videoCodecsText = new Intl.ListFormat(i18n.locale, { type: "disjunction" }).format(SHOWN_VIDEO_CODEC_NAMES);
  return (
    <ul className={styles.materialFormatsHelp}>
      <li>
        <Trans comment="Supported formats of collected files: what they hold in bold, then the file types; {videoCodecsText}: kinds of video inside them, as “H.264, HEVC oder AV1”">
          <b>Video:</b> {videoFormatsText} (mit {videoCodecsText})
        </Trans>
      </li>
      <li>
        <Trans comment="Supported formats of collected files: what they hold in bold, then the file types">
          <b>Ton:</b> {audioFormatsText}
        </Trans>
      </li>
      <li>
        <Trans comment="Supported formats of collected files: what they hold in bold, then the file types; scans are those of the field diary">
          <b>Fotos und Scans:</b> {imageFormatsText}
        </Trans>
      </li>
      <li>
        <Trans comment="Supported formats of collected files: what they hold in bold, then the file types">
          <b>Notizen:</b> {noteFormatsText}
        </Trans>
      </li>
      <li>
        <Trans comment="Supported formats of collected files: what they hold in bold, then the file types; tracks recorded by a GPS device">
          <b>GPS-Spuren:</b> {gpsFormatsText}
        </Trans>
      </li>
    </ul>
  );
}

/** What Feldspur collects but cannot show, and where it says how to convert such a file. */
function NotShownFormatsSentence(props: { onOpenHandbook: () => void }) {
  const { i18n } = useLingui();
  const notShownFormatsText = new Intl.ListFormat(i18n.locale).format(NOT_SHOWN_MATERIAL_FORMATS);
  return (
    <>
      <p className={styles.formatsSentence}>
        <Trans comment="Below the supported formats: files that are collected and exported but cannot be looked at in the app; {notShownFormatsText}: file types, as “AVI, HEIC und TIFF”">
          {notShownFormatsText} sammelt Feldspur auch ein, kann sie aber nicht zeigen oder abspielen.
        </Trans>
      </p>
      <p className={styles.formatsSentence}>
        <LinkButton onClick={props.onOpenHandbook}>
          <Trans comment="Link in the sheet with the supported formats: opens the handbook in the browser where it says how to convert a file into a format the app can show">
            So wandelst du sie um (Handbuch)
          </Trans>
        </LinkButton>
      </p>
    </>
  );
}
