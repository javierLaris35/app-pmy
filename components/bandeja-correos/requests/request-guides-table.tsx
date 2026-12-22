"use client";

import { useMemo } from "react";
import { ColumnDef, FilterFn } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/data-table/data-table";
import { StatusPill } from "@/components/shared/status-pill";
import { getStatusBadge } from "@/utils/shipment-status.utils";
import { InboxCarrier } from "@/lib/types/inbox";
import { RequestGuide, RequestType } from "@/lib/types/inbox-requests";
import { cn } from "@/lib/utils";
import { formatDateTime } from "../labels";
import { SITUATION } from "./labels";
import { Check, ChevronDown, Flame, TriangleAlert } from "lucide-react";

type NoticeState = "avisado" | "no_enviado" | "sin_avisar" | "no_aplica";
const NOTICE: Record<NoticeState, string> = { avisado: "Avisado", no_enviado: "No enviado", sin_avisar: "Sin avisar", no_aplica: "No aplica" };

function noticeState(g: RequestGuide): NoticeState {
  if (g.driverNotifiedAt) return "avisado";
  if (!g.maxPriority) return "no_aplica";
  return g.driverError ? "no_enviado" : "sin_avisar";
}

const inList: FilterFn<RequestGuide> = (row, id, value: string[]) => !value?.length || value.includes(String(row.getValue(id)));

function columns(carrier: InboxCarrier, type: RequestType): ColumnDef<RequestGuide>[] {
  return [
    {
      id: "trackingNumber",
      header: "Guía",
      // El buscador de la tabla mira esta columna: incluye ruta, chofer y destinatario.
      accessorFn: (g) => [g.trackingNumber, g.dispatch?.routeName, ...(g.dispatch?.drivers.map((d) => d.name) ?? []), g.recipientName].filter(Boolean).join(" "),
      cell: ({ row }) => {
        const g = row.original;
        return (
          <div>
            <span className="font-mono text-xs font-medium">{g.trackingNumber}</span>
            {g.recordsCount > 1 && (
              <Button variant="outline" size="sm" className="ml-1.5 h-5 gap-0.5 rounded px-1 text-[10px]" onClick={() => row.toggleExpanded()} title="Está más de una vez en el sistema">
                ×{g.recordsCount}
                <ChevronDown className={cn("h-3 w-3 transition-transform", row.getIsExpanded() && "rotate-180")} />
              </Button>
            )}
            {g.recipientName && <div className="max-w-[190px] truncate text-[11px] text-slate-500" title={g.recipientAddress ?? undefined}>{g.recipientName}</div>}
          </div>
        );
      },
    },
    {
      accessorKey: "situation",
      header: "Situación",
      filterFn: inList,
      cell: ({ row }) => {
        const g = row.original;
        return (
          <div className="max-w-[230px]">
            <Badge variant="outline" className={cn("whitespace-nowrap px-1.5 py-0 text-[11px] font-medium", SITUATION[g.situation].cls)}>{SITUATION[g.situation].label}</Badge>
            {g.reason && <div className="mt-0.5 whitespace-normal text-[11px] leading-tight text-slate-500">{g.reason}</div>}
          </div>
        );
      },
    },
    {
      accessorKey: "maxPriority",
      header: "Prioridad",
      cell: ({ row }) =>
        row.original.maxPriority ? (
          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-red-600 px-2 py-0.5 text-[10.5px] font-bold text-white"><Flame className="h-3 w-3" />MÁXIMA</span>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      accessorKey: "systemStatus",
      header: "En el sistema",
      filterFn: inList,
      cell: ({ row }) => (row.original.systemStatus ? <StatusPill status={row.original.systemStatus} /> : <span className="whitespace-nowrap text-xs text-slate-500">No está</span>),
    },
    {
      accessorKey: "fedexStatus",
      header: "En FedEx",
      filterFn: inList,
      cell: ({ row }) => {
        const g = row.original;
        if (carrier === "dhl") return <span className="text-xs text-slate-400">No aplica</span>;
        return (
          <div>
            <div className="flex items-center gap-1">
              {g.fedexStatus ? <StatusPill status={g.fedexStatus} title={g.fedexEventAt ? `Último evento: ${formatDateTime(g.fedexEventAt)}` : undefined} /> : !g.fedexFailingSince && <span className="text-xs text-slate-400">Sin consultar</span>}
              {g.differs && <TriangleAlert className="h-3.5 w-3.5 text-amber-600" aria-label="El sistema y FedEx no coinciden" />}
            </div>
            {g.fedexFailingSince && <div className="whitespace-nowrap text-[11px] text-amber-700">FedEx sin respuesta</div>}
          </div>
        );
      },
    },
    {
      id: "route",
      header: "Ruta / chofer",
      accessorFn: (g) => g.dispatch?.routeName ?? "",
      cell: ({ row }) => {
        const d = row.original.dispatch;
        if (!d) return row.original.situation === "revisar" && row.original.recordsCount > 1 ? <span className="text-xs text-amber-700">Falta elegir</span> : <span className="text-xs text-slate-400">Sin ruta</span>;
        return (
          <div className="text-xs">
            <div className="whitespace-nowrap font-medium">{d.routeName ?? "Ruta"}{d.vehicle && <span className="font-normal text-slate-500"> · {d.vehicle}</span>}</div>
            <div className="max-w-[190px] truncate text-slate-500">{d.drivers.map((x) => x.name).join(", ") || "Sin chofer"}</div>
            {d.stale && <div className="text-amber-700">Salida del {d.day?.split("-").reverse().slice(0, 2).join("/")} sin cerrar</div>}
          </div>
        );
      },
    },
    {
      id: "notice",
      header: "Aviso al chofer",
      accessorFn: noticeState,
      filterFn: inList,
      cell: ({ row }) => {
        const g = row.original;
        const s = noticeState(g);
        if (s === "avisado") return <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-emerald-700" title={g.driverNotifiedName ?? undefined}><Check className="h-3.5 w-3.5" />{formatDateTime(g.driverNotifiedAt)}</span>;
        if (s === "no_enviado") return <span className="block max-w-[150px] whitespace-normal text-[11px] leading-tight text-red-700">No enviado: {g.driverError}</span>;
        return <span className="text-xs text-slate-400">{s === "no_aplica" ? "—" : g.dispatch ? "Sin avisar" : "Al salir a ruta"}</span>;
      },
    },
  ];
}

interface Props {
  carrier: InboxCarrier;
  type: RequestType;
  guides: RequestGuide[];
  canEdit: boolean;
  onChoose: (guideId: string, recordId: string) => void;
}

/** Guías de la solicitud; las repetidas se despliegan para ver todos sus registros. */
export function RequestGuidesTable({ carrier, type, guides, canEdit, onChoose }: Props) {
  const cols = useMemo(() => columns(carrier, type), [carrier, type]);
  const statusOptions = (key: "systemStatus" | "fedexStatus") =>
    [...new Set(guides.map((g) => g[key]).filter((x): x is string => !!x))].map((value) => ({ value, label: getStatusBadge(value).label }));
  return (
    <DataTable
      columns={cols}
      data={guides}
      dense
      hideSelectionCount
      autoResetPageIndex={false}
      initialPageSize={20}
      searchPlaceholder="Guía, ruta, chofer o cliente…"
      filters={[
        { columnId: "situation", title: "Situación", options: Object.entries(SITUATION).map(([value, s]) => ({ value, label: s.label })) },
        { columnId: "systemStatus", title: "Sistema", options: statusOptions("systemStatus") },
        ...(carrier === "fedex" ? [{ columnId: "fedexStatus", title: "FedEx", options: statusOptions("fedexStatus") }] : []),
        { columnId: "notice", title: "Aviso", options: Object.entries(NOTICE).map(([value, label]) => ({ value, label })) },
      ]}
      rowClassName={(g) => (g.situation === "no_se_hace" ? "bg-slate-50 opacity-70" : g.situation === "revisar" ? "bg-amber-50/60" : undefined)}
      renderSubComponent={({ row }) => {
        const g = row.original;
        return (
          <div className="space-y-1 px-4 py-2">
            <p className="text-[11px] text-slate-500">Esta guía está {g.recordsCount} veces en el sistema. Solo cuenta su viaje más reciente; los demás registros no se modifican.</p>
            {g.records.map((r) => (
              <div key={r.id} className={cn("flex flex-wrap items-center gap-2 rounded border bg-white px-2 py-1 text-xs", r.current && "border-emerald-300")}>
                <span className="w-28 whitespace-nowrap tabular-nums text-slate-500">{formatDateTime(r.createdAt)}</span>
                <StatusPill status={r.status} />
                {r.kind === "charge" && <span className="rounded bg-violet-100 px-1 text-[10px] text-violet-800">F2</span>}
                <span>{r.subsidiaryName ?? "Sin sucursal"}</span>
                <span className="text-slate-500">{r.routeName ? `${r.routeName}${r.drivers.length ? ` · ${r.drivers.join(", ")}` : ""}${r.routeOpen ? " · en ruta" : ""}` : "Sin ruta"}</span>
                <span className="ml-auto">
                  {r.current && g.situation !== "revisar" ? (
                    <span className="font-medium text-emerald-700">Vigente</span>
                  ) : r.selectable && g.situation !== "no_se_hace" ? (
                    canEdit && <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => onChoose(g.id, r.id)}>Usar este</Button>
                  ) : (
                    <span className="text-slate-400">{r.selectable ? "Duplicado" : "Viaje anterior"}</span>
                  )}
                </span>
              </div>
            ))}
          </div>
        );
      }}
    />
  );
}
