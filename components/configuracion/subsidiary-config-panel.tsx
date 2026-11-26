"use client";

import { PmyLoader, PmySpinner } from "@/components/ui/pmy-loader";
import { useState } from "react";
import { Panel, PanelContent, PanelDescription, PanelHeader, PanelTitle } from "@/components/ui/panel";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { SwitchRow } from "@/components/shared/switch-row";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Search, Building2, Warehouse } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSubsidiaries } from "@/hooks/services/subsidiaries/use-subsidiaries";
import { useUsers } from "@/hooks/services/users/use-users";
import { updateSubsidiary } from "@/lib/services/subsidiaries";
import type { Subsidiary } from "@/lib/types";
import { toast } from "@/lib/toast";

type FlagKey =
  | "monitorFedexCode67"
  | "monitorFedexCode44"
  | "trackFedexExternalDelivery"
  | "forceFedexStatusOverride"
  | "allowSameDayPreRegistrationFedexEvents"
  | "sortDispatchByPostalCode"
  | "sortDispatchByCarrier"
  | "validateDispatchByList"
  | "allowRouteClosureWithOtherStatus"
  | "closureAcceptsAnyDayDelivery"
  | "closureUntilNextDispatch"
  | "closureIncomeAtFedexEventTime"
  | "chargeDex03"
  | "chargeDex07"
  | "chargeDex08"
  | "chargeDelivered"
  | "generateDhlIncomeOnDelivery"
  | "countTransfersAsIncome"
  | "chargeSecondAbord"
  | "chargeOnlyFirstOfDay"
  | "routeClosureWithPreClosure"
  | "dispatchScreenV2";

const FLAGS: { key: FlagKey; label: string; hint: string }[] = [
  { key: "monitorFedexCode67", label: "Monitorear 67", hint: "Alerta si falta el código 67 (recepción FedEx)" },
  { key: "monitorFedexCode44", label: "Monitorear 44", hint: "Alerta si falta el código 44" },
  { key: "trackFedexExternalDelivery", label: "Rastrear entrega FedEx", hint: "Sigue la entrega que hace FedEx por su cuenta (OD)" },
  { key: "forceFedexStatusOverride", label: "Forzar estatus FedEx", hint: "Prioriza el estatus reportado por FedEx" },
  { key: "allowSameDayPreRegistrationFedexEvents", label: "Eventos FedEx pre-registro (mismo día)", hint: "Para sucursales que operan desde la bodega de FedEx: procesa eventos (DEX 07/08, cambio de fecha) anteriores al registro del paquete si son del mismo día. No cambia el estatus operativo." },
  { key: "sortDispatchByPostalCode", label: "Salidas a ruta por CP", hint: "Ordena los paquetes por código postal (escaneo, PDF y Excel). Si está apagado, se conserva el orden de escaneo." },
  { key: "sortDispatchByCarrier", label: "Salidas a ruta por paquetería", hint: "Separa FedEx (con cargas) y luego DHL, y dentro de cada una ordena por código postal (pantalla, PDF y Excel). Tiene prioridad sobre \"por CP\". También es el orden inicial en Bodega → Salida." },
  { key: "validateDispatchByList", label: "Validar por lista", hint: "Valida toda la lista escaneada en un solo envío (más rápido). Si está apagado, se validan uno por uno." },
  { key: "allowRouteClosureWithOtherStatus", label: "Cerrar ruta con otros estatus", hint: "Permite cerrar la ruta aunque queden paquetes en \"Otros Estatus\" venciendo hoy. Apagado = comportamiento histórico (bloquea)." },
  { key: "closureAcceptsAnyDayDelivery", label: "Cierre toma entregas de otro día", hint: "Si la guía ya está entregada, el cierre la cuenta como entregada aunque FedEx la haya entregado antes o después del día de la ruta. Solo entregados. Apagado = cuenta lo que pasó el día de la ruta." },
  { key: "closureUntilNextDispatch", label: "Cierre toma entregas y DEX del día siguiente", hint: "El cierre cuenta lo que FedEx reporta desde el día de la ruta hasta que la guía vuelve a salir en otra ruta. Así un entregado o un DEX reportado al día siguiente ya no se queda \"en ruta\". Apagado = cuenta solo lo que pasó el día de la ruta." },
  { key: "routeClosureWithPreClosure", label: "Cierre en pantalla completa con pre-cierre", hint: "El cierre de ruta abre en pantalla completa: primero se imprime el pre-cierre para el chofer y luego se compara guía por guía con lo que entregó; los estatus que se corrijan quedan registrados. Apagado = el cierre de siempre (ventana)." },
  { key: "dispatchScreenV2", label: "Salida a ruta con pantalla nueva", hint: "La nueva salida abre con el escáner primero, sugiere repartidor y unidad, muestra lo que falta, pide confirmación y enseña el avance (guardar, PDF, Excel, correo) con opción de reintentar el correo. La pantalla de siempre sigue disponible como \"Versión clásica\". Apagado = pantalla de siempre." },
];

// Reglas de INGRESO por sucursal (default = comportamiento histórico).
const INCOME_FLAGS: { key: FlagKey; label: string; hint: string }[] = [
  { key: "chargeDelivered", label: "Cobrar entregado", hint: "El paquete entregado genera ingreso." },
  { key: "chargeDex07", label: "Cobrar DEX07", hint: "Rechazado (07) genera ingreso." },
  { key: "chargeDex08", label: "Cobrar DEX08", hint: "Cliente no disponible (08) genera ingreso." },
  { key: "chargeDex03", label: "Cobrar DEX03", hint: "Dirección incorrecta (03). Apagado = no cuenta, pero el registro se conserva para cobrarlo después." },
  { key: "generateDhlIncomeOnDelivery", label: "Ingreso DHL al entregar", hint: "Genera el ingreso DHL al detectar la entrega, no solo en cierre de ruta." },
  { key: "countTransfersAsIncome", label: "Traslados cuentan", hint: "Tyco / aeropuerto / traslado especial cuentan como ingreso en finanzas." },
  { key: "chargeSecondAbord", label: "Cobrar 2do abordo (F2/31.5)", hint: "Suma el Monto 2do Abordo de la sucursal al costo de las cargas F2/31.5 normales (no aplica a 1.5 ton ni al sobreprecio de domingo/festivo)." },
  { key: "closureIncomeAtFedexEventTime", label: "Cierre cobra con la fecha real de entrega", hint: "El cierre de ruta registra el ingreso con la fecha y hora en que FedEx entregó (o dejó el DEX), aunque sea días después de la salida a ruta. Apagado = el cierre solo cobra lo que pasó el día de la ruta." },
  { key: "chargeOnlyFirstOfDay", label: "Solo cobrar la 1ra carga del día", hint: "Para consolidados de tipo carga: solo la primera carga del día cobra; las demás del mismo día se registran igual pero con ingreso $0. Apagado = todas cobran (histórico)." },
];

const toBool = (v: any): boolean =>
  v && typeof v === "object" && "data" in v ? v.data?.[0] === 1 : Boolean(v);

const NO_SUPERVISOR = "__none__";

export function SubsidiaryConfigPanel() {
  const { subsidiaries, isLoading, mutate } = useSubsidiaries();
  const { users } = useUsers();
  const [search, setSearch] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);

  const setSupervisor = async (sub: Subsidiary, userId: string) => {
    setSavingId(sub.id!);
    try {
      await updateSubsidiary(sub.id!, { supervisorUserId: userId === NO_SUPERVISOR ? null : userId } as any);
      await mutate();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "No se pudo guardar el supervisor.");
    } finally {
      setSavingId(null);
    }
  };

  const userLabel = (u: any) => [u?.name, u?.lastName].filter(Boolean).join(" ") || u?.email || u?.id;

  const filtered = (subsidiaries as Subsidiary[]).filter((s) =>
    s.name?.toLowerCase().includes(search.toLowerCase()),
  );

  const toggle = async (sub: Subsidiary, key: FlagKey, value: boolean) => {
    setSavingId(sub.id!);
    try {
      await updateSubsidiary(sub.id!, { [key]: value });
      await mutate();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "No se pudo guardar la configuración.");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>Configuración operativa por sucursal</PanelTitle>
        <PanelDescription>
          Flags de monitoreo y tracking de FedEx por sucursal (antes estaban fijos en el backend). Se guardan al instante.
        </PanelDescription>
      </PanelHeader>
      <PanelContent className="space-y-4">
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar sucursal…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>

        {isLoading ? (
          <PmyLoader size="sm" className="h-40 py-0" />
        ) : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground py-8 text-center">No hay sucursales que coincidan.</p>
        ) : (
          <div className="space-y-3">
            {filtered.map((sub) => (
              <div key={sub.id} className="rounded-lg border p-4">
                <div className="flex items-center gap-2 mb-3">
                  {toBool(sub.isWarehouse) ? <Warehouse className="h-4 w-4 text-primary" /> : <Building2 className="h-4 w-4 text-muted-foreground" />}
                  <span className="font-medium">{sub.name}</span>
                  {toBool(sub.isWarehouse) && <Badge variant="outline" className="text-[10px] border-primary/30 text-primary">Bodega</Badge>}
                  {savingId === sub.id && <PmySpinner className="h-3.5 w-3.5 text-muted-foreground ml-1" />}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {FLAGS.map((f) => (
                    <SwitchRow
                      key={f.key}
                      label={f.label}
                      hint={f.hint}
                      checked={Boolean(sub[f.key])}
                      disabled={savingId === sub.id}
                      onCheckedChange={(v) => toggle(sub, f.key, v)}
                    />
                  ))}
                </div>

                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mt-4 mb-2">Encargado / Supervisor</p>
                <div className="rounded-md bg-amber-50/60 px-3 py-2">
                  <Label className="text-sm">Autoriza los borrados de esta sucursal</Label>
                  <p className="text-[11px] text-muted-foreground leading-tight mb-2">
                    Si no se configura, autoriza el Admin Principal (superadmin).
                  </p>
                  <Select
                    value={(sub as any).supervisorUserId || NO_SUPERVISOR}
                    disabled={savingId === sub.id}
                    onValueChange={(v) => setSupervisor(sub, v)}
                  >
                    <SelectTrigger className="h-9 w-full sm:w-[320px]"><SelectValue placeholder="Seleccionar encargado…" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_SUPERVISOR}>— Admin Principal (default) —</SelectItem>
                      {users.map((u: any) => (
                        <SelectItem key={u.id} value={u.id}>{userLabel(u)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mt-4 mb-2">Reglas de ingreso</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {INCOME_FLAGS.map((f) => (
                    <div key={f.key} className="flex items-center justify-between gap-3 rounded-md bg-emerald-50/60 px-3 py-2">
                      <div className="min-w-0">
                        <Label className="text-sm">{f.label}</Label>
                        <p className="text-[11px] text-muted-foreground leading-tight">{f.hint}</p>
                      </div>
                      <Switch
                        checked={Boolean(sub[f.key])}
                        disabled={savingId === sub.id}
                        onCheckedChange={(v) => toggle(sub, f.key, v)}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </PanelContent>
    </Panel>
  );
}
