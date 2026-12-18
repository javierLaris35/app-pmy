"use client";

import { useState, useEffect, useMemo } from "react"
import { ChevronDown, Users } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { CheckBox, MultiBar, MultiSummary, PickerFooter, initials, norm, personName } from "./picker-kit"
import { getDriversBySucursalId } from "@/lib/services/drivers"
import { useAuthStore } from '@/store/auth.store'
import { Driver } from "@/lib/types"

interface RepartidorSelectorProps {
  selectedRepartidores: Driver[]
  onSelectionChange: (repartidores: Driver[]) => void
  disabled?: boolean
  subsidiaryId?: string | null
  isInsideModal?: boolean
}

export function RepartidorSelector({
  selectedRepartidores = [], // 1. Prevención del error de undefined
  onSelectionChange,
  disabled = false,
  subsidiaryId,
  isInsideModal = false
}: RepartidorSelectorProps) {
  const [open, setOpen] = useState(false)
  const [repartidores, setRepartidores] = useState<Driver[]>([])
  const [isLoading, setIsLoading] = useState(false)
  // Sucursal cuya lista ya llegó: antes de eso no se puede saber si una selección es válida.
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const user = useAuthStore((s) => s.user)

  const effectiveSubsidiaryId = subsidiaryId || user?.subsidiary?.id || null

  useEffect(() => {
    if (!effectiveSubsidiaryId) {
      setRepartidores([]);
      return;
    }

    const fetchDrivers = async () => {
      try {
        setIsLoading(true);
        const drivers = await getDriversBySucursalId(effectiveSubsidiaryId);
        setRepartidores(drivers);
        setLoadedFor(effectiveSubsidiaryId);
      } catch (error) {
        console.error("Error al obtener repartidores:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchDrivers();
  }, [effectiveSubsidiaryId]);

  const handleSelect = (repartidorId: string) => {
    const repartidor = repartidores.find((r) => r.id === repartidorId);

    if (!repartidor) {
      console.warn(`Repartidor with ID ${repartidorId} not found`);
      return;
    }

    const isSelected = selectedRepartidores.some((r) => r.id === repartidorId);

    const newSelection = isSelected
      ? selectedRepartidores.filter((r) => r.id !== repartidorId)
      : [...selectedRepartidores, repartidor];

    onSelectionChange(newSelection);
  };

  const getSelectedNames = () => {
    return repartidores
      .filter((r) => selectedRepartidores.some((selected) => selected.id === r.id))
      .map((r) => personName(r.name));
  };

  useEffect(() => {
    // Sin la lista de la sucursal actual cargada, todo parecería "inválido" y se borraría la selección.
    if (!effectiveSubsidiaryId || loadedFor !== effectiveSubsidiaryId) return;
    if (selectedRepartidores.length > 0) {
      const invalidSelections = selectedRepartidores.filter(selected => {
        return !repartidores.some(r => r.id === selected.id);
      });

      if (invalidSelections.length > 0) {
        const validSelections = selectedRepartidores.filter(selected => 
          repartidores.some(r => r.id === selected.id)
        );
        
        if (validSelections.length !== selectedRepartidores.length) {
          console.log(`[RepartidorSelector] Limpiando ${invalidSelections.length} selecciones de sucursal anterior`);
          onSelectionChange(validSelections);
        }
      }
    }
  }, [repartidores, selectedRepartidores, onSelectionChange, loadedFor, effectiveSubsidiaryId]);

  const [query, setQuery] = useState("")
  const visible = useMemo(() => {
    const q = norm(query.trim())
    return [...repartidores]
      .sort((a, b) => a.name.localeCompare(b.name, "es"))
      .filter((r) => !q || norm(r.name).includes(q))
  }, [repartidores, query])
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
          <Users className="h-4 w-4 shrink-0 text-muted-foreground" />
          <MultiSummary
            names={selectedNames}
            placeholder={!effectiveSubsidiaryId ? "Selecciona una sucursal primero" : isLoading ? "Cargando choferes…" : "Seleccionar choferes…"}
          />
          <ChevronDown className="ml-auto h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        className="z-[100] w-[max(var(--radix-popover-trigger-width),320px)] p-0"
        align="start"
        avoidCollisions={true}
        collisionPadding={16}
        sideOffset={4}
      >
        <Command shouldFilter={false} loop>
          <CommandInput placeholder="Buscar chofer…" value={query} onValueChange={setQuery} />
          <MultiBar
            selectedCount={selectedRepartidores.length}
            visibleCount={visible.length}
            filtered={!!query.trim()}
            onAll={() => onSelectionChange([...selectedRepartidores, ...visible.filter((r) => !selectedRepartidores.some((s) => s.id === r.id))])}
            onClear={() => onSelectionChange([])}
          />
          <CommandList className="max-h-[320px]">
            <CommandEmpty>
              {!effectiveSubsidiaryId ? "Selecciona una sucursal primero" : query ? `Ningún chofer coincide con "${query}".` : "No hay choferes."}
            </CommandEmpty>
            <CommandGroup>
              {visible.map((repartidor) => {
                const on = selectedRepartidores.some((r) => r.id === repartidor.id)
                return (
                  <CommandItem key={repartidor.id} value={repartidor.id} onSelect={() => handleSelect(repartidor.id)} className="gap-2.5 px-2 py-1.5">
                    <CheckBox on={on} />
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground">{initials(repartidor.name)}</span>
                    <span className="truncate">{personName(repartidor.name)}</span>
                  </CommandItem>
                )
              })}
            </CommandGroup>
          </CommandList>
          <PickerFooter shown={visible.length} total={repartidores.length} noun="choferes" />
        </Command>
      </PopoverContent>
    </Popover>
  )
}
