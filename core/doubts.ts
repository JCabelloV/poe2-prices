// Cuándo dudar de un precio. Los umbrales están medidos; ver DESIGN.md, "Fiabilidad".
import type { Quote } from "./quotes.ts";

export type Doubt =
  | { kind: "few-ads"; ads: number }
  | { kind: "few-trades"; units: number }
  | { kind: "more-than-market"; units: number }
  | { kind: "spike"; weekLowDiv: number };

const MIN_ADS = 20;
const MIN_UNITS = 10;
const SPIKE = 3;

export function doubtsAbout({ div, market, weekLow }: Quote, qty: number): Doubt[] {
  const doubts: Doubt[] = [];
  if (market.kind === "ads") {
    if (market.count < MIN_ADS) doubts.push({ kind: "few-ads", ads: market.count });
  } else if (market.count < MIN_UNITS) doubts.push({ kind: "few-trades", units: market.count });
  else if (market.count < qty) doubts.push({ kind: "more-than-market", units: market.count });
  // Solo subidas: las bajadas fuertes son lo normal en la liga y apenas anticipan otro salto.
  if (weekLow !== null && div / weekLow >= SPIKE) doubts.push({ kind: "spike", weekLowDiv: weekLow });
  return doubts;
}
