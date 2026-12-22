"use client"

import { PmyLoader } from "@/components/ui/pmy-loader"
import { Suspense, useState } from "react"
import dynamic from "next/dynamic"
import { useSearchParams } from "next/navigation"
import { useTheme } from "next-themes"
import { AppLayout } from "@/components/app-layout"
import { OperationHeader } from "@/components/shared/operation-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { UnderlineTabsList, UnderlineTabsTrigger } from "@/components/ui/underline-tabs"
import { Settings, Building2, Users, Shield, ChevronRight, Tags, MapPin, Server, MessageCircle, Mail, Palette, CalendarDays, AlarmClock, Inbox } from "lucide-react"
import { cn } from "@/lib/utils"
import { withAuth } from "@/hoc/withAuth"
import { useAuthStore } from "@/store/auth.store"
import { hasPermission } from "@/lib/access/permissions"
// Paneles con carga perezosa: antes se importaban los ~15 de golpe, inflando el
// grafo de módulos que el dev server compila y retiene en memoria (crítico en
// máquinas de 8 GB). Con `dynamic` + `ssr: false` solo se trae el panel de la
// sección activa, y nunca se evalúan en tiempo de export.
const PanelFallback = () => (
  <PmyLoader size="sm" className="py-16" />
)

const CompanyPanel = dynamic(() => import("@/components/configuracion/company-panel").then((m) => m.CompanyPanel), { ssr: false, loading: PanelFallback })
const PermissionsPanel = dynamic(() => import("@/components/configuracion/permissions-panel").then((m) => m.PermissionsPanel), { ssr: false, loading: PanelFallback })
const UsersPanel = dynamic(() => import("@/components/configuracion/users-panel").then((m) => m.UsersPanel), { ssr: false, loading: PanelFallback })
const SubsidiaryConfigPanel = dynamic(() => import("@/components/configuracion/subsidiary-config-panel").then((m) => m.SubsidiaryConfigPanel), { ssr: false, loading: PanelFallback })
const DhlTrackingCard = dynamic(() => import("@/components/configuracion/dhl-tracking-card").then((m) => m.DhlTrackingCard), { ssr: false, loading: PanelFallback })
const CatalogPanel = dynamic(() => import("@/components/configuracion/catalog-panel").then((m) => m.CatalogPanel), { ssr: false, loading: PanelFallback })
const GeocodePanel = dynamic(() => import("@/components/configuracion/geocode-panel").then((m) => m.GeocodePanel), { ssr: false, loading: PanelFallback })
const ServerStatsPanel = dynamic(() => import("@/components/configuracion/server-stats-panel").then((m) => m.ServerStatsPanel), { ssr: false, loading: PanelFallback })
const ServerLogsPanel = dynamic(() => import("@/components/configuracion/server-logs-panel").then((m) => m.ServerLogsPanel), { ssr: false, loading: PanelFallback })
const ServerBackupPanel = dynamic(() => import("@/components/configuracion/server-backup-panel").then((m) => m.ServerBackupPanel), { ssr: false, loading: PanelFallback })
const RequestsPanel = dynamic(() => import("@/components/configuracion/requests-panel").then((m) => m.RequestsPanel), { ssr: false, loading: PanelFallback })
const InboxPanel = dynamic(() => import("@/components/configuracion/inbox-panel").then((m) => m.InboxPanel), { ssr: false, loading: PanelFallback })
const ZipCoveragePanel = dynamic(() => import("@/components/configuracion/zip-coverage-panel").then((m) => m.ZipCoveragePanel), { ssr: false, loading: PanelFallback })
const ServerPowerPanel = dynamic(() => import("@/components/configuracion/server-power-panel").then((m) => m.ServerPowerPanel), { ssr: false, loading: PanelFallback })
const ServerDeployPanel = dynamic(() => import("@/components/configuracion/server-deploy-panel").then((m) => m.ServerDeployPanel), { ssr: false, loading: PanelFallback })
const OpsAlertsPanel = dynamic(() => import("@/components/configuracion/ops-alerts-panel").then((m) => m.OpsAlertsPanel), { ssr: false, loading: PanelFallback })
const WhatsappConfigPanel = dynamic(() => import("@/components/configuracion/whatsapp-config-panel").then((m) => m.WhatsappConfigPanel), { ssr: false, loading: PanelFallback })
const PlantillasPanel = dynamic(() => import("@/components/configuracion/plantillas/plantillas-panel").then((m) => m.PlantillasPanel), { ssr: false, loading: PanelFallback })
const BrandingPanel = dynamic(() => import("@/components/configuracion/branding-panel").then((m) => m.BrandingPanel), { ssr: false, loading: PanelFallback })
const HolidaysPanel = dynamic(() => import("@/components/configuracion/holidays-panel").then((m) => m.HolidaysPanel), { ssr: false, loading: PanelFallback })

const SECTIONS = [
  { id: "empresa", label: "Empresa", icon: Building2, description: "Datos de la empresa" },
  { id: "usuarios", label: "Usuarios", icon: Users, description: "Cuentas y accesos" },
  { id: "permisos", label: "Roles y Permisos", icon: Shield, description: "Control de acceso (RBAC)" },
  { id: "sucursales", label: "Sucursales", icon: Building2, description: "Config. operativa (FedEx)" },
  { id: "festivos", label: "Días festivos", icon: CalendarDays, description: "Sobreprecio domingo/festivo" },
  { id: "catalogos", label: "Catálogos", icon: Tags, description: "Valores de los enums" },
  { id: "geocode", label: "Geolocalización", icon: MapPin, description: "Direcciones aprendidas" },
  { id: "whatsapp", label: "WhatsApp", icon: MessageCircle, description: "Avisos al chofer" },
  { id: "correos", label: "Bandeja de correos", icon: Inbox, description: "Buzón y cobertura (CP)" },
  { id: "alertas", label: "Alertas operativas", icon: AlarmClock, description: "Plazos y avisos por sucursal" },
  { id: "plantillas", label: "Plantillas", icon: Mail, description: "Correos configurables" },
  { id: "branding", label: "Branding", icon: Palette, description: "Identidad visual" },
  { id: "servidor", label: "Servidor", icon: Server, description: "Uso de CPU/RAM/disco/red" },
  { id: "general", label: "General", icon: Settings, description: "Preferencias" },
] as const

type SectionId = (typeof SECTIONS)[number]["id"]

function ConfiguracionPage() {
  const searchParams = useSearchParams()
  const paramSection = searchParams.get("section")
  const initialSection: SectionId = SECTIONS.some((s) => s.id === paramSection) ? (paramSection as SectionId) : "empresa"
  const [section, setSection] = useState<SectionId>(initialSection)
  const { theme, setTheme } = useTheme()
  const user = useAuthStore((s) => s.user)
  const role = (user?.role || "").toString().toLowerCase()
  const isSuper = ["superadmin", "superamin"].includes(role)
  // Bandeja y alertas: permiso "Configurar bandeja" (por rol o por usuario en Roles y Permisos).
  const canConfigureInbox = hasPermission(user, "correo.configurar")
  const sections = SECTIONS.filter((s) =>
    s.id === "plantillas" || s.id === "branding" ? isSuper : s.id === "correos" || s.id === "alertas" ? canConfigureInbox : true,
  )

  return (
    <AppLayout>
      <div className="space-y-4">
        <OperationHeader
          icon={Settings}
          title="Configuración"
          description="Administra el sistema: empresa, usuarios y control de acceso."
        />

        {/* Selector móvil */}
        <div className="md:hidden">
          <Select value={section} onValueChange={(v) => setSection(v as SectionId)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {sections.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[230px_1fr] gap-6">
          {/* Sub-sidebar */}
          <nav className="hidden md:flex flex-col gap-1">
            {sections.map((s) => {
              const Icon = s.icon
              const active = section === s.id
              return (
                <button
                  key={s.id}
                  onClick={() => setSection(s.id)}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-left transition-colors",
                    active ? "bg-primary/10 text-primary font-medium ring-1 ring-primary/20" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="flex-1 min-w-0">
                    <span className="block truncate">{s.label}</span>
                    <span className="block text-[11px] text-muted-foreground/80 truncate">{s.description}</span>
                  </span>
                  {active && <ChevronRight className="h-4 w-4" />}
                </button>
              )
            })}
          </nav>

          {/* Contenido */}
          <div className="min-w-0">
            {section === "empresa" && <CompanyPanel />}

            {section === "permisos" && <PermissionsPanel />}

            {section === "usuarios" && <UsersPanel />}

            {section === "sucursales" && (
              <SubsidiaryConfigPanel />
            )}

            {section === "festivos" && <HolidaysPanel />}

            {section === "catalogos" && <CatalogPanel />}

            {section === "geocode" && <GeocodePanel />}

            {section === "whatsapp" && <WhatsappConfigPanel />}

            {section === "correos" && canConfigureInbox && (
              <Tabs defaultValue="buzon" className="space-y-4">
                <TabsList>
                  <TabsTrigger value="buzon">Lectura del buzón</TabsTrigger>
                  <TabsTrigger value="cobertura">Cobertura (CP)</TabsTrigger>
                  <TabsTrigger value="solicitudes">Solicitudes</TabsTrigger>
                </TabsList>
                <TabsContent value="buzon"><InboxPanel /></TabsContent>
                <TabsContent value="cobertura"><ZipCoveragePanel /></TabsContent>
                <TabsContent value="solicitudes"><RequestsPanel /></TabsContent>
              </Tabs>
            )}

            {section === "alertas" && canConfigureInbox && <OpsAlertsPanel />}

            {section === "plantillas" && <PlantillasPanel />}

            {section === "branding" && <BrandingPanel />}

            {section === "servidor" && (
              <Tabs defaultValue="metricas" className="space-y-4">
                <UnderlineTabsList>
                  <UnderlineTabsTrigger value="metricas">Métricas</UnderlineTabsTrigger>
                  <UnderlineTabsTrigger value="logs">Logs en vivo</UnderlineTabsTrigger>
                  {isSuper && <UnderlineTabsTrigger value="respaldo">Respaldo</UnderlineTabsTrigger>}
                  {isSuper && <UnderlineTabsTrigger value="energia">Energía</UnderlineTabsTrigger>}
                  {isSuper && <UnderlineTabsTrigger value="actualizar">Actualizar</UnderlineTabsTrigger>}
                </UnderlineTabsList>
                <TabsContent value="metricas"><ServerStatsPanel /></TabsContent>
                <TabsContent value="logs"><ServerLogsPanel /></TabsContent>
                {isSuper && <TabsContent value="respaldo"><ServerBackupPanel /></TabsContent>}
                {isSuper && <TabsContent value="energia"><ServerPowerPanel /></TabsContent>}
                {isSuper && <TabsContent value="actualizar"><ServerDeployPanel /></TabsContent>}
              </Tabs>
            )}

            {section === "general" && (
              <div className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle>Preferencias</CardTitle>
                    <CardDescription>Opciones de visualización.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <Label htmlFor="darkMode">Modo Oscuro</Label>
                        <p className="text-sm text-muted-foreground">Reduce la fatiga visual en ambientes con poca luz.</p>
                      </div>
                      <Switch
                        id="darkMode"
                        checked={theme === "dark"}
                        onCheckedChange={(v) => setTheme(v ? "dark" : "light")}
                      />
                    </div>
                  </CardContent>
                </Card>

                <DhlTrackingCard />
              </div>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  )
}

function ConfiguracionPageWrapped() {
  return (
    <Suspense fallback={null}>
      <ConfiguracionPage />
    </Suspense>
  )
}

export default withAuth(ConfiguracionPageWrapped, 'configuracion')
