"use client";

import { AlarmClockOff, Truck } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { EXPIRY_META, expiryOrigin, type ExpiryOrigin, type ExpiryOriginInput } from "@/lib/expiry-origin";

/** Estilos del sello: gris = culpa del carrier, rojo sólido = culpa nuestra, ámbar = hoy. */
export const EXPIRY_BADGE_CLASS: Record<Exclude<ExpiryOrigin, "sin_dato">, string> = {
  llego_vencido: "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-500/30",
  se_nos_vencio: "bg-red-600 text-white font-semibold",
  vence_hoy: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/30",
  a_tiempo: "text-muted-foreground",
};

interface Props {
  /** Ya calculado (p. ej. por el backend a la fecha del inventario)… */
  origin?: ExpiryOrigin | null;
  /** …o los datos del paquete para calcularlo (`asOf` = ahora por defecto). */
  pkg?: ExpiryOriginInput;
  asOf?: string | Date;
  /** Mostrar "A tiempo" (por defecto no se pinta nada). */
  showOnTime?: boolean;
  /** Texto extra del tooltip (p. ej. fechas). */
  detail?: string;
  count?: number;
  className?: string;
}

/**
 * Sello de vencimiento (Llegó vencida / Se nos venció / Vence hoy). El mismo en toda la app:
 * inventarios, desembarques, salidas, cierres, envíos y consolidados.
 */
export function ExpiryBadge({ origin, pkg, asOf, showOnTime, detail, count, className }: Props) {
  const o = origin ?? (pkg ? expiryOrigin(pkg, asOf) : "sin_dato");
  if (o === "sin_dato" || (o === "a_tiempo" && !showOnTime)) return null;
  const meta = EXPIRY_META[o];
  const Icon = o === "llego_vencido" ? Truck : o === "se_nos_vencio" ? AlarmClockOff : null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium",
            EXPIRY_BADGE_CLASS[o],
            className,
          )}
        >
          {Icon && <Icon className="h-3 w-3" />}
          {meta.label}
          {count !== undefined && <span className="font-mono font-semibold">{count}</span>}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        {meta.help}
        {detail ? <div className="mt-1 opacity-80">{detail}</div> : null}
      </TooltipContent>
    </Tooltip>
  );
}
