import { describe, expect, it } from "vitest"
import ExcelJS from "exceljs"
import { renderToBuffer } from "@react-pdf/renderer"
import { dexCodeFor } from "@/utils/shipment-status.utils"
import { EnhancedFedExPDF } from "@/lib/services/pdf-generator"
import type { ReturningBatchDetail } from "@/lib/services/returning"
import { hasPrintableItems, returningFormsFromDetail } from "./detail-to-forms"
import { generateFedExExcel } from "./returning-excel-generator"

const dev = (trackingNumber: string, reason: string, undoneAt: string | null = null) => ({
  id: trackingNumber, trackingNumber, reason, date: "2026-12-23T07:00:00.000Z", undoneAt,
})

const detail = (over: Partial<ReturningBatchDetail> = {}) =>
  ({
    id: "s1", trackingNumber: "482915637204", date: "2026-12-23T07:00:00.000Z", createdAt: "2026-12-23T18:00:00.000Z",
    devolutionsCount: 3, collectionsCount: 1,
    subsidiary: { id: "nav", name: "Navojoa" }, drivers: [{ id: "d1", name: "Ramón Félix" }],
    devolutions: [dev("771203948512", "08"), dev("771203960284", "03", "2026-12-24T18:00:00.000Z"), dev("771203956630", "17")],
    collections: [{ trackingNumber: "794410283316", status: "", isPickUp: true, createdAt: "2026-12-23T18:00:00.000Z" }],
    ...over,
  }) as ReturningBatchDetail

describe("código DEX del motivo", () => {
  it.each([["03", "DEX03"], ["07", "DEX07"], ["08", "DEX08"], ["17", "DEX17"], ["GF", "GUIA FRAUDE"], ["", ""], ["  ", ""], [null, ""], [undefined, ""]])(
    "%s → %s",
    (input, expected) => expect(dexCodeFor(input)).toBe(expected),
  )
})

describe("documentos regenerados de una salida", () => {
  it("no incluye las devoluciones deshechas", () => {
    expect(returningFormsFromDetail(detail()).devolutions.map((d) => d.trackingNumber)).toEqual(["771203948512", "771203956630"])
  })

  it("usa la fecha de la salida en el documento y en el nombre", () => {
    const f = returningFormsFromDetail(detail())
    expect(f.documentDate).toBe("23/12/2026")
    expect(f.baseName).toBe("RAMÓN FÉLIX--Navojoa--Devoluciones--23-12-2026")
  })

  it("toma el día de Hermosillo aunque en UTC ya sea el siguiente", () => {
    expect(returningFormsFromDetail(detail({ date: "2026-12-24T03:00:00.000Z" })).documentDate).toBe("23/12/2026")
  })

  it("una salida con todo deshecho y sin recolecciones no tiene nada que imprimir", () => {
    expect(hasPrintableItems(detail())).toBe(true)
    expect(hasPrintableItems(detail({ collections: [], devolutions: [dev("1", "03", "2026-12-24T18:00:00.000Z")] }))).toBe(false)
    expect(hasPrintableItems(detail({ devolutions: [] }))).toBe(true)
  })

  it("el Excel lleva la fecha, los totales y los motivos de la salida", async () => {
    const f = returningFormsFromDetail(detail())
    const buffer = await generateFedExExcel(f.collections as any, f.devolutions as any, f.subsidiaryName, [], false, f.documentDate)
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(buffer as any)
    const ws = wb.getWorksheet("Reporte")!
    expect(ws.getCell("A3").value).toBe("23/12/2026")
    expect(ws.getCell("D5").value).toBe(2)
    expect(ws.getCell("G5").value).toBe(3)
    expect([ws.getCell("C9").value, ws.getCell("C10").value]).toEqual(["DEX08", "DEX17"])
  })

  it("el PDF se genera", async () => {
    const f = returningFormsFromDetail(detail())
    const b = await renderToBuffer(
      <EnhancedFedExPDF collections={f.collections as any} devolutions={f.devolutions as any} subsidiaryName={f.subsidiaryName} documentDate={f.documentDate} />,
    )
    expect(b.subarray(0, 5).toString()).toBe("%PDF-")
  })
})
