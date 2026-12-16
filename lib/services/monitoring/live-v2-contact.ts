import { hm, isFinalStatus, titleCase, type LiveRoute, type LiveStop } from "./live-v2";

/** Plantillas de WhatsApp de Monitoreo en vivo v2 (chofer / cliente). Lógica pura, probada aparte. */
export type ContactTarget =
  /** `prio`: parada en riesgo de Local Delay que se le pide priorizar. */
  | { type: "driver"; route: LiveRoute; prio?: LiveStop }
  | { type: "customer"; route: LiveRoute; stop: LiveStop };

type Tpl = { key: string; label: string; text: string };

const firstName = (s: string) => titleCase(s).split(" ")[0] ?? "";

/** Plantillas por destinatario; `suggested` = la que conviene según el estado. */
export function templatesFor(t: ContactTarget, company: string): { list: Tpl[]; suggested: string } {
  const r = t.route, route = titleCase(r.routeNames);
  if (t.type === "driver") {
    const n = firstName(r.driverNames ?? "");
    const list = [
      { key: "avance", label: "Avance", text: `Hola ${n}, ¿cómo vas con la ruta ${route}? Te faltan ${r.totals.pending} guías.` },
      { key: "sin_actividad", label: "Sin actividad", text: `Hola ${n}, no vemos escaneos desde las ${hm(r.lastActivityAt) || "—"}. ¿Todo bien?` },
      { key: "cierre", label: "Cierre", text: `Hola ${n}, recuerda hacer el cierre de la ruta ${route} al llegar a bodega.` },
      { key: "prioridad_entrega", label: "Prioridad de entrega", text: prioText(t.prio, n) },
    ];
    const suggested = t.prio ? "prioridad_entrega" : r.phase === "atbase" || r.phase === "returning" ? "cierre" : r.phase === "route" && r.idleMinutes >= 30 ? "sin_actividad" : "avance";
    return { list, suggested };
  }
  const s = t.stop, name = titleCase(s.recipientName), tn = s.packages[0]?.trackingNumber ?? "";
  const list = [
    { key: "en_camino", label: "En camino", text: `Hola ${name}, le escribimos de ${company}. Su paquete ${tn} va en camino y llega hoy.` },
    { key: "no_localizado", label: "No localizado", text: `Hola ${name}, le escribimos de ${company}. Nuestro repartidor está cerca de ${s.recipientAddress ?? "su domicilio"} y no logra ubicarlo. ¿Nos comparte una referencia?` },
    { key: "reprogramar", label: "Reprogramar", text: `Hola ${name}, le escribimos de ${company}. No fue posible entregar su paquete ${tn}. ¿En qué horario le podemos visitar?` },
  ];
  return { list, suggested: s.state === "dex" ? "reprogramar" : "en_camino" };
}

/** Pide al chofer priorizar la parada en riesgo (o, sin parada, las guías que vencen hoy). */
function prioText(st: LiveStop | undefined, n: string): string {
  if (!st) return `Hola ${n}, tienes guías que vencen su compromiso hoy. Priorízalas por favor.`;
  const tn = st.packages.find((p) => !isFinalStatus(p.status))?.trackingNumber ?? st.packages[0]?.trackingNumber ?? "";
  return `Hola ${n}, PRIORIDAD: la guía ${tn} de ${titleCase(st.recipientName) || "el cliente"} (${st.recipientAddress ?? "sin dirección"}) vence su compromiso. ¿La puedes entregar en tu siguiente parada?`;
}
