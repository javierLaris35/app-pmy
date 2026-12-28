"use client"

import { PmyLoader, PmySpinner } from "@/components/ui/pmy-loader"
import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { ArrowLeft, ArrowRightLeft, ChevronDown, FileDown, Files, FileSpreadsheet, FileText, Package, RotateCcw } from "lucide-react"
import { AppLayout } from "@/components/app-layout"
import { OperationHeader } from "@/components/shared/operation-header"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "@/lib/toast"
import { getReturningDetail, ReturningBatchDetail } from "@/lib/services/returning"
import { hasPrintableItems } from "@/lib/services/returning/detail-to-forms"
import { downloadReturningDocuments, type ReturningDocumentKind } from "@/lib/services/returning/download-files"
import { ReturningDevolutionsTable } from "./returning-devolutions-table"
import { UndoDevolutionDialog } from "./undo-devolution-dialog"

function formatDate(value?: string) {
  if (!value) return "—"
  return new Date(value).toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" })
}

/**
 * Detalle de una salida de devoluciones y recolecciones, en pantalla propia (antes era un diálogo
 * y "Deshacer" abría un segundo diálogo encima sin espacio). Desde aquí se pide deshacer una
 * devolución, que sí abre su diálogo.
 */
export default function ReturningDetailScreen({ id }: { id: string }) {
  const [detail, setDetail] = useState<ReturningBatchDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [undoTarget, setUndoTarget] = useState<{ id: string; trackingNumber: string } | null>(null)
  const [generating, setGenerating] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    if (!id) {
      setError("No se indicó qué salida abrir. Regresa a la lista y elígela de nuevo.")
      setLoading(false)
      return
    }
    try {
      setDetail(await getReturningDetail(id))
    } catch (e: any) {
      setError(e?.response?.data?.message || "No se pudo cargar la salida. Intenta de nuevo.")
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  const generate = async (kind: ReturningDocumentKind) => {
    setGenerating(true)
    try {
      await downloadReturningDocuments(id, kind)
      toast.success(kind === "both" ? "PDF y Excel descargados" : `${kind === "pdf" ? "PDF" : "Excel"} descargado`)
    } catch (e: any) {
      toast.error(e?.response?.data?.message || e?.message || "No se pudieron generar los documentos")
    } finally {
      setGenerating(false)
    }
  }

  return (
    <AppLayout>
      <OperationHeader
        icon={ArrowRightLeft}
        title={detail ? `Salida ${detail.trackingNumber}` : "Salida"}
        description={detail ? `Devoluciones y recolecciones del ${formatDate(detail.date)}` : "Cargando…"}
        subsidiaryName={detail?.subsidiary?.name ?? null}
        actions={
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/operaciones/devoluciones">
                <ArrowLeft className="mr-1 h-4 w-4" /> Volver
              </Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" disabled={!detail || !hasPrintableItems(detail) || generating}>
                  {generating ? <PmySpinner className="mr-1 h-4 w-4" /> : <FileDown className="mr-1 h-4 w-4" />}
                  {generating ? "Generando…" : "Generar documentos"}
                  <ChevronDown className="ml-1 h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onSelect={() => generate("pdf")}>
                  <FileText className="mr-2 h-4 w-4" /> PDF
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => generate("excel")}>
                  <FileSpreadsheet className="mr-2 h-4 w-4" /> Excel
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => generate("both")}>
                  <Files className="mr-2 h-4 w-4" /> PDF y Excel
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
      />

      {loading ? (
        <PmyLoader size="sm" text="Cargando salida…" className="h-40 py-0" />
      ) : error ? (
        <div className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      ) : detail ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg border bg-card px-4 py-2.5 text-sm">
            <span>
              <span className="text-muted-foreground">Fecha:</span> <span className="font-medium">{formatDate(detail.date)}</span>
            </span>
            <span>
              <span className="text-muted-foreground">Sucursal:</span> <span className="font-medium">{detail.subsidiary?.name ?? "—"}</span>
            </span>
            <span>
              <span className="text-muted-foreground">Chofer(es):</span>{" "}
              <span className="font-medium">{detail.drivers?.map((d) => d.name).join(", ") || "—"}</span>
            </span>
            <span>
              <span className="text-muted-foreground">Unidad:</span>{" "}
              <span className="font-medium">{detail.vehicle?.name || detail.vehicle?.code || detail.vehicle?.plateNumber || "—"}</span>
            </span>
          </div>

          <Tabs defaultValue="devoluciones">
            <TabsList>
              <TabsTrigger value="devoluciones" className="gap-1.5">
                <RotateCcw className="h-4 w-4" /> Devoluciones ({detail.devolutions.length})
              </TabsTrigger>
              <TabsTrigger value="recolecciones" className="gap-1.5">
                <Package className="h-4 w-4" /> Recolecciones ({detail.collections.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="devoluciones" className="mt-3">
              <ReturningDevolutionsTable devolutions={detail.devolutions} onUndo={setUndoTarget} />
            </TabsContent>

            <TabsContent value="recolecciones" className="mt-3">
              <div className="overflow-x-auto rounded-lg border">
                <Table className="text-[13px]">
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead className="h-8 px-3">Guía</TableHead>
                      <TableHead className="h-8 px-3">Estatus</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.collections.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={2} className="px-3 py-6 text-center text-muted-foreground">
                          Sin recolecciones.
                        </TableCell>
                      </TableRow>
                    ) : (
                      detail.collections.map((c) => (
                        <TableRow key={c.trackingNumber}>
                          <TableCell className="px-3 py-1.5 font-mono">{c.trackingNumber}</TableCell>
                          <TableCell className="px-3 py-1.5">{c.isPickUp ? "Pick Up" : c.status || "—"}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      ) : null}

      {undoTarget && (
        <UndoDevolutionDialog
          open={!!undoTarget}
          onOpenChange={(o) => !o && setUndoTarget(null)}
          devolutionId={undoTarget.id}
          trackingNumber={undoTarget.trackingNumber}
          onRequested={load}
        />
      )}
    </AppLayout>
  )
}
