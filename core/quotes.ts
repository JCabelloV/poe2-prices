// Respuesta de poe.ninja -> Quote[]. Única puerta de entrada de datos externos: nunca lanza.

export type Market = { kind: "ads"; count: number } | { kind: "units"; count: number };
/** Hechos del mercado. Si el precio es dudoso o no lo decide doubts.ts. */
export type Quote = { div: number; market: Market; weekLow: number | null };
export type Overview = { exPerDiv: number; quotes: Map<string, Quote> };

export const stackKey = (name: string) => name;
export const uniqueKey = (name: string, base: string) => `${name}|${base}`;

type Json = Record<string, unknown>;
const object = (v: unknown): Json => (typeof v === "object" && v !== null ? (v as Json) : {});
const positive = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
const text = (v: unknown): v is string => typeof v === "string" && v !== "";

/** `data` viene de la red o del disco: aquí se comprueba todo lo que se usa. */
export function parseOverview(data: unknown): Overview | "empty" | "invalid" {
  const { core, lines, items } = object(data);
  if (!Array.isArray(lines)) return "invalid";
  if (!lines.length) return "empty";
  // Las ligas con mucho comercio cotizan en divine; las demás, como Standard, en exalted.
  const { primary, rates } = object(core);
  const { exalted, divine } = object(rates);
  const divPerUnit = primary === "divine" ? 1 : primary === "exalted" ? divine : null;
  const exPerDiv = primary === "divine" ? exalted : positive(divine) ? 1 / divine : null;
  if (!positive(divPerUnit) || !positive(exPerDiv)) return "invalid";

  // Solo las respuestas de intercambio traen `items`, con los nombres aparte.
  const names = Array.isArray(items) ? new Map(items.map(object).map((i) => [i.id, i.name])) : null;
  const quotes = new Map<string, Quote>();
  for (const line of lines.map(object)) {
    const price = line.primaryValue;
    if (!positive(price)) continue;
    const div = price * divPerUnit;
    const name = names ? names.get(line.id) : line.name;
    const activity = names ? line.volumePrimaryValue : line.listingCount;
    // Sin dato de actividad se cuenta como 0: el precio vale, pero saldrá con aviso.
    const count = positive(activity) ? activity : 0;
    if (!text(name)) continue;
    if (names) {
      quotes.set(stackKey(name), { div, market: { kind: "units", count: count / price }, weekLow: weekLow(div, line.sparkline) });
    } else if (text(line.baseType)) {
      quotes.set(uniqueKey(name, line.baseType), { div, market: { kind: "ads", count }, weekLow: weekLow(div, line.sparkLine) });
    }
  }
  return quotes.size ? { exPerDiv, quotes } : "invalid";
}

// La serie trae cambios en % desde su primer día, con null en los días sin datos. El último punto es hoy.
function weekLow(div: number, sparkline: unknown): number | null {
  const { data } = object(sparkline);
  if (!Array.isArray(data) || typeof data.at(-1) !== "number") return null;
  const levels = data.filter((p) => typeof p === "number").map((p) => 1 + p / 100).filter(positive);
  const today = 1 + data.at(-1) / 100;
  return positive(today) ? div * (Math.min(...levels) / today) : null;
}
