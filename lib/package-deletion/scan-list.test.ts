import { describe, expect, it } from "vitest";
import { looksLikeTracking, mergeIntoList, parseInput } from "./scan-list";

describe("looksLikeTracking", () => {
  it("acepta guías FedEx, DHL y de carga", () => {
    expect(looksLikeTracking("879672653115")).toBe(true);
    expect(looksLikeTracking("1234567890")).toBe(true);
    expect(looksLikeTracking("JD014600006281234567")).toBe(true);
  });
  it("rechaza texto, números cortos y símbolos", () => {
    expect(looksLikeTracking("Total")).toBe(false);
    expect(looksLikeTracking("12345")).toBe(false);
    expect(looksLikeTracking("8796$72653115")).toBe(false);
  });
});

describe("parseInput", () => {
  it("separa una columna pegada de Excel y quita repetidas", () => {
    const r = parseInput("879672653115\r\n385117013495\r\n879672653115\r\n");
    expect(r.valid).toEqual(["879672653115", "385117013495"]);
    expect(r.repeated).toBe(1);
    expect(r.invalid).toEqual([]);
  });
  it("marca como inválido un renglón que no es guía", () => {
    const r = parseInput("879672653115\nTotal general\n385117013495");
    expect(r.valid).toEqual(["879672653115", "385117013495"]);
    expect(r.invalid).toEqual(["Total general"]);
  });
  it("acepta guías separadas por espacios, comas o tabuladores", () => {
    expect(parseInput("879672653115 385117013495,000000000001\t111111111111").valid).toHaveLength(4);
  });
  it("ignora vacíos", () => {
    expect(parseInput("  \n\n , ;")).toEqual({ valid: [], repeated: 0, invalid: [] });
  });
});

describe("mergeIntoList", () => {
  it("agrega al final sin duplicar y dice cuáles ya estaban", () => {
    const r = mergeIntoList(["879672653115"], ["385117013495", "879672653115"]);
    expect(r.list).toEqual(["879672653115", "385117013495"]);
    expect(r.added).toEqual(["385117013495"]);
    expect(r.alreadyIn).toEqual(["879672653115"]);
  });
});
