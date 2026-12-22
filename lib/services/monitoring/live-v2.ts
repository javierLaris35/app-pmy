import { axiosConfig } from "@/lib/axios-config";

/**
 * Monitoreo en vivo (torre de control + carriles). SOLO superadmin.
 * Endpoints `monitoring/live-v2/*`. Sustituyó al Monitoreo de Rutas experimental.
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
  recipientPhone: string | null;
  /** Código FedEx del DEX (08, 03…), si es DEX. */
  exceptionCode?: string | null;
  /** Resultado de un intento ANTERIOR a esta salida (guía que se volvió a mandar). */
  previous?: { status: string; exceptionCode: string | null; at: string } | null;
  /** fedex | dhl (de shipmentType). */
  carrier?: string | null;
  /** Tiene el escaneo de la sucursal (67/44, de su config) del día de hoy. */
  hasScanToday?: boolean;
  /** Viene en una solicitud abierta de la Bandeja: va antes que todas. */
  maxPriority?: { requestId: string; type: string; subject: string; deadlineAt: string | null; driverNotified: boolean } | null;
}

/** Guía de prioridad máxima que todavía no se entrega. */
export const isMaxPriority = (p: LivePackage): boolean => !!p.maxPriority && !p.status.startsWith("entregado");
export const maxPriorityCount = (r: Pick<LiveRoute, "stops">): number => r.stops.reduce((n, s) => n + s.packages.filter(isMaxPriority).length, 0);

export type RouteSeverity = "crit" | "warn" | "normal" | "done";
export interface RouteAlert {
  severity: "critical" | "warning" | "info";
  code: "overdue" | "due_soon" | "long_gap" | "stalled" | "exceptions" | "no_scan" | "backlog";
  value: number;
  from?: string | null;
  to?: string | null;
}

export interface LiveStop {
  stopKey: string;
  recipientName: string | null;
  recipientAddress: string | null;
  recipientZip: string | null;
  /** Primer teléfono capturado entre las guías de la parada. */
  recipientPhone: string | null;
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

export interface LiveVehicle {
  id: string;
  /** Código interno (PMY-10…): es lo que se pinta sobre el camión. */
  code: string | null;
  name: string | null;
  plate: string | null;
  brand: string | null;
  model: string | null;
  type: string | null;
  capacity: number | null;
  kms: number | null;
  status: string | null;
  nextMaintenanceDate: string | null;
  policyExpirationDate: string | null;
  lastMaintenanceKms: number | null;
  maintenanceIntervalKms: number | null;
}

export interface LiveDriver { id: string; name: string; phone: string | null; licenseExpiration: string | null }

export interface LiveRoute {
  id: string;
  vehicle: LiveVehicle | null;
  routeCodes: string[];
  drivers: LiveDriver[];
  createdByName: string | null;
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
  /** Riesgo de Local Delay de lo PENDIENTE. backlog = rezago de días anteriores (no pinta la ruta de rojo). */
  risk: { overdue: number; dueSoon: number; dueToday: number; backlog: number };
  cash: { collected: number; total: number; pending: number; count: number };
  scanCode: string | null;
  /** El escaneo "de hoy" solo se evalúa viendo el día de hoy. */
  scanApplies: boolean;
  noScan: number;
  counts: { normal: number; f2: number; fedex: number; dhl: number };
  gaps: { avgMinutes: number | null; longest: { minutes: number; from: string | null; to: string | null } | null };
  alerts: RouteAlert[];
  severity: RouteSeverity;
  stops: LiveStop[];
}

export interface LiveBoard {
  subsidiary: { id: string; name: string | null; lat: number | null; lng: number | null };
  date: string;
  generatedAt: string;
  /** Guías de solicitudes abiertas de la sucursal; solo viendo hoy. */
  priority?: { total: number; delivered: number; returned: number; onRoute: number; inWarehouse: number; review: number; notLocated: number } | null;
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

/** Contacto (llamada / WhatsApp) registrado desde la pantalla. */
export interface LiveContact {
  id: string;
  at: string;
  dispatchId: string;
  targetType: "driver" | "customer";
  targetName: string;
  phone: string;
  channel: "call" | "whatsapp";
  template: string | null;
  message: string | null;
  trackingNumber: string | null;
  stopKey: string | null;
  createdByName: string | null;
}

export async function fetchLiveBoard(subsidiaryId: string, date: string): Promise<LiveBoard> {
  const res = await axiosConfig.get<LiveBoard>(`${url}/board`, { params: { subsidiaryId, date } });
  return res.data;
}

export async function fetchLiveEvents(subsidiaryId: string, date: string, since?: string): Promise<{ serverTime: string; events: LiveEvent[]; contacts: LiveContact[] }> {
  const res = await axiosConfig.get(`${url}/events`, { params: { subsidiaryId, date, since } });
  return res.data;
}

export async function postLiveContact(body: Omit<LiveContact, "id" | "at" | "createdByName"> & { subsidiaryId?: string | null }): Promise<LiveContact> {
  const res = await axiosConfig.post<LiveContact>(`${url}/contacts`, body);
  return res.data;
}

/* ───────── Contacto ───────── */

/** Solo dígitos; 10 dígitos MX → con lada 52 (formato de wa.me). */
export function waNumber(phone: string | null | undefined): string | null {
  const d = String(phone ?? "").replace(/\D/g, "");
  if (d.length === 10) return "52" + d;
  if (d.length === 12 && d.startsWith("52")) return d;
  if (d.length === 13 && d.startsWith("521")) return "52" + d.slice(3);
  return d.length >= 10 ? d : null;
}
export const telHref = (phone: string) => "tel:" + String(phone).replace(/[^\d+]/g, "");
export const waHref = (phone: string, text: string) => {
  const n = waNumber(phone);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null;
};
/** 6441234567 → 644 123 4567 */
export const prettyPhone = (phone: string | null | undefined) => {
  const d = String(phone ?? "").replace(/\D/g, "");
  const t = d.length === 12 && d.startsWith("52") ? d.slice(2) : d;
  return t.length === 10 ? `${t.slice(0, 3)} ${t.slice(3, 6)} ${t.slice(6)}` : String(phone ?? "");
};

/** Días que faltan (negativo = vencido). */
export const daysUntil = (iso: string | null | undefined, now = Date.now()) => (iso ? Math.round((Date.parse(iso) - now) / 864e5) : null);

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

/**
 * Qué DEX fue: "DEX08 · Cliente no disponible". Usa el código real de FedEx
 * cuando viene; si no, el que corresponde al motivo. Para lo que no es DEX
 * devuelve la etiqueta normal.
 */
export function dexLabel(status: string, code?: string | null): string {
  const base = statusLabel(status);
  const c = String(code ?? "").trim();
  if (!DEX_STATUSES.has(status) || !c) return base;
  const reason = base.replace(/^DEX\d+\s·\s/, "");
  return `DEX${c.padStart(2, "0")} · ${reason}`;
}

/** Desglose de los DEX de un conjunto de guías: [{ label: "DEX08 · Cliente no disponible", n: 2 }, …]. */
export function dexBreakdown(pkgs: Pick<LivePackage, "status" | "exceptionCode">[]): { label: string; n: number }[] {
  const m = new Map<string, number>();
  for (const p of pkgs) if (DEX_STATUSES.has(p.status)) { const l = dexLabel(p.status, p.exceptionCode); m.set(l, (m.get(l) ?? 0) + 1); }
  return [...m.entries()].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
}

/** "DEX08" — solo el código, para chips compactos. */
export const dexShort = (label: string) => label.split(" · ")[0];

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

/** Lo que se pinta sobre el camión y en la tarjeta: código del vehículo (PMY-10…), o placas si no tiene. */
export const vehicleLabel = (r: Pick<LiveRoute, "vehicle" | "vehiclePlate">) => r.vehicle?.code || r.vehicle?.plate || r.vehiclePlate || "";

// ─── R3: semáforo, riesgo de Local Delay, cobros ───

export const SEVERITY_LABEL: Record<RouteSeverity, string> = { crit: "CRÍTICA", warn: "ATENCIÓN", normal: "EN CURSO", done: "CERRADA" };
export const SEVERITY_RANK: Record<RouteSeverity, number> = { crit: 0, warn: 1, normal: 2, done: 3 };

const nm = (x: string | null | undefined) => titleCase(x) || "—";
/** Texto corto (chip) y largo (panel) de una alerta. */
export function alertText(a: RouteAlert, scanCode?: string | null): { short: string; long: string } {
  const n = a.value, pl = n === 1 ? "" : "s";
  switch (a.code) {
    case "overdue": return { short: `${n} vencida${pl}`, long: `${n} guía${pl} con compromiso de HOY ya vencido y sin entregar — riesgo de Local Delay.` };
    case "due_soon": return { short: `${n} por vencer`, long: `${n} guía${pl} vence${n === 1 ? "" : "n"} en menos de 45 min.` };
    case "long_gap": return { short: `hueco ${durLabel(n)}`, long: `Hueco de ${durLabel(n)} entre "${nm(a.from)}" y "${nm(a.to)}".` };
    case "stalled": return { short: `sin act. ${durLabel(n)}`, long: `Sin actividad hace ${durLabel(n)} con paradas pendientes.` };
    case "exceptions": return { short: `${n} excepc.`, long: `${n} parada${pl} con DEX.` };
    case "no_scan": return { short: `${n} sin scan ${scanCode ?? ""}`.trim(), long: `${n} guía${pl} FedEx pendiente${pl} sin el escaneo ${scanCode ?? "de la sucursal"} de hoy.` };
    case "backlog": return { short: `${n} rezago`, long: `${n} guía${pl} de rezago: su compromiso venció en días anteriores (no cuenta para el semáforo).` };
  }
}

export type DueBucket = "backlog" | "overdue" | "soon" | "today" | "later";
const DAY_MS = 86_400_000;
/** Inicio del día (00:00 Hermosillo, UTC-7 fijo) de una fecha YYYY-MM-DD. */
export const hmoDayStart = (date: string) => Date.parse(`${date}T00:00:00-07:00`);
/** Mismo criterio que el backend (live-v2.util dueBucket). */
export function dueBucket(commitIso: string | null | undefined, now: number, date: string): DueBucket | null {
  const c = commitIso ? Date.parse(commitIso) : NaN;
  if (isNaN(c)) return null;
  const d0 = hmoDayStart(date);
  if (c < d0) return "backlog";
  if (c < now) return "overdue";
  if (c - now <= 45 * 60_000) return "soon";
  if (c < d0 + DAY_MS) return "today";
  return "later";
}

export const money = (n: number | null | undefined) =>
  n == null ? "—" : n.toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });

/** Hoy (YYYY-MM-DD) en hora de Hermosillo. */
export const todayHmo = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Hermosillo" });
