import ExcelJS from "exceljs"
import type { GuideStatusRow } from "@/lib/types/guide-status"
import { carrierLabel } from "@/lib/package-dossier"
import { ALERTS, guideStatusLabel, hmoDate, NO_DRIVER, NOT_FOUND, rowStatus, statusesIn, summarizeByBranch } from "@/lib/guide-status"
import { BADGES, getStatusBadge } from "@/utils/shipment-status.utils"

const FONT = "Arial"
const BRAND = "FFB91C1C"
const HEADER = "FF7F1D1D"
const LINE = { style: "thin" as const, color: { argb: "FFD9D9D9" } }
const BORDER = { top: LINE, left: LINE, bottom: LINE, right: LINE }

/** Mismo semáforo que las etiquetas de estatus en pantalla. */
const TONE_FILL = new Map<string, string>([
  [BADGES.SUCCESS.color, "FFDCFCE7"],
  [BADGES.ERROR.color, "FFFEE2E2"],
  [BADGES.WARNING.color, "FFFEF9C3"],
  [BADGES.INFO.color, "FFF3E8FF"],
  [BADGES.STORAGE.color, "FFDBEAFE"],
])
const statusFill = (status: string) => (status === NOT_FOUND ? undefined : TONE_FILL.get(getStatusBadge(status).color)) ?? "FFE5E7EB"

const solid = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } })

const COLUMNS: { header: string; width: number; value: (r: GuideStatusRow) => string; center?: boolean }[] = [
  { header: "Guía", width: 18, value: (r) => r.query },
  { header: "Paquetería", width: 12, value: (r) => carrierLabel(r.carrier), center: true },
  { header: "Sucursal", width: 20, value: (r) => r.subsidiaryName ?? "" },
  { header: "Estatus", width: 20, value: (r) => guideStatusLabel(rowStatus(r)), center: true },
  { header: "Último movimiento", width: 18, value: (r) => hmoDate(r.lastMovement?.date), center: true },
  { header: "Detalle", width: 44, value: (r) => [r.lastMovement?.code, r.lastMovement?.description].filter(Boolean).join(" · ") },
  { header: "Por revisar", width: 30, value: (r) => r.alerts.map((a) => ALERTS[a].label).join("; ") },
  { header: "Consolidado", width: 24, value: (r) => r.consNumber ?? "" },
  { header: "Vence", width: 12, value: (r) => hmoDate(r.commitDateTime, "day"), center: true },
  { header: "Chofer", width: 26, value: (r) => r.driver ?? (r.departureAt ? NO_DRIVER : "") },
  { header: "Unidad", width: 14, value: (r) => r.vehicle ?? "" },
  { header: "Salida a ruta", width: 18, value: (r) => hmoDate(r.departureAt), center: true },
  { header: "Desembarcó", width: 24, value: (r) => r.unloadedBy ?? "" },
  { header: "Inventarió", width: 24, value: (r) => r.inventoriedBy ?? "" },
  { header: "Destinatario", width: 30, value: (r) => r.recipientName ?? "" },
  { header: "C.P.", width: 9, value: (r) => r.recipientZip ?? "", center: true },
]
const STATUS_COL = COLUMNS.findIndex((c) => c.header === "Estatus") + 1
const ALERT_COL = COLUMNS.findIndex((c) => c.header === "Por revisar") + 1

/** Banda con título y renglón de contexto. */
function writeTop(ws: ExcelJS.Worksheet, width: number, title: string, subtitle: string) {
  ws.addRow([title])
  ws.mergeCells(1, 1, 1, width)
  ws.getCell(1, 1).font = { name: FONT, size: 14, bold: true, color: { argb: "FFFFFFFF" } }
  ws.getCell(1, 1).fill = solid(BRAND)
  ws.getCell(1, 1).alignment = { horizontal: "left", vertical: "middle", indent: 1 }
  ws.getRow(1).height = 26
  ws.addRow([subtitle])
  ws.mergeCells(2, 1, 2, width)
  ws.getCell(2, 1).font = { name: FONT, size: 9, color: { argb: "FF555555" } }
  ws.getCell(2, 1).alignment = { indent: 1 }
}

function writeHeader(ws: ExcelJS.Worksheet, headers: string[]): number {
  const row = ws.addRow(headers)
  row.height = 22
  row.eachCell((cell) => {
    cell.font = { name: FONT, size: 10, bold: true, color: { argb: "FFFFFFFF" } }
    cell.fill = solid(HEADER)
    cell.alignment = { horizontal: "center", vertical: "middle" }
    cell.border = BORDER
  })
  return row.number
}

function writeGuides(wb: ExcelJS.Workbook, name: string, title: string, rows: GuideStatusRow[], subtitle: string) {
  const ws = wb.addWorksheet(name)
  writeTop(ws, COLUMNS.length, title, subtitle)
  const header = writeHeader(ws, COLUMNS.map((c) => c.header))
  COLUMNS.forEach((c, i) => { ws.getColumn(i + 1).width = c.width })
  for (const r of rows) {
    const row = ws.addRow(COLUMNS.map((c) => c.value(r)))
    COLUMNS.forEach((c, i) => {
      const cell = row.getCell(i + 1)
      cell.numFmt = "@" // La guía es texto: como número Excel la muestra en notación científica.
      cell.font = { name: FONT, size: 10 }
      cell.border = BORDER
      cell.alignment = { vertical: "middle", horizontal: c.center ? "center" : "left" }
    })
    row.getCell(STATUS_COL).fill = solid(statusFill(rowStatus(r)))
    row.getCell(STATUS_COL).font = { name: FONT, size: 10, bold: true }
    row.getCell(ALERT_COL).font = { name: FONT, size: 10, color: { argb: "FFB45309" } }
  }
  if (rows.length) ws.autoFilter = { from: { row: header, column: 1 }, to: { row: header + rows.length, column: COLUMNS.length } }
  else ws.addRow(["No hay guías por revisar."]).font = { name: FONT, size: 10, italic: true }
  ws.views = [{ state: "frozen", xSplit: 1, ySplit: header }]
  ws.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${header}:${header}` }
}

function writeSummary(wb: ExcelJS.Workbook, rows: GuideStatusRow[], subtitle: string) {
  const ws = wb.addWorksheet("Resumen")
  const statuses = statusesIn(rows)
  const branches = summarizeByBranch(rows)
  const width = statuses.length + 2
  writeTop(ws, width, "Estatus de guías: resumen por sucursal", subtitle)
  const header = writeHeader(ws, ["Sucursal", ...statuses.map(guideStatusLabel), "Total"])
  ws.getColumn(1).width = 26
  for (let c = 2; c <= width; c++) ws.getColumn(c).width = 18

  const first = header + 1
  const last = header + branches.length
  const letter = (c: number) => ws.getColumn(c).letter
  for (const b of branches) {
    const n = ws.rowCount + 1
    ws.addRow([b.branch, ...statuses.map((s) => b.counts[s] ?? 0), { formula: `SUM(B${n}:${letter(width - 1)}${n})`, result: b.total }])
  }
  const total = ws.addRow([
    "Total",
    ...statuses.map((s, i) => ({
      formula: `SUM(${letter(i + 2)}${first}:${letter(i + 2)}${last})`,
      result: branches.reduce((sum, b) => sum + (b.counts[s] ?? 0), 0),
    })),
    { formula: `SUM(${letter(width)}${first}:${letter(width)}${last})`, result: rows.length },
  ])
  for (let n = first; n <= total.number; n++) {
    for (let c = 1; c <= width; c++) {
      const cell = ws.getCell(n, c)
      cell.font = { name: FONT, size: 10, bold: n === total.number || c === width }
      cell.border = BORDER
      if (c > 1) { cell.numFmt = "#,##0;-#,##0;-"; cell.alignment = { horizontal: "center" } }
      if (n === total.number) cell.fill = solid("FFF3F4F6")
    }
  }
  ws.views = [{ state: "frozen", xSplit: 1, ySplit: header }]
}

/** Excel del reporte con las filas en pantalla (ya filtradas): Guías, Resumen y Por revisar. */
export async function buildGuideStatusExcel(rows: GuideStatusRow[], meta: { generatedAt: string; filters: string }): Promise<Blob> {
  const subtitle = (n: number) =>
    `Consultado: ${hmoDate(meta.generatedAt)} (hora de Hermosillo)  ·  ${n.toLocaleString("es-MX")} ${n === 1 ? "guía" : "guías"}  ·  Filtros: ${meta.filters}`
  const review = rows.filter((r) => r.alerts.length)

  const wb = new ExcelJS.Workbook()
  wb.calcProperties.fullCalcOnLoad = true
  writeGuides(wb, "Guías", "Estatus de guías", rows, subtitle(rows.length))
  writeSummary(wb, rows, subtitle(rows.length))
  writeGuides(wb, "Por revisar", "Estatus de guías: por revisar", review, subtitle(review.length))
  return new Blob([await wb.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })
}
