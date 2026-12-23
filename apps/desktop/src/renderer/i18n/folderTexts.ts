/** Sentences about folders on the computer that several pages and rooms say alike. */
import { msg } from "@lingui/core/macro";

/** After “Ordner zeigen”: the output folder did not open, most likely since it was moved, renamed or deleted. */
export const OUTPUT_DIR_GONE_TEXT = msg({
  comment: "After “Ordner zeigen”: the output folder of the last export did not open",
  message: "Feldspur kann den Ordner nicht öffnen. Vielleicht liegt er nicht mehr am selben Ort.",
});
