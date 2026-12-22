"use client";

import { useEffect, useState } from "react";
import { Panel, PanelContent, PanelDescription, PanelHeader, PanelTitle } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PmyLoader } from "@/components/ui/pmy-loader";
import { SwitchRow } from "@/components/shared/switch-row";
import { REQUEST_TYPE } from "@/components/bandeja-correos/requests/labels";
import { useRequestSettings } from "@/hooks/services/inbox/use-inbox-requests";
import { inboxErrorText } from "@/lib/services/inbox";
import { updateRequestSettings } from "@/lib/services/inbox-requests";
import { RequestSettings } from "@/lib/types/inbox-requests";
import { toast } from "@/lib/toast";

const lines = (s: string) => s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);

/** Configuración → Correos → Solicitudes: avisos automáticos, palabras que clasifican y quién puede reenviar. */
export function RequestsPanel() {
  const { data, mutate, isError } = useRequestSettings();
  const [phrases, setPhrases] = useState<Record<string, string>>({});
  const [forwarders, setForwarders] = useState("");
  const [days, setDays] = useState("3");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!data) return;
    setPhrases(Object.fromEntries(data.rules.map((r) => [r.type, r.phrases.join("\n")])));
    setForwarders(data.forwarders.join("\n"));
    setDays(String(data.autoCloseDays));
  }, [data]);

  async function save(body: Parameters<typeof updateRequestSettings>[0], ok: string) {
    setBusy(true);
    try {
      await mutate(await updateRequestSettings(body), { revalidate: false });
      toast.success(ok);
    } catch (e) {
      toast.error(inboxErrorText(e, "No se pudo guardar"));
    } finally {
      setBusy(false);
    }
  }

  if (!data) return isError ? <p className="py-8 text-center text-sm text-red-700">No se pudo cargar la configuración de solicitudes.</p> : <PmyLoader size="sm" className="h-32 py-0" />;
  const saveRules = () => save({ rules: data.rules.map((r) => ({ type: r.type, phrases: lines(phrases[r.type] ?? "") })) as RequestSettings["rules"] }, "Reglas guardadas");
  const validDays = /^\d+$/.test(days.trim()) && Number(days) <= 60;

  return (
    <div className="space-y-4">
      <Panel>
        <PanelHeader>
          <PanelTitle>Avisos por WhatsApp</PanelTitle>
          <PanelDescription>Al encenderlos solo se avisa de los correos que lleguen a partir de ese momento.</PanelDescription>
        </PanelHeader>
        <PanelContent className="grid gap-2 sm:grid-cols-2">
          <SwitchRow id="req-drivers" label="Avisar al chofer que trae la guía" hint="Un mensaje por chofer con todas sus guías. Los textos se editan en WhatsApp." checked={data.driversEnabled} disabled={busy} onCheckedChange={(v) => save({ driversEnabled: v }, v ? "Avisos a choferes encendidos" : "Avisos a choferes apagados")} />
          <SwitchRow id="req-managers" label="Avisar a los encargados" hint="Con Excel de las guías. Se manda a los contactos de Alertas operativas de la sucursal o, si no hay, a los grupos generales." checked={data.managersEnabled} disabled={busy} onCheckedChange={(v) => save({ managersEnabled: v }, v ? "Avisos a encargados encendidos" : "Avisos a encargados apagados")} />
        </PanelContent>
      </Panel>
      <Panel>
        <PanelHeader>
          <PanelTitle>Cómo se reconoce una solicitud</PanelTitle>
          <PanelDescription>Frases del asunto, una por renglón. No importan acentos ni mayúsculas. Si un asunto coincide con varias, gana la primera de esta lista.</PanelDescription>
        </PanelHeader>
        <PanelContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.rules.map((r) => (
              <div key={r.type} className="space-y-1">
                <Label htmlFor={`rule-${r.type}`}>{REQUEST_TYPE[r.type].label}</Label>
                <Textarea id={`rule-${r.type}`} rows={4} value={phrases[r.type] ?? ""} onChange={(e) => setPhrases((p) => ({ ...p, [r.type]: e.target.value }))} />
              </div>
            ))}
          </div>
          <Button size="sm" disabled={busy} onClick={saveRules}>Guardar reglas</Button>
        </PanelContent>
      </Panel>
      <Panel>
        <PanelHeader>
          <PanelTitle>Respuestas de nuestra gente</PanelTitle>
          <PanelDescription>Para saber qué solicitudes ya se contestaron.</PanelDescription>
        </PanelHeader>
        <PanelContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="req-forwarders">Correos propios</Label>
              <Textarea id="req-forwarders" rows={3} value={forwarders} onChange={(e) => setForwarders(e.target.value)} placeholder="correo@empresa.com o empresa.com" />
              <p className="text-[11px] text-slate-500">Correos o dominios, uno por renglón. Sus “RE:” marcan la solicitud como respondida y sus “RV:” crean solicitudes.</p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="req-days">Cerrar sola si no vuelven a escribir</Label>
              <div className="flex items-center gap-2 text-sm"><Input id="req-days" type="number" min={0} max={60} className="h-9 w-20" value={days} onChange={(e) => setDays(e.target.value)} /> días después de responder</div>
              <p className="text-[11px] text-slate-500">Solo “Aclarar entrega” y “Dar referencias”. Con 0 no se cierran solas.</p>
            </div>
          </div>
          <Button size="sm" disabled={busy || !validDays} onClick={() => save({ forwarders: lines(forwarders), autoCloseDays: Number(days) }, "Respuestas guardadas")}>Guardar</Button>
        </PanelContent>
      </Panel>
    </div>
  );
}
