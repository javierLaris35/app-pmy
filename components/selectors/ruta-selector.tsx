"use client"

import { useState, useEffect, useRef, useMemo } from "react"
import { ChevronDown, MapPin } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { CheckBox, MultiBar, MultiSummary, PickerFooter, norm } from "./picker-kit"
import { useAuthStore } from "@/store/auth.store"
import { getRoutesBySucursalId } from "@/lib/services/routes"
import { Route } from "@/lib/types"

interface RutaSelectorProps {
  selectedRutas: Route[]
  onSelectionChange: (rutas: Route[]) => void
  disabled?: boolean
  subsidiaryId?: string | null,
  isInsideModal?: boolean
}

export function RutaSelector({ 
  selectedRutas = [], 
  onSelectionChange, 
  disabled = false,
  subsidiaryId,
  isInsideModal = false
}: RutaSelectorProps) {
  const [open, setOpen] = useState(false)
  const [rutas, setRutas] = useState<Route[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const user = useAuthStore((s) => s.user)
  
  // Para evitar ciclos infinitos
  const prevSubsidiaryIdRef = useRef<string | null>(null)

  // Usar la subsidiaryId de la prop o la del usuario
  const effectiveSubsidiaryId = subsidiaryId || user?.subsidiary?.id || null

  useEffect(() => {
    if (!effectiveSubsidiaryId) {
      setRutas([]);
      return;
    }

    const fetchRoutes = async () => {
      try {
        setIsLoading(true);
        const routes = await getRoutesBySucursalId(effectiveSubsidiaryId);
        setRutas(routes);
        
        // Solo limpiar selecciones si cambió la sucursal (no en la carga inicial)
        if (prevSubsidiaryIdRef.current !== null && 
            prevSubsidiaryIdRef.current !== effectiveSubsidiaryId && 
            selectedRutas.length > 0) {
          
          // Verificar si las rutas seleccionadas pertenecen a esta sucursal
          const validSelections = selectedRutas.filter(selected => 
            routes.some(r => r.id === selected.id)
          );
          
          if (validSelections.length !== selectedRutas.length) {
            onSelectionChange(validSelections);
          }
        }
        
        // Actualizar la referencia
        prevSubsidiaryIdRef.current = effectiveSubsidiaryId;
        
      } catch (error) {
        console.error("[RutaSelector] Error fetching routes:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchRoutes();
  }, [effectiveSubsidiaryId]);

  const handleSelect = (rutaId: string) => {
    const ruta = rutas.find((r) => r.id === rutaId);

    if (!ruta) {
      return;
    }

    const isSelected = selectedRutas.some((r) => r.id === rutaId);
    const newSelection = isSelected
      ? selectedRutas.filter((r) => r.id !== rutaId)
      : [...selectedRutas, ruta];

    onSelectionChange(newSelection);
  };

  const getSelectedNames = () => {
    return selectedRutas
      .filter(selected => rutas.some(r => r.id === selected.id)) // Solo rutas que existen en la lista actual
      .map(selected => selected.name);
  };

  const [query, setQuery] = useState("")
  const visible = useMemo(() => {
    const q = norm(query.trim())
    return [...rutas]
      .sort((a, b) => a.name.localeCompare(b.name, "es"))
      .filter((r) => !q || norm(`${r.name} ${r.code ?? ""}`).includes(q))
  }, [rutas, query])
  const selectedNames = getSelectedNames()

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery("") }} modal={isInsideModal}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="h-9 w-full justify-start gap-2 bg-transparent px-3 font-normal"
          disabled={disabled || isLoading || !effectiveSubsidiaryId}
          title={selectedNames.join(", ") || undefined}
        >
          <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />
          <MultiSummary
            names={selectedNames}
            placeholder={!effectiveSubsidiaryId ? "Selecciona una sucursal primero" : isLoading ? "Cargando rutas…" : "Seleccionar rutas…"}
          />
          <ChevronDown className="ml-auto h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-[max(var(--radix-popover-trigger-width),300px)] p-0" align="start">
        <Command shouldFilter={false} loop>
          <CommandInput placeholder="Buscar ruta…" value={query} onValueChange={setQuery} />
          <MultiBar
            selectedCount={selectedRutas.length}
            visibleCount={visible.length}
            filtered={!!query.trim()}
            onAll={() => onSelectionChange([...selectedRutas, ...visible.filter((r) => !selectedRutas.some((s) => s.id === r.id))])}
            onClear={() => onSelectionChange([])}
          />
          <CommandList className="max-h-[320px]">
            <CommandEmpty>
              {!effectiveSubsidiaryId ? "Selecciona una sucursal primero" : isLoading ? "Cargando rutas…" : query ? `Ninguna ruta coincide con "${query}".` : "No hay rutas."}
            </CommandEmpty>
            <CommandGroup>
              {visible.map((ruta) => {
                const on = selectedRutas.some((r) => r.id === ruta.id)
                return (
                  <CommandItem key={ruta.id} value={ruta.id} onSelect={() => handleSelect(ruta.id)} className="gap-2.5 px-2 py-1.5">
                    <CheckBox on={on} />
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate">{ruta.name}</span>
                    {ruta.code && <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{ruta.code}</span>}
                  </CommandItem>
                )
              })}
            </CommandGroup>
          </CommandList>
          <PickerFooter shown={visible.length} total={rutas.length} noun="rutas" />
        </Command>
      </PopoverContent>
    </Popover>
  )
}
