// Lista de ligas de poe.ninja. La primera es la liga temporal en curso.
import { loadCached, type Loaded, type Resource } from "./cached.ts";

export type League = { id: string; name: string };

/** Nunca rechaza. */
export const loadLeagues = (resource: Resource): Promise<Loaded<League[]>> => loadCached(resource, parseLeagues);

function parseLeagues(data: unknown): League[] | "empty" | "invalid" {
  if (!Array.isArray(data)) return "invalid";
  if (!data.length) return "empty";
  const leagues = data.flatMap((l) => (l && typeof l.id === "string" && l.id && typeof l.name === "string" && l.name ? [{ id: l.id, name: l.name }] : []));
  return leagues.length ? leagues : "invalid";
}
