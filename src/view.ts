// Estado -> DOM. Todo texto entra con textContent: los nombres vienen del portapapeles y de la red.
import type { PriceBook } from "../core/book.ts";
import { askInDiv, estimate, type Listing } from "../core/compare.ts";
import type { Loaded } from "../core/cached.ts";
import type { League } from "../core/leagues.ts";
import * as say from "../core/messages.ts";
import { moneyOf, REASONS, reviewRares, valueSession, type Line, type Reason, type Report, type Reviewed, type Session, type Unpriced } from "../core/session.ts";

export type Screen = {
  session: Session;
  canUndo: boolean;
  book: PriceBook | null;
  market: Listing[];
  unit: say.Unit;
  loading: boolean;
  league: string | null;
  leagues: Loaded<League[]> | null;
  clipboardDown: say.DownReason | null;
  now: number;
};

type Actions = { undo(): void; startOver(): void; retry(): void; listen(): void; chooseLeague(id: string): void; chooseUnit(unit: say.Unit): void };

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const undoButton = $<HTMLButtonElement>("undo");
const startOverButton = $<HTMLButtonElement>("start-over");
const retryButton = $<HTMLButtonElement>("retry");
const leagueSelect = $<HTMLSelectElement>("league");
const unitSelect = $<HTMLSelectElement>("unit");
unitSelect.append(...Object.entries(say.UNITS).map(([unit, name]) => new Option(name, unit)));

export function on(actions: Actions) {
  undoButton.addEventListener("click", actions.undo);
  startOverButton.addEventListener("click", actions.startOver);
  retryButton.addEventListener("click", actions.retry);
  $("restart-clipboard").addEventListener("click", actions.listen);
  leagueSelect.addEventListener("change", () => actions.chooseLeague(leagueSelect.value));
  unitSelect.addEventListener("change", () => actions.chooseUnit(unitSelect.value as say.Unit));
  document.addEventListener("keydown", (e) => {
    if (!e.ctrlKey || e.shiftKey || e.altKey || e.key.toLowerCase() !== "z") return;
    e.preventDefault();
    actions.undo();
  });
}

export function render(screen: Screen) {
  const { session, book } = screen;
  const report = book && valueSession(session, book);
  renderTotal(screen, report);
  renderLast(screen);
  renderNotices(screen);
  renderLeagues(screen);
  $("empty").hidden = session.length > 0;
  $("lines").replaceChildren(...(report?.lines ?? []).map((line) => lineItem(line, screen)));
  const rares = reviewRares(session);
  $("rares").hidden = !rares.length;
  $("rare-lines").replaceChildren(...rares.map((r) => rareItem(r, screen)));
  for (const [reason, group] of groups) fillGroup(group, report?.unpriced.find((g) => g.reason === reason));
  unitSelect.value = screen.unit;
  undoButton.disabled = !screen.canUndo;
  startOverButton.disabled = !session.length;
}

function renderTotal({ session, book, loading, unit }: Screen, report: Report | null) {
  const priced = report && book?.exPerDiv != null;
  const [main, other] = priced ? say.totalText(report.total, unit) : [loading ? "Cargando…" : "Sin precios", ""];
  setText("total", main);
  setText("total-other", other);
  setText("doubtful", priced ? say.doubtfulText(report.doubtful, unit) : say.waitingText(session.filter((r) => r.kind !== "rare").length));
  $("doubtful").classList.toggle("warn", Boolean(report?.doubtful.div));
}

let shown = 0;

function renderLast({ session, book, loading, market, unit }: Screen) {
  const last = session.at(-1);
  const report = last && book && valueSession([last], book);
  const line = report?.lines[0];
  const group = report?.unpriced[0];
  const own = last && reviewRares([last])[0];
  const price = own && estimate(own.rare, market, book);
  const listing = last?.kind === "rare" && last.ask ? last : null;
  const asked = listing && askInDiv(listing, book);
  const value = () => {
    if (!last) return "";
    if (listing) return asked ? `piden ${say.money(moneyOf(asked, book), unit)}` : "sin precio";
    if (own) return price ? say.money(moneyOf(price.quick, book), unit) : say.noPriceText;
    if (line) return say.money(line.value, unit);
    return group || !loading ? "sin precio" : "cargando…";
  };
  const note = () => {
    if (listing) return say.listingText(asked !== null, market.filter((l) => l.itemClass === listing.itemClass).length);
    if (own) return price ? say.estimateText(price) : say.howToPriceText;
    if (group) return say.reasonText[group.reason];
    return (line?.doubts ?? []).map((d) => say.doubtText(d, book!, unit)).join(". ");
  };
  // El número cambia aunque se copie dos veces lo mismo: así se ve que la segunda también entró.
  setText("last-count", last ? `Última lectura, n.º ${session.length}` : "Última lectura");
  setText("last-name", last ? say.readingText(last) : "Todavía ninguna");
  setText("last-value", value());
  setText("last-note", note());
  $("last-note").classList.toggle("warn", Boolean(line));
  if (session.length > shown && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    $("last").animate([{ backgroundColor: "#3a3d47" }, {}], 700);
  }
  shown = session.length;
}

function renderNotices({ book, leagues, clipboardDown, loading, now }: Screen) {
  $("clipboard-down").hidden = clipboardDown === null;
  setText("clipboard-text", clipboardDown ? say.clipboardText[clipboardDown] : "");

  const sources = book ? say.sourceNotices(book, now) : [];
  if (leagues?.state === "missing") sources.push(say.leaguesText(leagues.problem));
  $("sources-down").hidden = !sources.length;
  if (sources.join() !== [...$("sources").children].map((li) => li.textContent).join()) {
    $("sources").replaceChildren(...sources.map((text) => el("li", "", text)));
  }
  retryButton.disabled = loading;
  retryButton.textContent = loading ? "Cargando…" : "Reintentar";
}

function renderLeagues({ league, leagues }: Screen) {
  const known = leagues && leagues.state !== "missing" ? leagues.value : [];
  const options = league === null || known.some((l) => l.id === league) ? known : [{ id: league, name: league }, ...known];
  // Rehacer las opciones cerraría el desplegable si está abierto.
  if (options.map((l) => l.id).join("|") !== [...leagueSelect.options].map((o) => o.value).join("|")) {
    leagueSelect.replaceChildren(...options.map((l) => new Option(l.name, l.id)));
  }
  $("league-label").hidden = !options.length;
  if (league !== null) leagueSelect.value = league;
}

function lineItem(line: Line, { book, unit }: Screen): HTMLElement {
  const item = el("li");
  const row = el("p", "row");
  row.append(itemName(say.quantity(line.qty, say.withBase(line.name, line.base))), " ", el("span", "value", say.money(line.value, unit)));
  item.append(row);
  const detail = [line.qty > 1 && `${say.money(line.unit, unit)} cada uno`, say.copiesText(line.copies)].filter(Boolean).join(", ");
  if (detail) item.append(el("p", "quiet", detail));
  item.append(...line.doubts.map((d) => el("p", "warn", say.doubtText(d, book!, unit))));
  return item;
}

function rareItem({ rare, copies, verdict }: Reviewed, { market, book, unit }: Screen): HTMLElement {
  const item = el("li");
  const row = el("p", "row");
  const price = estimate(rare, market, book);
  const money = (div: number) => moneyOf(div, book);
  row.append(itemName(say.withBase(rare.name, rare.base)), " ",
    price ? el("span", "value", say.money(money(price.quick), unit)) : el("span", "value pending", say.noPriceText));
  item.append(row);
  if (price) {
    item.append(el("p", "ask", say.estimateText(price)), el("p", "quiet", say.askedText(money(price.low), money(price.high), price.matches.length, unit)), list(price.matches.slice(0, 3).map((m) => say.matchText(m.listing.name, money(m.div), m.similarity, unit))));
  } else item.append(el("p", "ask", say.howToPriceText));
  if (verdict.search.length) item.append(el("p", "ask", "Marca solo esto en el buscador:"), list(verdict.search.map(say.modText)));
  if (verdict.also.length) item.append(el("p", "quiet", `También ayuda: ${say.modsText(verdict.also)}`));
  if (verdict.rest.length) item.append(el("p", "quiet", `No suma: ${say.modsText(verdict.rest)}`));
  item.append(el("p", "quiet", [say.verdictText(verdict, rare.detailed), say.copiesText(copies)].filter(Boolean).join(". ")));
  return item;
}

function list(texts: string[]): HTMLElement {
  const root = el("ul", "search");
  root.append(...texts.map((text) => el("li", "", text)));
  return root;
}

// Un <details> fijo por motivo: al repintar solo cambia su contenido, así que sigue abierto si lo estaba.
type Group = { root: HTMLElement; count: HTMLElement; items: HTMLElement };
const groups = new Map<Reason, Group>(REASONS.map((reason) => {
  const root = el("details");
  const summary = el("summary");
  const count = el("span", "count");
  const items = el("ul");
  summary.append(count, " ", el("span", "", say.reasonText[reason]));
  root.append(summary, items);
  $("unpriced").append(root);
  return [reason, { root, count, items }];
}));

function fillGroup({ root, count, items }: Group, group: Unpriced | undefined) {
  root.hidden = !group;
  count.textContent = String(group?.count ?? "");
  items.replaceChildren(...(group?.items ?? []).map((i) => {
    const item = el("li");
    item.append(i.label === null ? say.unreadableText : itemName(say.quantity(i.qty, i.label)));
    if (i.copies > 1) item.append(" ", el("span", "quiet", say.copiesText(i.copies)));
    return item;
  }));
}

// El juego está en inglés: `lang` hace que un lector de pantalla lo pronuncie bien.
function itemName(text: string): HTMLElement {
  const name = el("span", "name", text);
  name.lang = "en";
  return name;
}

function el(tag: string, className = "", text = ""): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

// Solo escribe si cambia: tocar una región aria-live haría que se leyera otra vez.
function setText(id: string, text: string) {
  const node = $(id);
  if (node.textContent !== text) node.textContent = text;
}
