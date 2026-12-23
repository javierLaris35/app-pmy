import { describe, expect, it } from "vitest"
import {
  buildHistory, describeFilters, filterGuides, filterOptions, hmoDate, lastResponsibles, NO_BRANCH, NO_DEPARTURE, NO_DRIVER,
  NOT_FOUND, parseGuides, rowDriver, statusesIn, summarizeByBranch,
} from "./guide-status"
import type { GuideStatusRow } from "./types/guide-status"
import type { DossierRecord } from "./types/package-dossier"

const row = (over: Partial<GuideStatusRow>): GuideStatusRow => ({
  query: "386070987588", found: true, carrier: "fedex", alerts: [], recordId: "1", trackingNumber: "386070987588", kind: "shipment",
  status: "en_ruta", subsidiaryName: "Navojoa", lastMovement: null, consNumber: null, commitDateTime: null, createdAt: null, driver: null,
  vehicle: null, departureAt: null, unloadedBy: null, inventoriedBy: null, recipientName: null, recipientZip: null, pieces: [], ...over,
})

describe("parseGuides", () => {
  it("saca guías de una columna, un correo o texto con espacios, sin repetir", () => {
    const r = parseGuides("Guía\n386070987588\r\n5859662900\t5859662900\nHola, falta la 3860 7098 7599 y la 28 9482 3842, gracias\njd014600012345678901")
    expect(r.guides).toEqual(["386070987588", "5859662900", "386070987599", "2894823842", "JD014600012345678901"])
    expect(r.repeated).toBe(1)
    expect(r.ignored).toEqual([])
  })

  it("no junta dos guías que vienen en el mismo renglón", () => {
    expect(parseGuides("386070987588 386070987599").guides).toEqual(["386070987588", "386070987599"])
    expect(parseGuides("5859662900 5859662901").guides).toEqual(["5859662900", "5859662901"])
  })

  it("avisa de números que no son guía, incluida la notación científica de Excel", () => {
    const r = parseGuides("3.86071E+11\n12345678\n123456789012345\n85000")
    expect(r.guides).toEqual([])
    expect(r.ignored).toEqual(["3.86071E+11", "12345678", "123456789012345"])
  })
})

describe("filtros", () => {
  const rows = [
    row({ query: "1", driver: "Ana Ruiz", departureAt: "2026-12-22T17:00:00Z" }),
    row({ query: "2", status: "en_bodega", carrier: "dhl", alerts: ["piezas"] }),
    row({ query: "3", status: null, found: false, subsidiaryName: null, alerts: ["no_encontrada"] }),
  ]

  it("combina filtros y búsqueda", () => {
    const ids = (f: any[], q = "") => filterGuides(rows, f, q).map((r) => r.query)
    expect(ids([])).toEqual(["1", "2", "3"])
    expect(ids([{ id: "status", value: ["en_ruta", NOT_FOUND] }])).toEqual(["1", "3"])
    expect(ids([{ id: "carrier", value: ["DHL"] }, { id: "status", value: ["en_ruta"] }])).toEqual([])
    expect(ids([{ id: "alerts", value: ["piezas"] }])).toEqual(["2"])
    expect(ids([], "ana ru")).toEqual(["1"])
  })

  it("las opciones cuentan según los demás filtros, sin desaparecer", () => {
    const options = filterOptions(rows, [{ id: "carrier", value: ["DHL"] }, { id: "status", value: ["en_bodega"] }], "", "status")
    expect(options).toEqual([
      { value: "en_bodega", label: "En Bodega", count: 1 },
      { value: "en_ruta", label: "En Ruta", count: 0 },
      { value: NOT_FOUND, label: "No encontrada", count: 0 },
    ])
  })

  it("distingue sin chofer de sin salida a ruta", () => {
    expect(rowDriver(rows[0])).toBe("Ana Ruiz")
    expect(rowDriver(rows[1])).toBe(NO_DEPARTURE)
    expect(rowDriver(row({ departureAt: "2026-12-22T17:00:00Z" }))).toBe(NO_DRIVER)
  })

  it("resume por sucursal y deja al final lo que no se encontró", () => {
    expect(statusesIn(rows)).toEqual(["en_bodega", "en_ruta", NOT_FOUND])
    expect(summarizeByBranch(rows)).toEqual([
      { branch: "Navojoa", counts: { en_ruta: 1, en_bodega: 1 }, total: 2 },
      { branch: NO_BRANCH, counts: { [NOT_FOUND]: 1 }, total: 1 },
    ])
  })

  it("describe los filtros con sus nombres en pantalla", () => {
    expect(describeFilters([], "")).toBe("ninguno")
    expect(describeFilters([{ id: "status", value: ["en_ruta"] }, { id: "alerts", value: ["piezas"] }], "ana")).toBe('En Ruta, Piezas con distinto estatus, "ana"')
  })
})

describe("historial", () => {
  const record = {
    carrier: "dhl",
    internalEvents: [
      { kind: "registro", date: "2026-12-20T10:00:00Z", title: "Registro en el sistema", by: { label: "Dio de alta", name: null }, info: null, detail: null, tag: null, tone: "neutral" },
      { kind: "salida_ruta", date: "2026-12-21T15:00:00Z", title: "Salida a ruta", by: { label: "Chofer", name: "Ana" }, info: "Folio 1", detail: null, tag: null, tone: "info" },
      { kind: "salida_ruta", date: "2026-12-22T15:00:00Z", title: "Salida a ruta", by: { label: "Chofer", name: "Beto" }, info: "Folio 2", detail: null, tag: null, tone: "info" },
      { kind: "ingreso", date: "2026-12-23T06:59:59Z", title: "Ingreso", detail: "$50", tag: null, tone: "success" },
    ],
    carrierEvents: [{ date: "2026-12-22T20:00:00Z", status: "no_entregado", code: "NH", description: "Nadie en casa" }],
  } as unknown as DossierRecord

  it("mezcla lo interno y lo de la paquetería, sin ingresos, del más reciente al más viejo", () => {
    const h = buildHistory(record)
    expect(h.map((e) => e.title)).toEqual(["Nadie en casa", "Salida a ruta", "Salida a ruta", "Registro en el sistema"])
    expect(h[0]).toMatchObject({ by: null, info: "DHL · código NH" })
    expect(h[3].by).toEqual({ label: "Dio de alta", name: "Sin registro" })
  })

  it("quién la movió: el último responsable de cada tipo", () => {
    expect(lastResponsibles(buildHistory(record)).map((e) => e.by?.name)).toEqual(["Beto", "Sin registro"])
  })
})

it("las fechas salen en hora de Hermosillo", () => {
  expect(hmoDate("2026-12-23T02:05:00Z")).toBe("22/12/2026 19:05")
  expect(hmoDate("2026-12-23T07:00:00Z")).toBe("23/12/2026 00:00")
  expect(hmoDate("2026-12-23T02:05:00Z", "day")).toBe("22/12/2026")
  expect(hmoDate("2026-12-23T02:05:00Z", "short")).toBe("22/12")
  expect(hmoDate(null)).toBe("")
})
