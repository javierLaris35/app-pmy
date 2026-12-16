"use client";

import { useEffect, useMemo, useState } from "react";
import { Copy, MessageCircle, PhoneOutgoing, Truck, User } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import {
  postLiveContact, prettyPhone, telHref, titleCase, vehicleLabel, waHref,
  isFinalStatus, type LiveContact,
} from "@/lib/services/monitoring/live-v2";
import { templatesFor, type ContactTarget } from "@/lib/services/monitoring/live-v2-contact";

export type { ContactTarget };

const COMPANY = "Paquetería y Mensajería del Yaqui";

/**
 * Contactar al chofer o a un cliente: llamar (tel:) o abrir WhatsApp con el mensaje
 * listo (wa.me). La persona hace la llamada / envía el mensaje desde su equipo;
 * cada contacto queda REGISTRADO (monitoring_contact_log) y aparece en la actividad.
 */
export function ContactDialog({ target, subsidiaryId, onClose, onLogged }: {
  target: ContactTarget | null;
  subsidiaryId: string;
  onClose: () => void;
  onLogged: (c: LiveContact) => void;
}) {
  const people = useMemo(() => {
    if (!target) return [];
    return target.type === "driver"
      ? target.route.drivers.filter((d) => d.phone).map((d) => ({ name: d.name, phone: d.phone! }))
      : target.stop.recipientPhone ? [{ name: target.stop.recipientName ?? "Cliente", phone: target.stop.recipientPhone }] : [];
  }, [target]);
  const [who, setWho] = useState(0);
  const tpls = useMemo(() => (target ? templatesFor(target, COMPANY) : { list: [], suggested: "" }), [target]);
  const [tplKey, setTplKey] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!target) return;
    setWho(0);
    setTplKey(tpls.suggested);
    setMsg(tpls.list.find((t) => t.key === tpls.suggested)?.text ?? "");
  }, [target, tpls]);

  if (!target) return null;
  const person = people[who];
  const r = target.route;

  const log = async (channel: "call" | "whatsapp") => {
    if (!person) return;
    setBusy(true);
    try {
      const c = await postLiveContact({
        dispatchId: r.id, subsidiaryId, targetType: target.type, targetName: person.name, phone: person.phone, channel,
        template: channel === "whatsapp" ? tplKey : null, message: channel === "whatsapp" ? msg : null,
        // Cliente: su parada. Chofer con "Prioridad de entrega": la parada en riesgo.
        trackingNumber: target.type === "customer" ? target.stop.packages[0]?.trackingNumber ?? null : target.prio?.packages.find((p) => !isFinalStatus(p.status))?.trackingNumber ?? null,
        stopKey: target.type === "customer" ? target.stop.stopKey : target.prio?.stopKey ?? null,
      });
      onLogged(c);
    } catch {
      toast.warning("No se pudo registrar el contacto", { description: "La llamada / el mensaje sí se abrió." });
    } finally {
      setBusy(false);
    }
  };

  const call = () => {
    if (!person) return;
    window.location.href = telHref(person.phone);
    void log("call");
  };
  const whatsapp = () => {
    const href = person ? waHref(person.phone, msg) : null;
    if (!href) { toast.error("El teléfono no es válido para WhatsApp"); return; }
    window.open(href, "_blank", "noopener");
    void log("whatsapp");
    onClose();
  };
  const copy = async () => {
    if (!person) return;
    await navigator.clipboard?.writeText(person.phone.replace(/\D/g, ""));
    toast.success("Número copiado");
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className={cn("grid h-8 w-8 place-items-center rounded-full", target.type === "driver" ? "text-white" : "bg-slate-100 text-slate-700")}
              style={target.type === "driver" ? { background: "hsl(var(--primary))" } : undefined}>
              {target.type === "driver" ? <Truck className="h-4 w-4" /> : <User className="h-4 w-4" />}
            </span>
            {person ? titleCase(person.name) : target.type === "driver" ? "Chofer" : titleCase(target.stop.recipientName)}
          </DialogTitle>
          <DialogDescription>
            {target.type === "driver"
              ? ["Chofer", titleCase(r.routeNames), vehicleLabel(r)].filter(Boolean).join(" · ")
              : `Cliente · ${target.stop.recipientAddress ?? ""} · ${target.stop.packages.length} guía(s)`}
          </DialogDescription>
        </DialogHeader>

        {!person ? (
          <p className="rounded-md bg-muted px-3 py-4 text-center text-sm text-muted-foreground">
            {target.type === "driver" ? "El chofer no tiene teléfono capturado (Administración → Choferes)." : "La guía no trae teléfono del cliente."}
          </p>
        ) : (
          <div className="space-y-3 text-sm">
            {people.length > 1 && (
              <div className="flex flex-wrap gap-1">
                {people.map((p, i) => (
                  <button key={p.phone + i} type="button" onClick={() => setWho(i)}
                    className={cn("rounded-full border px-2.5 py-0.5 text-xs", who === i ? "border-foreground bg-foreground text-white" : "hover:bg-muted")}>{titleCase(p.name)}</button>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <span className="font-mono">{prettyPhone(person.phone)}</span>
              <Button variant="outline" size="sm" className="ml-auto h-8" onClick={call} disabled={busy}><PhoneOutgoing className="mr-1.5 h-3.5 w-3.5" />Llamar</Button>
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={copy} title="Copiar número"><Copy className="h-3.5 w-3.5" /></Button>
            </div>
            <div>
              <div className="mb-1.5 text-xs font-medium text-muted-foreground">Mensaje de WhatsApp</div>
              <div className="mb-2 flex flex-wrap gap-1">
                {tpls.list.map((t) => (
                  <button key={t.key} type="button" onClick={() => { setTplKey(t.key); setMsg(t.text); }}
                    className={cn("rounded-full border px-2.5 py-0.5 text-xs", tplKey === t.key ? "border-foreground bg-foreground text-white" : "hover:bg-muted")}>{t.label}</button>
                ))}
              </div>
              <Textarea rows={3} value={msg} onChange={(e) => { setMsg(e.target.value); setTplKey(null); }} className="resize-none" />
            </div>
            <p className="text-[11px] text-muted-foreground">Se abre WhatsApp (web o app) con el mensaje listo y tú lo envías. El contacto queda registrado en la actividad de la ruta.</p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button className="bg-green-600 hover:bg-green-700" onClick={whatsapp} disabled={!person || !msg.trim() || busy}>
            <MessageCircle className="mr-1.5 h-4 w-4" />Abrir WhatsApp
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
