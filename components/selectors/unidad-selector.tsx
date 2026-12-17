"use client"

import { useState, useEffect, useMemo } from "react"
import { Check, ChevronDown, Truck } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { FilterPills, PickerFooter, SizeBar, norm } from "./picker-kit"
import { VehicleStatus, VehicleTypeEnum, type Vehicles } from "@/lib/types"
import { useAuthStore } from "@/store/auth.store"
import { getVehiclesBySucursalId } from "@/lib/services/vehicles"

interface UnidadSelectorProps {
  selectedUnidad: Vehicles | undefined // Cambiar a opcional
  onSelectionChange: (unidad: Vehicles | undefined) => void
  disabled?: boolean
  subsidiaryId?: string | null
  isInsideModal?: boolean
  /** Solo el selector, sin la tarjeta de detalle debajo (el detalle va en el tooltip). */
  compact?: boolean
}

const TYPE_LABEL: Record<string, string> = {
  [VehicleTypeEnum.VAN]: "Van",
  [VehicleTypeEnum.CAMIONETA]: "Camioneta",
  [VehicleTypeEnum.RABON]: "Rabón",
  [VehicleTypeEnum["3/4"]]: "3/4",
  [VehicleTypeEnum.URBAN]: "Urban",
  [VehicleTypeEnum.CAJA_LARGA]: "Caja larga",
}
const typeLabel = (t?: string) => (t ? TYPE_LABEL[t] ?? t.charAt(0).toUpperCase() + t.slice(1) : "Sin tipo")
const isAvailable = (u: Vehicles) => u.status !== VehicleStatus.INACTIVE
const statusLabel = (s?: string) => (s === VehicleStatus.INACTIVE ? "Inactiva" : s === VehicleStatus.OUT_OF_SERVICE ? "Fuera de servicio" : s === VehicleStatus.MAINTENANCE ? "En mantenimiento" : "")

export function UnidadSelector({
  selectedUnidad,
  onSelectionChange,
  disabled = false,
  subsidiaryId,
  isInsideModal = false,
  compact = false,
}: UnidadSelectorProps) {
  const [open, setOpen] = useState(false)
  const [unidades, setUnidades] = useState<Vehicles[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const user = useAuthStore((s) => s.user)

  // Usar la subsidiaryId de la prop o la del usuario
  const effectiveSubsidiaryId = subsidiaryId || user?.subsidiary?.id || null

  useEffect(() => {
    if (!effectiveSubsidiaryId) {
      setUnidades([]);
      // Si hay una unidad seleccionada y cambiamos de sucursal, limpiar la selección
      if (selectedUnidad) {
        onSelectionChange({} as Vehicles); // Enviar objeto vacío o null según tu tipo
      }
      return;
    }

    const fetchUnidades = async () => {
      try {
        setIsLoading(true)
        const data = await getVehiclesBySucursalId(effectiveSubsidiaryId)
        setUnidades(data)
        
        // Verificar si la unidad seleccionada pertenece a esta sucursal
        if (selectedUnidad && selectedUnidad.id) {
          const unidadPertenece = data.some(u => u.id === selectedUnidad.id);
          if (!unidadPertenece) {
            console.log(`[UnidadSelector] La unidad seleccionada no pertenece a esta sucursal, limpiando selección`);
            onSelectionChange({} as Vehicles);
          }
        }
      } catch (error) {
        console.error("Error al obtener unidades:", error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchUnidades()
  }, [effectiveSubsidiaryId, selectedUnidad, onSelectionChange])

  const handleSelect = (unidadId: string) => {
    const unidad = unidades.find((u) => u.id === unidadId)
    if (!unidad) {
      console.warn(`Unidad with ID ${unidadId} not found`)
      return
    }
    onSelectionChange(unidad)
    setOpen(false)
  }

  const selectedUnidadData = selectedUnidad && selectedUnidad.id
    ? unidades.find((u) => u.id === selectedUnidad.id)
    : undefined

  // Determinar si hay unidad seleccionada válida
  const hasValidSelection = selectedUnidad && selectedUnidad.id && selectedUnidadData;

  const [query, setQuery] = useState("")
  const [type, setType] = useState("all")
  const max = useMemo(() => Math.max(1, ...unidades.map((u) => u?.capacity || 0)), [unidades])
  const visible = useMemo(() => {
    const q = norm(query.trim())
    return unidades
      .filter(Boolean)
      .filter((u) => type === "all" || u.type === type)
      .filter((u) => !q || norm(`${u.code} ${u.name} ${u.plateNumber} ${typeLabel(u.type)}`).includes(q))
      .sort((a, b) => Number(isAvailable(b)) - Number(isAvailable(a)) || (a.code || "").localeCompare(b.code || "", "es", { numeric: true }))
  }, [unidades, query, type])

  const sel = hasValidSelection ? selectedUnidadData : undefined
  const detail = sel ? [typeLabel(sel.type), sel.plateNumber && `Placas ${sel.plateNumber}`, sel.capacity != null && `Capacidad ${sel.capacity} paq.`, sel.kms != null && `${Number(sel.kms).toLocaleString("es-MX")} km`].filter(Boolean).join(" · ") : ""

  return (
    <div className="space-y-1.5">
      <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery("") }} modal={isInsideModal}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="h-9 w-full justify-start gap-2 bg-transparent px-3 font-normal"
            title={compact && sel ? detail : undefined}
            disabled={disabled || isLoading || !effectiveSubsidiaryId}
          >
            <Truck className="h-4 w-4 shrink-0 text-muted-foreground" />
            {sel ? (
              <>
                <span className="font-medium">{sel.code || sel.name}</span>
                <span className="min-w-0 truncate text-xs text-muted-foreground">{[sel.code ? sel.name : null, sel.plateNumber].filter(Boolean).join(" · ")}</span>
              </>
            ) : (
              <span className="truncate text-muted-foreground">
                {!effectiveSubsidiaryId ? "Selecciona una sucursal primero" : isLoading ? "Cargando unidades…" : "Seleccionar unidad…"}
              </span>
            )}
            <ChevronDown className="ml-auto h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>

        <PopoverContent className="w-[max(var(--radix-popover-trigger-width),420px)] p-0" align="start">
          <Command shouldFilter={false} loop>
            <CommandInput placeholder="Código, nombre o placas…" value={query} onValueChange={setQuery} />
            <FilterPills items={unidades.filter(Boolean)} keyOf={(u) => u.type} labelOf={typeLabel} value={type} onChange={setType} />
            <CommandList className="max-h-[340px]">
              <CommandEmpty>
                {!effectiveSubsidiaryId ? "Selecciona una sucursal primero" : query ? `Ninguna unidad coincide con "${query}".` : "No hay unidades."}
              </CommandEmpty>
              <CommandGroup>
                {visible.map((unidad) => {
                  const ok = isAvailable(unidad)
                  const on = !!sel && sel.id === unidad.id
                  return (
                    <CommandItem
                      key={unidad.id}
                      value={unidad.id || unidad.code}
                      onSelect={() => unidad.id && handleSelect(unidad.id)}
                      disabled={!ok}
                      className={cn("gap-3 px-2 py-1.5", on && "bg-red-50 data-[selected=true]:bg-red-100")}
                    >
                      <Check className={cn("h-4 w-4 shrink-0 text-primary", on ? "opacity-100" : "opacity-0")} />
                      <span className="w-[72px] shrink-0 whitespace-nowrap font-medium">{unidad.code || "—"}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{unidad.name}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">{[unidad.plateNumber, typeLabel(unidad.type)].filter(Boolean).join(" · ")}</span>
                      </span>
                      {ok ? (
                        <span className="flex shrink-0 items-center gap-2">
                          <SizeBar value={unidad.capacity} max={max} />
                          <span className="w-16 whitespace-nowrap text-right text-xs tabular-nums">{unidad.capacity} paq.</span>
                        </span>
                      ) : (
                        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">{statusLabel(unidad.status) || "No disponible"}</span>
                      )}
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            </CommandList>
            <PickerFooter shown={visible.length} total={unidades.filter(Boolean).length} noun="unidades" />
          </Command>
        </PopoverContent>
      </Popover>

      {sel && !compact && <p className="px-1 text-xs text-muted-foreground">{detail}</p>}
    </div>
  )
}
