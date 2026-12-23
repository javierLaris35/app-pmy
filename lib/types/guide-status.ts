/** Reporte "Estatus de guías" (POST /package-dossier/status-report). Espejo de pmy-api/src/package-dossier/guide-status.service.ts. */

export type GuideAlert = "no_encontrada" | "reentregada" | "ruta_otro_dia" | "piezas" | "sin_movimientos" | "baja"

export interface GuideStatusPiece {
  key: string
  kind: "shipment" | "charge"
  consNumber: string | null
  status: string
  lastMovementAt: string | null
  active: boolean
}

export interface GuideStatusRow {
  /** Lo que se pegó (guía o JD de pieza). */
  query: string
  found: boolean
  carrier: string
  alerts: GuideAlert[]
  recordId: string | null
  trackingNumber: string
  kind: "shipment" | "charge" | null
  status: string | null
  subsidiaryName: string | null
  lastMovement: { date: string; code: string | null; description: string | null } | null
  consNumber: string | null
  commitDateTime: string | null
  createdAt: string | null
  driver: string | null
  vehicle: string | null
  departureAt: string | null
  unloadedBy: string | null
  inventoriedBy: string | null
  recipientName: string | null
  recipientZip: string | null
  /** Solo cuando la guía tiene más de un registro (piezas DHL o cargas anteriores). */
  pieces: GuideStatusPiece[]
}

export interface GuideStatusReportData {
  generatedAt: string
  rows: GuideStatusRow[]
}
