"use client"

import { AppLayout } from "@/components/app-layout"
import { withAuth } from "@/hoc/withAuth"
import { LiveTower } from "@/components/monitoreo-v2/live-tower"

/**
 * Monitoreo en vivo v2 (torre de control + carriles). Pantalla NUEVA: convive
 * con Monitoreo de Rutas y con el monitoreo de operaciones, no los reemplaza.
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
