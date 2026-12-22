// Texto copiado del juego -> Reading. Es el único módulo que ve el portapapeles.

export type Unpriceable = "magic" | "unidentified" | "unreadable" | "no-details" | "coin";

/** Prefijo o sufijo de un raro. */
export type Mod = {
  tier: number | null; // 1 es el mejor; null si el juego no lo dice, como en los de esencia
  stats: string[]; // una por línea, con "#" en lugar de cada número
  values: number[]; // la media de los números de cada línea
  text: string; // lo que se enseña: sin rangos ni marcas
};

export type Ask = { amount: number; currency: string };
export type Rare = {
  name: string;
  base: string;
  itemClass: string;
  mods: Mod[];
  detailed: boolean; // false si se copió sin niveles: sirve para comparar, no para juzgar
  totals: Partial<Record<"physicalDps" | "elementalDps" | "armour" | "evasion" | "energyShield", number>>;
  ask: Ask | null; // precio pedido: si lo tiene, es un anuncio
};

export type Reading =
  | { kind: "stack"; name: string; qty: number }
  | { kind: "unique"; name: string; base: string }
  | ({ kind: "rare" } & Rare)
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

  // Es mágica, pero su sufijo puede valer más que casi cualquier único y poe.ninja no la tiene.
  if (rarity === "Magic" && name.includes("Prospero's Coin")) return { kind: "unpriceable", reason: "coin", label: name };
  if (rarity === "Magic") return { kind: "unpriceable", reason: "magic", label: name };
  if (rarity === "Rare") {
    if (!base || lines.includes("Unidentified")) return { kind: "unpriceable", reason: "unidentified", label: base ?? name };
    const mods = readMods(lines);
    if (!mods.length) return { kind: "unpriceable", reason: "no-details", label: name };
    return { kind: "rare", name, base, itemClass: lines[0].slice("Item Class: ".length), mods, detailed: isDetailed(lines), totals: readTotals(lines), ask: readAsk(lines) };
  }
  if (rarity === "Unique") {
    return base && !lines.includes("Unidentified") ? { kind: "unique", name, base } : { kind: "unpriceable", reason: "unidentified", label: base ?? name };
  }

  const stack = lines.find((l) => l.startsWith("Stack Size:"));
  // Los miles llegan como "1,234/20"; el separador depende del idioma del sistema.
  const qty = stack ? Number(stack.split("/")[0].replace(/\D/g, "")) : 1;
  return qty > 0 && Number.isSafeInteger(qty) ? { kind: "stack", name: withGemLevel(name, lines), qty } : UNREADABLE;
}

const NUMBER = /[+-]?\d[\d,.]*/g;
const toNumber = (text: string) => Number(text.replace(/,/g, ""));

/** Un precio que no se entiende sigue siendo un anuncio: no hay que confundirlo con un objeto tuyo. */
function readAsk(lines: string[]): Ask | null {
  const note = lines.find((l) => /^Note: ~(b\/o|price) /.test(l));
  if (!note) return null;
  const [, , amount, currency = ""] = note.split(" ");
  return /^\d[\d,]*(\.\d+)?$/.test(amount ?? "") ? { amount: toNumber(amount), currency } : { amount: 0, currency: "" };
}

function readTotals(lines: string[]): Rare["totals"] {
  const property = (name: string) => lines.find((l) => l.startsWith(`${name}: `))?.slice(name.length + 2) ?? "";
  const first = (name: string) => toNumber(property(name).match(NUMBER)?.[0] ?? "0");
  const damage = (name: string) => [...property(name).matchAll(/(\d[\d,]*)-(\d[\d,]*)/g)].reduce((sum, [, a, b]) => sum + (toNumber(a) + toNumber(b)) / 2, 0);
  const speed = first("Attacks per Second");
  const totals = {
    physicalDps: speed * damage("Physical Damage"),
    elementalDps: speed * ["Elemental Damage", "Fire Damage", "Cold Damage", "Lightning Damage"].reduce((sum, name) => sum + damage(name), 0),
    armour: first("Armour"),
    evasion: first("Evasion Rating"),
    energyShield: first("Energy Shield"),
  };
  return Object.fromEntries(Object.entries(totals).filter(([, value]) => value > 0));
}

const isDetailed = (lines: string[]) => lines.some((l) => l.startsWith("{ "));

// Con Ctrl+Alt+C cada modificador lleva delante una línea como: { Prefix Modifier "Fecund" (Tier: 1) — Life }
function readMods(lines: string[]): Mod[] {
  if (!isDetailed(lines)) return readPlainMods(lines);
  const mods: Mod[] = [];
  let open: Mod | null = null;
  for (const line of lines) {
    if (line.startsWith("{ ") || line === SEPARATOR) {
      const affix = line.match(/^\{ (?:\w+ )?(?:Prefix|Suffix) Modifier\b(?:.*\(Tier: (\d+)\))?/);
      open = affix && { tier: affix[1] ? Number(affix[1]) : null, stats: [], values: [], text: "" };
      if (open) mods.push(open);
    } else if (open && line) addStat(open, line);
  }
  return mods.filter((m) => m.stats.length);
}

// Con Ctrl+C no hay niveles, y un modificador de dos líneas llega como dos. Van juntos en un bloque tras el nivel de objeto.
const NOT_AFFIX = /\((implicit|rune|enchant|added rune)\)$|^(Grants Skill|Note|Sockets|Requires|Requirements): |^(Corrupted|Twice Corrupted|Mirrored|Split|Sanctified|Unidentified|Unmodifiable|Fractured Item|Desecrated Item)$/;
function readPlainMods(lines: string[]): Mod[] {
  const start = lines.findIndex((l) => l.startsWith("Item Level: "));
  if (start < 0) return [];
  const mods: Mod[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line === SEPARATOR && mods.length) break;
    if (!line || line === SEPARATOR || NOT_AFFIX.test(line)) continue;
    const mod: Mod = { tier: null, stats: [], values: [], text: "" };
    addStat(mod, line);
    mods.push(mod);
  }
  return mods;
}

function addStat(mod: Mod, line: string) {
  const clean = line.replace(/ — Unscalable Value$/, "").replace(/ \([a-z ]+\)$/, "").replace(/(\d)\([^)]*\)/g, "$1");
  const numbers = clean.match(NUMBER)?.map(toNumber) ?? [];
  mod.stats.push(clean.replace(NUMBER, "#"));
  mod.values.push(numbers.length ? numbers.reduce((a, b) => a + b) / numbers.length : 1);
  mod.text += (mod.text && ", ") + clean;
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
