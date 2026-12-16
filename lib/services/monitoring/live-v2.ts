import { axiosConfig } from "@/lib/axios-config";

/**
 * Monitoreo en vivo v2 (torre de control + carriles). SOLO superadmin.
 * Endpoints nuevos `monitoring/live-v2/*`; no comparte tipos con el
 * Monitoreo de Rutas (experimental), que sigue intacto.
 */
const url = "monitoring/live-v2";

export type LiveStopState = "done" | "dex" | "partial" | "pending";
/** La ruta TERMINA con su cierre (RouteClosure), no con la última entrega. */
export type LiveRoutePhase = "notstarted" | "route" | "returning" | "atbase" | "closed";

export interface LivePackage {
  trackingNumber: string;
  status: string;
  isCharge: boolean;
  statusAt: string | null;
  commitDateTime: string | null;
  payment: { amount: number; type: string; status: string } | null;
}

export interface LiveStop {
  stopKey: string;
  recipientName: string | null;
  recipientAddress: string | null;
  recipientZip: string | null;
  state: LiveStopState;
  /** Llegada = primer evento final (entrega/DEX) del día. */
  arrivalAt: string | null;
  sequence: number | null;
  lat: number | null;
  lng: number | null;
  /** Ubicación aproximada (centroide CP/ciudad) o descartada por caer fuera de zona. */
  approx: boolean;
  packages: LivePackage[];
}

export interface LiveRoute {
  id: string;
  trackingNumber: string;
  routeNames: string | null;
  driverNames: string | null;
  vehiclePlate: string | null;
  createdAt: string;
  startTime: string | null;
  routeClosedAt: string | null;
  phase: LiveRoutePhase;
  closeEta: string | null;
  idleMinutes: number;
  minutesWithoutClosure: number | null;
  lastActivityAt: string | null;
  paceCompletedPerHour: number | null;
  returnMinutes: number;
  lastFedexCheckAt: string | null;
  coordsPending: boolean;
  totals: { packages: number; delivered: number; dex: number; pending: number; dueToday: number; paymentsPendingTotal: number };
  stops: LiveStop[];
}

export interface LiveBoard {
  subsidiary: { id: string; name: string | null; lat: number | null; lng: number | null };
  date: string;
  generatedAt: string;
  routes: LiveRoute[];
}

export interface LiveEvent {
  id: string;
  at: string;
  status: string;
  exceptionCode: string | null;
  dispatchId: string;
  trackingNumber: string;
  isCharge: boolean;
  recipientName: string | null;
  recipientAddress: string | null;
  stopKey: string;
}

export async function fetchLiveBoard(subsidiaryId: string, date: string): Promise<LiveBoard> {
  const res = await axiosConfig.get<LiveBoard>(`${url}/board`, { params: { subsidiaryId, date } });
  return res.data;
}

export async function fetchLiveEvents(subsidiaryId: string, date: string, since?: string): Promise<{ serverTime: string; events: LiveEvent[] }> {
  const res = await axiosConfig.get(`${url}/events`, { params: { subsidiaryId, date, since } });
  return res.data;
}

/* ───────── Presentación compartida ───────── */

export const DEX_STATUSES = new Set([
  "rechazado", "devuelto_a_fedex", "retorno_abandono_fedex", "direccion_incorrecta",
  "cliente_no_disponible", "empresa_cerrada", "cambio_fecha_solicitado", "restriccion_seguridad_ubicacion",
]);
export const DELIVERED_STATUSES = new Set(["entregado", "entregado_por_fedex", "entregado_en_bodega"]);
export const isFinalStatus = (s: string) => DELIVERED_STATUSES.has(s) || DEX_STATUSES.has(s);

export const STATUS_LABEL: Record<string, string> = {
  entregado: "Entregado",
  entregado_por_fedex: "Entregado por FedEx",
  entregado_en_bodega: "Entregado en bodega",
  en_ruta: "En ruta",
  en_bodega: "En bodega",
  pendiente: "Pendiente",
  direccion_incorrecta: "DEX03 · Dirección incorrecta",
  cliente_no_disponible: "DEX08 · Cliente no disponible",
  empresa_cerrada: "DEX42 · Empresa cerrada",
  cambio_fecha_solicitado: "DEX17 · Cambio de fecha",
  restriccion_seguridad_ubicacion: "DEX05 · Restricción de seguridad",
  rechazado: "DEX07 · Rechazado",
  devuelto_a_fedex: "Devuelto a FedEx",
  retorno_abandono_fedex: "DEX14 · Retorno/abandono",
};
export const statusLabel = (s: string) => STATUS_LABEL[s] ?? s.replace(/_/g, " ");

export const STOP_COLOR: Record<LiveStopState, string> = { done: "#16a34a", dex: "#dc2626", partial: "#f59e0b", pending: "#94a3b8" };
export const STOP_LABEL: Record<LiveStopState, string> = { done: "Entregada", dex: "DEX", partial: "Parcial", pending: "Pendiente" };
export const ROUTE_COLORS = ["#2563eb", "#d97706", "#7c3aed", "#0891b2", "#db2777", "#65a30d", "#0d9488", "#9333ea"];

const TZ = "America/Hermosillo";
export const hm = (iso: string | number | null | undefined) =>
  iso == null ? "" : new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ });
export const durLabel = (min: number) => {
  const m = Math.round(min);
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}` : `${m} min`;
};
export const titleCase = (s: string | null | undefined) =>
  String(s ?? "").toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()).trim();
