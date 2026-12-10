/**
 * Lista de guías del escáner de "Eliminar paquetes": separa lo pegado o escaneado,
 * detecta lo que no parece guía y evita repetidas. Sin React, para probarlo solo.
 */

/** Una guía: solo letras/números/guion, de 6 a 40, con al menos 6 dígitos. */
export function looksLikeTracking(value: string): boolean {
  return /^[A-Za-z0-9-]{6,40}$/.test(value) && (value.match(/\d/g)?.length ?? 0) >= 6;
}

export interface ParsedInput {
  /** Guías válidas, sin repetir, en el orden en que llegaron. */
  valid: string[];
  /** Cuántas venían repetidas dentro de lo mismo que se pegó. */
  repeated: number;
  /** Renglones que no parecen guía (p. ej. "Total general" copiado de Excel). */
  invalid: string[];
}

/**
 * Separa por renglón, coma, punto y coma o tabulador. Un renglón con espacios se toma
 * como varias guías solo si todas sus partes parecen guía; si no, es un renglón inválido.
 */
export function parseInput(raw: string): ParsedInput {
  const tokens: string[] = [];
  const invalid: string[] = [];
  for (const cell of raw.split(/[\r\n,;\t]+/)) {
    const value = cell.trim();
    if (!value) continue;
    const parts = value.split(/\s+/);
    if (parts.every(looksLikeTracking)) tokens.push(...parts);
    else invalid.push(value);
  }
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const tn of tokens) {
    if (seen.has(tn)) continue;
    seen.add(tn);
    valid.push(tn);
  }
  return { valid, repeated: tokens.length - valid.length, invalid };
}

export interface MergeResult {
  list: string[];
  /** Las que entraron nuevas. */
  added: string[];
  /** Las que ya estaban en la lista. */
  alreadyIn: string[];
}

/** Agrega guías al final de la lista sin duplicar. */
export function mergeIntoList(list: string[], incoming: string[]): MergeResult {
  const have = new Set(list);
  const added: string[] = [];
  const alreadyIn: string[] = [];
  for (const tn of incoming) {
    if (have.has(tn)) alreadyIn.push(tn);
    else {
      have.add(tn);
      added.push(tn);
    }
  }
  return { list: [...list, ...added], added, alreadyIn };
}
