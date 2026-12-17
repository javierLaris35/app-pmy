import { useEffect, useRef, useState } from "react"
import {
  getConsolidateds,
  getInfoFromPackageDispatch,
  getPackageDispatchs,
  getUnloadings,
  getInfoFromConsolidated,
  getInfoFromUnloading,
  updateDataFromFedexByPackageDispatchId,
  updateDataFromFedexByConsolidatedId,
  updateDataFromFedexByUnloadingId,
  getPackageDispatchsByDriverAndDateRange,
  getPackageDispatchsByDateRange,
} from "@/lib/services/monitoring/monitoring"
import { useAuthStore } from "@/store/auth.store"
import { Driver } from "@/lib/types"
import { toast } from "@/lib/toast"
import { type Consolidado } from "../../consolidated/consolidated-select"
import { type Desembarque } from "../../unloading/unloading-select"
import { type Ruta } from "@/components/package-dispatch/package-dispatch-select"
import { MonitoringInfo } from "../monitoring-types"
import { rangeFor, type DateRangeFilter } from "../monitoring-dates"

export type { DateRangeFilter }

/**
 * Estado y flujos de datos del monitoreo:
 * selección operativa (consolidado/desembarque/ruta), búsqueda de historial
 * (chofer/fechas, en días de Hermosillo), carga de selectores y el flujo
 * "lo guardado primero, FedEx en segundo plano".
 *
 * Cada carga lleva un número de petición: si el usuario cambia de selección
 * antes de que termine, la respuesta vieja se descarta (no pisa la nueva).
 */
export function useMonitoringData() {
  const user = useAuthStore((s) => s.user)

  const [isHistoryMode, setIsHistoryMode] = useState(false)

  const [selectedConsolidado, setSelectedConsolidado] = useState<string>("")
  const [selectedDesembarque, setSelectedDesembarque] = useState<string>("")
  const [selectedRuta, setSelectedRuta] = useState<string>("")

  const [selectedRepartidores, setSelectedRepartidores] = useState<Driver[]>([])
  const [dateRangeFilter, setDateRangeFilter] = useState<DateRangeFilter>("day")
  const [manualStartDate, setManualStartDate] = useState<string>("")
  const [manualEndDate, setManualEndDate] = useState<string>("")

  const [consolidateds, setConsolidateds] = useState<Consolidado[]>([])
  const [unloadings, setUnloadings] = useState<Desembarque[]>([])
  const [packageDispatchs, setPackageDispatchs] = useState<Ruta[]>([])
  const [packages, setPackages] = useState<MonitoringInfo[]>([])

  const [isLoading, setIsLoading] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null)
  const [selectedSubsidiaryId, setSelectedSubsidiaryId] = useState<string | null>(null)

  const effectiveSubsidiaryId = selectedSubsidiaryId || user?.subsidiary?.id

  // Número de la petición vigente: las respuestas de peticiones anteriores se ignoran.
  const requestSeq = useRef(0)

  const fetchInitialData = async () => {
    if (!effectiveSubsidiaryId) return
    try {
      const [consolidatedData, unloadingsData, packageDispathData] = await Promise.all([
        getConsolidateds(effectiveSubsidiaryId),
        getUnloadings(effectiveSubsidiaryId),
        getPackageDispatchs(effectiveSubsidiaryId),
      ])
      setConsolidateds(consolidatedData || [])
      setUnloadings(unloadingsData || [])
      setPackageDispatchs(packageDispathData || [])
    } catch {
      toast.error("No se pudieron cargar consolidados, desembarques y rutas")
    }
  }

  const fetchGroupInfo = async (): Promise<MonitoringInfo[]> => {
    if (selectedRuta) return await getInfoFromPackageDispatch(selectedRuta)
    if (selectedConsolidado) return await getInfoFromConsolidated(selectedConsolidado)
    if (selectedDesembarque) return await getInfoFromUnloading(selectedDesembarque)
    return []
  }

  const refreshGroupFromFedex = async (): Promise<void> => {
    if (selectedRuta) await updateDataFromFedexByPackageDispatchId(selectedRuta)
    else if (selectedConsolidado) await updateDataFromFedexByConsolidatedId(selectedConsolidado)
    else if (selectedDesembarque) await updateDataFromFedexByUnloadingId(selectedDesembarque)
  }

  /** Muestra lo guardado de inmediato y luego actualiza contra FedEx sin bloquear la vista. */
  const fetchPackagesData = async () => {
    const seq = ++requestSeq.current
    if (isHistoryMode || (!selectedRuta && !selectedConsolidado && !selectedDesembarque)) {
      if (!isHistoryMode) setPackages([])
      return
    }

    setIsLoading(true)
    try {
      const data = await fetchGroupInfo()
      if (seq !== requestSeq.current) return
      setPackages(data || [])
    } catch {
      if (seq !== requestSeq.current) return
      setPackages([])
      toast.error("No se pudieron cargar los paquetes de la selección")
    } finally {
      if (seq === requestSeq.current) setIsLoading(false)
    }

    setIsRefreshing(true)
    try {
      await refreshGroupFromFedex()
      if (seq !== requestSeq.current) return
      const data = await fetchGroupInfo()
      if (seq !== requestSeq.current) return
      setPackages(data || [])
      setLastUpdatedAt(new Date())
    } catch {
      if (seq === requestSeq.current) toast.warning("FedEx no respondió; se muestran los últimos datos guardados")
    } finally {
      if (seq === requestSeq.current) setIsRefreshing(false)
    }
  }

  /** Búsqueda de historial por chofer y/o rango de fechas (días de Hermosillo). */
  const handleHistorySearch = async () => {
    const range = rangeFor(dateRangeFilter, manualStartDate, manualEndDate)
    if (!range || !effectiveSubsidiaryId) return

    const seq = ++requestSeq.current
    setIsHistoryMode(true)
    setSelectedConsolidado("")
    setSelectedDesembarque("")
    setSelectedRuta("")
    setIsLoading(true)
    try {
      const data = selectedRepartidores.length > 0
        ? await getPackageDispatchsByDriverAndDateRange(selectedRepartidores[0].id, effectiveSubsidiaryId, range.start, range.end)
        : await getPackageDispatchsByDateRange(effectiveSubsidiaryId, range.start, range.end)
      if (seq !== requestSeq.current) return
      setPackages(data || [])
      if (!data?.length) toast.info("No hay salidas a ruta en ese periodo")
    } catch {
      if (seq !== requestSeq.current) return
      setPackages([])
      toast.error("No se pudo consultar el historial")
    } finally {
      if (seq === requestSeq.current) setIsLoading(false)
    }
  }

  const handleRefresh = async () => {
    setIsRefreshing(true)
    await fetchInitialData()
    if (isHistoryMode) await handleHistorySearch()
    else await fetchPackagesData()
    setIsRefreshing(false)
  }

  const handleFilterChange = (type: "consolidado" | "desembarque" | "ruta", value: string) => {
    setIsHistoryMode(false)
    setSelectedConsolidado(type === "consolidado" ? value : "")
    setSelectedDesembarque(type === "desembarque" ? value : "")
    setSelectedRuta(type === "ruta" ? value : "")
    setSelectedRepartidores([])
  }

  const clearAllFilters = () => {
    requestSeq.current++
    setIsHistoryMode(false)
    setSelectedConsolidado("")
    setSelectedDesembarque("")
    setSelectedRuta("")
    setSelectedRepartidores([])
    setPackages([])
    setIsLoading(false)
    setIsRefreshing(false)
  }

  // Al cambiar de sucursal se limpian las selecciones (pertenecen a la sucursal anterior).
  useEffect(() => {
    if (!effectiveSubsidiaryId) return
    clearAllFilters()
    fetchInitialData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveSubsidiaryId])

  useEffect(() => {
    if (!isHistoryMode) fetchPackagesData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRuta, selectedConsolidado, selectedDesembarque, isHistoryMode])

  return {
    selectedSubsidiaryId,
    setSelectedSubsidiaryId,
    effectiveSubsidiaryId,
    selectedConsolidado,
    selectedDesembarque,
    selectedRuta,
    isHistoryMode,
    selectedRepartidores,
    setSelectedRepartidores,
    dateRangeFilter,
    setDateRangeFilter,
    manualStartDate,
    setManualStartDate,
    manualEndDate,
    setManualEndDate,
    consolidateds,
    unloadings,
    packageDispatchs,
    packages,
    isLoading,
    setIsLoading,
    isRefreshing,
    lastUpdatedAt,
    handleRefresh,
    handleFilterChange,
    clearAllFilters,
    handleHistorySearch,
  }
}
