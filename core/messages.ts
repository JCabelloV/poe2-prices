// Todo el texto que lee el jugador.
import { STACK_TYPES, UNIQUE_TYPES, type PriceBook, type SourceType } from "./book.ts";
import type { Problem } from "./cached.ts";
import type { Doubt } from "./doubts.ts";
import { USE, type Estimate } from "./compare.ts";
import type { Mod, Reading } from "./item.ts";
import { moneyOf, type Money, type Reason } from "./session.ts";
import type { Verdict } from "./wanted.ts";

const num = (n: number, digits: number) => n.toLocaleString("es-ES", { maximumFractionDigits: digits });

/** La moneda que elige el jugador. "auto" usa divine desde 1 divine y exalted por debajo. */
export type Unit = "auto" | "divine" | "chaos" | "exalted";
export const UNITS: Record<Unit, string> = { auto: "Automática", divine: "Divine", chaos: "Chaos", exalted: "Exalted" };

const fine = (n: number) => (n >= 1 || n === 0 ? num(n, n >= 100 ? 0 : n >= 10 ? 1 : 2) : n.toLocaleString("es-ES", { maximumSignificantDigits: 2 }));
export function money(m: Money, unit: Unit = "auto"): string {
  if (unit === "divine") return `${fine(m.div)} div`;
  if (unit === "exalted" && (m.ex || !m.div)) return `${fine(m.ex)} ex`;
  if (unit === "chaos" && (m.chaos || !m.div)) return `${fine(m.chaos)} chaos`;
  return m.div >= 1 ? `${num(m.div, 2)} div` : `${num(m.ex, m.ex < 10 ? 2 : 0)} ex`;
}
const inDiv = (m: Money) => `${num(m.div, 3)} div`;
const inEx = (m: Money) => `${num(m.ex, 1)} ex`;
export const both = (m: Money) => `${inDiv(m)} = ${inEx(m)}`;
/** El total y su equivalente en otra moneda. */
export function totalText(m: Money, unit: Unit): [main: string, other: string] {
  if (unit === "auto") return m.div >= 1 ? [inDiv(m), inEx(m)] : [inEx(m), inDiv(m)];
  return [money(m, unit), unit === "divine" ? inEx(m) : inDiv(m)];
}

export const quantity = (qty: number, name: string) => (qty > 1 ? `${num(qty, 0)} × ${name}` : name);
export const copiesText = (n: number) => (n > 1 ? `${n} copias` : "");
export const withBase = (name: string, base: string | null) => (base ? `${name} (${base})` : name);

export const doubtfulText = (m: Money, unit: Unit) => (m.div ? `${money(m, unit)} son dudosos` : "");

export const waitingText = (n: number) => (n ? `${n} ${n === 1 ? "objeto espera" : "objetos esperan"} precio` : "");
export const unreadableText = "Objeto que no se puede leer";

/** Lo que se copió, aunque aún no haya precios. */
export function readingText(r: Reading): string {
  switch (r.kind) {
    case "stack": return quantity(r.qty, r.name);
    case "unique":
    case "rare": return withBase(r.name, r.base);
    case "unpriceable": return r.label ?? unreadableText;
  }
}

export function verdictText(v: Verdict, detailed: boolean): string {
  if (!detailed) return "Copiado sin niveles: con Ctrl+Alt+C te diré mejor qué marcar";
  if (v.missing) return "Sin velocidad de movimiento alta, casi nadie compra unas botas";
  switch (v.level) {
    case "high": return `Varios modificadores buenos para ${v.who}`;
    case "look": return `Tiene algo útil para ${v.who}`;
    case "cheap": return "No reconozco modificadores muy buscados";
  }
}

export function rangeText(low: Money, high: Money, unit: Unit): string {
  // Los dos extremos, en la misma moneda: si no, "200 ex a 2 div" obliga a hacer cuentas.
  const same = unit === "auto" ? (high.div >= 1 ? "divine" : "exalted") : unit;
  const [a, b] = [money(low, same), money(high, same)];
  return a === b ? `unos ${a}` : `${a.split(" ")[0]} a ${b}`;
}
export const noPriceText = "copia anuncios";
export const howToPriceText = "Para tener un precio, copia con Ctrl+Alt+C un anuncio parecido del mercado del juego. Con 10 acierta más";
export function estimateText({ rival, matches }: Estimate): string {
  const why = rival ? `Para vender pronto: ${rival.listing.name} es igual o mejor y pide eso` : "Para vender pronto";
  return matches[0].similarity < 0.4 ? `${why}. Ningún anuncio se parece mucho al tuyo` : why;
}
export function askedText(low: Money, high: Money, count: number, unit: Unit): string {
  const more = count < 5 ? ". Aún poco fiable: copia al menos 5" : count < USE ? ". Copia más para afinar" : "";
  return `Rango probable: ${rangeText(low, high, unit)}, según ${count === 1 ? "1 anuncio" : `${count} anuncios`}${more}`;
}
export const matchText = (name: string, price: Money, similarity: number, unit: Unit) => `${name}: ${money(price, unit)}, ${num(similarity * 100, 0)} % parecido`;
export const listingText = (known: boolean, saved: number) => (known ? `Anuncio guardado para comparar. Llevas ${saved} de este tipo` : "Anuncio en una moneda que no sé convertir, o sin precios cargados: no cuenta por ahora");

export const modText = (m: Mod) => (m.tier === null ? m.text : `${m.text} (nivel ${m.tier})`);
export const modsText = (mods: Mod[]) => mods.map(modText).join("; ");

export function doubtText(d: Doubt, book: PriceBook, unit: Unit = "auto"): string {
  switch (d.kind) {
    case "few-ads": return `solo ${d.ads} en venta: el precio lo marcan muy pocos vendedores`;
    case "few-trades": return `casi nadie lo comercia (${d.units < 1 ? "menos de 1 unidad" : `unas ${num(d.units, 0)} unidades`})`;
    case "more-than-market": return `tienes más de lo que se comercia (unas ${num(d.units, 0)} unidades): te costará venderlo todo a este precio`;
    case "spike": return `su mínimo de la semana fueron unos ${money(moneyOf(d.weekLowDiv, book), unit)}: puede volver a bajar`;
  }
}

export const reasonText: Record<Reason, string> = {
  "source-down": "Precios sin cargar: reintenta más tarde",
  unreadable: "No se pueden leer. Si el juego no está en inglés, cámbialo y vuelve a copiarlos",
  unidentified: "Sin identificar: identifícalos y vuelve a copiarlos",
  "other-base": "Únicos con precio en otras bases, pero no en la tuya",
  "not-listed": "poe.ninja no tiene su precio",
  "no-details": "Raros sin detalle: no veo sus modificadores. Cópialos con Ctrl+Alt+C",
  "no-rules": "Raros de un tipo que esta app aún no sabe revisar",
  magic: "Mágicos: esta app no los valora. Alguno puede ser caro",
  coin: "Puede valer muchísimo según su sufijo: búscala por ese nombre antes de venderla",
};

const problemText: Record<Problem, string> = {
  network: "poe.ninja no responde",
  empty: "poe.ninja ha devuelto una lista vacía",
  invalid: "poe.ninja ha cambiado su formato",
};

const typeText: Record<SourceType, string> = {
  Currency: "monedas", Fragments: "fragmentos", Abyss: "Abismo", UncutGems: "gemas sin tallar", LineageSupportGems: "gemas de linaje",
  Essences: "esencias", SoulCores: "núcleos de alma", Idols: "ídolos", Runes: "runas", Ritual: "Ritual", Expedition: "Expedición",
  Delirium: "Delirio", Breach: "Brecha", Verisium: "Verisium", UniqueWeapons: "armas únicas", UniqueArmours: "armaduras únicas",
  UniqueAccessories: "accesorios únicos", UniqueFlasks: "frascos únicos", UniqueCharms: "amuletos de cinturón únicos",
  UniqueJewels: "joyas únicas", UniqueSanctumRelics: "reliquias únicas", UniqueTablets: "tablillas únicas",
};

export type DownReason = "not-installed" | "stopped";
export const clipboardText: Record<DownReason, string> = {
  "not-installed": "No veo lo que copias: falta el programa wl-paste. Instala wl-clipboard y reinicia la escucha",
  stopped: "No veo lo que copias: wl-paste se ha cerrado",
};

export const leaguesText = (problem: Problem) => `${problemText[problem]}: no hay lista de ligas`;

/** Un aviso por estado y causa, no uno por categoría ni por objeto. */
export function sourceNotices(book: PriceBook, now: number): string[] {
  const all = STACK_TYPES.length + UNIQUE_TYPES.length;
  const groups = Map.groupBy(book.sources.filter((s) => s.state !== "fresh"), (s) => `${s.state}/${s.problem}`);
  return [...groups.values()].map((g) => {
    const where = g.length === all ? "todas las categorías" : g.map((s) => typeText[s.type]).join(", ");
    const oldest = Math.min(...g.map((s) => (s.state === "old" ? s.at : Infinity)));
    const effect = oldest < Infinity ? `uso precios de hace ${ageText(now - oldest)}` : "sin precios";
    return `${problemText[g[0].problem]}: ${effect} en ${where}`;
  });
}

function ageText(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  if (minutes < 120) return `${minutes} min`;
  return minutes < 2880 ? `${Math.round(minutes / 60)} h` : `${Math.round(minutes / 1440)} días`;
}
