"use client"

import * as React from "react"
import { Check, ChevronDown, Container, Plane, Truck } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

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

const DOW = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"]
const MON = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]

/** Día calendario del consolidado (YYYY-MM-DD), tal como viene en el string (igual que formatShortDate). */
const dayKey = (s: string) => s?.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? ""
const toDate = (key: string) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d) }
/** Hoy en Hermosillo (día de negocio). */
const todayKey = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Hermosillo" }).format(new Date())
const shortDay = (key: string) => { if (!key) return ""; const d = toDate(key); return `${d.getDate()} ${MON[d.getMonth()]}` }
function dayHeading(key: string) {
  if (!key) return "Sin fecha"
  const d = toDate(key)
  const base = `${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`
  const diff = Math.round((toDate(todayKey()).getTime() - d.getTime()) / 864e5)
  return diff === 0 ? `Hoy · ${base}` : diff === 1 ? `Ayer · ${base}` : base
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
const typeKey = (t: string) => (norm(t || "").includes("aereo") ? "AEREO" : (t || "").toUpperCase())
const typeLabel = (t: string) => (typeKey(t) === "AEREO" ? "Aéreo" : t ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : "—")
const TypeIcon = ({ type, className }: { type: string; className?: string }) =>
  typeKey(type) === "AEREO" ? <Plane className={className} /> : <Truck className={className} />
const isDhl = (c?: string) => c?.trim().toUpperCase() === "DHL"

function CarrierMark({ carrier }: { carrier?: string }) {
  return isDhl(carrier)
    ? <span className="inline-flex h-4 items-center rounded-[3px] bg-[#ffcc00] px-1 text-[9px] font-bold text-[#d40511]">DHL</span>
    : <span className="text-[10px] font-bold tracking-tight"><span className="text-[#4d148c]">Fed</span><span className="text-[#ff6200]">Ex</span></span>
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
  const [query, setQuery] = React.useState("")
  const [type, setType] = React.useState<string>("all")
  const [carrier, setCarrier] = React.useState<string>("all")

  const selected = consolidados.find((c) => c.id === value)
  const max = React.useMemo(() => Math.max(1, ...consolidados.map((c) => c.numberOfPackages || 0)), [consolidados])

  const types = React.useMemo(() => {
    const m = new Map<string, number>()
    consolidados.forEach((c) => m.set(typeKey(c.type), (m.get(typeKey(c.type)) ?? 0) + 1))
    return Array.from(m.entries()).sort((a, b) => (a[0] === "AEREO" ? -1 : b[0] === "AEREO" ? 1 : a[0].localeCompare(b[0])))
  }, [consolidados])
  const mixedCarriers = React.useMemo(() => new Set(consolidados.map((c) => (isDhl(c.carrier) ? "DHL" : "FEDEX"))).size > 1, [consolidados])

  const groups = React.useMemo(() => {
    const q = norm(query.trim())
    const list = consolidados
      .filter((c) => type === "all" || typeKey(c.type) === type)
      .filter((c) => carrier === "all" || (isDhl(c.carrier) ? "DHL" : "FEDEX") === carrier)
      .filter((c) => !q || norm(`${c.consNumber} ${c.type} ${typeLabel(c.type)} ${c.numberOfPackages} ${c.carrier}`).includes(q))
      .sort((a, b) => dayKey(b.date).localeCompare(dayKey(a.date)))
    const out: { key: string; items: Consolidado[] }[] = []
    list.forEach((c) => {
      const k = dayKey(c.date)
      const g = out[out.length - 1]
      if (g && g.key === k) g.items.push(c)
      else out.push({ key: k, items: [c] })
    })
    return out
  }, [consolidados, query, type, carrier])
  const shown = groups.reduce((a, g) => a + g.items.length, 0)

  const choose = (id: string) => {
    onValueChange?.(id === value ? "" : id)
    setOpen(false)
  }

  const Pill = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs transition-colors",
        on ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  )

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery("") }}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn("w-full justify-start gap-2 px-3 font-normal", compact ? "h-9" : "h-10", className)}
        >
          {selected ? (
            <>
              <TypeIcon type={selected.type} className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="font-medium tabular-nums">{selected.consNumber || "Sin número"}</span>
              <span className="min-w-0 truncate text-xs text-muted-foreground">
                {typeLabel(selected.type)} · {shortDay(dayKey(selected.date))} · {selected.numberOfPackages} paq.
              </span>
            </>
          ) : (
            <>
              <Container className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="truncate text-muted-foreground">{placeholder}</span>
            </>
          )}
          <ChevronDown className="ml-auto h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-[440px] p-0" align="start">
        <Command shouldFilter={false} loop>
          <CommandInput placeholder="Número, tipo o paquetes…" value={query} onValueChange={setQuery} />

          {(types.length > 1 || mixedCarriers) && (
            <div className="flex flex-wrap items-center gap-1 border-b px-3 py-2">
              <Pill on={type === "all"} onClick={() => setType("all")}>Todos<span className="tabular-nums opacity-70">{consolidados.length}</span></Pill>
              {types.map(([k, n]) => (
                <Pill key={k} on={type === k} onClick={() => setType(type === k ? "all" : k)}>
                  {typeLabel(k)}<span className="tabular-nums opacity-70">{n}</span>
                </Pill>
              ))}
              {mixedCarriers && (
                <>
                  <span className="mx-1 h-4 w-px bg-border" />
                  {["FEDEX", "DHL"].map((c) => (
                    <Pill key={c} on={carrier === c} onClick={() => setCarrier(carrier === c ? "all" : c)}>{c === "DHL" ? "DHL" : "FedEx"}</Pill>
                  ))}
                </>
              )}
            </div>
          )}

          <CommandList className="max-h-[360px]">
            <CommandEmpty>
              {query ? `Ningún consolidado coincide con "${query}".` : "No hay consolidados."}
            </CommandEmpty>
            {groups.map((g) => (
              <CommandGroup
                key={g.key || "none"}
                className="[&_[cmdk-group-heading]]:sticky [&_[cmdk-group-heading]]:top-0 [&_[cmdk-group-heading]]:z-10 [&_[cmdk-group-heading]]:bg-popover/95 [&_[cmdk-group-heading]]:backdrop-blur"
                heading={
                  <span className="flex justify-between">
                    <span>{dayHeading(g.key)}</span>
                    <span className="tabular-nums">{g.items.length} · {g.items.reduce((a, c) => a + (c.numberOfPackages || 0), 0)} paq.</span>
                  </span>
                }
              >
                {g.items.map((c) => {
                  const on = c.id === value
                  return (
                    <CommandItem
                      key={c.id}
                      value={c.id}
                      onSelect={() => choose(c.id)}
                      className={cn("gap-3 px-2 py-1.5", on && "bg-red-50 data-[selected=true]:bg-red-100")}
                    >
                      <Check className={cn("h-4 w-4 shrink-0 text-primary", on ? "opacity-100" : "opacity-0")} />
                      <span className="w-[104px] font-medium tabular-nums">{c.consNumber || "Sin número"}</span>
                      <span className="flex w-24 items-center gap-1.5 text-xs text-muted-foreground">
                        <TypeIcon type={c.type} className="h-3.5 w-3.5" />{typeLabel(c.type)}
                      </span>
                      <span className="w-10"><CarrierMark carrier={c.carrier} /></span>
                      <span className="ml-auto flex items-center gap-2">
                        <span className="h-1 w-14 overflow-hidden rounded-full bg-muted">
                          <span className="block h-full rounded-full bg-slate-400" style={{ width: `${Math.max(6, ((c.numberOfPackages || 0) / max) * 100)}%` }} />
                        </span>
                        <span className="w-14 text-right text-xs tabular-nums">{c.numberOfPackages} paq.</span>
                      </span>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            ))}
          </CommandList>

          <div className="flex items-center justify-between border-t bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
            <span>{shown} de {consolidados.length} consolidados</span>
            <span className="whitespace-nowrap">↑ ↓ · Enter · Esc</span>
          </div>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
