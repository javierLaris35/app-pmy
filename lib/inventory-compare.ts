import { BADGES } from "@/utils/shipment-status.utils";

/**
 * "Contra el anterior" (Operaciones → Inventarios): grupos de las guías que estaban en el
 * inventario anterior del mismo día y ya no están en este. La regla vive en el backend
 * (inventoryGoneBucket); aquí solo nombres, colores y textos — iguales en historial y detalle.
 */
export type InventoryGoneBucket = "sinMovimiento" | "bodega" | "dex" | "ruta" | "pod" | "otros";

export type InventoryGoneCounts = Record<InventoryGoneBucket, number>;

/** Orden de urgencia: lo que hay que buscar primero. */
export const GONE_BUCKETS: InventoryGoneBucket[] = ["sinMovimiento", "bodega", "dex", "ruta", "pod", "otros"];

/** Colores = semáforo de estatus de la app (getStatusBadge): POD verde, DEX rojo, Ruta morado,
 *  Bodega azul, Sin movimiento amarillo (alerta), Otros gris. */
export const GONE_BUCKET_META: Record<InventoryGoneBucket, { label: string; help: string; className: string }> = {
  sinMovimiento: {
    label: "Sin movimiento",
    help: "Siguen en bodega según el sistema y no tuvieron ningún movimiento entre los dos inventarios: hay que buscarlas.",
    className: `border-transparent ring-1 ring-inset ${BADGES.WARNING.color}`,
  },
  bodega: {
    label: "Bodega",
    help: "Siguen en bodega pero tuvieron algún movimiento entre los dos inventarios: revisa si se contaron bien.",
    className: `border-transparent ring-1 ring-inset ${BADGES.STORAGE.color}`,
  },
  dex: {
    label: "DEX",
    help: "Tienen DEX (rechazo, dirección incorrecta, cliente ausente…).",
    className: `border-transparent ring-1 ring-inset ${BADGES.ERROR.color}`,
  },
  ruta: {
    label: "Ruta",
    help: "Salieron a ruta o van en tránsito.",
    className: `border-transparent ring-1 ring-inset ${BADGES.INFO.color}`,
  },
  pod: {
    label: "POD",
    help: "Ya se entregaron.",
    className: `border-transparent ring-1 ring-inset ${BADGES.SUCCESS.color}`,
  },
  otros: {
    label: "Otros",
    help: "Devueltas a FedEx, ocurre o a cargo de FedEx.",
    className: `border-transparent ring-1 ring-inset ${BADGES.NEUTRAL.color}`,
  },
};

/** ¿Cuadra? = nada que buscar (sin movimiento ni bodega). */
export const compareIsClean = (c: InventoryGoneCounts | null | undefined) => !!c && c.sinMovimiento === 0 && c.bodega === 0;

/** Una pieza de la base: el conteo completo y cada DEX posterior a él. */
export interface InventoryBasePart {
  type: string;
  inventoryDate: string;
  count: number;
}

/** Conteo (Inicial/Final) contra la base: último conteo completo del día + DEX posteriores. */
export interface InventoryCountSummary {
  kind: "count";
  previousType: string;
  previousDate: string;
  baseParts: InventoryBasePart[];
  baseTotal: number;
  counts: InventoryGoneCounts;
  appeared: number;
  kept: number;
}

/** Inventario DEX: no se compara contra el Inicial; se revisa que cada paquete tenga su DEX. */
export interface InventoryDexSummary {
  kind: "dex";
  withDex: number;
  withoutDex: number;
}

export type InventoryCompareSummary = InventoryCountSummary | InventoryDexSummary;

/**
 * Acepta también el formato viejo del API (sin `kind` ni `baseParts`: comparaba contra el
 * inventario anterior a secas) para que la tabla no truene si el backend aún no se actualiza.
 */
export function normalizeCompareSummary(raw: unknown): InventoryCompareSummary | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<InventoryCountSummary> & Partial<InventoryDexSummary> & { kind?: string };
  if (r.kind === "dex") return { kind: "dex", withDex: r.withDex ?? 0, withoutDex: r.withoutDex ?? 0 };
  if (!r.counts) return null;
  const counts = r.counts;
  const kept = r.kept ?? 0;
  const gone = GONE_BUCKETS.reduce((s, b) => s + (counts[b] ?? 0), 0);
  const baseParts =
    Array.isArray(r.baseParts) && r.baseParts.length > 0
      ? r.baseParts
      : r.previousType && r.previousDate
      ? [{ type: r.previousType, inventoryDate: r.previousDate, count: kept + gone }]
      : [];
  return {
    kind: "count",
    previousType: r.previousType ?? "",
    previousDate: r.previousDate ?? "",
    baseParts,
    baseTotal: typeof r.baseTotal === "number" ? r.baseTotal : kept + gone,
    counts,
    appeared: r.appeared ?? 0,
    kept,
  };
}

/** Lo que requiere acción: salieron pero el sistema dice que siguen en bodega. */
export const toSearchCount = (c: InventoryGoneCounts) => c.sinMovimiento + c.bodega;

const hhmm = (v: string) =>
  new Date(v).toLocaleTimeString("es-MX", { timeZone: "America/Hermosillo", hour: "2-digit", minute: "2-digit", hour12: false });

const TYPE_LABEL: Record<string, string> = { initial: "Inicial", dex: "DEX", final: "Final" };

/** "Inicial 13:24 245 + DEX 13:26 20" (la suma total va aparte). */
export const describeBaseParts = (parts: InventoryBasePart[] | null | undefined) =>
  (parts ?? []).map((p) => `${TYPE_LABEL[p.type] ?? p.type} ${hhmm(p.inventoryDate)} · ${p.count}`).join(" + ");

/** Texto del último movimiento: "17/11 11:20 · En ruta" / "· DEX 08 · Cliente ausente". */
export function describeMovement(
  m: { at: string; status: string; exceptionCode?: string | null; notes?: string | null } | null,
  statusLabel: (s?: string | null) => string,
  previousDate?: string | null,
  /** Fecha del inventario actual: el movimiento se busca ENTRE los dos inventarios. */
  currentDate?: string | null,
): string {
  const fmt = (v: string) =>
    new Date(v).toLocaleString("es-MX", {
      timeZone: "America/Hermosillo",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  if (!m) {
    if (previousDate && currentDate) {
      const time = new Date(currentDate).toLocaleTimeString("es-MX", { timeZone: "America/Hermosillo", hour: "2-digit", minute: "2-digit", hour12: false });
      return `Sin movimiento entre ${fmt(previousDate)} y ${time}`;
    }
    return previousDate ? `Sin movimiento desde ${fmt(previousDate)}` : "Sin movimiento";
  }
  const parts = [fmt(m.at), statusLabel(m.status)];
  if (m.exceptionCode) parts.push(`código ${m.exceptionCode}`);
  if (m.notes && m.notes.trim().toLowerCase() !== statusLabel(m.status).toLowerCase()) parts.push(m.notes.trim());
  return parts.join(" · ");
}
