import ExcelJS from "exceljs"
import { saveAs } from "file-saver"

/**
 * Excel con encabezado oscuro, filtros, montos con formato de moneda, guías
 * como texto, columnas auto-ajustadas y la primera fila fija. Lo usan los
 * paneles de detalle (DEX, vencen hoy, sin 67, cobros, a liquidar).
 */
export async function exportRowsToExcel(data: Record<string, unknown>[], filename: string, sheetName: string) {
  if (!data.length) return

  const workbook = new ExcelJS.Workbook()
  const worksheet = workbook.addWorksheet(sheetName.slice(0, 31))
  const keys = Object.keys(data[0])
  worksheet.columns = keys.map((key) => ({ header: key.toUpperCase(), key }))
  worksheet.addRows(data)
  worksheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: keys.length } }

  const header = worksheet.getRow(1)
  header.height = 25
  header.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2C3E50" } }
    cell.font = { bold: true, color: { argb: "FFFFFF" }, size: 11 }
    cell.alignment = { vertical: "middle", horizontal: "center" }
    cell.border = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } }
  })

  worksheet.eachRow((row, n) => {
    if (n === 1) return
    row.eachCell((cell, col) => {
      const h = String(worksheet.getColumn(col).header ?? "").toLowerCase()
      cell.alignment = { vertical: "middle", horizontal: "center" }
      cell.border = { bottom: { style: "thin", color: { argb: "F2F2F2" } } }
      if (["monto", "cobro", "total", "importe"].some((w) => h.includes(w)) && typeof cell.value === "number") {
        cell.numFmt = '"$"#,##0.00'
        cell.alignment = { vertical: "middle", horizontal: "right" }
      }
      if (h.includes("guía") || h.includes("guia") || h.includes("tracking")) cell.numFmt = "@"
    })
  })

  worksheet.columns.forEach((column) => {
    let max = 0
    column.eachCell?.({ includeEmpty: true }, (cell) => { max = Math.max(max, cell.value ? cell.value.toString().length : 0) })
    column.width = max < 15 ? 15 : max + 5
  })
  worksheet.views = [{ state: "frozen", xSplit: 0, ySplit: 1 }]

  const buffer = await workbook.xlsx.writeBuffer()
  saveAs(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${filename}.xlsx`)
}
