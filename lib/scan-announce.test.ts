import { describe, expect, it, vi } from "vitest";
import { announcePackages } from "./scan-announce";

// Sin navegador: no suena, pero devuelve el caso elegido (lo que sonaría y diría).
const now = new Date();
const day = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 10).toISOString();

describe("announcePackages", () => {
  it("válida sin vencer → registrada, sin aviso", () => {
    const notify = vi.fn();
    expect(announcePackages([{ isValid: true, trackingNumber: "A", commitDateTime: day(5) }], { alertDay: null, notify })).toBe("added");
    expect(notify).not.toHaveBeenCalled();
  });

  it("vence hoy → caso y aviso en pantalla", () => {
    const notify = vi.fn();
    expect(announcePackages([{ isValid: true, trackingNumber: "A", commitDateTime: day(0) }], { alertDay: null, notify })).toBe("expiresToday");
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ title: "Vence hoy: 1 guía(s)" }));
  });

  it("no encontrada gana a vencimientos; sin conexión no cuenta como no encontrada", () => {
    expect(
      announcePackages(
        [
          { isValid: true, trackingNumber: "A", commitDateTime: day(0) },
          { isValid: false, trackingNumber: "B" },
        ],
        { alertDay: null },
      ),
    ).toBe("notFound");
    expect(announcePackages([{ isValid: false, isOffline: true, trackingNumber: "C" }], { alertDay: null })).toBe("offline");
  });

  it("extra corrige banderas (formato inválido) y una lista vacía no avisa", () => {
    expect(announcePackages([{ isValid: true, trackingNumber: "A" }], { alertDay: null, extra: { invalid: true } })).toBe("invalid");
    expect(announcePackages([], { alertDay: null })).toBeNull();
  });

});
