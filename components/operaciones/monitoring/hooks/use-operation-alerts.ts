"use client"

import * as React from "react"
import {
  getShipmentsNo67ByConsolidated,
  getShipmentsNo67ByPackageDispatch,
  getShipmentsNo67ByUnloading,
} from "@/lib/services/monitoring/monitoring"

export interface ShipmentNo67 {
  trackingNumber: string
  recipientAddress?: string
  recipientName?: string
  recipientCity?: string
  recipientZip?: string
  currentStatus: string
  commitDateTime?: string
  lastStatusDate?: string
}

export interface No67Response {
  count: number
  shipments: ShipmentNo67[]
  /** Código que revisa la sucursal según su configuración (67 o 44). */
  code?: "67" | "44"
}

export type EntityType = "consolidado" | "desembarque" | "ruta"

/**
 * Guías sin escaneo de salida (67 o 44, según la sucursal) de la selección.
 * Sin `entityId` (p. ej. en historial) no consulta. Se vuelve a pedir cuando
 * cambia `refreshKey` (p. ej. tras actualizar desde FedEx).
 */
export function useNo67(params: { entityId?: string; entityType?: EntityType; subsidiaryId?: string; refreshKey?: unknown }) {
  const { entityId, entityType, subsidiaryId, refreshKey } = params
  const [no67, setNo67] = React.useState<No67Response | null>(null)
  const [isLoading, setIsLoading] = React.useState(false)

  React.useEffect(() => {
    if (!entityId || !entityType || !subsidiaryId) {
      setNo67(null)
      return
    }
    let alive = true
    setIsLoading(true)
    const load =
      entityType === "consolidado" ? getShipmentsNo67ByConsolidated
      : entityType === "desembarque" ? getShipmentsNo67ByUnloading
      : getShipmentsNo67ByPackageDispatch
    load(entityId, subsidiaryId)
      .then((res: No67Response) => { if (alive) setNo67(res) })
      .catch(() => { if (alive) setNo67(null) })
      .finally(() => { if (alive) setIsLoading(false) })
    return () => { alive = false }
  }, [entityId, entityType, subsidiaryId, refreshKey])

  const set = React.useMemo(() => new Set((no67?.shipments ?? []).map((s) => s.trackingNumber)), [no67])

  return { no67, no67Set: set, isLoading, code: no67?.code ?? "67", enabled: !!entityId }
}
