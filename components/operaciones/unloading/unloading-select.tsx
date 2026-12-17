"use client"

import * as React from "react"
import { Check, ChevronDown, PackageCheckIcon, Truck } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { FilterPills, GroupHeading, PickerFooter, STICKY_GROUP, SizeBar, dayHeading, groupConsecutive, hermosilloDay, norm, shortDay } from "@/components/selectors/picker-kit"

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

const dayOf = (d: Desembarque) => hermosilloDay(d.date)
const unitOf = (d: Desembarque) => d.vehicle?.code || d.vehicle?.name || "Sin vehículo"

export function UnloadingSelect({
  desembarques,
  value,
  onValueChange,
  placeholder = "Seleccionar desembarque...",
  className,
  compact = false,
}: DesembarqueSelectProps) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const [unit, setUnit] = React.useState("all")

  const selected = desembarques.find((d) => d.id === value)
  const max = React.useMemo(() => Math.max(1, ...desembarques.map((d) => d.numberOfPackages || 0)), [desembarques])

  const groups = React.useMemo(() => {
    const q = norm(query.trim())
    const list = desembarques
      .filter((d) => unit === "all" || unitOf(d) === unit)
      .filter((d) => !q || norm(`${d.trackingNumber} ${d.vehicle?.code ?? ""} ${d.vehicle?.name ?? ""} ${d.vehicle?.plateNumber ?? ""} ${d.numberOfPackages}`).includes(q))
      .sort((a, b) => dayOf(b).localeCompare(dayOf(a)))
    return groupConsecutive(list, dayOf)
  }, [desembarques, query, unit])
  const shown = groups.reduce((a, g) => a + g.items.length, 0)

  const choose = (id: string) => {
    onValueChange?.(id === value ? "" : id)
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery("") }}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn("w-full justify-start gap-2 px-3 font-normal", compact ? "h-9" : "h-10", className)}
        >
          <PackageCheckIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
          {selected ? (
            <>
              <span className="font-medium tabular-nums">{selected.trackingNumber}</span>
              <span className="min-w-0 truncate text-xs text-muted-foreground">
                {[selected.vehicle?.code, shortDay(dayOf(selected)), `${selected.numberOfPackages} paq.`].filter(Boolean).join(" · ")}
              </span>
            </>
          ) : (
            <span className="truncate text-muted-foreground">{placeholder}</span>
          )}
          <ChevronDown className="ml-auto h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-[460px] p-0" align="start">
        <Command shouldFilter={false} loop>
          <CommandInput placeholder="Número, unidad o paquetes…" value={query} onValueChange={setQuery} />
          <FilterPills items={desembarques} keyOf={unitOf} value={unit} onChange={setUnit} />
          <CommandList className="max-h-[360px]">
            <CommandEmpty>{query ? `Ningún desembarque coincide con "${query}".` : "No hay desembarques."}</CommandEmpty>
            {groups.map((g) => (
              <CommandGroup
                key={g.key || "none"}
                className={STICKY_GROUP}
                heading={<GroupHeading label={dayHeading(g.key)} summary={`${g.items.length} · ${g.items.reduce((a, d) => a + (d.numberOfPackages || 0), 0)} paq.`} />}
              >
                {g.items.map((d) => {
                  const on = d.id === value
                  return (
                    <CommandItem key={d.id} value={d.id} onSelect={() => choose(d.id)} className={cn("gap-3 px-2 py-1.5", on && "bg-red-50 data-[selected=true]:bg-red-100")}>
                      <Check className={cn("h-4 w-4 shrink-0 text-primary", on ? "opacity-100" : "opacity-0")} />
                      <span className="w-[104px] shrink-0 font-medium tabular-nums">{d.trackingNumber}</span>
                      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-muted-foreground">
                        <Truck className="h-3.5 w-3.5 shrink-0" />
                        {d.vehicle ? (
                          <>
                            {d.vehicle.code && <b className="whitespace-nowrap font-medium text-foreground/80">{d.vehicle.code}</b>}
                            <span className="truncate">{d.vehicle.name}</span>
                          </>
                        ) : <span>Sin vehículo</span>}
                      </span>
                      <span className="ml-auto flex shrink-0 items-center gap-2">
                        <SizeBar value={d.numberOfPackages} max={max} />
                        <span className="w-16 whitespace-nowrap text-right text-xs tabular-nums">{d.numberOfPackages} paq.</span>
                      </span>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            ))}
          </CommandList>
          <PickerFooter shown={shown} total={desembarques.length} noun="desembarques" />
        </Command>
      </PopoverContent>
    </Popover>
  )
}
