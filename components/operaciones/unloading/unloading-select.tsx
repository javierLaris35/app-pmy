"use client"

import * as React from "react"
import { Check, ChevronDown, Search, PackageCheckIcon, Truck } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { formatDateToShortDate } from "@/utils/date.utils"
import { Badge } from "@/components/ui/badge"

export interface Desembarque {
  id: string
  trackingNumber: string
  date: string
  numberOfPackages: number
  vehicle?: {
    id?: string
    code?: string | null
    name?: string
    plateNumber?: string
  } | null
}

interface DesembarqueSelectProps {
  desembarques: Desembarque[]
  value?: string
  onValueChange?: (value: string) => void
  placeholder?: string
  className?: string
  /** Un solo renglón de 36 px (h-9), para barras de encabezado. */
  compact?: boolean
}

export function UnloadingSelect({
  desembarques,
  value,
  onValueChange,
  placeholder = "Seleccionar desembarque...",
  className,
  compact = false,
}: DesembarqueSelectProps) {
  const [open, setOpen] = React.useState(false)
  const [searchQuery, setSearchQuery] = React.useState("")

  const selectedDesembarque = desembarques.find((d) => d.id === value)

  const filteredDesembarques = desembarques.filter((desembarque) =>
    `${desembarque.trackingNumber}`
      .toLowerCase()
      .includes(searchQuery.toLowerCase()),
  )

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn("w-full justify-between", compact ? "h-9 px-3 py-0" : "h-auto min-h-[44px] px-3 py-2", className)}
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <PackageCheckIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
            {selectedDesembarque && compact ? (
              <span className="flex min-w-0 flex-1 items-center gap-2 text-left"><span className="truncate font-medium">{selectedDesembarque.trackingNumber}</span><span className="truncate text-xs text-muted-foreground">{[selectedDesembarque.vehicle?.code, formatDateToShortDate(selectedDesembarque.date), `${selectedDesembarque.numberOfPackages} paq.`].filter(Boolean).join(" · ")}</span></span>
            ) : selectedDesembarque ? (
              <div className="flex flex-col min-w-0 flex-1 text-left">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium truncate">
                    {selectedDesembarque.trackingNumber}
                  </span>
                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    {formatDateToShortDate(selectedDesembarque.date)}
                  </span>
                </div>

                <span className="text-sm text-muted-foreground truncate flex items-center gap-2">
                  <Truck className="h-4 w-4 shrink-0 opacity-70" />
                  {[selectedDesembarque.vehicle?.code, selectedDesembarque.vehicle?.name].filter(Boolean).join(" · ") || "Sin vehículo"} •{" "}
                  {selectedDesembarque.numberOfPackages} paquetes
                </span>
              </div>
            ) : (
              <span className="text-muted-foreground">{placeholder}</span>
            )}
          </div>
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-[500px] p-0" align="start">
        <Command shouldFilter={false}>
          <div className="flex items-center border-b px-3">
            <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
            <input
              placeholder="Buscar desembarque..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex h-11 w-full bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <CommandList>
            <CommandEmpty>No se encontraron desembarques.</CommandEmpty>
            <CommandGroup>
              {filteredDesembarques.map((desembarque) => (
                <CommandItem
                  key={desembarque.id}
                  value={desembarque.id}
                  onSelect={(currentValue) => {
                    onValueChange?.(currentValue === value ? "" : currentValue)
                    setOpen(false)
                  }}
                  className={cn(
                    "group flex items-start gap-3 rounded-md px-3 py-3 cursor-pointer",
                    "hover:bg-muted/60 transition-colors",
                  )}
                >
                  <Check
                    className={cn(
                      "mt-1 h-4 w-4 shrink-0",
                      value === desembarque.id ? "opacity-100 text-primary" : "opacity-0",
                    )}
                  />

                  <PackageCheckIcon className="mt-1 h-5 w-5 shrink-0 text-muted-foreground" />

                  <div className="flex flex-col gap-2 flex-1 min-w-0">
                    {/* Header: tracking + fecha */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">
                        {desembarque.trackingNumber}
                      </span>
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatDateToShortDate(desembarque.date)}
                      </span>
                    </div>

                    {/* Metadata */}
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Unidad */}
                      <Badge
                        className="flex items-center gap-1 text-xs
                          bg-blue-100 text-blue-700 border border-blue-200"
                      >
                        <Truck className="h-3.5 w-3.5" />
                        {[desembarque.vehicle?.code, desembarque.vehicle?.name].filter(Boolean).join(" · ") || "Sin vehículo"}
                      </Badge>

                      {/* Paquetes */}
                      <Badge
                        variant="secondary"
                        className="text-xs"
                      >
                        📦 {desembarque.numberOfPackages} paquetes
                      </Badge>
                    </div>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
