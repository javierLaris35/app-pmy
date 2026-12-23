import { describe, expect, it } from "vitest"
import ExcelJS from "exceljs"
import { buildGuideStatusExcel } from "./guide-status-excel"
import type { GuideStatusRow } from "@/lib/types/guide-status"

const row = (over: Partial<GuideStatusRow>): GuideStatusRow => ({
  query: "386070987588", found: true, carrier: "fedex", alerts: [], recordId: "1", trackingNumber: "386070987588", kind: "shipment",
  status: "en_ruta", subsidiaryName: "Navojoa", lastMovement: { date: "2026-12-23T02:05:00Z", code: "OD", description: "En vehículo" },
  consNumber: "C1", commitDateTime: null, createdAt: null, driver: "Ana Ruiz", vehicle: "U-1", departureAt: "2026-12-22T17:00:00Z",
  unloadedBy: "Luis", inventoriedBy: null, recipientName: "X", recipientZip: "85800", pieces: [], ...over,
})

const load = async (rows: GuideStatusRow[]) => {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(await (await buildGuideStatusExcel(rows, { generatedAt: "2026-12-23T21:46:00Z", filters: "ninguno" })).arrayBuffer())
  return wb
}
const values = (ws: ExcelJS.Worksheet, n: number) => (ws.getRow(n).values as any[]).slice(1)

describe("buildGuideStatusExcel", () => {
  const rows = [
    row({}),
    row({ query: "5859662900", carrier: "dhl", status: "en_bodega" }),
    row({ query: "2894823842", carrier: "dhl", found: false, status: null, subsidiaryName: null, lastMovement: null, driver: null, vehicle: null, departureAt: null, unloadedBy: null, alerts: ["no_encontrada"] }),
  ]

  it("trae las tres hojas, con la guía como texto y los responsables", async () => {
    const wb = await load(rows)
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Guías", "Resumen", "Por revisar"])
    const ws = wb.getWorksheet("Guías")!
    expect(values(ws, 3)[0]).toBe("Guía")
    expect(values(ws, 4)).toEqual(["386070987588", "FedEx", "Navojoa", "En Ruta", "22/12/2026 19:05", "OD · En vehículo", "", "C1", "", "Ana Ruiz", "U-1", "22/12/2026 10:00", "Luis", "", "X", "85800"])
    expect(ws.getCell("A4").numFmt).toBe("@")
    expect(ws.autoFilter).toBeTruthy()
    expect(String(ws.getCell("A2").value)).toContain("23/12/2026 14:46")
  })

  it("el resumen cuadra con las guías", async () => {
    const ws = (await load(rows)).getWorksheet("Resumen")!
    expect(values(ws, 3)).toEqual(["Sucursal", "En Bodega", "En Ruta", "No encontrada", "Total"])
    expect(values(ws, 4).slice(0, 4)).toEqual(["Navojoa", 1, 1, 0])
    expect(ws.getCell("E6").value).toMatchObject({ formula: "SUM(E4:E5)", result: 3 })
  })

  it("por revisar solo trae las que tienen algo que revisar", async () => {
    const ws = (await load(rows)).getWorksheet("Por revisar")!
    expect(values(ws, 4)[0]).toBe("2894823842")
    expect(ws.rowCount).toBe(4)
    expect((await load([rows[0]])).getWorksheet("Por revisar")!.getCell("A4").value).toBe("No hay guías por revisar.")
  })
})
