"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, ClipboardPaste, Copy, CopyMinus, Eraser, List, Loader2, MousePointerClick, Repeat, ScanBarcode, ScanLine, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { mergeIntoList, parseInput, type ParsedInput } from "@/lib/package-deletion/scan-list";

const TRAY_SIZE = 6;

type Feedback = { kind: "added" | "already" | "invalid"; value: string };

interface Props {
  list: string[];
  onListChange: (list: string[]) => void;
  onSearch: () => void;
  searching: boolean;
  /** Abre la lista completa al montar (desde "Agregar o quitar guías"). */
  initialShowList?: boolean;
}

function GuideChip({ value, highlight, onRemove }: { value: string; highlight?: boolean; onRemove: () => void }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md bg-background px-2 py-0.5 font-mono text-xs ring-1 ring-border",
        highlight && "bg-emerald-50 text-emerald-800 ring-2 ring-emerald-400 dark:bg-emerald-950/40 dark:text-emerald-200",
      )}
    >
      {value}
      <button type="button" onClick={onRemove} className="text-muted-foreground hover:text-foreground" aria-label={`Quitar ${value}`}>
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

/**
 * Escáner de guías: cada lectura (o pegado) se suma a la lista sin repetir.
 * Enter con el campo vacío busca; pegar varias muestra antes qué venía mal.
 */
export function ScanBox({ list, onListChange, onSearch, searching, initialShowList = false }: Props) {
  const [value, setValue] = useState("");
  const [preview, setPreview] = useState<{ raw: number; parsed: ParsedInput; fresh: number; alreadyIn: number } | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const [showList, setShowList] = useState(initialShowList);
  const [listQuery, setListQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(t);
  }, [feedback]);

  const remove = (tn: string) => onListChange(list.filter((x) => x !== tn));

  /** Una sola lectura: se agrega directo con aviso. Varias: vista previa. */
  const take = (raw: string) => {
    const parsed = parseInput(raw);
    const lines = parsed.valid.length + parsed.invalid.length + parsed.repeated;
    if (lines === 0) return;
    if (lines === 1) {
      if (parsed.invalid.length) return setFeedback({ kind: "invalid", value: parsed.invalid[0] });
      const merged = mergeIntoList(list, parsed.valid);
      if (merged.added.length) {
        onListChange(merged.list);
        setLastAdded(merged.added[0]);
        setFeedback({ kind: "added", value: merged.added[0] });
      } else setFeedback({ kind: "already", value: parsed.valid[0] });
      return;
    }
    const merged = mergeIntoList(list, parsed.valid);
    setPreview({ raw: lines, parsed, fresh: merged.added.length, alreadyIn: merged.alreadyIn.length });
  };

  const acceptPreview = () => {
    if (!preview) return;
    const merged = mergeIntoList(list, preview.parsed.valid);
    onListChange(merged.list);
    setLastAdded(merged.added.at(-1) ?? null);
    setPreview(null);
    inputRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (value.trim()) {
      take(value);
      setValue("");
    } else if (list.length && !searching) onSearch();
  };

  const onPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    take(e.clipboardData.getData("text"));
  };

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(list.join("\n"));
      toast.success(`Se copiaron ${list.length} guías.`);
    } catch {
      toast.error("No se pudo copiar.");
    }
  };

  const tray = useMemo(() => list.slice(-TRAY_SIZE).reverse(), [list]);
  const filtered = useMemo(() => {
    const q = listQuery.trim();
    return q ? list.filter((tn) => tn.includes(q)) : list;
  }, [list, listQuery]);
  const attached = !!preview || showList;
  const n = list.length;

  return (
    <div>
      <div className={cn("rounded-xl border bg-card shadow-sm", attached && "rounded-b-none")}>
        <div className="flex items-center gap-3 p-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-red-50 text-primary dark:bg-red-950/40">
            <ScanBarcode className="h-5 w-5" />
          </span>
          <input
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            placeholder="Escanea con la pistola o pega guías desde Excel…"
            aria-label="Guías a buscar"
            className="h-11 min-w-0 flex-1 rounded-md border-2 border-primary/30 bg-background px-3 text-base outline-none ring-4 ring-primary/10 focus:border-primary"
          />
          {n > 0 && (
            <>
              <button
                type="button"
                onClick={() => setShowList((s) => !s)}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-muted px-3 text-sm font-medium hover:bg-muted/70"
                aria-expanded={showList}
              >
                <List className="h-4 w-4" />
                {n} guía{n === 1 ? "" : "s"}
                {showList ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
              <Button variant="ghost" size="icon" className="h-9 w-9 text-muted-foreground" onClick={() => onListChange([])} title="Vaciar lista" aria-label="Vaciar lista">
                <Eraser className="h-4 w-4" />
              </Button>
            </>
          )}
          <Button className="h-11 gap-2 px-5" onClick={onSearch} disabled={!n || searching}>
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Buscar
          </Button>
        </div>

        {n > 0 && !preview && (
          <div className="flex items-center gap-2 border-t bg-muted/30 px-4 py-2.5">
            <span className="shrink-0 text-xs font-medium text-muted-foreground">Últimas:</span>
            <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
              {tray.map((tn) => (
                <GuideChip key={tn} value={tn} highlight={tn === lastAdded} onRemove={() => remove(tn)} />
              ))}
              {n > TRAY_SIZE && <span className="shrink-0 text-xs text-muted-foreground">+{n - TRAY_SIZE} más</span>}
            </div>
            <button type="button" className="shrink-0 text-xs font-medium text-primary hover:underline" onClick={() => setShowList((s) => !s)}>
              {showList ? "Ocultar lista" : `Ver las ${n}`}
            </button>
          </div>
        )}
      </div>

      {preview ? (
        <div className="rounded-b-xl border border-t-0 bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">
              Pegaste {preview.raw} renglón{preview.raw === 1 ? "" : "es"}
            </p>
            <span className="text-xs text-muted-foreground">Revisa antes de agregar</span>
          </div>
          <div className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-lg bg-emerald-50 p-3 dark:bg-emerald-950/30">
              <p className="text-2xl font-semibold text-emerald-700">{preview.fresh}</p>
              <p className="flex items-center gap-1 text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                guías nuevas
              </p>
            </div>
            <div className="rounded-lg bg-muted p-3">
              <p className="text-2xl font-semibold">{preview.parsed.repeated + preview.alreadyIn}</p>
              <p className="flex items-center gap-1 text-muted-foreground">
                <CopyMinus className="h-3.5 w-3.5" />
                repetidas — se agregan una sola vez
              </p>
            </div>
            <div className="rounded-lg bg-amber-50 p-3 dark:bg-amber-950/30">
              <p className="text-2xl font-semibold text-amber-700">{preview.parsed.invalid.length}</p>
              <p className="flex items-center gap-1 text-amber-800 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                no parecen guía — se ignoran
              </p>
              {preview.parsed.invalid.length > 0 && (
                <p className="mt-1 truncate font-mono text-xs text-amber-900 dark:text-amber-200" title={preview.parsed.invalid.join(", ")}>
                  {preview.parsed.invalid.slice(0, 3).join(", ")}
                  {preview.parsed.invalid.length > 3 ? "…" : ""}
                </p>
              )}
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPreview(null)}>
              Cancelar
            </Button>
            <Button onClick={acceptPreview} disabled={!preview.fresh}>
              Agregar {preview.fresh} a la lista
            </Button>
          </div>
        </div>
      ) : (
        showList && (
          <div className="rounded-b-xl border border-t-0 bg-card shadow-sm">
            <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
              <p className="text-sm font-semibold">
                {n} guía{n === 1 ? "" : "s"} en la lista
              </p>
              <div className="relative ml-2 w-64">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input className="h-8 pl-8 text-xs" placeholder="Buscar en la lista…" value={listQuery} onChange={(e) => setListQuery(e.target.value)} />
              </div>
              <Button variant="ghost" size="sm" className="ml-auto h-8 gap-1.5 text-xs" onClick={copyAll} disabled={!n}>
                <Copy className="h-3.5 w-3.5" />
                Copiar todas
              </Button>
              <Button variant="ghost" size="sm" className="h-8 gap-1.5 text-xs text-red-700 hover:bg-red-50 hover:text-red-700" onClick={() => onListChange([])} disabled={!n}>
                <Eraser className="h-3.5 w-3.5" />
                Vaciar
              </Button>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setShowList(false)} aria-label="Ocultar lista">
                <ChevronUp className="h-4 w-4" />
              </Button>
            </div>
            {filtered.length ? (
              <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto p-4 sm:grid-cols-4 xl:grid-cols-6">
                {filtered.map((tn) => (
                  <span key={tn} className="flex items-center justify-between gap-1 rounded-md bg-background px-2 py-1 font-mono text-xs ring-1 ring-border">
                    {tn}
                    <button type="button" onClick={() => remove(tn)} className="text-muted-foreground hover:text-foreground" aria-label={`Quitar ${tn}`}>
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="p-4 text-sm text-muted-foreground">{n ? "Ninguna guía coincide." : "La lista está vacía."}</p>
            )}
          </div>
        )
      )}

      {feedback && !preview && (
        <div
          className={cn(
            "mt-3 flex items-center gap-3 rounded-lg border px-4 py-2.5 text-sm",
            feedback.kind === "added" && "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200",
            feedback.kind !== "added" && "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200",
          )}
          role="status"
        >
          {feedback.kind === "added" ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : feedback.kind === "already" ? <Repeat className="h-4 w-4 text-amber-600" /> : <AlertTriangle className="h-4 w-4 text-amber-600" />}
          <span>
            <span className="font-mono font-semibold">{feedback.value}</span>
            {feedback.kind === "added" && (
              <>
                {" "}
                agregada · llevas <b>{n}</b>
              </>
            )}
            {feedback.kind === "already" && " ya estaba en la lista — no se agregó otra vez"}
            {feedback.kind === "invalid" && " no parece una guía — no se agregó"}
          </span>
          {feedback.kind === "added" && <span className="ml-auto text-xs">Enter con el campo vacío o “Buscar” para buscar</span>}
        </div>
      )}

      {n === 0 && !preview && (
        <div className="mx-auto mt-10 grid max-w-3xl gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-xl border p-4">
            <ScanLine className="h-5 w-5 text-primary" />
            <p className="mt-2 font-medium">Con pistola</p>
            <p className="text-xs text-muted-foreground">Cada lectura se suma a la lista. Las repetidas se ignoran solas.</p>
          </div>
          <div className="rounded-xl border p-4">
            <ClipboardPaste className="h-5 w-5 text-primary" />
            <p className="mt-2 font-medium">Desde Excel</p>
            <p className="text-xs text-muted-foreground">Pega la columna completa; antes de agregar te decimos qué venía mal.</p>
          </div>
          <div className="rounded-xl border p-4">
            <MousePointerClick className="h-5 w-5 text-primary" />
            <p className="mt-2 font-medium">Revisa y borra</p>
            <p className="text-xs text-muted-foreground">Clic en una guía para ver su ficha. Nada se borra sin confirmar.</p>
          </div>
        </div>
      )}
    </div>
  );
}
