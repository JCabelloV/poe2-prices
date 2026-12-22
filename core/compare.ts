// Precio de un raro a partir de anuncios parecidos que copia el jugador. Son precios pedidos, no ventas.
import type { Rare } from "./item.ts";
import { chaosInDiv, type PriceBook } from "./book.ts";
import { judge, sameMarket, traitsOf, type Key, type Traits } from "./wanted.ts";

/** Un raro con precio pedido y cuándo se copió. */
export type Listing = Rare & { at: number };
export type Match = { listing: Listing; div: number; better: boolean }; // better: iguala o supera al tuyo en todo lo útil
/** En divine. `matches` son los que podrían sustituir al tuyo, de más barato a más caro. */
export type Estimate = { matches: Match[] } & (
  | { kind: "none"; seen: number } // seen: anuncios de ese tipo que no llegan
  | { kind: "about" | "at-most"; div: number }
  | { kind: "range"; low: number; high: number } // los vendedores no se ponen de acuerdo
  | { kind: "price"; div: number; high: number; below: Match[]; plus: Key | null } // plus: lo bueno del tuyo que no tiene ninguno de los tres
);

const CLOSE = 0.9; // desde qué parte del tuyo cuenta como sustituto
const AGREE = 1.5; // cuánto pueden separarse tres vendedores que coinciden
const DAY = 24 * 3_600_000;
const WEEK = 7 * DAY;

const idOf = (r: Rare) => JSON.stringify([r.itemClass, r.name, r.base, r.mods.map((m) => m.text).join(", ")]);
/** Copiar otra vez el mismo anuncio actualiza su precio. Los de hace más de una semana ya no valen. */
export const remember = (market: Listing[], rare: Rare, now: number): Listing[] => [...recent(forget(market, rare), now), { ...rare, at: now }];
export const recent = (market: Listing[], now: number): Listing[] => market.filter((l) => now - l.at < WEEK);
/** En una liga los precios cambian de un día para otro. */
export const isStale = (listing: Listing, now: number) => now - listing.at >= DAY;
export const forget = (market: Listing[], rare: Rare): Listing[] => market.filter((l) => idOf(l) !== idOf(rare));

/** null = moneda que no sabemos convertir, o precios sin cargar. */
export function askInDiv({ ask }: Rare, book: PriceBook | null): number | null {
  if (!ask || !book?.exPerDiv) return null;
  if (ask.currency === "divine") return ask.amount;
  if (ask.currency === "exalted") return ask.amount / book.exPerDiv;
  const chaos = ask.currency === "chaos" && chaosInDiv(book);
  return chaos ? ask.amount * chaos : null;
}

/** Lo mínimo que se pide en el buscador, y lo mínimo para contar como sustituto. */
export const atLeast = (value: number) => {
  const step = Number.isInteger(value) ? 1 : 10;
  return Math.ceil(value * CLOSE * step - 1e-9) / step;
};
const reaches = (theirs: Traits, mine: Traits, names: Iterable<string>, part: number) =>
  [...names].every((name) => (theirs.get(name) ?? 0) >= (mine.get(name) ?? 0) * part - 1e-9);

/** Pasos 4 y 5 de CRITERIO.md. Un anuncio peor que el tuyo no cuenta, pida lo que pida. */
export function estimate(mine: Rare, market: Listing[], book: PriceBook | null): Estimate {
  const own = traitsOf(mine);
  const verdict = judge(mine);
  const priced = market.filter((l) => sameMarket(l, mine)).flatMap((listing) => {
    const div = askInDiv(listing, book);
    return div ? [{ listing, div, traits: traitsOf(listing) }] : [];
  });
  const wanted = (verdict?.search ?? []).flatMap((k) => k.traits);
  const matches: Match[] = priced
    .filter(({ traits }) => reaches(traits, own, wanted, CLOSE))
    .map(({ listing, div, traits }) => ({ listing, div, better: reaches(traits, own, own.keys(), 1) }))
    .sort((a, b) => a.div - b.div);

  if (!matches.length) return { kind: "none", seen: priced.length, matches };
  if (matches.length < 3) {
    const better = matches.find((m) => m.better);
    return better ? { kind: "at-most", div: better.div, matches } : { kind: "about", div: matches[0].div, matches };
  }
  const first = matches.findIndex((m, i) => i + 2 < matches.length && matches[i + 2].div <= m.div * AGREE);
  if (first < 0) return { kind: "range", low: matches[0].div, high: matches[2].div, matches };
  const trio = matches.slice(first, first + 3);
  const plus = verdict?.also.find((k) => !trio.some((m) => reaches(traitsOf(m.listing), own, k.traits, CLOSE))) ?? null;
  return { kind: "price", div: trio[0].div, high: trio[2].div, below: matches.slice(0, first), plus, matches };
}
