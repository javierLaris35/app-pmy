"use client";

import { useRef, useState } from "react";
import { AppLayout } from "@/components/app-layout";
import { OperationHeader } from "@/components/shared/operation-header";
import { SucursalSelector } from "@/components/sucursal-selector";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { withAuth } from "@/hoc/withAuth";
import { useAuthStore } from "@/store/auth.store";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { Wrench, Search, Upload, FileSpreadsheet, ArrowRight, Loader2, Wand2, CheckCircle2, AlertTriangle } from "lucide-react";
import type { UserRole } from "@/lib/types";
import {
  getCorrectionByCons,
  previewCorrection,
  applyCorrection,
  FIELD_LABELS,
  type CorrectableField,
  type CorrectionByCons,
  type CorrectionPlan,
} from "@/lib/services/package-correction";

const CORRECTABLE_FIELDS: CorrectableField[] = [
  "recipientName",
  "recipientAddress",
  "recipientCity",
  "recipientZip",
  "recipientPhone",
];

function CorreccionPaquetes() {
  const user = useAuthStore((s) => s.user);

  const [subsidiaryId, setSubsidiaryId] = useState<string | undefined>(user?.subsidiary?.id);
  const [consNumber, setConsNumber] = useState("");
  const [data, setData] = useState<CorrectionByCons | null>(null);
  const [plan, setPlan] = useState<CorrectionPlan | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [overwrite, setOverwrite] = useState(false);

  const [searching, setSearching] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [applying, setApplying] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSearch = async () => {
    if (!subsidiaryId) return toast.error("Elige una sucursal.");
    if (!consNumber.trim()) return toast.error("Escribe el número de consolidado.");
    setSearching(true);
    setPlan(null);
    setFile(null);
    try {
      const res = await getCorrectionByCons(subsidiaryId, consNumber.trim());
      setData(res);
      if (res.totalPackages === 0) toast.info("No se encontraron paquetes para ese consolidado en esta sucursal.");
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "No se pudo consultar el consolidado.");
    } finally {
      setSearching(false);
    }
  };

  const runPreview = async (selectedFile: File, ow: boolean) => {
    if (!subsidiaryId || !data) return;
    setPreviewing(true);
    try {
      const res = await previewCorrection(selectedFile, subsidiaryId, data.consNumber, ow);
      setPlan(res);
      if (res.changedCount === 0) toast.info("El archivo no aporta datos nuevos para las guías faltantes.");
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "No se pudo leer el archivo.");
      setPlan(null);
    } finally {
      setPreviewing(false);
    }
  };

  const handleFile = (f: File | null) => {
    if (!f) return;
    setFile(f);
    void runPreview(f, overwrite);
  };

  const handleOverwrite = (checked: boolean) => {
    setOverwrite(checked);
    if (file) void runPreview(file, checked);
  };

  const handleApply = async () => {
    if (!file || !subsidiaryId || !data || !plan) return;
    setApplying(true);
    try {
      const res = await applyCorrection(file, subsidiaryId, data.consNumber, overwrite);
      toast.success(`Se corrigieron ${res.updated} guía(s).`);
      setPlan(null);
      setFile(null);
      const refreshed = await getCorrectionByCons(subsidiaryId, data.consNumber);
      setData(refreshed);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "No se pudieron aplicar las correcciones.");
    } finally {
      setApplying(false);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <OperationHeader
          icon={Wrench}
          title="Corrección de paquetes"
          description="Re-sube el Excel de FedEx para rellenar columnas que no se guardaron"
          subsidiaryName={data ? undefined : undefined}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <SucursalSelector
                value={subsidiaryId ?? ""}
                onValueChange={(v) => setSubsidiaryId(typeof v === "string" ? v : undefined)}
              />
              <Input
                className="h-9 w-[180px]"
                placeholder="Número de consolidado"
                value={consNumber}
                onChange={(e) => setConsNumber(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              />
              <Button className="h-9 gap-2" onClick={handleSearch} disabled={searching}>
                {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                Buscar
              </Button>
            </div>
          }
        />

        {!data && (
          <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">
            Elige una sucursal, escribe el número de consolidado y pulsa <span className="font-medium">Buscar</span>.
          </div>
        )}

        {data && (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <MetricCard label="Consolidado" value={data.consNumber} />
              <MetricCard label="Paquetes" value={String(data.totalPackages)} />
              <MetricCard
                label="Con datos faltantes"
                value={String(data.missingPackages)}
                tone={data.missingPackages > 0 ? "warning" : "ok"}
              />
              <MetricCard label="Guías con placeholder" value={`${data.totalPackages ? Math.round((data.missingPackages * 100) / data.totalPackages) : 0}%`} />
            </div>

            {/* Re-subida del Excel original de FedEx */}
            <div
              className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-6 text-center transition hover:border-primary hover:bg-muted/40"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFile(e.dataTransfer.files?.[0] ?? null);
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
              />
              {file ? (
                <div className="flex items-center gap-2 text-sm">
                  <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
                  <span className="font-medium">{file.name}</span>
                  {previewing && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                </div>
              ) : (
                <>
                  <Upload className="h-6 w-6 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">
                    Arrastra o haz clic para re-subir el Excel de FedEx de este consolidado
                  </span>
                </>
              )}
            </div>

            {plan && (
              <div className="space-y-3">
                <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
                  <Wand2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    Se corregirán <strong>{plan.changedCount}</strong> de {plan.matchedCount} guías coincidentes.
                    {Object.keys(plan.countsByField).length > 0 && (
                      <>
                        {" "}Columnas:{" "}
                        {(Object.keys(plan.countsByField) as CorrectableField[])
                          .map((f) => `${FIELD_LABELS[f]} (${plan.countsByField[f]})`)
                          .join(" · ")}
                        .
                      </>
                    )}
                    {plan.unmatchedCount > 0 && (
                      <div className="mt-1 flex items-center gap-1 text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {plan.unmatchedCount} guía(s) del Excel no están en este consolidado (se ignoran).
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Checkbox checked={overwrite} onCheckedChange={(c) => handleOverwrite(Boolean(c))} />
                    Sobrescribir también celdas que ya tienen datos
                  </label>
                  <Button className="gap-2" onClick={handleApply} disabled={applying || plan.changedCount === 0}>
                    {applying ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                    Aplicar {plan.changedCount} correcciones
                  </Button>
                </div>

                {plan.changedCount > 0 && (
                  <div className="overflow-x-auto rounded-xl border">
                    <table className="w-full border-collapse text-sm">
                      <thead>
                        <tr className="bg-muted/50 text-left">
                          <th className="px-3 py-2 font-medium">Guía</th>
                          <th className="px-3 py-2 font-medium">Nombre</th>
                          <th className="px-3 py-2 font-medium">Cambios</th>
                        </tr>
                      </thead>
                      <tbody>
                        {plan.changes.map((ch) => (
                          <tr key={ch.id} className="border-t align-top">
                            <td className="px-3 py-2 font-mono text-xs">{ch.trackingNumber}</td>
                            <td className="px-3 py-2">{ch.recipientName}</td>
                            <td className="px-3 py-2">
                              <div className="space-y-1">
                                {(Object.keys(ch.fields) as CorrectableField[]).map((f) => (
                                  <div key={f} className="flex flex-wrap items-center gap-1.5">
                                    <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium">{FIELD_LABELS[f]}</span>
                                    <span className="text-muted-foreground line-through">{ch.fields[f]!.old || "(vacío)"}</span>
                                    <ArrowRight className="h-3 w-3 text-muted-foreground" />
                                    <span className="font-medium text-emerald-700 dark:text-emerald-400">{ch.fields[f]!.new}</span>
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Tabla de paquetes del consolidado (antes de subir) */}
            {!plan && data.rows.length > 0 && (
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-muted/50 text-left">
                      <th className="px-3 py-2 font-medium">Guía</th>
                      {CORRECTABLE_FIELDS.map((f) => (
                        <th key={f} className="px-3 py-2 font-medium">{FIELD_LABELS[f]}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r) => (
                      <tr key={r.id} className="border-t">
                        <td className="px-3 py-2 font-mono text-xs">{r.trackingNumber}</td>
                        {CORRECTABLE_FIELDS.map((f) => {
                          const missing = r.missingFields.includes(f);
                          return (
                            <td
                              key={f}
                              className={cn("px-3 py-2", missing && "text-amber-700 dark:text-amber-400")}
                            >
                              {String((r as any)[f] ?? "")}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
}

function MetricCard({ label, value, tone }: { label: string; value: string; tone?: "warning" | "ok" }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div
        className={cn(
          "mt-1 text-xl font-semibold",
          tone === "warning" && "text-amber-600",
          tone === "ok" && "text-emerald-600",
        )}
      >
        {value}
      </div>
    </div>
  );
}

export default withAuth(CorreccionPaquetes, ["superadmin"] as unknown as UserRole[]);
