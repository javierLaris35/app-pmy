"use client"

import * as React from "react"
import { ChevronDown, Check, Truck } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { FilterPills, GroupHeading, PickerFooter, STICKY_GROUP, dayHeading, groupConsecutive, hermosilloDay, norm, personName } from "@/components/selectors/picker-kit"

export interface Ruta {
  id: string
  trackingNumber: string
  driver: string
  vehicle: {
    code?: string | null,
    name: string,
    plateNumber: string
  } | null
  normalPackages: number
  f2Packages: number
  status: "En Ruta" | "Completada" | "En Progreso" | "Cancelada"
  date: string
  route: string
  createdAt: string
}

interface RutaSelectProps {
  rutas: Ruta[]
  value?: string
  onValueChange?: (value: string) => void
  placeholder?: string
  className?: string
  /** Un solo renglón de 36 px (h-9), para barras de encabezado. */
  compact?: boolean
}

/** Estado normalizado ("En progreso", "Completada"…) y su color. */
const statusKey = (s?: string) => { const n = norm(s ?? ""); return n ? n.charAt(0).toUpperCase() + n.slice(1) : "Sin estado" }
const statusLabel = (k: string) => k
function statusDot(k: string) {
  const n = norm(k)
  if (n.includes("complet")) return "bg-emerald-500"
  if (n.includes("cancel")) return "bg-red-500"
  if (n.includes("ruta") || n.includes("progreso")) return "bg-sky-500"
  return "bg-amber-500"
}
const STATUS_ORDER = ["en progreso", "en ruta", "pendiente", "completada", "cancelada"]
const byStatusOrder = (a: string, b: string) => {
  const ia = STATUS_ORDER.indexOf(norm(a)), ib = STATUS_ORDER.indexOf(norm(b))
  return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)
}
const dayOf = (r: Ruta) => hermosilloDay(r.createdAt || r.date)

export function PackageDispatchSelect({
  rutas,
  value,
  onValueChange,
  placeholder = "Seleccionar ruta...",
  className,
  compact = false,
}: RutaSelectProps) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const [status, setStatus] = React.useState("all")

  const selected = rutas.find((r) => r.id === value)
  const statusOf = React.useCallback((r: Ruta) => statusKey(r.status), [])

  const groups = React.useMemo(() => {
    const q = norm(query.trim())
    const list = rutas
      .filter((r) => status === "all" || statusOf(r) === status)
      .filter((r) => !q || norm(`${r.trackingNumber} ${r.driver} ${r.vehicle?.code ?? ""} ${r.vehicle?.name ?? ""} ${r.vehicle?.plateNumber ?? ""} ${r.route} ${r.status}`).includes(q))
      .sort((a, b) => dayOf(b).localeCompare(dayOf(a)))
    return groupConsecutive(list, dayOf)
  }, [rutas, query, status, statusOf])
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
          <Truck className="h-4 w-4 shrink-0 text-muted-foreground" />
          {selected ? (
            <>
              <span className="font-medium tabular-nums">{selected.trackingNumber}</span>
              <span className="min-w-0 truncate text-xs text-muted-foreground">
                {[personName(selected.driver), selected.vehicle?.code].filter(Boolean).join(" · ")}
              </span>
            </>
          ) : (
            <span className="truncate text-muted-foreground">{placeholder}</span>
          )}
          <ChevronDown className="ml-auto h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-[500px] p-0" align="start">
        <Command shouldFilter={false} loop>
          <CommandInput placeholder="Número, chofer, unidad o ruta…" value={query} onValueChange={setQuery} />
          <FilterPills items={rutas} keyOf={statusOf} labelOf={statusLabel} value={status} onChange={setStatus} order={byStatusOrder} />
          <CommandList className="max-h-[360px]">
            <CommandEmpty>{query ? `Ninguna salida coincide con "${query}".` : "No hay salidas a ruta."}</CommandEmpty>
            {groups.map((g) => (
              <CommandGroup
                key={g.key || "none"}
                className={STICKY_GROUP}
                heading={<GroupHeading label={dayHeading(g.key)} summary={`${g.items.length} · ${g.items.reduce((a, r) => a + (r.normalPackages || 0) + (r.f2Packages || 0), 0)} paq.`} />}
              >
                {g.items.map((r) => {
                  const on = r.id === value
                  const st = statusOf(r)
                  return (
                    <CommandItem key={r.id} value={r.id} onSelect={() => choose(r.id)} className={cn("gap-3 px-2 py-1.5", on && "bg-red-50 data-[selected=true]:bg-red-100")}>
                      <Check className={cn("h-4 w-4 shrink-0 text-primary", on ? "opacity-100" : "opacity-0")} />
                      <span className={cn("h-2 w-2 shrink-0 rounded-full", statusDot(st))} title={statusLabel(st)} />
                      <span className="w-[104px] shrink-0 font-medium tabular-nums">{r.trackingNumber}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{personName(r.driver) || "Sin chofer"}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {[r.vehicle?.code, r.vehicle?.plateNumber, r.route].filter(Boolean).join(" · ") || "Sin vehículo"}
                        </span>
                      </span>
                      <span className="w-20 shrink-0 whitespace-nowrap text-right text-xs tabular-nums">
                        {r.normalPackages} paq.
                        {r.f2Packages > 0 && <span className="block text-[11px] text-emerald-700">+{r.f2Packages} F2</span>}
                      </span>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            ))}
          </CommandList>
          <PickerFooter shown={shown} total={rutas.length} noun="salidas" />
        </Command>
      </PopoverContent>
    </Popover>
  )
}
