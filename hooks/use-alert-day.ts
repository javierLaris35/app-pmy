"use client";

import { useMemo } from "react";
import useSWR from "swr";
import { getHolidays } from "@/lib/services/holidays/holidays";
import { nextAlertDay, type AlertDay } from "@/lib/next-operating-day";

/**
 * Día que se vigila además de hoy/mañana (cuando mañana es domingo o festivo).
 * Comparte la caché "holidays" con todas las pantallas; sin festivos cargados
 * igual cubre el domingo.
 */
export function useAlertDay(): AlertDay | null {
  const { data } = useSWR("holidays", () => getHolidays(), { revalidateOnFocus: false });
  return useMemo(() => nextAlertDay(new Date(), data ?? []), [data]);
}
