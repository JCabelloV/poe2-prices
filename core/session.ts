// La sesión guarda lecturas, no precios. valueSession() las valora con el PriceBook que haya.
import { chaosInDiv, STACK_TYPES, type PriceBook } from "./book.ts";
import { parseItem, type Rare, type Reading, type Unpriceable } from "./item.ts";
import { doubtsAbout, type Doubt } from "./doubts.ts";
import { stackKey, uniqueKey } from "./quotes.ts";
import { judge, type Verdict } from "./wanted.ts";

export type Session = readonly Reading[];
export const EMPTY: Session = [];

/** Devuelve la misma sesión si `raw` no es un objeto. */
export function add(session: Session, raw: string): Session {
  const reading = parseItem(raw);
  return reading ? [...session, reading] : session;
}

export type Reason = Unpriceable | "source-down" | "other-base" | "not-listed" | "no-rules";
export type Money = { div: number; ex: number; chaos: number }; // ex y chaos son 0 si no se sabe el cambio
export function moneyOf(div: number, book: PriceBook | null): Money {
  const chaos = book && chaosInDiv(book);
  return { div, ex: div * (book?.exPerDiv ?? 0), chaos: chaos ? div / chaos : 0 };
}
export type Line = { name: string; base: string | null; copies: number; qty: number; unit: Money; value: Money; doubts: Doubt[] };
type Aside = { label: string | null; copies: number; qty: number };
export type Unpriced = { reason: Reason; count: number; items: Aside[] };
export type Report = {
  lines: Line[]; // un objeto por línea, de más a menos valor
  unpriced: Unpriced[]; // solo grupos con algo dentro, primero los que el jugador puede arreglar
  total: Money;
  doubtful: Money; // parte de `total` que viene de líneas con dudas
};

export const REASONS: Reason[] = ["coin", "source-down", "unreadable", "unidentified", "other-base", "not-listed", "no-details", "no-rules", "magic"];

export type Reviewed = { rare: Rare; copies: number; verdict: Verdict };
const LEVELS = ["high", "look", "cheap"];

/** Tus raros, sin los anuncios. No depende de los precios. De más a menos prometedor. */
export function reviewRares(session: Session): Reviewed[] {
  const rares = new Map<string, Reviewed>();
  for (const r of session) {
    const verdict = r.kind === "rare" && !r.ask ? judge(r.itemClass, r.mods) : null;
    if (r.kind !== "rare" || !verdict) continue;
    const key = JSON.stringify(r);
    rares.set(key, { rare: r, copies: (rares.get(key)?.copies ?? 0) + 1, verdict });
  }
  return [...rares.values()].sort((a, b) => LEVELS.indexOf(a.verdict.level) - LEVELS.indexOf(b.verdict.level));
}

export function valueSession(session: Session, book: PriceBook): Report {
  const money = (div: number) => moneyOf(div, book);
  const lines = new Map<string, Line>();
  const groups = new Map<Reason, Map<string | null, Aside>>();
  const setAside = (reason: Reason, label: string | null, qty = 1) => {
    const group = groups.get(reason) ?? new Map<string | null, Aside>();
    const before = group.get(label);
    groups.set(reason, group.set(label, { label, copies: (before?.copies ?? 0) + 1, qty: (before?.qty ?? 0) + qty }));
  };

  for (const r of session) {
    if (r.kind === "unpriceable") {
      setAside(r.reason, r.label);
      continue;
    }
    if (r.kind === "rare") {
      if (!r.ask && !judge(r.itemClass, r.mods)) setAside("no-rules", `${r.name} (${r.base})`);
      continue;
    }
    const key = r.kind === "unique" ? uniqueKey(r.name, r.base) : stackKey(r.name);
    const quote = book.quotes.get(key);
    if (!quote) {
      if (r.kind === "unique") setAside(book.uniqueNames.has(r.name) ? "other-base" : missingReason("unique", book), `${r.name} (${r.base})`);
      else setAside(missingReason("stack", book), r.name, r.qty);
      continue;
    }
    const before = lines.get(key);
    const qty = (before?.qty ?? 0) + (r.kind === "stack" ? r.qty : 1);
    lines.set(key, {
      name: r.name,
      base: r.kind === "unique" ? r.base : null,
      copies: (before?.copies ?? 0) + 1,
      qty,
      unit: money(quote.div),
      value: money(quote.div * qty),
      doubts: doubtsAbout(quote, qty),
    });
  }

  const sorted = [...lines.values()].sort((a, b) => b.value.div - a.value.div);
  const sum = (some: Line[]) => money(some.reduce((s, l) => s + l.value.div, 0));
  return {
    lines: sorted,
    unpriced: REASONS.flatMap((reason) => {
      const items = [...(groups.get(reason)?.values() ?? [])];
      return items.length ? [{ reason, count: items.reduce((n, i) => n + i.copies, 0), items }] : [];
    }),
    total: sum(sorted),
    doubtful: sum(sorted.filter((l) => l.doubts.length)),
  };
}

// "poe.ninja no lo tiene" solo es cierto si se cargaron todas las categorías donde podría estar.
function missingReason(kind: "stack" | "unique", book: PriceBook): Reason {
  const isStack = (type: string) => (STACK_TYPES as readonly string[]).includes(type);
  const down = book.sources.some((s) => s.state === "missing" && isStack(s.type) === (kind === "stack"));
  return down ? "source-down" : "not-listed";
}
