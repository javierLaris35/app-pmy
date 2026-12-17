"use client"

import * as React from "react"
import { Check, ChevronDown, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Badge } from "@/components/ui/badge"
import { formatShortDate } from "@/utils/date.utils"
import { IconTruckLoading } from "@tabler/icons-react"

export interface Consolidado {
  id: string
  type: string
  date: string
  consNumber: string
  numberOfPackages: number
  carrier: 'FEDEX' | 'DHL'
}

interface ConsolidadoSelectProps {
  consolidados: Consolidado[]
  value?: string
  onValueChange?: (value: string) => void
  placeholder?: string
  className?: string
  /** Un solo renglón de 36 px (h-9), para barras de encabezado. */
  compact?: boolean
}

export function ConsolidadoSelect({
  consolidados,
  value,
  onValueChange,
  placeholder = "Seleccionar consolidado...",
  className,
  compact = false,
}: ConsolidadoSelectProps) {
  const [open, setOpen] = React.useState(false)
  const [searchQuery, setSearchQuery] = React.useState("")

  const selectedConsolidado = consolidados.find((c) => c.id === value)

  const filteredConsolidados = consolidados.filter((consolidado) =>
    `${consolidado.type} ${consolidado.consNumber} ${consolidado.numberOfPackages}`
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
            <IconTruckLoading className="h-4 w-4 shrink-0 text-muted-foreground" />
            {selectedConsolidado && compact ? (
              <span className="flex min-w-0 flex-1 items-center gap-2 text-left"><span className="truncate font-medium">{selectedConsolidado.consNumber || "Sin Cons Number"}</span><span className="truncate text-xs text-muted-foreground">{selectedConsolidado.type.toUpperCase()} · {formatShortDate(selectedConsolidado.date)} · {selectedConsolidado.numberOfPackages} paq.</span></span>
            ) : selectedConsolidado ? (
              <div className="flex flex-col min-w-0 flex-1 text-left">
                {/* Header */}
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium truncate">
                    {selectedConsolidado.consNumber || "Sin Cons Number"}
                  </span>
                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    {formatShortDate(selectedConsolidado.date)}
                  </span>
                </div>

                {/* Badges */}
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <Badge
                    className="text-xs bg-slate-100 text-slate-700 border border-slate-200"
                  >
                    {selectedConsolidado.type.toUpperCase()}
                  </Badge>

                  <Badge
                    variant="secondary"
                    className="text-xs"
                  >
                    📦 {selectedConsolidado.numberOfPackages} paquetes
                  </Badge>
                </div>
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
              placeholder="Buscar consolidado..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex h-11 w-full bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>
          <CommandList>
            <CommandEmpty>No se encontraron consolidados.</CommandEmpty>
            <CommandGroup>
              {filteredConsolidados.map((consolidado) => (
                <CommandItem
                  key={consolidado.id}
                  value={consolidado.id}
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
                      value === consolidado.id ? "opacity-100 text-primary" : "opacity-0",
                    )}
                  />

                  <IconTruckLoading className="mt-1 h-5 w-5 shrink-0 text-muted-foreground" />

                  <div className="flex flex-col gap-2 flex-1 min-w-0">
                    {/* Header */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">
                        {consolidado.consNumber || "Sin Cons Number"}
                      </span>
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatShortDate(consolidado.date)}
                      </span>
                    </div>

                    {/* Badges */}
                    <div className="flex flex-wrap items-center gap-3">
                      { consolidado.carrier?.trim().toUpperCase() === 'FEDEX' ? (
                          <Badge className="bg-[#4d148c] text-white hover:bg-[#4d148c]/90 text-[10px] border-none shadow-sm uppercase">FedEx</Badge>
                        ) : (
                          <Badge className="bg-[#ffcc00] text-[#d40511] hover:bg-[#ffcc00]/90 text-[10px] border-none shadow-sm uppercase">DHL</Badge>
                        ) 
                      }
                      <Badge
                        className="text-xs bg-slate-100 text-slate-700 border border-slate-200"
                      >
                        {consolidado.type.toUpperCase()}
                      </Badge>
                      <Badge
                          variant="secondary"
                          className="text-xs"
                        >
                          📦 {consolidado.numberOfPackages} paquetes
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
