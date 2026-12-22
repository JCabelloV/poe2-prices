// Precio de un raro a partir de anuncios parecidos que copia el jugador. Son precios pedidos, no ventas.
import type { Rare } from "./item.ts";
import { chaosInDiv, type PriceBook } from "./book.ts";
import { roleOf } from "./wanted.ts";

/** Un raro con precio pedido y cuándo se copió. */
export type Listing = Rare & { at: number };
export type Match = { listing: Listing; div: number; similarity: number };
/** En divine. */
export type Estimate = {
  quick: number; // para vender pronto
  low: number; // de low a high, lo que se pide por objetos así
  high: number;
  rival: Match | null; // el más barato que iguala o supera al tuyo, si es quien marca `quick`
  matches: Match[]; // de más a menos parecido; nunca está vacía
};

// Con pocos anuncios el rango se ensancha por este factor, según cuántos haya: ver DESIGN.md.
const WIDEN = [1, 5, 2.5, 2, 1.7, 1.5, 1.4, 1.3, 1.2, 1.1];
export const USE = 10; // los más parecidos; el resto solo añade ruido
const CAUTION = 5; // cuánto cuesta fiarse de la relación entre calidad y precio
const QUICK = 0.25; // quien compra elige entre los baratos
const WEEK = 7 * 24 * 3_600_000;
const WEIGHT = { core: 3, extra: 1, none: 0.25 };

const idOf = (r: Rare) => JSON.stringify([r.itemClass, r.name, r.base, r.mods.map((m) => m.text).join(", ")]);
/** Copiar otra vez el mismo anuncio actualiza su precio. Los de hace más de una semana ya no valen. */
export const remember = (market: Listing[], rare: Rare, now: number): Listing[] => [...recent(forget(market, rare), now), { ...rare, at: now }];
export const recent = (market: Listing[], now: number): Listing[] => market.filter((l) => now - l.at < WEEK);
export const forget = (market: Listing[], rare: Rare): Listing[] => market.filter((l) => idOf(l) !== idOf(rare));

/** null = moneda que no sabemos convertir, o precios sin cargar. */
export function askInDiv({ ask }: Rare, book: PriceBook | null): number | null {
  if (!ask || !book?.exPerDiv) return null;
  if (ask.currency === "divine") return ask.amount;
  if (ask.currency === "exalted") return ask.amount / book.exPerDiv;
  const chaos = ask.currency === "chaos" && chaosInDiv(book);
  return chaos ? ask.amount * chaos : null;
}

/** null = aún no hay ningún anuncio de ese tipo con precio conocido. */
export function estimate(mine: Rare, market: Listing[], book: PriceBook | null): Estimate | null {
  const priced = market
    .filter((l) => l.itemClass === mine.itemClass)
    .flatMap((listing) => {
      const div = askInDiv(listing, book);
      return div ? [{ listing, div, similarity: likeness(mine, listing) }] : [];
    })
    .sort((a, b) => b.similarity - a.similarity);
  const matches = priced.slice(0, USE);
  if (!matches.length) return null;

  const prices = adjusted(mine, matches);
  const wider = WIDEN[matches.length] ?? 1;
  const usual = quantile(prices, QUICK);
  // Nadie paga más por el tuyo si hay otro igual o mejor en todo a menor precio.
  const rival = priced.filter((m) => atLeastAsGood(m.listing, mine)).sort((a, b) => a.div - b.div)[0] ?? null;
  const ceiling = rival?.div ?? Infinity;
  const quick = Math.min(usual, ceiling);
  return {
    quick,
    low: Math.min(quantile(prices, 0.15) / wider, quick),
    high: Math.max(Math.min(quantile(prices, 0.85) * wider, ceiling), quick),
    rival: ceiling <= usual ? rival : null,
    matches,
  };
}

const LOCAL_DAMAGE = /^(#% increased (Physical Damage|Attack Speed)|Adds # to # \w+ Damage)$/;
const LOCAL_DEFENCE = /^(# to (Armour|Evasion Rating|maximum Energy Shield)|#% increased (Armour|Evasion Rating|Energy Shield|Armour and Evasion|Armour and Energy Shield|Evasion and Energy Shield|Armour, Evasion and Energy Shield))$/;

type Trait = { value: number; weight: number };
/** Lo medible de un raro. El daño y las defensas se toman ya sumados, así que cuentan la base y la calidad. */
function traitsOf({ itemClass, mods, totals }: Rare): Map<string, Trait> {
  const traits = new Map<string, Trait>(Object.entries(totals).map(([name, value]) => [name, { value, weight: WEIGHT.core }]));
  const local = "physicalDps" in totals || "elementalDps" in totals ? LOCAL_DAMAGE : traits.size ? LOCAL_DEFENCE : null;
  for (const mod of mods) mod.stats.forEach((stat, i) => {
    if (local?.test(stat)) return;
    traits.set(stat, { value: (traits.get(stat)?.value ?? 0) + mod.values[i], weight: WEIGHT[roleOf(itemClass, stat)] });
  });
  return traits;
}

/** De 0 a 1: 1 si todo coincide. Lo que solo tiene uno de los dos cuenta como diferencia entera. */
function likeness(a: Rare, b: Rare): number {
  const [x, y] = [traitsOf(a), traitsOf(b)];
  let same = 0, all = 0;
  for (const name of new Set([...x.keys(), ...y.keys()])) {
    const [p, q] = [x.get(name)?.value ?? 0, y.get(name)?.value ?? 0];
    const weight = (x.get(name) ?? y.get(name))!.weight;
    const most = Math.max(Math.abs(p), Math.abs(q));
    all += weight;
    same += weight * (most ? 1 - Math.min(1, Math.abs(p - q) / most) : 1);
  }
  return all ? same / all : 0;
}

function atLeastAsGood(other: Rare, mine: Rare): boolean {
  const theirs = traitsOf(other);
  return [...traitsOf(mine)].every(([name, t]) => t.weight < WEIGHT.extra || (theirs.get(name)?.value ?? 0) >= t.value);
}

/**
 * El precio que tendría cada anuncio si fuera como el tuyo. Se mide cuánto sube el precio con la calidad
 * entre los propios anuncios; con pocos o si no hay relación, casi no se corrige.
 */
function adjusted(mine: Rare, matches: Match[]): Priced[] {
  const traits = matches.map((m) => traitsOf(m.listing));
  const own = traitsOf(mine);
  const most = new Map<string, number>();
  for (const t of [own, ...traits]) for (const [name, { value }] of t) most.set(name, Math.max(most.get(name) ?? 0, Math.abs(value)));
  const quality = (t: Map<string, Trait>) => [...t].reduce((sum, [name, { value, weight }]) => sum + (weight * value) / (most.get(name) || 1), 0);

  const weights = matches.map(weightOf);
  const total = weights.reduce((a, b) => a + b, 0);
  const mean = (values: number[]) => values.reduce((sum, v, i) => sum + v * weights[i], 0) / total;
  const q = traits.map(quality);
  const log = matches.map((m) => Math.log(m.div));
  const [q0, log0] = [mean(q), mean(log)];
  const spread = mean(q.map((v) => (v - q0) ** 2));
  const slope = Math.max(0, mean(q.map((v, i) => (v - q0) * (log[i] - log0))) / (spread + CAUTION / matches.length));
  return weights.map((weight, i) => ({ div: Math.exp(log[i] + slope * (quality(own) - q[i])), weight }));
}

type Priced = { div: number; weight: number };
const weightOf = (m: Match) => Math.max(m.similarity, 0.05) ** 2;

/** Cuantil en el que cada anuncio pesa según su parecido. */
function quantile(prices: Priced[], q: number): number {
  const sorted = [...prices].sort((a, b) => a.div - b.div);
  let left = q * sorted.reduce((s, p) => s + p.weight, 0);
  return (sorted.find((p) => (left -= p.weight) <= 0) ?? sorted.at(-1)!).div;
}
