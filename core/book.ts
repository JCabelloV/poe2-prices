// Reúne las 22 categorías en un PriceBook. Decide caché, red y qué hacer cuando fallan.
import { parseOverview, type Overview, type Quote } from "./quotes.ts";

export const STACK_TYPES = ["Currency", "Fragments", "Abyss", "UncutGems", "LineageSupportGems", "Essences", "SoulCores", "Idols", "Runes", "Ritual", "Expedition", "Delirium", "Breach", "Verisium"] as const;
export const UNIQUE_TYPES = ["UniqueWeapons", "UniqueArmours", "UniqueAccessories", "UniqueFlasks", "UniqueCharms", "UniqueJewels", "UniqueSanctumRelics", "UniqueTablets"] as const;
export type SourceType = (typeof STACK_TYPES)[number] | (typeof UNIQUE_TYPES)[number];

export const MAX_AGE = 3_600_000;

export type Problem = "network" | "empty" | "invalid";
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

/** Lo que el núcleo necesita de fuera. Cada `Ports` pertenece a una sola liga. */
export type Ports = {
  now(): number;
  download(type: SourceType): Promise<unknown>; // rechaza si no hay red o el HTTP no es 200
  readCache(type: SourceType): Promise<unknown>; // lo que se guardó, o null
  writeCache(type: SourceType, snapshot: { at: number; data: unknown }): Promise<void>;
};

/** Nunca rechaza: lo que falla queda contado en `sources`. */
export async function loadBook(ports: Ports): Promise<PriceBook> {
  const loaded = await Promise.all([...STACK_TYPES, ...UNIQUE_TYPES].map((type) => loadSource(type, ports)));
  const overviews = loaded.flatMap((l) => l.overview ?? []);
  const quotes = new Map(overviews.flatMap((o) => [...o.quotes]));
  return {
    exPerDiv: overviews[0]?.exPerDiv ?? null, // Currency va primero; el cambio varía < 1 % entre categorías
    quotes,
    uniqueNames: new Set([...quotes.keys()].filter((k) => k.includes("|")).map((k) => k.split("|")[0])),
    sources: loaded.map((l) => l.status),
  };
}

async function loadSource(type: SourceType, ports: Ports): Promise<{ status: SourceStatus; overview?: Overview }> {
  const usable = await readCached(type, ports);
  const age = usable ? ports.now() - usable.at : Infinity;
  if (usable && age >= 0 && age < MAX_AGE) return { status: { type, state: "fresh" }, overview: usable.overview };

  const fetched = await download(type, ports);
  if (typeof fetched === "object") return { status: { type, state: "fresh" }, overview: fetched };
  return usable
    ? { status: { type, state: "old", at: usable.at, problem: fetched }, overview: usable.overview }
    : { status: { type, state: "missing", problem: fetched } };
}

async function readCached(type: SourceType, ports: Ports): Promise<{ at: number; overview: Overview } | null> {
  const entry = (await ports.readCache(type).catch(() => null)) as { at?: unknown; data?: unknown } | null;
  if (typeof entry?.at !== "number") return null;
  const overview = parseOverview(entry.data);
  return typeof overview === "object" ? { at: entry.at, overview } : null;
}

async function download(type: SourceType, ports: Ports): Promise<Overview | Problem> {
  let data: unknown;
  try {
    data = await ports.download(type);
  } catch {
    return "network";
  }
  const overview = parseOverview(data);
  // Una respuesta vacía o rota no pisa la caché buena.
  // Si el disco falla, el precio sigue valiendo: solo se volverá a descargar antes.
  if (typeof overview === "object") await ports.writeCache(type, { at: ports.now(), data }).catch(() => {});
  return overview;
}
