/**
 * Aviso estándar de un escaneo/lote ya validado: UN sonido + UNA frase (prioridad
 * común de `lib/sounds`) y el aviso en pantalla de vencimientos (`lib/expiration`).
 *
 * De cada paquete se toma: válido → registrada (+ vencimientos), no válido → no
 * encontrada, `isOffline` → sin conexión. `extra` agrega o corrige banderas
 * (formato inválido, duplicada, error…).
 */
import { announceScan, type ScanCase, type ScanResultFlags } from "@/lib/sounds";
import {
  expirationFlags,
  expirationToast,
  summarizeExpirations,
  type ExpirationInput,
  type ExpirationToast,
} from "@/lib/expiration";
import type { AlertDay } from "@/lib/next-operating-day";

export interface AnnouncePackage extends ExpirationInput {
  isOffline?: boolean | null;
}

export function announcePackages(
  pkgs: (AnnouncePackage | null | undefined)[],
  opts: {
    alertDay: AlertDay | null;
    extra?: ScanResultFlags;
    /** Muestra el aviso de vencimientos (toast de la pantalla). */
    notify?: (notice: ExpirationToast) => void;
  },
): ScanCase | null {
  const list = pkgs.filter(Boolean) as AnnouncePackage[];
  const online = list.filter((p) => !p.isOffline);
  const summary = summarizeExpirations(online, opts.alertDay);
  const notice = expirationToast(summary, opts.alertDay);
  if (notice && opts.notify) opts.notify(notice);
  return announceScan(
    {
      ...expirationFlags(summary),
      notFound: online.some((p) => p.isValid === false),
      offline: list.some((p) => !!p.isOffline),
      added: online.some((p) => p.isValid !== false),
      ...opts.extra,
    },
    { nextDayName: opts.alertDay?.weekday },
  );
}
