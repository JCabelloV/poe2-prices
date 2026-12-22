// Reúne las 22 categorías en un PriceBook.
import { loadCached, type Problem, type Resource } from "./cached.ts";
import { stackKey, parseOverview, type Quote } from "./quotes.ts";

export const STACK_TYPES = ["Currency", "Fragments", "Abyss", "UncutGems", "LineageSupportGems", "Essences", "SoulCores", "Idols", "Runes", "Ritual", "Expedition", "Delirium", "Breach", "Verisium"] as const;
export const UNIQUE_TYPES = ["UniqueWeapons", "UniqueArmours", "UniqueAccessories", "UniqueFlasks", "UniqueCharms", "UniqueJewels", "UniqueSanctumRelics", "UniqueTablets"] as const;
export type SourceType = (typeof STACK_TYPES)[number] | (typeof UNIQUE_TYPES)[number];

export type SourceStatus =
  | { type: SourceType; state: "fresh" }
  | { type: SourceType; state: "old"; at: number; problem: Problem }
  | { type: SourceType; state: "missing"; problem: Problem };

export type PriceBook = {
  exPerDiv: number | null; // null solo si no se ha cargado ninguna categoría
  quotes: ReadonlyMap<string, Quote>;
  uniqueNames: ReadonlySet<string>; // para distinguir "otra base" de "no lo tiene"
  sources: SourceStatus[];
};

/** `resourceOf` pertenece a una sola liga. Nunca rechaza: lo que falla queda contado en `sources`. */
export async function loadBook(resourceOf: (type: SourceType) => Resource): Promise<PriceBook> {
  const types = [...STACK_TYPES, ...UNIQUE_TYPES];
  const loaded = await Promise.all(types.map(async (type) => ({ type, ...(await loadCached(resourceOf(type), parseOverview)) })));
  const overviews = loaded.flatMap((l) => (l.state === "missing" ? [] : [l.value]));
  const quotes = new Map(overviews.flatMap((o) => [...o.quotes]));
  return {
    exPerDiv: overviews[0]?.exPerDiv ?? null, // Currency va primero; el cambio varía < 1 % entre categorías
    quotes,
    uniqueNames: new Set([...quotes.keys()].filter((k) => k.includes("|")).map((k) => k.split("|")[0])),
    sources: loaded,
  };
}

export const chaosInDiv = (book: PriceBook): number | null => book.quotes.get(stackKey("Chaos Orb"))?.div ?? null;
