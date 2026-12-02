/**
 * Was die Oberfläche von außen braucht, als Schnittstelle. Heute ist das genau die Brücke zum Hauptprozess
 * (`FeldspurApi`, `apps/desktop/src/shared/api.ts`); Tests und die Zustandsgalerie setzen eine Attrappe ein
 * (`fakePlatform` in `fake.ts`).
 */
import type { FeldspurApi } from "../../shared/api.ts";

export type Platform = FeldspurApi;
