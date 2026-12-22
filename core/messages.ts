// Todo el texto que lee el jugador.
import { STACK_TYPES, UNIQUE_TYPES, type PriceBook, type SourceType } from "./book.ts";
import type { Problem } from "./cached.ts";
import type { Doubt } from "./doubts.ts";
import { USE, type Estimate } from "./compare.ts";
import type { Mod, Reading } from "./item.ts";
import type { Money, Reason } from "./session.ts";
import type { Level, Verdict } from "./wanted.ts";

const num = (n: number, digits: number) => n.toLocaleString("es-ES", { maximumFractionDigits: digits });

export const money = (m: Money) => (m.div >= 1 ? `${num(m.div, 2)} div` : `${num(m.ex, m.ex < 10 ? 2 : 0)} ex`);
const inDiv = (m: Money) => `${num(m.div, 3)} div`;
const inEx = (m: Money) => `${num(m.ex, 1)} ex`;
export const both = (m: Money) => `${inDiv(m)} = ${inEx(m)}`;
/** Las dos monedas, primero la que se lee mejor a ese tamaño. */
export const bySize = (m: Money): [main: string, other: string] => (m.div >= 1 ? [inDiv(m), inEx(m)] : [inEx(m), inDiv(m)]);

export const quantity = (qty: number, name: string) => (qty > 1 ? `${num(qty, 0)} × ${name}` : name);
export const copiesText = (n: number) => (n > 1 ? `${n} copias` : "");
export const withBase = (name: string, base: string | null) => (base ? `${name} (${base})` : name);

export const doubtfulText = (m: Money) => (m.div ? `${money(m)} son dudosos` : "");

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

export const levelText: Record<Level, string> = { high: "puede valer mucho", look: "merece mirarlo", cheap: "véndelo barato" };

export function verdictText(v: Verdict): string {
  if (v.missing) return "Sin velocidad de movimiento alta, casi nadie compra unas botas";
  switch (v.level) {
    case "high": return `Varios modificadores buenos para ${v.who}`;
    case "look": return `Tiene algo útil para ${v.who}`;
    case "cheap": return "Pocos modificadores buenos que le sirvan a un mismo comprador";
  }
}

/** Rango de precio pedido, en la moneda que mejor se lea. */
export function rangeText(low: Money, high: Money): string {
  const [a, b] = [money(low), money(high)];
  return a === b ? `unos ${a}` : `${a} a ${b}`;
}
export function estimateText(e: Estimate): string {
  if (e.state === "need-more") {
    const left = e.need - e.have;
    return `Para darte un precio, copia con Ctrl+Alt+C ${left} ${left === 1 ? "anuncio parecido" : "anuncios parecidos"} del mercado`;
  }
  return `Piden eso por ${e.matches.length} parecidos${e.capped ? ". Uno igual o mejor marca el tope" : ""}${e.matches.length < USE ? `. Con ${USE} anuncios acierta más` : ""}`;
}
export const matchText = (name: string, price: Money, similarity: number) => `${name}: ${money(price)}, ${num(similarity * 100, 0)} % parecido`;
export const listingText = (price: Money | null, saved: number) => (price ? `Anuncio guardado para comparar. Llevas ${saved} de este tipo` : "Anuncio en una moneda que no sé convertir, o sin precios cargados: no cuenta por ahora");

export const modText = (m: Mod) => (m.tier === null ? m.text : `${m.text} (nivel ${m.tier})`);
export const modsText = (mods: Mod[]) => mods.map(modText).join("; ");

export function doubtText(d: Doubt, exPerDiv: number): string {
  switch (d.kind) {
    case "few-ads": return `solo ${d.ads} en venta: el precio lo marcan muy pocos vendedores`;
    case "few-trades": return `casi nadie lo comercia (${d.units < 1 ? "menos de 1 unidad" : `unas ${num(d.units, 0)} unidades`})`;
    case "more-than-market": return `tienes más de lo que se comercia (unas ${num(d.units, 0)} unidades): te costará venderlo todo a este precio`;
    case "spike": return `su mínimo de la semana fueron unos ${money({ div: d.weekLowDiv, ex: d.weekLowDiv * exPerDiv })}: puede volver a bajar`;
  }
}

export const reasonText: Record<Reason, string> = {
  "source-down": "Precios sin cargar: reintenta más tarde",
  unreadable: "No se pueden leer. Si el juego no está en inglés, cámbialo y vuelve a copiarlos",
  unidentified: "Sin identificar: identifícalos y vuelve a copiarlos",
  "other-base": "Únicos con precio en otras bases, pero no en la tuya",
  "not-listed": "poe.ninja no tiene su precio",
  "no-details": "Raros sin detalle: cópialos con Ctrl+Alt+C para ver sus modificadores",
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
