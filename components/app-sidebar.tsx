"use client"

import * as React from "react"
import Link from "next/link"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar"

import { NavUser } from "./nav-user"
import { useAppVersion } from "./release-notes/app-version"
import Image from "next/image"
import { NavMenu } from "./nav-menu"
import { NavSecondary } from "./nav-secondary"
import { User } from "@/lib/types"
import { useFilteredMenu } from "@/hooks/use-filtered-menu"
import { Route as RouteIcon, Radio, GitCompare, Radar } from "lucide-react"
import { hasPermission, isSuperRole } from "@/lib/access/permissions"

/** Accesos visibles SOLO en desarrollo (herramientas experimentales). */
const IS_DEV = process.env.NODE_ENV === "development"
const DEV_ITEMS = [{ title: "Optimizador Rutas", url: "/dev/route-optimizer", icon: RouteIcon }]

export function AppSidebar({ user, ...props }: { user: User }) {
  const appVersion = useAppVersion()
  const sidebarMenu: any = useFilteredMenu()
  // Monitoreo de Rutas: experimental, exclusivo superadmin (permiso `monitoreoRutas`).
  // Va justo debajo del Optimizador de Rutas (dev) en el nav secundario.
  const monitoreoRutasItem = hasPermission(user, "monitoreoRutas")
    ? [{ title: "Monitoreo de Rutas", url: "/monitoreo-rutas", icon: Radio }]
    : []
  // Monitoreo en vivo v2 (torre + carriles): pantalla nueva, convive con Monitoreo de Rutas.
  // POR AHORA SOLO SUPERADMIN, por rol (no por permiso) — el backend también lo exige.
  const monitoreoEnVivoItem = isSuperRole(user?.role)
    ? [{ title: "Monitoreo en vivo v2", url: "/operaciones/monitoreo-en-vivo", icon: Radar }]
    : []
  // Paridad FedEx (nuevo vs legacy): shadow, solo superadmin.
  const paridadItem = ["superadmin", "superamin"].includes((user?.role ?? "").toLowerCase())
    ? [{ title: "Paridad FedEx", url: "/dev/tracking-sync/paridad", icon: GitCompare }]
    : []
  const secondaryItems = [
    ...(sidebarMenu.secondary ?? []),
    ...(IS_DEV ? DEV_ITEMS : []),
    ...monitoreoRutasItem,
    ...monitoreoEnVivoItem,
    ...paridadItem,
  ]

  return (
    <Sidebar
      variant="inset"
      collapsible="icon"
      className="transition-all duration-300"
      {...props}
    >
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            {/* Marca tipo "team switcher" de shadcn, sin flechas. Clic → dashboard. */}
            <SidebarMenuButton asChild size="lg" className="h-16 gap-2.5 group-data-[collapsible=icon]:!h-8">
              <Link href="/dashboard">
                <div className="flex aspect-square size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sidebar-primary/10 group-data-[collapsible=icon]:size-8">
                  <Image src="/logo-app.png" alt="PMY App" width={56} height={56} className="size-full object-contain" />
                </div>
                <div className="grid min-w-0 flex-1 text-left leading-tight">
                  <span className="truncate text-sm font-semibold">PMY App</span>
                  <span className="truncate text-xs text-muted-foreground">{appVersion}</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="scroll-soft pl-1 pr-0">
        <NavMenu items={sidebarMenu.items} />
        <NavSecondary items={secondaryItems} className="mt-auto px-1 pb-4 group-data-[collapsible=icon]:px-0" />
      </SidebarContent>

      <SidebarFooter className="p-2">
        <NavUser user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}