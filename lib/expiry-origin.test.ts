import { describe, it, expect } from "vitest";
import { expiryOrigin } from "./expiry-origin";

// Hermosillo = UTC-7. 17/12 18:00 local = 18/12 01:00Z.
const DUE = "2026-12-18T01:00:00Z";
const ON_TIME = "2026-12-15T16:00:00Z";

describe("expiryOrigin", () => {
  it("llegó después de su día → llego_vencido", () => {
    expect(expiryOrigin({ commitDateTime: DUE, receivedAt: "2026-12-18T16:00:00Z" })).toBe("llego_vencido");
  });

  it("llegó el mismo día que vence → vence_hoy", () => {
    expect(expiryOrigin({ commitDateTime: DUE, receivedAt: "2026-12-18T06:00:00Z" }, "2026-12-18T06:30:00Z")).toBe("vence_hoy");
  });

  it("pasó su día con nosotros → se_nos_vencio", () => {
    expect(expiryOrigin({ commitDateTime: DUE, receivedAt: ON_TIME, status: "en_bodega" }, "2026-12-18T16:00:00Z")).toBe("se_nos_vencio");
  });

  it("entregada: decide el día de entrega; sin fecha de entrega no se juzga", () => {
    const base = { commitDateTime: DUE, receivedAt: ON_TIME, status: "entregado" };
    expect(expiryOrigin({ ...base, deliveredAt: "2026-12-18T19:00:00Z" })).toBe("se_nos_vencio");
    expect(expiryOrigin({ ...base, deliveredAt: "2026-12-17T20:00:00Z" })).toBe("a_tiempo");
    expect(expiryOrigin(base)).toBe("sin_dato");
  });

  it("devuelta a FedEx no se juzga; sin fechas tampoco", () => {
    expect(expiryOrigin({ commitDateTime: DUE, receivedAt: ON_TIME, status: "devuelto_a_fedex" }, "2026-12-20T00:00:00Z")).toBe("sin_dato");
    expect(expiryOrigin({ commitDateTime: DUE, receivedAt: null })).toBe("sin_dato");
  });
});
