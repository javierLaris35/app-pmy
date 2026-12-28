import { pdf } from "@react-pdf/renderer"
import { EnhancedFedExPDF } from "@/lib/services/pdf-generator"
import { generateFedExExcel } from "@/lib/services/returning/returning-excel-generator"
import { buildReturningForms } from "./detail-to-forms"

/** Descarga un Blob con el nombre dado, revocando el object URL tras un tiempo prudente. */
function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export type ReturningDocumentKind = "pdf" | "excel" | "both"

/**
 * Regenera y DESCARGA el PDF y/o el Excel de una salida a partir de su detalle guardado, sin enviar
 * correo. Con "both" no se descarga nada hasta que los dos están listos.
 */
export async function downloadReturningDocuments(salidaId: string, kind: ReturningDocumentKind): Promise<void> {
  const { subsidiaryName, documentDate, collections, devolutions, baseName } = await buildReturningForms(salidaId)
  const files: { blob: Blob; name: string }[] = []

  if (kind !== "excel") {
    const blob = await pdf(
      <EnhancedFedExPDF
        key={Date.now()}
        collections={collections as any}
        devolutions={devolutions as any}
        subsidiaryName={subsidiaryName}
        documentDate={documentDate}
      />,
    ).toBlob()
    files.push({ blob, name: `${baseName}.pdf` })
  }
  if (kind !== "pdf") {
    const buffer = await generateFedExExcel(collections as any, devolutions as any, subsidiaryName, [], false, documentDate)
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
    files.push({ blob, name: `${baseName}.xlsx` })
  }

  files.forEach((f) => triggerDownload(f.blob, f.name))
}
