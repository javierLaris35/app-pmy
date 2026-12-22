"use client";

import { PmyLoader, PmySpinner } from "@/components/ui/pmy-loader";
import { useSearchParams } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";
import { PaginationState } from "@tanstack/react-table";
import { DataTable } from "@/components/data-table/data-table";
import { AppLayout } from "@/components/app-layout";
import { OperationHeader } from "@/components/shared/operation-header";
import { SucursalSelector } from "@/components/sucursal-selector";
import { withAuth } from "@/hoc/withAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/store/auth.store";
import { hasPermission } from "@/lib/access/permissions";
import { useInboxMessages } from "@/hooks/services/inbox/use-inbox";
import { inboxErrorText, syncInbox } from "@/lib/services/inbox";
import { InboxCarrier, InboxView } from "@/lib/types/inbox";
import { Subsidiary } from "@/lib/types";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { CarrierSwitch } from "@/components/shared/carrier-switch";
import { getInboxColumns } from "@/components/bandeja-correos/inbox-columns";
import { InboxDetailSheet } from "@/components/bandeja-correos/inbox-detail-sheet";
import { VIEW_LABEL, hmoDay } from "@/components/bandeja-correos/labels";
import { InboxSearch } from "@/components/bandeja-correos/lookup/inbox-search";
import { LookupSheet, LookupView } from "@/components/bandeja-correos/lookup/lookup-sheet";
import { EmailHighlight, EmailRef } from "@/lib/types/inbox-lookup";
import { RequestsView } from "@/components/bandeja-correos/requests/requests-view";
import { REQUEST_STATE, REQUEST_TYPE } from "@/components/bandeja-correos/requests/labels";
import { useRequests } from "@/hooks/services/inbox/use-inbox-requests";
import { RequestView } from "@/lib/types/inbox-requests";
import { FilterChip } from "@/components/ui/filter-chip";
import { Inbox, RefreshCw, CalendarRange, Search } from "lucide-react";

const VIEWS: InboxView[] = ["falta_confirmar", "listos", "subidos", "todos", "ignorado"];
const EMPTY: Record<InboxView, string> = {
  falta_confirmar: "No hay correos por confirmar",
  listos: "No hay guías pendientes de subir",
  subidos: "Todavía no hay correos subidos en estas fechas",
  todos: "No llegaron correos en estas fechas",
  ignorado: "No hay correos ignorados",
};

const TYPE_OPTIONS = Object.entries(REQUEST_TYPE).map(([value, t]) => ({ value, label: t.label }));
const STATE_OPTIONS = Object.entries(REQUEST_STATE).filter(([v]) => v !== "resuelta").map(([value, s]) => ({ value, label: s.label }));

const CARRIER_LABEL: Record<InboxCarrier, string> = { fedex: "FedEx", dhl: "DHL" };

function BandejaCorreosPage() {
  const user = useAuthStore((s) => s.user);
  const canConfigure = hasPermission(user, "correo.configurar");

  // "Para subir" (archivos de consolidados) o "Solicitudes" (peticiones sobre guías concretas).
  const [mode, setMode] = useState<"subir" | "solicitudes">("subir");
  const [reqView, setReqView] = useState<RequestView>("por_responder");
  const [reqId, setReqId] = useState<string | null>(null);
  const [reqQ, setReqQ] = useState("");
  const [reqTypes, setReqTypes] = useState<string[]>([]);
  const [reqStates, setReqStates] = useState<string[]>([]);
  // Enlace del WhatsApp o de la campana: ?modo=solicitudes&solicitud=<id>.
  const params = useSearchParams();
  useEffect(() => {
    if (params.get("modo") !== "solicitudes") return;
    setMode("solicitudes");
    setReqId(params.get("solicitud"));
  }, [params]);
  /** El enlace se puede copiar o recargar y regresa a lo mismo. */
  const syncUrl = (m: typeof mode, id: string | null) => {
    const url = m === "solicitudes" ? `?modo=solicitudes${id ? `&solicitud=${id}` : ""}` : window.location.pathname;
    window.history.replaceState(window.history.state, "", url);
  };
  const openRequest = (id: string | null) => { setReqId(id); syncUrl("solicitudes", id); };

  const [carrier, setCarrier] = useState<InboxCarrier>("fedex");
  const [view, setView] = useState<InboxView>("falta_confirmar");
  const [subsidiaryId, setSubsidiaryId] = useState("");
  const [from, setFrom] = useState(() => hmoDay(-6));
  const [to, setTo] = useState(() => hmoDay(0));
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 50 });
  const [openId, setOpenId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  // Buscador: correo abierto señalando lo encontrado + pila de detalles (consolidado ↔ guía).
  const [highlight, setHighlight] = useState<EmailHighlight | null>(null);
  const [stack, setStack] = useState<LookupView[]>([]);
  const [lookupOpen, setLookupOpen] = useState(false);
  const pushLookup = (v: LookupView, reset = false) => {
    setStack((s) => (reset ? [v] : [...s, v]));
    setLookupOpen(true);
  };
  /** Abrir un correo desde el buscador o un detalle; al cerrarlo se regresa al detalle. */
  const openEmail = (e: EmailRef, found: { text: string; label: string }, fromDetail: boolean) => {
    if (!fromDetail) setStack([]);
    setLookupOpen(false);
    setHighlight({ ...found, attachmentId: e.attachmentId, sheet: e.sheet, where: e.where });
    setOpenId(e.id);
  };

  const { data, isLoading, mutate } = useInboxMessages({
    carrier,
    status: view,
    subsidiaryId: subsidiaryId || undefined,
    from,
    to,
    page: pagination.pageIndex + 1,
    pageSize: pagination.pageSize,
  });
  const openRequests = useRequests({ view: "por_responder", carrier, subsidiaryId: subsidiaryId || undefined, from, to }).data?.counts.porResponder ?? 0;
  const columns = useMemo(() => getInboxColumns(), []);

  const resetPage = () => setPagination((p) => ({ ...p, pageIndex: 0 }));

  async function handleSync() {
    setSyncing(true);
    try {
      const r = await syncInbox();
      if (r.skipped) toast.info(r.skipped);
      else toast.success(r.saved ? `Llegaron ${r.saved} correos nuevos` : "No hay correos nuevos");
      await mutate();
    } catch (e) {
      toast.error(inboxErrorText(e, "No se pudo leer el correo"));
    } finally {
      setSyncing(false);
    }
  }

  return (
    <AppLayout>
      <div className="flex min-h-screen flex-col gap-4 p-4 md:p-5">
        <OperationHeader
          icon={Inbox}
          title="Bandeja de correos"
          description="Archivos para subir y solicitudes de FedEx y DHL"
          actions={
            <div className="flex flex-wrap items-center justify-end gap-2">
              <div className="inline-flex rounded-md border bg-white p-0.5" role="tablist" aria-label="Tipo de correos">
                {([["subir", "Para subir"], ["solicitudes", "Solicitudes"]] as const).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => { setMode(m); setReqId(null); syncUrl(m, null); }}
                    className={cn("inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded px-3 text-sm font-medium transition-colors", mode === m ? "bg-primary text-primary-foreground" : "text-slate-600 hover:bg-slate-100")}
                  >
                    {label}
                    {m === "solicitudes" && openRequests > 0 && <span title="Por responder" className={cn("rounded-full px-1.5 text-[11px] tabular-nums", mode === m ? "bg-white/25" : "bg-red-100 text-red-700")}>{openRequests}</span>}
                  </button>
                ))}
              </div>
              {mode === "solicitudes" && (
                <>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input value={reqQ} onChange={(e) => setReqQ(e.target.value)} placeholder="Guía, asunto o remitente" aria-label="Buscar solicitud" className="h-9 w-52 pl-8" />
                  </div>
                  <FilterChip title="Qué piden" options={TYPE_OPTIONS} selected={reqTypes} onChange={setReqTypes} searchable={false} className="h-9" />
                  <FilterChip title="Estado" options={STATE_OPTIONS} selected={reqStates} onChange={setReqStates} searchable={false} className="h-9" />
                </>
              )}
              <div className="w-56">
                <SucursalSelector
                  value={subsidiaryId}
                  onValueChange={(v) => {
                    setSubsidiaryId(typeof v === "string" ? v : (v as Subsidiary)?.id ?? "");
                    resetPage();
                  }}
                />
              </div>
              {(mode === "subir" || reqView === "resueltas" || reqView === "todas") && (
                <>
              <Input type="date" value={from} max={to} onChange={(e) => { setFrom(e.target.value); resetPage(); }} className="h-9 w-36" aria-label="Desde" />
              <Input type="date" value={to} min={from} onChange={(e) => { setTo(e.target.value); resetPage(); }} className="h-9 w-36" aria-label="Hasta" />
                </>
              )}
              {canConfigure && (
                <Button size="sm" className="gap-2 whitespace-nowrap" onClick={handleSync} disabled={syncing}>
                  {syncing ? <PmySpinner className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />} Revisar correo ahora
                </Button>
              )}
            </div>
          }
        />

        {mode === "solicitudes" ? (
          <RequestsView
            carrier={carrier}
            onCarrierChange={(c) => { setCarrier(c); resetPage(); }}
            view={reqView}
            onViewChange={(v) => { setReqView(v); if (v === "resueltas") setReqStates([]); }}
            subsidiaryId={subsidiaryId}
            from={from}
            to={to}
            q={reqQ}
            types={reqTypes}
            states={reqStates}
            openId={reqId}
            onOpen={openRequest}
          />
        ) : (
          <>
        <InboxSearch
          onOpenEmail={(e, found) => openEmail(e, found, false)}
          onOpenConsolidated={(query) => pushLookup({ kind: "cons", query }, true)}
          onOpenGuide={(tracking) => pushLookup({ kind: "guide", tracking }, true)}
        />

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Paquetería: cada una con su propia lista (DHL = remitente de un dominio DHL). */}
          <CarrierSwitch
            className="mr-2"
            value={carrier}
            onChange={(c) => {
              setCarrier(c);
              resetPage();
            }}
            counts={data?.carrierCounts}
            countTitle="Pendientes"
          />
          {VIEWS.map((v) => (
            <Button
              key={v}
              size="sm"
              variant={view === v ? "default" : "outline"}
              className="h-8 gap-1.5 rounded-full px-3"
              onClick={() => {
                setView(v);
                resetPage();
              }}
            >
              {VIEW_LABEL[v]}
              <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", view === v ? "bg-white/20" : "bg-slate-100 text-slate-600")}>
                {data?.counts?.[v] ?? 0}
              </span>
            </Button>
          ))}
        </div>

        {data?.outsideDates && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900">
            <CalendarRange className="h-4 w-4 shrink-0 text-sky-600" />
            <span>
              Hay <b>{data.outsideDates.count}</b> correo(s) de {CARRIER_LABEL[carrier]} en “{VIEW_LABEL[view]}” fuera de estas fechas.
            </span>
            <Button
              size="sm"
              variant="link"
              className="h-auto p-0 text-sky-700"
              onClick={() => {
                setFrom(data.outsideDates!.oldestDay);
                setTo(hmoDay(0));
                resetPage();
              }}
            >
              Ver todos
            </Button>
          </div>
        )}

        {isLoading && !data ? (
          <PmyLoader size="sm" text="Cargando correos…" className="h-32 rounded-md border bg-white py-0" />
        ) : (data?.items?.length ?? 0) === 0 ? (
          <div className="rounded-md border bg-white py-16 text-center text-sm text-slate-400">{EMPTY[view]}</div>
        ) : (
          <DataTable
            columns={columns}
            data={data?.items ?? []}
            hideToolbar
            hideSelectionCount
            manualPagination
            pageCount={Math.max(1, Math.ceil((data?.total ?? 0) / pagination.pageSize))}
            pagination={pagination}
            onPaginationChange={setPagination}
            autoResetPageIndex={false}
            onRowClick={(r) => {
              setHighlight(null);
              setStack([]);
              setOpenId(r.id);
            }}
            activeRowId={(r) => r.id === openId}
          />
        )}
          </>
        )}

        <InboxDetailSheet
          id={openId}
          highlight={highlight}
          onOpenChange={(o) => {
            if (o) return;
            setOpenId(null);
            setHighlight(null);
            if (stack.length) setLookupOpen(true); // vuelve al detalle de donde se abrió
          }}
          onChanged={() => mutate()}
        />

        <LookupSheet
          stack={stack}
          open={lookupOpen}
          onOpenChange={(o) => {
            setLookupOpen(o);
            if (!o) setStack([]);
          }}
          onPush={(v) => pushLookup(v)}
          onBack={() => setStack((s) => s.slice(0, -1))}
          onOpenEmail={(e, found) => openEmail(e, found, true)}
        />
      </div>
    </AppLayout>
  );
}

export default withAuth(BandejaCorreosPage, "correo.bandeja");
