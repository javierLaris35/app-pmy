import { getReturningDetail, type ReturningBatchDetail } from "@/lib/services/returning"

/** Día de la salida (dd/mm/aaaa) en Hermosillo; es la fecha que llevan sus documentos. */
function documentDateOf(date?: string | null): string {
  return (date ? new Date(date) : new Date()).toLocaleDateString("es-ES", {
    timeZone: "America/Hermosillo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
}

/** Queda algo que imprimir: recolecciones o devoluciones que no se hayan deshecho. */
export function hasPrintableItems(detail: ReturningBatchDetail): boolean {
  return (detail.collections ?? []).length > 0 || (detail.devolutions ?? []).some((d) => !d.undoneAt)
}

/**
 * Convierte el detalle guardado de una SALIDA en lo que consumen el PDF (`EnhancedFedExPDF`) y el
 * Excel (`generateFedExExcel`), más la fecha y el nombre base del archivo. Las devoluciones
 * deshechas no se imprimen.
 */
export function returningFormsFromDetail(detail: ReturningBatchDetail) {
  const subsidiaryName = detail.subsidiary?.name ?? ""
  const documentDate = documentDateOf(detail.date)

  const collections = (detail.collections ?? []).map((c) => ({
    trackingNumber: c.trackingNumber,
    subsidiary: { id: detail.subsidiary?.id ?? "" },
    status: c.status ?? null,
    date: "",
    isPickUp: c.isPickUp,
  }))

  const devolutions = (detail.devolutions ?? []).filter((d) => !d.undoneAt).map((d) => ({
    id: "",
    trackingNumber: d.trackingNumber,
    subsidiaryName,
    date: "",
    hasIncome: false,
    status: d.reason ?? "",
    lastStatus: { type: d.reason ?? null, exceptionCode: d.reason ?? null },
    reason: d.reason ?? "",
  }))

  const driver = (detail.drivers?.[0]?.name ?? "CHOFER").toUpperCase()
  const baseName = `${driver}--${subsidiaryName}--Devoluciones--${documentDate.replace(/\//g, "-")}`

  return { detail, subsidiaryName, documentDate, collections, devolutions, baseName }
}

/** Fuente única para el reenvío de correo y la descarga, de modo que ambos documentos coincidan. */
export async function buildReturningForms(salidaId: string) {
  const detail = await getReturningDetail(salidaId)
  if (!hasPrintableItems(detail)) {
    throw new Error("La salida no tiene devoluciones vigentes ni recolecciones para imprimir.")
  }
  return returningFormsFromDetail(detail)
}
