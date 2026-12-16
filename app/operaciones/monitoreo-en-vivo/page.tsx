"use client"

import { AppLayout } from "@/components/app-layout"
import { withAuth } from "@/hoc/withAuth"
import { LiveTower } from "@/components/monitoreo-v2/live-tower"

/**
 * Monitoreo en vivo (torre de control + carriles). Sustituyó al Monitoreo de Rutas
 * experimental; convive con Operaciones → Monitoreo, que no reemplaza.
 * POR AHORA SOLO SUPERADMIN (por rol, no por permiso; el backend también lo exige).
 */
function MonitoreoEnVivoPage() {
  return (
    <AppLayout>
      <LiveTower />
    </AppLayout>
  )
}

// `UserRole` solo trae la variante histórica "superamin"; withAuth deja pasar siempre a superadmin/superamin
// y a NINGÚN otro rol con esta lista.
export default withAuth(MonitoreoEnVivoPage, ["superamin"])
