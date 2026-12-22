import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useId } from "react";
import type { SessionView } from "../../../../shared/api.ts";
import { getPhotoTally } from "./transcriptionListItems.ts";
import { KindMark } from "./KindMark.tsx";
import { ListSectionHeader } from "./ListSectionHeader.tsx";
import styles from "./PhotoSection.module.css";

/**
 * The section “Fotos” of the list on the left of the room “Transkription”: one muted line that counts the session's
 * photos (“13 Fotos mit Uhrzeit, 1 ohne”). Plain text, no link: photos appear in this room only between the lines of
 * a recording (“Andere Spuren zeigen”). Nothing for a session without photos.
 */
export function PhotoSection(props: { sessionView: SessionView }) {
  const { t } = useLingui();
  const headingId = useId();
  const { timedCount, untimedCount } = getPhotoTally(props.sessionView);
  if (timedCount + untimedCount === 0) return null;
  const timedText = t({
    comment:
      "List of the room “Transkription”, section “Fotos”; {timedCount}: how many photos of the session have a time",
    message: plural(timedCount, { one: "# Foto mit Uhrzeit", other: "# Fotos mit Uhrzeit" }),
  });
  return (
    <section className={styles.photoSection} aria-labelledby={headingId}>
      <ListSectionHeader
        id={headingId}
        title={t({ comment: "Heading in the list of the room “Transkription”", message: "Fotos" })}
      />
      <p className={styles.photoTally}>
        <KindMark kind="photo" />
        <span>
          {untimedCount === 0
            ? timedText
            : t({
                comment:
                  "List of the room “Transkription”, section “Fotos”; {timedText}: like “13 Fotos mit Uhrzeit”, {untimedCount}: how many photos have no time",
                message: `${timedText}, ${untimedCount} ohne`,
              })}
        </span>
      </p>
    </section>
  );
}
