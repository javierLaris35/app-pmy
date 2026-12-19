import { describe, expect, it } from "vitest"
import { describeCorrectedFrom, inventoryStatusAction, previewInventoryStatus } from "./inventory-bodega"

describe("inventario → En bodega (front)", () => {
  it("misma regla que el backend", () => {
    expect(inventoryStatusAction("en_ruta")).toBe("toBodega")
    expect(inventoryStatusAction("cliente_no_disponible")).toBe("toBodega")
    expect(inventoryStatusAction("en_bodega")).toBe("keep")
    expect(inventoryStatusAction("es_ocurre")).toBe("keep")
    expect(inventoryStatusAction("entregado")).toBe("conflict")
    expect(inventoryStatusAction("devuelto_a_fedex")).toBe("conflict")
  })

  it("vista previa: 243 en bodega, 37 se corrigen, 2 conflictos", () => {
    const pkgs = [
      ...Array(206).fill({ status: "en_bodega" }),
      ...Array(12).fill({ status: "en_ruta" }),
      ...Array(20).fill({ status: "cliente_no_disponible" }),
      ...Array(5).fill({ status: "pendiente" }),
      ...Array(2).fill({ status: "entregado" }),
    ]
    const s = previewInventoryStatus(pkgs)
    expect(s).toMatchObject({ inBodega: 243, corrected: 37, conflicts: 2 })
    expect(describeCorrectedFrom(s.correctedFrom)).toBe("12 En ruta · 20 con DEX · 5 Pendiente")
  })
})
