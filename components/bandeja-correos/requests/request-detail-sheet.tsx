"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PmyLoader, PmySpinner } from "@/components/ui/pmy-loader";
import { SucursalSelector } from "@/components/sucursal-selector";
import { useRequest } from "@/hooks/services/inbox/use-inbox-requests";
import { useAuthStore } from "@/store/auth.store";
import { hasPermission, isSuperRole } from "@/lib/access/permissions";
import { inboxErrorText } from "@/lib/services/inbox";
import {
  chooseRequestRecord, downloadRequestExcel, markRequestAnswered, notifyRequest, reopenRequest, resolveRequest, setRequestSubsidiary, setRequestType, validateRequest,
} from "@/lib/services/inbox-requests";
import { RequestDetail, RequestType } from "@/lib/types/inbox-requests";
import { Subsidiary } from "@/lib/types";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { formatDateTime } from "../labels";
import { carrierName, deadlineText, REQUEST_TYPE, SITUATION, timeLeft } from "./labels";
import { RequestGuidesTable } from "./request-guides-table";
import { AlarmClock, CheckCircle2, FileSpreadsheet, MailWarning, MessageCircle, Radar, RefreshCw, Reply, RotateCcw } from "lucide-react";

const SOURCE = { guias: "por sus guías en el sistema", correo: "por el correo", manual: "confirmada por una persona" };

/** Sin marcas de imágenes incrustadas ni renglones vacíos de más. */
const cleanText = (s: string | null) => (s ?? "").replace(/\[cid:[^\]]*\]/g, "").replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();

interface Props {
  id: string | null;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}

/** Panel lateral de una solicitud: guías validadas, avisos y seguimiento. */
export function RequestDetailSheet({ id, onOpenChange, onChanged }: Props) {
  const { data, isLoading, isError, mutate } = useRequest(id);
  return (
    <Sheet open={!!id} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto p-5 sm:max-w-6xl">
        <SheetHeader className="space-y-1 pr-8 text-left">
          <SheetTitle>{data?.request.subject ?? "Solicitud"}</SheetTitle>
          <SheetDescription>
            {data ? `${data.request.fromName || data.request.fromAddress} · llegó ${formatDateTime(data.request.receivedAt)}` : "Guías, avisos y seguimiento de la solicitud"}
          </SheetDescription>
        </SheetHeader>
        {data ? (
          <Body key={data.request.id} data={data} refresh={async () => { await mutate(); onChanged(); }} />
        ) : isLoading ? (
          <PmyLoader size="sm" text="Cargando solicitud…" className="h-40 py-0" />
        ) : isError ? (
          <p className="py-16 text-center text-sm text-red-700">No se encontró esa solicitud o no tienes acceso a su sucursal.</p>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function Body({ data, refresh }: { data: RequestDetail; refresh: () => Promise<void> }) {
  const { request: r, guides, conversation, sends } = data;
  const user = useAuthStore((s) => s.user);
  const canEdit = hasPermission(user, "correo.subir");
  const canNotify = hasPermission(user, "correo.avisar");
  const [busy, setBusy] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const [dialog, setDialog] = useState<"notify" | "resolve" | "answer" | null>(null);
  const [note, setNote] = useState("");
  // La conversación abre en el mensaje más reciente.
  const talk = useRef<HTMLDivElement>(null);
  useEffect(() => { if (talk.current) talk.current.scrollTop = talk.current.scrollHeight; }, [conversation.length]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);

  async function run<T>(kind: string, fn: () => Promise<T>, ok: string | ((x: T) => void), fail: string) {
    setBusy(kind);
    try {
      const x = await fn();
      if (typeof ok === "string") toast.success(ok); else ok(x);
      await refresh();
      return true;
    } catch (e) {
      toast.error(inboxErrorText(e, fail));
      return false;
    } finally {
      setBusy(null);
    }
  }

  const n = (s: keyof typeof SITUATION) => guides.filter((g) => g.situation === s).length;
  const open = r.status === "abierta";
  const onRoute = guides.filter((g) => g.maxPriority && g.dispatch && !g.dispatch.stale);
  const carrier = carrierName(r.carrier);
  const answered = r.answerState === "respondida";
  const wroteBack = r.answerState === "volvio_a_escribir";
  const drivers = new Set(onRoute.flatMap((g) => g.dispatch!.drivers.map((d) => d.name)));
  const checked = guides.map((g) => g.fedexCheckedAt).filter((x): x is string => !!x).sort().pop();

  return (
    <div className="space-y-4 pt-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {r.type === "otro" && canEdit ? (
          <Select onValueChange={(v) => run("type", () => setRequestType(r.id, v as RequestType), "Listo, se guardó qué piden", "No se pudo guardar")}>
            <SelectTrigger className="h-8 w-52" aria-label="Qué piden"><SelectValue placeholder="¿Qué piden?" /></SelectTrigger>
            <SelectContent>
              {(Object.keys(REQUEST_TYPE) as RequestType[]).filter((t) => t !== "otro").map((t) => <SelectItem key={t} value={t}>{REQUEST_TYPE[t].label}</SelectItem>)}
            </SelectContent>
          </Select>
        ) : (
          <Badge variant="outline" className={cn("font-medium", REQUEST_TYPE[r.type].cls)}>{REQUEST_TYPE[r.type].label}</Badge>
        )}
        {changing || !r.subsidiaryId ? (
          canEdit ? (
            <div className="flex items-center gap-2">
              <div className="w-56">
                <SucursalSelector
                  value={r.subsidiaryId ?? ""}
                  onValueChange={(v) => {
                    const sid = typeof v === "string" ? v : (v as Subsidiary)?.id;
                    if (sid && sid !== r.subsidiaryId) void run("sub", () => setRequestSubsidiary(r.id, sid), "Sucursal confirmada", "No se pudo cambiar la sucursal").then(() => setChanging(false));
                  }}
                />
              </div>
              {!r.subsidiaryId && <span className="text-xs text-amber-700">Confirma la sucursal: sin ella no se manda ningún aviso.</span>}
            </div>
          ) : (
            <span className="text-amber-700">Falta confirmar la sucursal</span>
          )
        ) : (
          <span>
            <b>{r.subsidiaryName}</b> <span className="text-slate-500">({r.subsidiarySource ? SOURCE[r.subsidiarySource] : ""})</span>
            {canEdit && <Button variant="link" className="h-auto px-1.5 py-0 text-sky-700" onClick={() => setChanging(true)}>Cambiar</Button>}
          </span>
        )}
      </div>

      {!open && (
        <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Resuelta {formatDateTime(r.resolvedAt)} {r.resolvedByName ? `por ${r.resolvedByName}` : "automáticamente"}{r.resolvedNote && <>: {r.resolvedNote}</>}</span>
        </div>
      )}
      {open && answered && (
        <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p><b>Respondida</b> {formatDateTime(r.answeredAt)} por {r.answeredByName}{r.inTime != null && r.deadlineAt && <> · <b>{r.inTime ? "a tiempo" : "tarde"}</b> (límite {deadlineText(r.deadlineAt)})</>}</p>
            <p className="mt-0.5 text-xs">
              {r.autoCloseAt ? `Si ${carrier} no vuelve a escribir, se marca resuelta sola el ${deadlineText(r.autoCloseAt)}.`
                : r.type === "aclarar" || r.type === "referencias" || r.type === "otro" ? "Sigue abierta hasta que alguien la marque resuelta."
                : "Sigue abierta hasta que sus guías se entreguen o se devuelvan."}
            </p>
          </div>
        </div>
      )}
      {open && wroteBack && (
        <div className="flex items-start gap-2 rounded-md border border-orange-300 bg-orange-50 px-3 py-2 text-sm text-orange-900">
          <MailWarning className="mt-0.5 h-4 w-4 shrink-0" />
          <span><b>{carrier} volvió a escribir</b> {formatDateTime(r.lastMessageAt)}, después de nuestra respuesta. Hay que contestar otra vez.</span>
        </div>
      )}
      {open && !answered && r.deadlineAt && (
        <div className={cn("flex items-center gap-2 rounded-md border px-3 py-2 text-sm", Date.parse(r.deadlineAt) - now < 3 * 3_600_000 ? "border-red-200 bg-red-50 text-red-900" : "border-amber-200 bg-amber-50 text-amber-900")}>
          <AlarmClock className="h-4 w-4 shrink-0" />
          <span>Responder antes de <b>{deadlineText(r.deadlineAt)}</b> · {timeLeft(r.deadlineAt, now)}</span>
        </div>
      )}
      {r.managerError && !r.managerNotifiedAt && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">El aviso a los encargados no se envió: {r.managerError}</div>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <b>{guides.length} {guides.length === 1 ? "guía" : "guías"}</b>
        {(["atender", "revisar", "no_se_hace"] as const).filter((s) => n(s)).map((s) => (
          <Badge key={s} variant="outline" className={cn("font-medium", SITUATION[s].cls)}>{n(s)} · {SITUATION[s].label.toLowerCase()}</Badge>
        ))}
        <span className="ml-auto text-xs text-slate-500">{r.carrier === "dhl" ? `Validado ${formatDateTime(r.validatedAt)}` : checked ? `FedEx consultado ${formatDateTime(checked)}` : "FedEx sin consultar"}</span>
        <Button size="sm" variant="outline" className="h-8 gap-1.5" disabled={!!busy} onClick={() => run("validate", () => validateRequest(r.id), "Guías validadas", "No se pudo validar")}>
          {busy === "validate" ? <PmySpinner className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />} Validar de nuevo
        </Button>
      </div>

      {guides.length ? (
        <RequestGuidesTable
          carrier={r.carrier}
          type={r.type}
          guides={guides}
          canEdit={canEdit && !busy}
          onChoose={(gid, rid) => run("choose", () => chooseRequestRecord(r.id, gid, rid), "Listo, se usará ese registro", "No se pudo elegir el registro")}
        />
      ) : (
        <p className="rounded-md border py-8 text-center text-sm text-slate-500">El correo no trae números de guía. Revisa el texto más abajo.</p>
      )}

      <div className="flex flex-wrap gap-2">
        {canNotify && open && (
          <Button size="sm" className="gap-1.5" disabled={!!busy || !r.subsidiaryId} onClick={() => setDialog("notify")}>
            <MessageCircle className="h-4 w-4" /> {r.managerNotifiedAt ? "Volver a avisar" : "Avisar ahora"}
          </Button>
        )}
        <Button size="sm" variant="outline" className="gap-1.5" disabled={!!busy || !guides.length} onClick={() => downloadRequestExcel(r.id, r.subject).catch(() => toast.error("No se pudo generar el Excel"))}>
          <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Descargar Excel
        </Button>
        {isSuperRole(user?.role) && onRoute.length > 0 && (
          <Button size="sm" variant="outline" className="gap-1.5" asChild><Link href="/operaciones/monitoreo-en-vivo"><Radar className="h-4 w-4" /> Monitoreo en vivo</Link></Button>
        )}
        {canEdit && open && !answered && (
          <Button size="sm" variant="outline" className="ml-auto gap-1.5" disabled={!!busy} onClick={() => { setNote(""); setDialog("answer"); }}><Reply className="h-4 w-4" /> Ya se respondió por otro medio</Button>
        )}
        {canEdit && (open ? (
          <Button size="sm" variant="outline" className={cn("gap-1.5", answered && "ml-auto")} disabled={!!busy} onClick={() => { setNote(""); setDialog("resolve"); }}><CheckCircle2 className="h-4 w-4" /> Marcar resuelta</Button>
        ) : (
          <Button size="sm" variant="outline" className="ml-auto gap-1.5" disabled={!!busy} onClick={() => run("reopen", () => reopenRequest(r.id), "Solicitud abierta de nuevo", "No se pudo abrir")}><RotateCcw className="h-4 w-4" /> Volver a abrir</Button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-[2fr_3fr]">
        <section className="rounded-md border p-3">
          <h3 className="mb-2 text-sm font-semibold">Mensajes enviados</h3>
          {!sends.length && <p className="text-sm text-slate-500">Todavía no se ha mandado ningún aviso.</p>}
          <ul className="space-y-1.5">
            {sends.map((s) => (
              <li key={s.id}>
                <details className="rounded border px-2 py-1 text-xs">
                  <summary className="flex cursor-pointer items-center gap-2">
                    <span className="tabular-nums text-slate-500">{formatDateTime(s.createdAt)}</span>
                    <span className="min-w-0 flex-1 truncate">{s.channel === "campana" ? "Campana" : "WhatsApp"} · {s.recipientName}</span>
                    <span className={s.status === "fallido" ? "text-red-700" : "text-emerald-700"}>{s.status === "fallido" ? "No enviado" : "Enviado"}</span>
                  </summary>
                  <p className="mt-1.5 whitespace-pre-wrap border-t pt-1.5 text-slate-700">{s.error ? `${s.error}\n\n` : ""}{s.body}</p>
                </details>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-md border p-3">
          <h3 className="mb-2 text-sm font-semibold">Conversación</h3>
          <div ref={talk} className="max-h-96 space-y-3 overflow-y-auto pr-1">
            {conversation.map((m) => (
              <div key={m.id} className={cn("flex", m.own && "justify-end")}>
                <div className={cn("max-w-[85%] rounded-lg border px-3 py-2", m.own ? "border-emerald-200 bg-emerald-50" : "bg-slate-50")}>
                  <p className="text-[11px] text-slate-500"><b>{m.from}</b> · {formatDateTime(m.at)}{m.own && (m.manual ? " · marcada a mano" : " · nuestra respuesta")}</p>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-slate-700">{cleanText(m.text) || (m.own ? "Texto no disponible" : "(sin texto)")}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <Dialog open={dialog === "notify"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Mandar los avisos por WhatsApp?</DialogTitle>
            <DialogDescription>
              {drivers.size ? `Se avisará a ${[...drivers].join(", ")} (${onRoute.length} ${onRoute.length === 1 ? "guía" : "guías"} en ruta) y a los encargados` : "Ningún chofer trae estas guías ahora. Se avisará solo a los encargados"} de {r.subsidiaryName}, con el Excel.
              Antes de mandarlos se validan otra vez las guías.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>Cancelar</Button>
            <Button
              disabled={!!busy}
              onClick={async () => {
                await run("notify", () => notifyRequest(r.id), (x) => {
                  if (x.errors.length) toast.error(x.errors.join(" · "));
                  if (x.drivers + x.managers) toast.success(`Avisos enviados: ${x.drivers} a choferes y ${x.managers} a encargados`);
                }, "No se pudieron mandar los avisos");
                setDialog(null);
              }}
            >
              {busy === "notify" && <PmySpinner className="mr-1.5 h-4 w-4" />} Mandar avisos
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "answer"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Cómo se respondió?</DialogTitle>
            <DialogDescription>Por teléfono, por WhatsApp o desde otro correo. Queda con tu nombre y la hora.</DialogDescription>
          </DialogHeader>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder={`Ej. Se habló con ${carrier}`} aria-label="Cómo se respondió" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>Cancelar</Button>
            <Button disabled={!!busy || !note.trim()} onClick={async () => { if (await run("answer", () => markRequestAnswered(r.id, note), "Solicitud respondida", "No se pudo guardar")) setDialog(null); }}>Marcar respondida</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "resolve"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Marcar como resuelta</DialogTitle>
            <DialogDescription>Escribe cómo se resolvió. Sus guías dejarán de tener prioridad máxima.</DialogDescription>
          </DialogHeader>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Ej. Se mandaron las referencias a FedEx" aria-label="Cómo se resolvió" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>Cancelar</Button>
            <Button disabled={!!busy || !note.trim()} onClick={async () => { if (await run("resolve", () => resolveRequest(r.id, note), "Solicitud resuelta", "No se pudo guardar")) { setDialog(null); } }}>Marcar resuelta</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
