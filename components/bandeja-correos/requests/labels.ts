import { RequestListItem, RequestSituation, RequestType, RequestView } from "@/lib/types/inbox-requests";
import { hmoDay } from "../labels";

export const REQUEST_TYPE: Record<RequestType, { label: string; cls: string }> = {
  entregar: { label: "Entregar ya", cls: "border-red-200 bg-red-50 text-red-700" },
  regresar: { label: "Regresar, no entregar", cls: "border-amber-200 bg-amber-50 text-amber-800" },
  localizar: { label: "Localizar guía", cls: "border-sky-200 bg-sky-50 text-sky-700" },
  aclarar: { label: "Aclarar entrega", cls: "border-violet-200 bg-violet-50 text-violet-700" },
  referencias: { label: "Dar referencias", cls: "border-slate-200 bg-slate-50 text-slate-600" },
  otro: { label: "Sin clasificar", cls: "border-amber-200 bg-amber-50 text-amber-800" },
};

export const SITUATION: Record<RequestSituation, { label: string; cls: string }> = {
  atender: { label: "Se atiende", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  revisar: { label: "Por revisar", cls: "border-amber-200 bg-amber-50 text-amber-800" },
  no_se_hace: { label: "No se hace", cls: "border-slate-200 bg-slate-100 text-slate-500" },
};

export const REQUEST_VIEW: Record<RequestView, string> = { por_responder: "Por responder", respondidas: "Respondidas", resueltas: "Resueltas", todas: "Todas" };

export const carrierName = (c: RequestListItem["carrier"]) => (c === "dhl" ? "DHL" : "FedEx");

export type RequestState = "sin_sucursal" | "volvio" | "revisar" | "respondida" | "vencida" | "en_ruta" | "proceso" | "resuelta";
export const REQUEST_STATE: Record<RequestState, { label: string; cls: string }> = {
  sin_sucursal: { label: "Falta sucursal", cls: "border-amber-200 bg-amber-50 text-amber-800" },
  volvio: { label: "Volvieron a escribir", cls: "border-orange-300 bg-orange-50 text-orange-800" },
  revisar: { label: "Por revisar", cls: "border-amber-200 bg-amber-50 text-amber-800" },
  respondida: { label: "Respondida", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  vencida: { label: "Límite vencido", cls: "border-red-200 bg-red-50 text-red-700" },
  en_ruta: { label: "En ruta", cls: "border-sky-200 bg-sky-50 text-sky-700" },
  proceso: { label: "Falta responder", cls: "border-amber-200 bg-amber-50 text-amber-800" },
  resuelta: { label: "Resuelta", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
};

/** Lo más urgente que le falta a la solicitud. */
export function requestState(r: Pick<RequestListItem, "status" | "subsidiaryId" | "type" | "guides" | "deadlineAt" | "answerState">, now = Date.now()): RequestState {
  if (r.status === "resuelta") return "resuelta";
  if (!r.subsidiaryId) return "sin_sucursal";
  if (r.answerState === "volvio_a_escribir") return "volvio";
  if (r.type === "otro" || r.guides.revisar > 0) return "revisar";
  if (r.answerState === "respondida") return "respondida";
  if (r.deadlineAt && Date.parse(r.deadlineAt) < now) return "vencida";
  return r.guides.enRuta > 0 ? "en_ruta" : "proceso";
}

/** "hoy 16:00" · "mañana 10:00" · "24/12 10:00" (hora de Hermosillo). */
export function deadlineText(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString("en-CA", { timeZone: "America/Hermosillo" });
  const hour = d.toLocaleTimeString("es-MX", { timeZone: "America/Hermosillo", hour: "2-digit", minute: "2-digit", hour12: false });
  const name = day === hmoDay(0) ? "hoy" : day === hmoDay(1) ? "mañana" : day === hmoDay(-1) ? "ayer" : `${day.slice(8, 10)}/${day.slice(5, 7)}`;
  return `${name} ${hour}`;
}

export function timeLeft(iso: string, now = Date.now()): string {
  const min = Math.round((Date.parse(iso) - now) / 60_000);
  const a = Math.abs(min);
  const text = a < 60 ? `${a} min` : a < 1440 ? `${Math.floor(a / 60)} h ${a % 60} min` : `${Math.floor(a / 1440)} d ${Math.floor((a % 1440) / 60)} h`;
  return min >= 0 ? `faltan ${text}` : `venció hace ${text}`;
}

/** Búsqueda por guía, asunto o remitente (sin acentos ni mayúsculas). */
export function matchesRequest(r: Pick<RequestListItem, "subject" | "fromName" | "fromAddress" | "trackings">, q: string): boolean {
  const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const term = norm(q.trim());
  if (!term) return true;
  const digits = term.replace(/[\s-]/g, "");
  return [r.subject, r.fromName ?? "", r.fromAddress].some((x) => norm(x).includes(term)) || (/^\d{4,}$/.test(digits) && r.trackings.some((t) => t.includes(digits)));
}
