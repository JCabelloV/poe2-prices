// Caché de una hora con red detrás. Decide qué usar cuando la red o el disco fallan.
export const MAX_AGE = 3_600_000;

export type Problem = "network" | "empty" | "invalid";
export type Snapshot = { at: number; data: unknown };
/** Un recurso remoto y el sitio donde se guarda su última copia buena. */
export type Resource = {
  now(): number;
  download(): Promise<unknown>; // rechaza si no hay red o el HTTP no es 200
  readCache(): Promise<unknown>; // lo que se guardó, o null
  writeCache(snapshot: Snapshot): Promise<void>;
};
export type Loaded<T> =
  | { state: "fresh"; value: T }
  | { state: "old"; value: T; at: number; problem: Problem }
  | { state: "missing"; problem: Problem };
/** Nunca lanza: los datos vienen de la red o del disco. */
export type Parse<T extends object> = (data: unknown) => T | "empty" | "invalid";

/** Nunca rechaza. */
export async function loadCached<T extends object>(resource: Resource, parse: Parse<T>): Promise<Loaded<T>> {
  const usable = await readCached(resource, parse);
  const age = usable ? resource.now() - usable.at : Infinity;
  if (usable && age >= 0 && age < MAX_AGE) return { state: "fresh", value: usable.value };

  const fetched = await download(resource, parse);
  if (typeof fetched === "object") return { state: "fresh", value: fetched };
  return usable ? { state: "old", ...usable, problem: fetched } : { state: "missing", problem: fetched };
}

async function readCached<T extends object>(resource: Resource, parse: Parse<T>): Promise<{ at: number; value: T } | null> {
  const entry = (await resource.readCache().catch(() => null)) as { at?: unknown; data?: unknown } | null;
  if (typeof entry?.at !== "number") return null;
  const value = parse(entry.data);
  return typeof value === "object" ? { at: entry.at, value } : null;
}

async function download<T extends object>(resource: Resource, parse: Parse<T>): Promise<T | Problem> {
  let data: unknown;
  try {
    data = await resource.download();
  } catch {
    return "network";
  }
  const value = parse(data);
  // Una respuesta vacía o rota no pisa la caché buena.
  // Si el disco falla, el dato sigue valiendo: solo se volverá a descargar antes.
  if (typeof value === "object") await resource.writeCache({ at: resource.now(), data }).catch(() => {});
  return value;
}
