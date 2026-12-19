"use client";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AlertCircle, Forward, MapPin, PackageCheckIcon, Sheet } from "lucide-react";
import { Inventory, PackageInfo } from "@/lib/types";
import { InventoryPDFReport } from "@/lib/services/inventory/inventory-pdf-generator";
import { generateInventoryExcel, inventoryRejectedRows } from "@/lib/services/inventory/inventory-excel-generator";
import { pdf } from "@react-pdf/renderer";
import { IconPdf } from "@tabler/icons-react";
import { useToast } from "@/components/ui/use-toast";
import { cn, mapToPackageInfo } from "@/lib/utils";
import { PackagesList } from "@/components/shared/packages-list";
import { InventoryPackageToolbar, useInventoryPackageView } from "./inventory-package-view";
import { getInventoryCompare } from "@/lib/services/inventories";
import { resendInventoryEmail } from "@/lib/services/inventory/inventory-email";
import { downloadBlob, inventoryFileBase } from "@/lib/inventory-files";
import { statusLabel } from "@/lib/package-dossier";
import { apiError } from "@/components/maintenance/shared/confirm-action";
import { GONE_BUCKETS, GONE_BUCKET_META, describeBaseParts, describeMovement, type InventoryGoneBucket } from "@/lib/inventory-compare";
import type { InventoryDexRow, InventoryGoneRow } from "@/lib/services/inventories";
import { ExpiryBadge } from "@/components/shared/expiry-badge";
import { RECEIVED_SOURCE_LABEL, type ExpiryOrigin } from "@/lib/expiry-origin";
import { AlarmClockOff, AlertTriangle, Truck, Warehouse } from "lucide-react";
import { describeCorrectedFrom, inventoryStatusFrom, type InventoryStatusFrom } from "@/lib/inventory-bodega";
import { InventoryStatusChip } from "./inventory-status-chip";
import { daysUntilCommit } from "@/components/shared/package-list-item";
import { Pill, StatusPill } from "@/components/shared/status-pill";
import { commitUrgency, noDueMark } from "@/lib/inventory-excel-rules";
import { ArrowRight, BanknoteIcon, Clock, Package } from "lucide-react";

interface Props {
  inventory: Inventory;
  onClose: () => void;
  /** Grupo con el que se abre (al tocar una pastilla de "Contra el anterior" en el historial). */
  initialCompareFilter?: CompareFilter;
  /** "expiry": abre filtrado en el vencimiento más urgente (al tocar la columna Vencimiento). */
  initialSection?: DetailSection;
}

export type DetailSection = "expiry" | null;

const TYPE_LABEL: Record<string, string> = { initial: "Inicial", dex: "DEX", final: "Final" };

/** Grupo de las que ya no están, las nuevas / las que siguen, o (DEX) con / sin DEX. */
export type CompareFilter = InventoryGoneBucket | "appeared" | "kept" | "withDex" | "withoutDex" | null;

const isGoneBucket = (f: CompareFilter): f is InventoryGoneBucket =>
  !!f && f !== "appeared" && f !== "kept" && f !== "withDex" && f !== "withoutDex";
const isDexFilter = (f: CompareFilter): f is "withDex" | "withoutDex" => f === "withDex" || f === "withoutDex";

/** Orden de urgencia del vencimiento: lo nuestro primero. */
const EXPIRY_ORDER: Exclude<ExpiryOrigin, "sin_dato">[] = ["se_nos_vencio", "llego_vencido", "vence_hoy", "a_tiempo"];
const EXPIRY_CARD: Record<Exclude<ExpiryOrigin, "sin_dato">, { title: string; note: string; cls: string; num: string }> = {
  llego_vencido: { title: "Llegaron vencidas", note: "Nos las dieron después de su vencimiento · responsable: FedEx/DHL", cls: "border-slate-400/40 bg-slate-50 text-slate-700 dark:bg-slate-900/40 dark:text-slate-300", num: "text-slate-900 dark:text-slate-100" },
  se_nos_vencio: { title: "Se nos vencieron", note: "Llegaron a tiempo y seguían aquí vencidas · responsable: nosotros", cls: "border-red-600/30 bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300", num: "text-red-900 dark:text-red-200" },
  vence_hoy: { title: "Vencen hoy", note: "Salen ese día o pasan a \"se nos venció\"", cls: "border-amber-600/30 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300", num: "text-amber-900 dark:text-amber-200" },
  a_tiempo: { title: "A tiempo", note: "Vencen después", cls: "text-muted-foreground", num: "text-foreground" },
};

const pkgKey = (p: { trackingNumber?: string | null; dhlUniqueId?: string | null }) =>
  String(p.dhlUniqueId || p.trackingNumber || "").trim().toUpperCase();

const fmtDateTime = (v?: string | Date | null) =>
  v
    ? new Date(v).toLocaleString("es-MX", {
        timeZone: "America/Hermosillo",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "N/A";

export default function InventoryDetails({ inventory, onClose, initialCompareFilter = null, initialSection = null }: Props) {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [compareFilter, setCompareFilter] = useState<CompareFilter>(initialCompareFilter);
  const [confirmResend, setConfirmResend] = useState(false);
  const [isResending, setIsResending] = useState(false);

  const packages = useMemo(
    () => mapToPackageInfo(inventory.shipments, inventory.chargeShipments),
    [inventory.shipments, inventory.chargeShipments],
  );

  // Vencimiento a la fecha del inventario (lo calcula el backend por paquete).
  const expiryCounts = useMemo(() => {
    const out: Record<ExpiryOrigin, number> = { llego_vencido: 0, se_nos_vencio: 0, vence_hoy: 0, a_tiempo: 0, sin_dato: 0 };
    for (const p of packages) out[p.expiryOrigin ?? "sin_dato"]++;
    return out;
  }, [packages]);
  const [expiryFilter, setExpiryFilter] = useState<ExpiryOrigin | null>(() =>
    initialSection === "expiry" ? EXPIRY_ORDER.find((k) => k !== "a_tiempo" && expiryCounts[k] > 0) ?? null : null,
  );

  // Estatus al momento del inventario (mig 122). Inventarios viejos: null → solo estatus actual.
  const statusAt = useMemo(() => {
    const m = new Map<string, string | null>();
    for (const s of (inventory.shipments ?? []) as any[]) m.set(`s:${s.id}`, s.statusAtInventory ?? null);
    for (const c of (inventory.chargeShipments ?? []) as any[]) m.set(`c:${c.id}`, c.statusAtInventory ?? null);
    return m;
  }, [inventory.shipments, inventory.chargeShipments]);

  // Qué hizo ESTE inventario con el estatus (backend): corregida a En bodega / conflicto.
  const statusChange = useMemo(() => {
    const m = new Map<string, "corrected" | "conflict" | null>();
    for (const s of (inventory.shipments ?? []) as any[]) m.set(`s:${s.id}`, s.inventoryStatusChange ?? null);
    for (const c of (inventory.chargeShipments ?? []) as any[]) m.set(`c:${c.id}`, c.inventoryStatusChange ?? null);
    return m;
  }, [inventory.shipments, inventory.chargeShipments]);
  const changeOf = (p: PackageInfo) => statusChange.get(`${p.isCharge ? "c" : "s"}:${p.id}`) ?? null;
  const changeCounts = useMemo(() => {
    const out = { corrected: 0, conflict: 0, inBodega: 0, correctedFrom: { ruta: 0, dex: 0, pendiente: 0, otro: 0 } as Record<InventoryStatusFrom, number> };
    for (const p of packages) {
      const ch = statusChange.get(`${p.isCharge ? "c" : "s"}:${p.id}`) ?? null;
      const at = statusAt.get(`${p.isCharge ? "c" : "s"}:${p.id}`) ?? null;
      if (ch === "corrected") {
        out.corrected++;
        out.correctedFrom[inventoryStatusFrom(at)]++;
      } else if (ch === "conflict") out.conflict++;
      if (ch === "corrected" || String(at ?? "") === "en_bodega") out.inBodega++;
    }
    return out;
  }, [packages, statusChange, statusAt]);
  const [changeFilter, setChangeFilter] = useState<"corrected" | "conflict" | null>(null);

  // Comparación contra el inventario anterior del mismo día.
  const { data: compare } = useSWR(inventory.id ? ["inventory-compare", inventory.id] : null, () => getInventoryCompare(inventory.id), {
    revalidateOnFocus: false,
  });
  const appeared = useMemo(() => new Set(compare?.appearedKeys ?? []), [compare]);
  const kept = useMemo(() => new Set(compare?.keptKeys ?? []), [compare]);

  const comparedPackages = useMemo(() => {
    let list = packages;
    if (compareFilter === "appeared") list = list.filter((p) => appeared.has(pkgKey(p)));
    if (compareFilter === "kept") list = list.filter((p) => kept.has(pkgKey(p)));
    if (expiryFilter) list = list.filter((p) => (p.expiryOrigin ?? "sin_dato") === expiryFilter);
    if (changeFilter) list = list.filter((p) => statusChange.get(`${p.isCharge ? "c" : "s"}:${p.id}`) === changeFilter);
    return list;
  }, [packages, compareFilter, appeared, kept, expiryFilter, changeFilter, statusChange]);

  const view = useInventoryPackageView(comparedPackages);
  const rejected = inventoryRejectedRows(inventory);
  const baseName = inventoryFileBase(inventory);

  // PDF/Excel con lo que se ve: paquetería/ciudad elegidas y el orden elegido.
  const exportOptions = { packages: view.visible, filterLabel: view.filterLabel };

  const handlePdfCreate = async () => {
    setIsLoading(true);
    try {
      const blob = await pdf(<InventoryPDFReport report={inventory} {...exportOptions} />).toBlob();
      downloadBlob(blob, `${baseName}.pdf`);
    } catch (error) {
      console.error("Error generating PDF:", error);
      toast({ title: "No se generó el PDF", description: "Intenta de nuevo.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleExcelCreate = async () => {
    setIsLoading(true);
    try {
      const gone = compare?.gone ?? [];
      const sortedGone = [...gone].sort((a, b) => GONE_BUCKETS.indexOf(a.bucket) - GONE_BUCKETS.indexOf(b.bucket));
      const compareSheet = compare?.previous && gone.length
        ? {
            urgency: sortedGone.map((g) => commitUrgency(g.commitDateTime, undefined, g.status)),
            title: `Contra el ${TYPE_LABEL[compare.previous.type] ?? "inventario"} de las ${fmtDateTime(compare.previous.inventoryDate)} (${compare.previous.totalPackages} paquetes)`,
            rows: sortedGone
              .map((g) => ({
                Grupo: GONE_BUCKET_META[g.bucket].label,
                Guía: g.dhlUniqueId || g.trackingNumber,
                Destinatario: g.recipientName ?? "",
                Dirección: g.recipientAddress ?? "",
                CP: g.recipientZip ?? "",
                Ciudad: g.recipientCity ?? "",
                "Estatus hoy": statusLabel(g.status),
                "Último movimiento": describeMovement(g.lastMovement, statusLabel, compare.previous?.inventoryDate, String(inventory.inventoryDate)),
                Vence: g.commitDateTime ? new Date(g.commitDateTime).toLocaleDateString("es-MX", { timeZone: "America/Hermosillo" }) : "",
                Cobro: g.paymentLabel ?? "",
              })),
          }
        : undefined;
      await generateInventoryExcel(inventory, true, { ...exportOptions, compareSheet });
    } catch (error) {
      console.error("Error generating Excel:", error);
      toast({ title: "No se generó el Excel", description: "Intenta de nuevo.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    setIsResending(true);
    try {
      await resendInventoryEmail(inventory);
      toast({ title: "Correo reenviado", description: `Se mandó a la sucursal ${inventory.subsidiary?.name ?? ""}.` });
      setConfirmResend(false);
    } catch (error) {
      console.error("Error al reenviar:", error);
      toast({ title: "No se reenvió el correo", description: apiError(error, "No se pudo reenviar el correo"), variant: "destructive" });
    } finally {
      setIsResending(false);
    }
  };

  // Sello de vencimiento + estatus con el semáforo de la app ("En bodega → Entregado" si cambió
  // después del inventario).
  const renderStatus = (pkg: PackageInfo) => {
    const at = statusAt.get(`${pkg.isCharge ? "c" : "s"}:${pkg.id}`) ?? null;
    const now = pkg.status ?? null;
    const received = pkg.receivedAt
      ? `Nos la dieron ${fmtDateTime(pkg.receivedAt)}${pkg.receivedSource ? ` (${RECEIVED_SOURCE_LABEL[pkg.receivedSource] ?? pkg.receivedSource})` : ""}`
      : "Sin fecha de recepción";
    const expiry = (
      <ExpiryBadge origin={pkg.expiryOrigin} detail={`${received} · Vence ${fmtDateTime(pkg.commitDateTime)}`} />
    );
    if (!at && !now) return expiry;
    const change = changeOf(pkg);
    // Lo corrigió este inventario y sigue En bodega, o el sistema la daba por terminada (conflicto).
    if (change === "conflict" || (change === "corrected" && now === "en_bodega")) {
      return (
        <span className="inline-flex items-center gap-1.5">
          {expiry}
          <InventoryStatusChip status={at ?? now} change={change} when="por este inventario" />
        </span>
      );
    }
    if (!at || at === now) {
      return (
        <span className="inline-flex items-center gap-1.5">
          {expiry}
          <StatusPill status={at ?? now} title={at ? "Estatus al inventario (sin cambios)" : "Estatus actual"} />
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5">
        {expiry}
        <span className="inline-flex items-center gap-1" title="Estatus al inventario → estatus de hoy">
          <StatusPill status={at} />
          <ArrowRight className="h-3 w-3 text-muted-foreground" />
          <StatusPill status={now} />
        </span>
      </span>
    );
  };

  const prev = compare?.previous ?? null;
  const toggle = (f: Exclude<CompareFilter, null>) => setCompareFilter((cur) => (cur === f ? null : f));
  const fmtTime = (v: string) =>
    new Date(v).toLocaleTimeString("es-MX", { timeZone: "America/Hermosillo", hour: "2-digit", minute: "2-digit", hour12: false });

  return (
    <Card className="w-full min-w-0 border-0 shadow-none">
      <CardHeader className="px-0 pt-0">
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PackageCheckIcon className="h-5 w-5" />
            <span>Detalle de inventario</span>
            <Badge variant="secondary">{TYPE_LABEL[inventory.type ?? ""] ?? "Inicial"}</Badge>
          </div>
          <div className="flex items-center gap-1 text-sm font-normal text-muted-foreground">
            <MapPin className="h-4 w-4" />
            <span>{inventory.subsidiary?.name ?? "N/A"}</span>
          </div>
        </CardTitle>
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
          <span>
            Fecha: <span className="font-medium text-foreground">{fmtDateTime(inventory.inventoryDate)}</span>
          </span>
          <span>
            Folio: <span className="font-mono font-medium text-foreground">{inventory.trackingNumber ?? "N/A"}</span>
          </span>
          <span>
            Paquetes: <span className="font-medium text-foreground">{packages.length}</span>
          </span>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 px-0">
        {/* Vencimiento a la fecha del inventario: quién es responsable. Toca una tarjeta para filtrar. */}
        <div>
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Vencimiento al momento del inventario ({fmtDateTime(inventory.inventoryDate)})
          </p>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {EXPIRY_ORDER.map((k) => {
              const meta = EXPIRY_CARD[k];
              const on = expiryFilter === k;
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={on}
                  disabled={expiryCounts[k] === 0}
                  onClick={() => setExpiryFilter((cur) => (cur === k ? null : k))}
                  className={cn(
                    "rounded-lg border p-2.5 text-left transition disabled:cursor-default disabled:opacity-60",
                    meta.cls,
                    on && "ring-2 ring-foreground/40 ring-offset-1",
                  )}
                >
                  <span className="flex items-center gap-1 text-xs">
                    {k === "llego_vencido" && <Truck className="h-3.5 w-3.5" />}
                    {k === "se_nos_vencio" && <AlarmClockOff className="h-3.5 w-3.5" />}
                    {meta.title}
                  </span>
                  <span className={cn("block text-2xl font-semibold tabular-nums", meta.num)}>{expiryCounts[k]}</span>
                  <span className="block text-[11px] leading-snug">{meta.note}</span>
                </button>
              );
            })}
          </div>
          {expiryCounts.sin_dato > 0 && (
            <p className="mt-1 text-[11px] text-muted-foreground">
              {expiryCounts.sin_dato} sin fecha de vencimiento o de recepción (no se juzgan).
            </p>
          )}
        </div>

        {/* Estatus que dejó el inventario: lo contado pasa a En bodega; lo "terminado" es conflicto. */}
        {(changeCounts.corrected > 0 || changeCounts.conflict > 0) && (
          <div className="grid gap-2 md:grid-cols-3">
            <div className="rounded-lg border p-2.5">
              <span className="block text-xs text-muted-foreground">Quedaron En bodega</span>
              <span className="block text-2xl font-semibold tabular-nums">{changeCounts.inBodega}</span>
              <span className="block text-[11px] text-muted-foreground">{changeCounts.inBodega - changeCounts.corrected} ya lo estaban</span>
            </div>
            <button
              type="button"
              aria-pressed={changeFilter === "corrected"}
              disabled={changeCounts.corrected === 0}
              onClick={() => setChangeFilter((c) => (c === "corrected" ? null : "corrected"))}
              className={cn(
                "rounded-lg border border-sky-500/40 bg-sky-50 p-2.5 text-left transition disabled:cursor-default disabled:opacity-60 dark:bg-sky-950/30",
                changeFilter === "corrected" && "ring-2 ring-foreground/40 ring-offset-1",
              )}
            >
              <span className="flex items-center gap-1 text-xs text-sky-800 dark:text-sky-300"><Warehouse className="h-3.5 w-3.5" />Se corrigieron a En bodega</span>
              <span className="block text-2xl font-semibold tabular-nums text-sky-900 dark:text-sky-200">{changeCounts.corrected}</span>
              <span className="block text-[11px] text-sky-800 dark:text-sky-300">{describeCorrectedFrom(changeCounts.correctedFrom) || "—"}</span>
            </button>
            <button
              type="button"
              aria-pressed={changeFilter === "conflict"}
              disabled={changeCounts.conflict === 0}
              onClick={() => setChangeFilter((c) => (c === "conflict" ? null : "conflict"))}
              className={cn(
                "rounded-lg border border-amber-500/40 bg-amber-50 p-2.5 text-left transition disabled:cursor-default disabled:opacity-60 dark:bg-amber-950/30",
                changeFilter === "conflict" && "ring-2 ring-foreground/40 ring-offset-1",
              )}
            >
              <span className="flex items-center gap-1 text-xs text-amber-800 dark:text-amber-300"><AlertTriangle className="h-3.5 w-3.5" />En conflicto</span>
              <span className="block text-2xl font-semibold tabular-nums text-amber-900 dark:text-amber-200">{changeCounts.conflict}</span>
              <span className="block text-[11px] text-amber-800 dark:text-amber-300">el sistema dice entregada/devuelta · no se cambió</span>
            </button>
          </div>
        )}

        {/* Inventario DEX: no se compara contra el Inicial; se revisa que cada paquete tenga su DEX. */}
        {compare?.kind === "dex" && compare.dex && (
          <div className="rounded-md border px-3 py-2">
            <p className="text-xs text-muted-foreground">
              Un inventario DEX cuenta <span className="font-medium text-foreground">solo lo que regresó de ruta</span>, así que no
              se compara contra el Inicial. Se revisa que cada paquete tenga su DEX registrado.
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-medium">Regresaron {compare.dex.withDex + compare.dex.withoutDex} =</span>
              <Button size="sm" variant="outline" aria-pressed={compareFilter === "withDex"} onClick={() => toggle("withDex")}
                className={cn("h-7 gap-1 text-xs font-normal", GONE_BUCKET_META.dex.className, compareFilter === "withDex" && "ring-2 ring-offset-1 ring-foreground/30")}>
                <span className="font-semibold tabular-nums">{compare.dex.withDex}</span> con DEX
              </Button>
              <span>+</span>
              <Button size="sm" variant="outline" aria-pressed={compareFilter === "withoutDex"} onClick={() => toggle("withoutDex")} disabled={!compare.dex.withoutDex}
                className={cn("h-7 gap-1 text-xs font-normal", GONE_BUCKET_META.sinMovimiento.className, compareFilter === "withoutDex" && "ring-2 ring-offset-1 ring-foreground/30")}>
                <span className="font-semibold tabular-nums">{compare.dex.withoutDex}</span> sin DEX · revisar
              </Button>
            </div>
          </div>
        )}

        {/* Contra el conteo anterior: la cuenta base − salieron + nuevas = contadas. */}
        {prev && compare?.kind !== "dex" && (
          <div className="rounded-md border px-3 py-2">
            <p className="text-xs text-muted-foreground">
              Base: <span className="font-medium text-foreground">{describeBaseParts(compare?.baseParts ?? [])}</span>
              {(compare?.baseParts?.length ?? 0) > 1 && <> = <span className="font-semibold text-foreground">{compare?.baseTotal}</span></>}
              {" "}(el último conteo completo del día más lo que regresó en DEX después). Toca un grupo para ver esas guías.
            </p>
            <p className="mt-1 text-sm">
              <span className="font-semibold tabular-nums">{compare?.baseTotal ?? prev.totalPackages}</span> debían estar
              {" − "}<span className="font-semibold tabular-nums">{compare?.gone.length ?? 0}</span> salieron
              {" + "}<span className="font-semibold tabular-nums">{appeared.size}</span> nuevas
              {" = "}<span className="font-semibold tabular-nums">{kept.size + appeared.size}</span> contadas
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-medium">Salieron:</span>
              {GONE_BUCKETS.filter((b) => (compare?.counts?.[b] ?? 0) > 0).map((b) => (
                <Button
                  key={b}
                  size="sm"
                  variant="outline"
                  aria-pressed={compareFilter === b}
                  title={GONE_BUCKET_META[b].help}
                  onClick={() => toggle(b)}
                  className={cn("h-7 gap-1 text-xs font-normal", GONE_BUCKET_META[b].className, compareFilter === b && "ring-2 ring-offset-1 ring-foreground/30")}
                >
                  <span className="font-semibold tabular-nums">{compare!.counts[b]}</span> {GONE_BUCKET_META[b].label}
                </Button>
              ))}
              {(compare?.gone.length ?? 0) === 0 && <span className="text-xs text-green-700 dark:text-green-400">ninguna, todo sigue</span>}
              <span className="mx-1 h-4 w-px bg-border" />
              <Button size="sm" variant="outline" aria-pressed={compareFilter === "appeared"} onClick={() => toggle("appeared")}
                className={cn("h-7 text-xs font-normal", compareFilter === "appeared" && "bg-muted font-medium")}>
                Nuevas <span className="ml-1 font-semibold tabular-nums">{appeared.size}</span>
              </Button>
              <Button size="sm" variant="outline" aria-pressed={compareFilter === "kept"} onClick={() => toggle("kept")}
                className={cn("h-7 text-xs font-normal", compareFilter === "kept" && "bg-muted font-medium")}>
                Siguen <span className="ml-1 font-semibold tabular-nums">{kept.size}</span>
              </Button>
            </div>
          </div>
        )}

        {isDexFilter(compareFilter) ? (
          <DexList
            rows={(compare?.dex?.packages ?? []).filter((p) => p.hasDex === (compareFilter === "withDex"))}
            withDex={compareFilter === "withDex"}
            loading={!compare}
          />
        ) : isGoneBucket(compareFilter) ? (
          <GoneList
            bucket={compareFilter}
            rows={(compare?.gone ?? []).filter((g) => g.bucket === compareFilter)}
            previousDate={prev?.inventoryDate ?? null}
            currentDate={String(inventory.inventoryDate)}
            loading={!compare}
          />
        ) : (
          <>
            <InventoryPackageToolbar view={view} />
            <PackagesList
              packages={view.visible}
              showFilters={false}
              groupBy={view.groupBy}
              showRowNumbers={view.showRowNumbers}
              renderExtra={renderStatus}
              maxHeightClass="max-h-[50vh]"
              emptyTitle="Sin paquetes"
              emptyDescription="Ningún paquete coincide con la paquetería, la ciudad o la comparación elegida."
            />
          </>
        )}

        {rejected.length > 0 && !isGoneBucket(compareFilter) && !isDexFilter(compareFilter) && (
          <div className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <AlertCircle className="h-4 w-4 text-red-600" />
              Guías no incluidas ({rejected.length})
            </h3>
            <div className="max-h-48 overflow-y-auto rounded-md border divide-y">
              {rejected.map((r, i) => (
                <div key={`${r.trackingNumber}-${i}`} className="flex items-center justify-between gap-3 px-3 py-1.5 text-sm">
                  <span className="min-w-0 break-all font-mono">{r.trackingNumber}</span>
                  <span className="text-right text-muted-foreground">{r.reason}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            Cerrar
          </Button>
          <Button variant="outline" className="gap-2" onClick={() => setConfirmResend(true)} disabled={isLoading || isResending}>
            <Forward className="h-4 w-4" />
            Reenviar correo
          </Button>
          <Button onClick={handleExcelCreate} disabled={isLoading} variant="outline" className="gap-2">
            <Sheet className="h-4 w-4" />
            Excel
          </Button>
          <Button onClick={handlePdfCreate} disabled={isLoading} className="gap-2">
            <IconPdf className="h-4 w-4" />
            PDF
          </Button>
        </div>
      </CardContent>

      <AlertDialog open={confirmResend} onOpenChange={(o) => !o && !isResending && setConfirmResend(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reenviar correo del inventario</AlertDialogTitle>
            <AlertDialogDescription>
              Se manda otra vez el PDF y el Excel de este inventario a la sucursal {inventory.subsidiary?.name ?? ""}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isResending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={isResending}
              onClick={(e) => {
                e.preventDefault();
                handleResend();
              }}
            >
              {isResending ? "Reenviando…" : "Reenviar correo"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

/** Inventario DEX: paquetes con / sin DEX registrado, con su último movimiento del día. */
function DexList({ rows, withDex, loading = false }: { rows: InventoryDexRow[]; withDex: boolean; loading?: boolean }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted-foreground">
        {withDex ? (
          <>Regresaron de ruta con su DEX registrado (o ya se entregaron o devolvieron a FedEx): todo en orden.</>
        ) : (
          <>
            <span className="font-medium text-foreground">Sin DEX:</span> regresaron de ruta sin excepción capturada. Captura el DEX con
            el chofer.
          </>
        )}
      </p>
      <div className="max-h-[50vh] overflow-y-auto rounded-md border divide-y">
        {rows.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">{loading ? "Revisando DEX…" : "No hay guías en este grupo."}</p>
        ) : (
          rows.map((g, i) => (
            <div key={`${g.dhlUniqueId || g.trackingNumber}-${i}`} className="flex gap-3 px-3 py-1.5 text-sm">
              <span className="w-7 shrink-0 pt-0.5 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-mono font-medium">{g.dhlUniqueId || g.trackingNumber}</span>
                  {g.isCharge && <Pill icon={Package} className="bg-green-100 text-green-700">F2</Pill>}
                  <span className="truncate">{g.recipientName ?? ""}</span>
                  <span className="ml-auto flex items-center gap-1.5">
                    {g.recipientZip && <Pill className="bg-slate-100 font-mono text-slate-700">{g.recipientZip}</Pill>}
                    <StatusPill status={g.status} title="Estatus de hoy" />
                  </span>
                </div>
                {!withDex && (
                  <div className="text-xs text-amber-700 dark:text-amber-400">
                    {g.lastMovement
                      ? `Último movimiento: ${describeMovement(g.lastMovement, statusLabel)}`
                      : "Sin movimiento registrado hoy"}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/** Guías que ya no están, de un grupo, con los datos del paquete y su último movimiento. */
function GoneList({
  bucket,
  rows,
  previousDate,
  currentDate,
  loading = false,
}: {
  bucket: InventoryGoneBucket;
  rows: InventoryGoneRow[];
  previousDate: string | null;
  currentDate: string;
  loading?: boolean;
}) {
  const meta = GONE_BUCKET_META[bucket];
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{meta.label}:</span> {meta.help}
      </p>
      <div className="max-h-[50vh] overflow-y-auto rounded-md border divide-y">
        {rows.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">{loading ? "Comparando con el inventario anterior…" : "No hay guías en este grupo."}</p>
        ) : (
          rows.map((g, i) => {
            const days = noDueMark(g.status) ? null : daysUntilCommit(g.commitDateTime);
            return (
              <div key={`${g.dhlUniqueId || g.trackingNumber}-${i}`} className="flex gap-3 px-3 py-1.5 text-sm">
                <span className="w-7 shrink-0 pt-0.5 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-mono font-medium">{g.dhlUniqueId || g.trackingNumber}</span>
                    {g.isCharge && <Pill icon={Package} className="bg-green-100 text-green-700">F2</Pill>}
                    <span className="truncate">{g.recipientName ?? ""}</span>
                    <span className="ml-auto flex items-center gap-1.5">
                      {days === 0 && <Pill icon={Clock} className="bg-red-100 text-red-700">Hoy</Pill>}
                      {days === 1 && <Pill icon={Clock} className="bg-amber-100 text-amber-700">Mañana</Pill>}
                      {g.paymentLabel && <Pill icon={BanknoteIcon} className="bg-blue-100 text-blue-700">{g.paymentLabel}</Pill>}
                      {g.recipientZip && <Pill className="bg-slate-100 font-mono text-slate-700">{g.recipientZip}</Pill>}
                      <StatusPill status={g.status} title="Estatus de hoy" />
                    </span>
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {[
                      g.recipientAddress,
                      g.recipientCity,
                      g.commitDateTime
                        ? `Vence ${new Date(g.commitDateTime).toLocaleString("es-MX", { timeZone: "America/Hermosillo", day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })}`
                        : "Sin fecha de vencimiento",
                    ].filter(Boolean).join(" · ")}
                  </div>
                  <div className={cn("text-xs", bucket === "sinMovimiento" ? "text-red-700 dark:text-red-400" : "text-muted-foreground")}>
                    {describeMovement(g.lastMovement, statusLabel, previousDate, currentDate)}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
