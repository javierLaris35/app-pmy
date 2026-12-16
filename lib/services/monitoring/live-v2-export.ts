import ExcelJS from "exceljs";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { saveAs } from "file-saver";
import {
  SEVERITY_LABEL, alertText, dexBreakdown, dexLabel, dexShort, durLabel, hm, money, titleCase, vehicleLabel,
  type LiveBoard, type LiveRoute, type RouteSeverity,
} from "./live-v2";

/**
 * Exportación del TABLERO COMPLETO de Monitoreo en vivo v2 (todas las rutas del día).
 * Independiente del monitoreo experimental (route-board-export), que se retirará.
 */
const SEV_HEX: Record<RouteSeverity, string> = { crit: "E11D48", warn: "D97706", normal: "4338CA", done: "059669" };

const elapsed = (r: LiveRoute, now: number) => {
  if (r.phase === "notstarted") return "—";
  const s = Date.parse(r.startTime || r.createdAt), e = r.routeClosedAt ? Date.parse(r.routeClosedAt) : now;
  return isNaN(s) ? "—" : durLabel(Math.max(0, Math.round((e - s) / 60_000)));
};

function routeRow(r: LiveRoute, now: number) {
  const pk = r.stops.flatMap((s) => s.packages);
  return {
    estado: SEVERITY_LABEL[r.severity ?? "normal"], sev: (r.severity ?? "normal") as RouteSeverity,
    ruta: titleCase(r.routeNames) || r.trackingNumber, salida: r.trackingNumber,
    vehiculo: vehicleLabel(r) || r.vehiclePlate || "—", chofer: titleCase(r.driverNames) || "Sin chofer",
    inicio: hm(r.startTime || r.createdAt) || "—", tiempo: elapsed(r, now),
    paradas: `${r.stops.filter((s) => s.arrivalAt).length}/${r.stops.length}`,
    guias: r.counts?.normal ?? r.totals.packages, f2: r.counts?.f2 ?? 0,
    entregadas: r.totals.delivered, dex: r.totals.dex, pendientes: r.totals.pending,
    dexCodigos: dexBreakdown(pk).map((d) => `${dexShort(d.label)}${d.n > 1 ? ` ×${d.n}` : ""}`).join(", "),
    vencidas: r.risk?.overdue ?? 0, porVencer: r.risk?.dueSoon ?? 0, rezago: r.risk?.backlog ?? 0,
    sinScan: r.scanApplies ? r.noScan : null,
    enMano: r.cash?.collected ?? 0, pendienteCobro: r.cash?.pending ?? 0,
    alertas: (r.alerts ?? []).map((a) => alertText(a, r.scanCode).short).join(", "),
    cierre: r.routeClosedAt ? hm(r.routeClosedAt) : "Sin cierre",
  };
}

const fileBase = (b: LiveBoard) => `tablero_rutas_${(b.subsidiary.name || "sucursal").trim().replace(/\s+/g, "_")}_${b.date}`;

/**
 * Descarga con file-saver, como el resto de la app. NO liberar el blob a los pocos
 * segundos: si el navegador pregunta dónde guardar, el archivo sale vacío.
 */
const download = (blob: Blob, name: string) => saveAs(blob, name);

/** Excel: hoja "Rutas" (una fila por ruta) + hoja "Guías" (todas las guías). */
export async function exportBoardExcel(b: LiveBoard, now = Date.now()) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Rutas");
  const H = ["Estado", "Ruta", "Salida", "Vehículo", "Chofer", "Inicio", "Tiempo en ruta", "Paradas", "Guías", "F2", "Entregadas", "DEX", "Pendientes", "DEX por código",
    "Vencidas hoy", "Por vencer", "Rezago", "Sin scan hoy", "Cobros en mano", "Cobros pendientes", "Alertas", "Cierre"];
  const t = ws.addRow([`Monitoreo en vivo — ${b.subsidiary.name ?? ""} — ${b.date}`]);
  ws.mergeCells(t.number, 1, t.number, H.length);
  t.font = { size: 14, bold: true, color: { argb: "FFFFFF" } };
  ws.getCell(t.number, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "4338CA" } };
  ws.addRow([`Generado: ${new Date().toLocaleString("es-MX", { timeZone: "America/Hermosillo" })}`]);
  ws.addRow([]);
  const hr = ws.addRow(H);
  hr.font = { bold: true, color: { argb: "FFFFFF" } };
  for (let c = 1; c <= H.length; c++) ws.getCell(hr.number, c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "3730A3" } };
  for (const r of b.routes) {
    const x = routeRow(r, now);
    const row = ws.addRow([x.estado, x.ruta, x.salida, x.vehiculo, x.chofer, x.inicio, x.tiempo, x.paradas, x.guias, x.f2, x.entregadas, x.dex, x.pendientes, x.dexCodigos,
      x.vencidas, x.porVencer, x.rezago, x.sinScan ?? "—", x.enMano, x.pendienteCobro, x.alertas, x.cierre]);
    row.getCell(1).font = { bold: true, color: { argb: SEV_HEX[x.sev] } };
    row.getCell(19).numFmt = row.getCell(20).numFmt = '"$"#,##0.00';
    if (x.vencidas) row.getCell(15).font = { bold: true, color: { argb: "E11D48" } };
  }
  ws.columns.forEach((c, i) => { c.width = [11, 24, 16, 10, 24, 8, 12, 9, 7, 5, 10, 6, 10, 22, 11, 10, 8, 11, 14, 14, 40, 10][i] ?? 12; });
  ws.autoFilter = { from: { row: hr.number, column: 1 }, to: { row: hr.number, column: H.length } };

  const wg = wb.addWorksheet("Guías");
  wg.addRow(["Ruta", "Vehículo", "Parada", "Llegada", "Destinatario", "Dirección", "CP", "Guía", "Paquetería", "Tipo", "Estatus", "Hora estatus", "Compromiso", "Escaneo hoy", "Cobro"]).font = { bold: true };
  for (const r of b.routes) for (const s of r.stops) for (const p of s.packages) {
    wg.addRow([titleCase(r.routeNames), vehicleLabel(r) || "", s.sequence ?? "", hm(s.arrivalAt), s.recipientName, s.recipientAddress, s.recipientZip,
      p.trackingNumber, (p.carrier ?? "").toUpperCase(), p.isCharge ? "F2" : "Normal", dexLabel(p.status, p.exceptionCode), hm(p.statusAt),
      p.commitDateTime ? new Date(p.commitDateTime).toLocaleString("es-MX", { timeZone: "America/Hermosillo" }) : "",
      !r.scanApplies || p.carrier !== "fedex" ? "" : p.hasScanToday ? "Sí" : "No", p.payment?.amount ?? ""]);
  }
  wg.columns.forEach((c, i) => { c.width = [20, 10, 7, 8, 26, 36, 7, 15, 10, 7, 28, 10, 18, 11, 10][i] ?? 12; });

  const buf = await wb.xlsx.writeBuffer();
  download(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${fileBase(b)}.xlsx`);
}

/** PDF para gerencia: resumen del día + una fila por ruta con su semáforo. */
export function exportBoardPdf(b: LiveBoard, now = Date.now()) {
  const doc = new jsPDF({ orientation: "landscape" });
  const rows = b.routes.map((r) => routeRow(r, now));
  const sum = (k: keyof ReturnType<typeof routeRow>) => rows.reduce((a, x) => a + (Number(x[k]) || 0), 0);
  doc.setFont("helvetica", "bold").setFontSize(14).text(`Monitoreo en vivo — ${b.subsidiary.name ?? ""}`, 14, 15);
  doc.setFont("helvetica", "normal").setFontSize(9).text(
    `Fecha: ${b.date} · Generado: ${new Date().toLocaleString("es-MX", { timeZone: "America/Hermosillo" })} · ${rows.length} rutas · ` +
    `${sum("entregadas")} entregadas · ${sum("dex")} DEX · ${sum("vencidas")} vencidas hoy · ${sum("rezago")} rezago · ` +
    `cobros en mano ${money(sum("enMano"))} (pend. ${money(sum("pendienteCobro"))})`, 14, 21);
  autoTable(doc, {
    startY: 26,
    head: [["Estado", "Ruta", "Vehículo", "Chofer", "Inicio", "Tiempo", "Paradas", "Guías", "F2", "Entreg.", "DEX", "Vencidas", "Rezago", "En mano", "Alertas", "Cierre"]],
    body: rows.map((x) => [x.estado, x.ruta, x.vehiculo, x.chofer, x.inicio, x.tiempo, x.paradas, String(x.guias), String(x.f2), String(x.entregadas), String(x.dex),
      String(x.vencidas), String(x.rezago), money(x.enMano), x.alertas, x.cierre]),
    styles: { fontSize: 7.5, cellPadding: 1.8 },
    headStyles: { fillColor: [55, 48, 163], textColor: 255 },
    didParseCell: (d) => {
      if (d.section !== "body" || d.column.index !== 0) return;
      const h = SEV_HEX[rows[d.row.index].sev];
      d.cell.styles.textColor = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
      d.cell.styles.fontStyle = "bold";
    },
  });
  download(doc.output("blob"), `${fileBase(b)}.pdf`);
}
