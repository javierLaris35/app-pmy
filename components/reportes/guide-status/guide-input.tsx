"use client"

import { useMemo } from "react"
import { Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PmySpinner } from "@/components/ui/pmy-loader"
import { Textarea } from "@/components/ui/textarea"
import { isDhlNumber, MAX_GUIDES, parseGuides } from "@/lib/guide-status"

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("es-MX")} ${n === 1 ? one : many}`

/** Captura: se pega cualquier texto y se cuentan las guías que trae. */
export function GuideInput({ value, onChange, onSubmit, loading }: {
  value: string
  onChange: (text: string) => void
  onSubmit: (guides: string[]) => void
  loading: boolean
}) {
  const { guides, repeated, ignored } = useMemo(() => parseGuides(value), [value])
  const dhl = guides.filter(isDhlNumber).length
  const tooMany = guides.length > MAX_GUIDES

  return (
    <div className="mx-auto max-w-3xl py-4">
      <label htmlFor="guias" className="text-sm font-medium">Guías a consultar</label>
      <p className="mb-2 text-sm text-muted-foreground">
        Pega la columna de Excel, un correo o el texto de WhatsApp. FedEx y DHL pueden ir juntas.
      </p>
      <Textarea
        id="guias"
        autoFocus
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={"386070987588\n5859662900\n…"}
        className="h-72 resize-y font-mono text-sm"
      />
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1 text-sm text-muted-foreground" aria-live="polite">
          {guides.length ? (
            <p>
              <b className="text-foreground">{plural(guides.length, "guía", "guías")}</b> · {dhl} DHL · {guides.length - dhl} FedEx
              {repeated > 0 && ` · ${plural(repeated, "repetida", "repetidas")}, se cuentan una vez`}
            </p>
          ) : (
            <p>Hasta {MAX_GUIDES.toLocaleString("es-MX")} guías por consulta.</p>
          )}
          {tooMany && (
            <p className="font-medium text-red-700">
              El máximo es {MAX_GUIDES.toLocaleString("es-MX")} guías por consulta. Divide la lista.
            </p>
          )}
          {ignored.length > 0 && (
            <p className="break-words text-amber-700">
              {plural(ignored.length, "número no parece guía y no se consultará", "números no parecen guía y no se consultarán")}:{" "}
              <span className="font-mono">{ignored.slice(0, 5).join(", ")}</span>
              {ignored.length > 5 && ` y ${ignored.length - 5} más`}
            </p>
          )}
        </div>
        <Button onClick={() => onSubmit(guides)} disabled={!guides.length || tooMany || loading}>
          {loading ? <PmySpinner className="h-4 w-4" /> : <Search className="h-4 w-4" />}
          <span className="ml-1.5">{guides.length ? `Consultar ${plural(guides.length, "guía", "guías")}` : "Consultar"}</span>
        </Button>
      </div>
    </div>
  )
}
