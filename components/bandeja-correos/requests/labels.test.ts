import { describe, expect, it } from "vitest";
import { matchesRequest, requestState, timeLeft } from "./labels";

const g = { total: 1, atender: 1, revisar: 0, noSeHace: 0, enRuta: 0 };
const base = { status: "abierta" as const, subsidiaryId: "s", type: "entregar" as const, guides: g, deadlineAt: null, answerState: "sin_respuesta" as const };

describe("solicitudes", () => {
  it("estado: lo más urgente primero", () => {
    expect(requestState(base)).toBe("proceso");
    expect(requestState({ ...base, guides: { ...g, enRuta: 1 } })).toBe("en_ruta");
    expect(requestState({ ...base, deadlineAt: "2020-01-01T00:00:00Z", guides: { ...g, enRuta: 1 } })).toBe("vencida");
    expect(requestState({ ...base, guides: { ...g, revisar: 1 } })).toBe("revisar");
    const late = { ...base, deadlineAt: "2020-01-01T00:00:00Z" };
    expect(requestState({ ...late, answerState: "respondida" })).toBe("respondida"); // ya no sale vencida
    expect(requestState({ ...late, answerState: "volvio_a_escribir" })).toBe("volvio");
    expect(requestState({ ...base, subsidiaryId: null })).toBe("sin_sucursal");
    expect(requestState({ ...base, subsidiaryId: null, status: "resuelta" })).toBe("resuelta");
  });
  it("busca por guía (aunque lleve espacios), asunto o remitente", () => {
    const r = { subject: "ACTUALIZACIÓN GUÍA", fromName: "José", fromAddress: "a@fedex.com", trackings: ["385000000101"] };
    for (const q of ["", "3850 0000", "actualizacion", "jose", "fedex.com"]) expect(matchesRequest(r, q)).toBe(true);
    expect(matchesRequest(r, "999999")).toBe(false);
  });
  it("tiempo restante", () => {
    const now = Date.parse("2026-12-21T18:00:00Z");
    expect(timeLeft("2026-12-21T23:10:00Z", now)).toBe("faltan 5 h 10 min");
    expect(timeLeft("2026-12-21T17:30:00Z", now)).toBe("venció hace 30 min");
  });
});
