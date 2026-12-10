import type { DeletionRow } from "@/lib/services/package-deletion";

/** Lo que se borra junto con la guía, agrupado en llano (llave 'tabla:acción' del backend). */
export const DELETE_GROUPS: [string, string[]][] = [
  ["Eventos de estatus", ["shipment_status:delete"]],
  ["Registro en salida a ruta", ["package_dispatch_history:delete", "package_dispatch_change:delete"]],
  ["Renglón de cierre de ruta", ["route_closure_package:delete", "route_closure_manual_status:delete", "route_closure_pod_packages:delete", "route_closure_returned_packages:delete"]],
  ["Inventarios", ["inventory_shipment:delete", "inventory_charge_shipments:delete"]],
  ["Pago (COD)", ["payment:delete"]],
  ["Traspasos y entregas en bodega", ["package_transfer:delete", "warehouse_delivery:delete", "for-pick-up:delete"]],
  ["LD, remisiones, rastreo", ["daily_ld:delete", "shipment_remittance:delete", "tracking_sync_observation:delete", "tracking_sync_income_observation:delete", "devolution:delete"]],
];

/** Grupos con algo que borrar, sumando uno o varios registros. */
export function deleteGroups(rows: DeletionRow[]): [string, number][] {
  return DELETE_GROUPS.map(([label, keys]) => [label, rows.reduce((s, r) => s + keys.reduce((a, k) => a + (r.counts[k] ?? 0), 0), 0)] as [string, number]).filter(
    ([, n]) => n > 0,
  );
}

/** "copia 2 de 2" para guías que existen más de una vez en el resultado. */
export function copyLabels(rows: DeletionRow[]): Map<string, string> {
  const byTn = new Map<string, DeletionRow[]>();
  for (const r of rows) byTn.set(r.trackingNumber, [...(byTn.get(r.trackingNumber) ?? []), r]);
  const out = new Map<string, string>();
  for (const group of byTn.values()) {
    if (group.length < 2) continue;
    group.forEach((r, i) => out.set(r.id, `Repetida · copia ${i + 1} de ${group.length}`));
  }
  return out;
}

export const money = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
