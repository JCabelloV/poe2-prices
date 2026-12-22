// Texto copiado del juego -> Reading. Es el único módulo que ve el portapapeles.

export type Unpriceable = "rare-magic" | "unidentified" | "unreadable";

export type Reading =
  | { kind: "stack"; name: string; qty: number }
  | { kind: "unique"; name: string; base: string }
  // label es null cuando no sabemos leer el texto: podría ser privado y no se guarda.
  | { kind: "unpriceable"; reason: Unpriceable; label: string | null };

const SEPARATOR = "--------";
const UNREADABLE: Reading = { kind: "unpriceable", reason: "unreadable", label: null };

/** null = no es un objeto. Quien llama no debe guardar ni registrar `raw`. */
export function parseItem(raw: string): Reading | null {
  const lines = raw.replace(/\r/g, "").trim().split("\n").map((l) => l.trim());
  if (!lines.includes(SEPARATOR)) return null;

  const rarity = lines[1]?.match(/^Rarity: (.+)$/)?.[1];
  if (!lines[0].startsWith("Item Class: ") || !rarity) return looksLikeItem(lines) ? UNREADABLE : null;

  const [name, base] = nameLines(lines.slice(2));
  if (!name) return UNREADABLE;

  if (rarity === "Rare" || rarity === "Magic") return { kind: "unpriceable", reason: "rare-magic", label: name };
  if (rarity === "Unique") {
    return base && !lines.includes("Unidentified") ? { kind: "unique", name, base } : { kind: "unpriceable", reason: "unidentified", label: base ?? name };
  }

  const stack = lines.find((l) => l.startsWith("Stack Size:"));
  // Los miles llegan como "1,234/20"; el separador depende del idioma del sistema.
  const qty = stack ? Number(stack.split("/")[0].replace(/\D/g, "")) : 1;
  return qty > 0 && Number.isSafeInteger(qty) ? { kind: "stack", name: withGemLevel(name, lines), qty } : UNREADABLE;
}

// En cualquier idioma, un objeto empieza por dos líneas "etiqueta: valor", un nombre y un separador.
function looksLikeItem(lines: string[]): boolean {
  const labelled = /^[^:：]{2,30}[:：]\s?\S/;
  const end = lines.indexOf(SEPARATOR);
  return end >= 3 && end <= 5 && labelled.test(lines[0]) && labelled.test(lines[1]);
}

// Si tu personaje no puede usar el objeto, el juego intercala una frase y un separador antes del nombre.
function nameLines(rest: string[]): string[] {
  const from = rest[0]?.startsWith("You cannot use this item") ? rest.indexOf(SEPARATOR) + 1 : 0;
  const names = rest.slice(from);
  const end = names.indexOf(SEPARATOR);
  return end < 0 ? names : names.slice(0, end);
}

// poe.ninja separa las gemas sin tallar por nivel: "Uncut Skill Gem (Level 12)".
function withGemLevel(name: string, lines: string[]): string {
  if (!name.startsWith("Uncut ") || name.includes("(Level")) return name;
  const level = lines.map((l) => l.match(/^Level: (\d+)/)?.[1]).find(Boolean);
  return level ? `${name} (Level ${level})` : name;
}
