"use client";

import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { toast } from "@/lib/toast";
import {
  fetchLiveBoard, fetchLiveEvents, DEX_STATUSES, dexLabel, titleCase, hm,
  type LiveBoard, type LiveContact, type LiveEvent,
} from "@/lib/services/monitoring/live-v2";

const REFRESH_MS = 20_000;

/**
 * Tablero en vivo: el board se refresca cada 20 s (el backend cachea FedEx 75 s,
 * así que no importa cuántos lo tengan abierto) y el feed se pide incremental
 * (`since`). Avisa con toast los DEX nuevos y cuando un chofer llega a bodega sin cierre.
 */
export function useLiveBoard(subsidiaryId: string, date: string) {
  const { data, error, isLoading, isValidating, mutate } = useSWR<LiveBoard>(
    subsidiaryId ? ["live-v2-board", subsidiaryId, date] : null,
    () => fetchLiveBoard(subsidiaryId, date),
    { refreshInterval: REFRESH_MS, revalidateOnFocus: false, keepPreviousData: true },
  );
  // keepPreviousData deja ver los datos de la sucursal/fecha anterior mientras
  // llegan los nuevos: solo cuentan si son de la sucursal y fecha pedidas.
  const current = !!data && data.subsidiary.id === subsidiaryId && data.date === date;
  /** Cargando la sucursal/fecha elegida (aún no hay datos suyos). */
  const loading = !!subsidiaryId && !current && !error;
  /** Hubo datos pero la última actualización falló (servidor caído / sin red). */
  const offline = !!error && current;
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  useEffect(() => { if (data) setLoadedAt(Date.now()); }, [data]);

  // ── Feed incremental ──
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  /** Contactos registrados (llamada / WhatsApp) — llegan con el feed y al registrar uno. */
  const [contacts, setContacts] = useState<LiveContact[]>([]);
  const mergeContacts = (list: LiveContact[]) => setContacts((prev) => {
    const seen = new Set(prev.map((c) => c.id));
    return [...list.filter((c) => !seen.has(c.id)), ...prev].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 300);
  });
  const sinceRef = useRef<string | undefined>(undefined);
  /** Ids ya recibidos: FedEx en vivo puede reenviar eventos; solo los nuevos avisan. */
  const seenRef = useRef(new Set<string>());
  const routeNameRef = useRef(new Map<string, string>());
  useEffect(() => {
    data?.routes.forEach((r) => routeNameRef.current.set(r.id, titleCase(r.routeNames || r.trackingNumber)));
  }, [data]);

  useEffect(() => {
    if (!subsidiaryId) return;
    setEvents([]);
    setContacts([]);
    sinceRef.current = undefined;
    seenRef.current = new Set();
    let alive = true;
    const tick = async () => {
      try {
        const first = !sinceRef.current;
        const r = await fetchLiveEvents(subsidiaryId, date, sinceRef.current);
        if (!alive) return;
        if (r.contacts?.length) mergeContacts(r.contacts);
        const fresh = r.events.filter((e) => !seenRef.current.has(e.id));
        if (!fresh.length) return;
        fresh.forEach((e) => seenRef.current.add(e.id));
        sinceRef.current = fresh.reduce((m, e) => (e.at > m ? e.at : m), sinceRef.current ?? "");
        setEvents((prev) => [...fresh, ...prev].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 300));
        if (!first) {
          setFreshIds(new Set(fresh.map((e) => e.id)));
          fresh.filter((e) => DEX_STATUSES.has(e.status)).slice(0, 3).forEach((e) =>
            toast.error(dexLabel(e.status, e.exceptionCode), { description: `${routeNameRef.current.get(e.dispatchId) ?? ""} · ${e.trackingNumber} · ${e.recipientName ?? ""}` }),
          );
        }
      } catch {
        /* el feed es secundario: si falla, el tablero sigue */
      }
    };
    tick();
    const id = setInterval(tick, REFRESH_MS);
    return () => { alive = false; clearInterval(id); };
  }, [subsidiaryId, date]);

  // ── Aviso: llegó a bodega y falta el cierre ──
  const phasesRef = useRef(new Map<string, string>());
  useEffect(() => {
    data?.routes.forEach((r) => {
      const prev = phasesRef.current.get(r.id);
      if (prev && prev !== "atbase" && r.phase === "atbase") {
        toast.warning(`${titleCase(r.routeNames)}: chofer en bodega, falta el cierre`, {
          description: `${titleCase(r.driverNames)} · ${r.totals.delivered}/${r.totals.packages} entregados`,
        });
      }
      phasesRef.current.set(r.id, r.phase);
    });
  }, [data]);

  return { board: current ? data : undefined, loading, offline, events, contacts, addContact: (c: LiveContact) => mergeContacts([c]), freshIds, error, isLoading, isValidating, refresh: () => mutate(), loadedAt, hmLoaded: loadedAt ? hm(loadedAt) : null };
}
