/**
 * ¿De quién es el vencimiento? Misma regla que el backend (pmy-api src/common/expiry-origin.util):
 * compara el día (hora Hermosillo) en que NOS DIERON el paquete (`receivedAt`) con su día de
 * vencimiento (`commitDateTime`).
 *
 *   llego_vencido   nos lo dieron después de su día de vencimiento → responsable FedEx/DHL
 *   se_nos_vencio   llegó a tiempo y pasó su día con nosotros (o se entregó tarde)
 *   vence_hoy       sigue a tiempo, pero hoy es su día
 *   a_tiempo        vence después (o se entregó a tiempo)
 *   sin_dato        sin vencimiento o sin fecha de recepción: no se juzga
 *
 * `asOf`: en inventarios la fecha del inventario (la manda el backend ya calculada); en pantallas
 * en vivo, ahora. Llegar EL MISMO día del vencimiento cuenta como "vence hoy".
 */
export type ExpiryOrigin = "llego_vencido" | "se_nos_vencio" | "vence_hoy" | "a_tiempo" | "sin_dato";

export interface ExpirySummary {
  receivedLate: number;
  expiredWithUs: number;
  dueToday: number;
}

export interface ExpiryOriginInput {
  commitDateTime?: string | Date | null;
  receivedAt?: string | Date | null;
  /** Si ya se entregó: cuándo (si se sabe). */
  deliveredAt?: string | Date | null;
  status?: string | null;
}

const HER_OFFSET_MS = -7 * 3600 * 1000; // America/Hermosillo, sin horario de verano.
const valid = (x: string | Date | null | undefined): x is string | Date => !!x && !Number.isNaN(new Date(x).getTime());

/** Día de negocio (YYYY-MM-DD) en Hermosillo. */
export const herDay = (x: string | Date) => new Date(new Date(x).getTime() + HER_OFFSET_MS).toISOString().slice(0, 10);

const DELIVERED = new Set(["entregado", "entregado_por_fedex", "entregado_en_bodega"]);
/** Ya no está con nosotros por otra vía: no se juzga si se venció (devuelta, ocurre, a cargo de FedEx). */
const HANDED_BACK = new Set(["devuelto_a_fedex", "es_ocurre", "acargo_de_fedex"]);

export function expiryOrigin(p: ExpiryOriginInput, asOf: string | Date = new Date()): ExpiryOrigin {
  if (!valid(p.commitDateTime) || !valid(p.receivedAt)) return "sin_dato";
  const due = herDay(p.commitDateTime);
  if (herDay(p.receivedAt) > due) return "llego_vencido";
  const st = String(p.status ?? "").trim().toLowerCase();
  if (HANDED_BACK.has(st)) return "sin_dato";
  const delivered = DELIVERED.has(st);
  // Entregada sin fecha de entrega conocida: no se puede decir si fue tarde.
  if (delivered && !valid(p.deliveredAt)) return "sin_dato";
  const judged = herDay(delivered && valid(p.deliveredAt) ? p.deliveredAt : asOf);
  if (judged > due) return "se_nos_vencio";
  if (judged === due && !delivered) return "vence_hoy";
  return "a_tiempo";
}

export const EXPIRY_META: Record<Exclude<ExpiryOrigin, "sin_dato">, { label: string; help: string }> = {
  llego_vencido: { label: "Llegó vencida", help: "Nos la dieron después de su día de vencimiento (responsable: FedEx/DHL)." },
  se_nos_vencio: { label: "Se nos venció", help: "Llegó a tiempo y se venció mientras la teníamos (responsable: nosotros)." },
  vence_hoy: { label: "Vence hoy", help: "Todavía a tiempo: sale hoy o se vence." },
  a_tiempo: { label: "A tiempo", help: "Vence después." },
};

export const RECEIVED_SOURCE_LABEL: Record<string, string> = {
  desembarque: "Desembarque",
  inventario: "Primer inventario",
  estatus: "Estatus en bodega",
  consolidado: "Consolidado (sin desembarque)",
};
