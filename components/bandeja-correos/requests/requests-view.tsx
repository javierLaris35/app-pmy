"use client";

import { useMemo } from "react";
import { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PmyLoader } from "@/components/ui/pmy-loader";
import { DataTable } from "@/components/data-table/data-table";
import { useRequests } from "@/hooks/services/inbox/use-inbox-requests";
import { InboxCarrier } from "@/lib/types/inbox";
import { RequestListItem, RequestView } from "@/lib/types/inbox-requests";
import { cn } from "@/lib/utils";
import { CarrierSwitch } from "@/components/shared/carrier-switch";
import { formatDateTime } from "../labels";
import { deadlineText, matchesRequest, REQUEST_STATE, REQUEST_TYPE, REQUEST_VIEW, requestState } from "./labels";
import { RequestDetailSheet } from "./request-detail-sheet";
import { Check, X } from "lucide-react";

const VIEWS: RequestView[] = ["abiertas", "resueltas", "todas"];

const COLUMNS: ColumnDef<RequestListItem>[] = [
  // Último correo del hilo (por él se ordena); al pasar el mouse, cuándo empezó.
  { accessorKey: "lastMessageAt", header: "Llegó", cell: ({ row }) => <span className="whitespace-nowrap text-xs text-slate-600" title={`Primer correo: ${formatDateTime(row.original.receivedAt)}`}>{formatDateTime(row.original.lastMessageAt)}</span> },
  {
    accessorKey: "fromName",
    header: "Remitente",
    cell: ({ row }) => <span className="block max-w-[120px] truncate text-xs" title={row.original.fromAddress}>{row.original.fromName || row.original.fromAddress}</span>,
  },
  { accessorKey: "subject", header: "Asunto", cell: ({ row }) => <span className="block max-w-[270px] truncate text-sm font-medium text-slate-800" title={row.original.subject}>{row.original.subject}</span> },
  {
    accessorKey: "type",
    header: "Qué piden",
    cell: ({ row }) => <Badge variant="outline" className={cn("whitespace-nowrap px-1.5 py-0 text-[11px] font-medium", REQUEST_TYPE[row.original.type].cls)}>{REQUEST_TYPE[row.original.type].label}</Badge>,
  },
  { accessorKey: "subsidiaryName", header: "Sucursal", cell: ({ row }) => <span className="whitespace-nowrap text-sm">{row.original.subsidiaryName ?? <span className="text-amber-700">Falta confirmar</span>}</span> },
  {
    id: "guides",
    header: "Guías",
    accessorFn: (r) => r.guides.total,
    cell: ({ row }) => {
      const g = row.original.guides;
      return (
        <span className="whitespace-nowrap text-xs tabular-nums" title={`${g.atender} se atienden · ${g.revisar} por revisar · ${g.noSeHace} no se hacen`}>
          <b className="text-sm">{g.total}</b>
          {g.noSeHace > 0 && <span className="text-slate-500"> · {g.noSeHace} no se hacen</span>}
        </span>
      );
    },
  },
  {
    id: "driver",
    header: "Chofer avisado",
    accessorFn: (r) => r.driversNotified,
    cell: ({ row }) => {
      const r = row.original;
      if (r.driversNotified) return <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-emerald-700"><Check className="h-3.5 w-3.5" />{r.driversNotified} de {r.guides.enRuta || r.driversNotified}</span>;
      if (r.driverErrors) return <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-red-700"><X className="h-3.5 w-3.5" />No se pudo</span>;
      if (r.guides.enRuta && r.type !== "aclarar" && r.type !== "referencias") return <span className="text-xs text-amber-700">Sin avisar</span>;
      return <span className="text-xs text-slate-400">—</span>;
    },
  },
  {
    accessorKey: "deadlineAt",
    header: "Responder antes de",
    cell: ({ row }) => {
      const { deadlineAt, status } = row.original;
      if (!deadlineAt) return <span className="text-xs text-slate-400">—</span>;
      const late = status === "abierta" && Date.parse(deadlineAt) < Date.now();
      return <span className={cn("whitespace-nowrap text-xs font-medium", late && "text-red-700")}>{deadlineText(deadlineAt)}</span>;
    },
  },
  {
    id: "state",
    header: "Estado",
    accessorFn: (r) => requestState(r),
    cell: ({ row }) => {
      const s = REQUEST_STATE[requestState(row.original)];
      return <Badge variant="outline" className={cn("whitespace-nowrap px-1.5 py-0 text-[11px] font-medium", s.cls)}>{s.label}</Badge>;
    },
  },
];

const EMPTY: Record<RequestView, string> = { abiertas: "No hay solicitudes abiertas", resueltas: "No hay solicitudes resueltas en estas fechas", todas: "No llegaron solicitudes en estas fechas" };

interface Props {
  carrier: InboxCarrier;
  onCarrierChange: (c: InboxCarrier) => void;
  view: RequestView;
  onViewChange: (v: RequestView) => void;
  subsidiaryId: string;
  from: string;
  to: string;
  /** Filtros del encabezado. */
  q: string;
  types: string[];
  states: string[];
  openId: string | null;
  onOpen: (id: string | null) => void;
}

/** Bandeja → Solicitudes: correos que piden algo sobre guías concretas. */
export function RequestsView({ carrier, onCarrierChange, view, onViewChange, subsidiaryId, from, to, q, types, states, openId, onOpen }: Props) {
  const { data, isLoading, isError, mutate } = useRequests({ view, carrier, subsidiaryId: subsidiaryId || undefined, from, to });
  const items = useMemo(
    () => (data?.items ?? []).filter((r) => matchesRequest(r, q) && (!types.length || types.includes(r.type)) && (!states.length || states.includes(requestState(r)))),
    [data, q, types, states],
  );
  const filtered = !!q.trim() || types.length > 0 || states.length > 0;
  const count = (v: RequestView) => (!data ? 0 : v === "abiertas" ? data.counts.abiertas : v === "resueltas" ? data.counts.resueltas : null);

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <CarrierSwitch className="mr-2" value={carrier} onChange={onCarrierChange} />
        {VIEWS.map((v) => (
          <Button key={v} size="sm" variant={view === v ? "default" : "outline"} className="h-8 gap-1.5 rounded-full px-3" onClick={() => onViewChange(v)}>
            {REQUEST_VIEW[v]}
            {count(v) != null && <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", view === v ? "bg-white/20" : "bg-slate-100 text-slate-600")}>{count(v)}</span>}
          </Button>
        ))}
        {view === "abiertas" && <span className="ml-1 text-xs text-slate-500">Se muestran todas las pendientes, sin importar la fecha.</span>}
      </div>

      {isLoading && !data ? (
        <PmyLoader size="sm" text="Cargando solicitudes…" className="h-32 rounded-md border bg-white py-0" />
      ) : isError && !data ? (
        <div className="rounded-md border bg-white py-16 text-center text-sm text-red-700">
          No se pudieron cargar las solicitudes. <Button variant="link" className="h-auto p-0" onClick={() => mutate()}>Reintentar</Button>
        </div>
      ) : !items.length ? (
        <div className="rounded-md border bg-white py-16 text-center text-sm text-slate-400">{filtered ? "No hay solicitudes con esos filtros" : EMPTY[view]}</div>
      ) : (
        <DataTable
          columns={COLUMNS}
          data={items}
          dense
          hideToolbar
          hideSelectionCount
          autoResetPageIndex={false}
          initialPageSize={50}
          key={`${carrier}-${view}-${q}-${types.join()}-${states.join()}`}
          onRowClick={(r) => onOpen(r.id)}
          activeRowId={(r) => r.id === openId}
        />
      )}
      <RequestDetailSheet id={openId} onOpenChange={(o) => !o && onOpen(null)} onChanged={() => mutate()} />
    </>
  );
}
