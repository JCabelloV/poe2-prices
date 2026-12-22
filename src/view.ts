// Estado -> DOM. Todo texto entra con textContent: los nombres vienen del portapapeles y de la red.
import type { PriceBook } from "../core/book.ts";
import { askInDiv, estimate, type Listing } from "../core/compare.ts";
import type { Loaded } from "../core/cached.ts";
import type { League } from "../core/leagues.ts";
import * as say from "../core/messages.ts";
import { REASONS, reviewRares, valueSession, type Line, type Money, type Reason, type Report, type Reviewed, type Session, type Unpriced } from "../core/session.ts";

export type Screen = {
  session: Session;
  canUndo: boolean;
  book: PriceBook | null;
  market: Listing[];
  loading: boolean;
  league: string | null;
  leagues: Loaded<League[]> | null;
  clipboardDown: say.DownReason | null;
  now: number;
};

type Actions = { undo(): void; startOver(): void; retry(): void; listen(): void; chooseLeague(id: string): void };

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const undoButton = $<HTMLButtonElement>("undo");
const startOverButton = $<HTMLButtonElement>("start-over");
const retryButton = $<HTMLButtonElement>("retry");
const leagueSelect = $<HTMLSelectElement>("league");

export function on(actions: Actions) {
  undoButton.addEventListener("click", actions.undo);
  startOverButton.addEventListener("click", actions.startOver);
  retryButton.addEventListener("click", actions.retry);
  $("restart-clipboard").addEventListener("click", actions.listen);
  leagueSelect.addEventListener("change", () => actions.chooseLeague(leagueSelect.value));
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
  $("lines").replaceChildren(...(report?.lines ?? []).map((line) => lineItem(line, book?.exPerDiv ?? 0)));
  const rares = reviewRares(session);
  $("rares").hidden = !rares.length;
  $("rare-lines").replaceChildren(...rares.map((r) => rareItem(r, screen)));
  for (const [reason, group] of groups) fillGroup(group, report?.unpriced.find((g) => g.reason === reason));
  undoButton.disabled = !screen.canUndo;
  startOverButton.disabled = !session.length;
}

function renderTotal({ session, book, loading }: Screen, report: Report | null) {
  const priced = report && book?.exPerDiv != null;
  const [main, other] = priced ? say.bySize(report.total) : [loading ? "Cargando…" : "Sin precios", ""];
  setText("total", main);
  setText("total-other", other);
  setText("doubtful", priced ? say.doubtfulText(report.doubtful) : say.waitingText(session.filter((r) => r.kind !== "rare").length));
  $("doubtful").classList.toggle("warn", Boolean(report?.doubtful.div));
}

let shown = 0;

const inBoth = (div: number, book: PriceBook | null): Money => ({ div, ex: div * (book?.exPerDiv ?? 0) });

function renderLast({ session, book, loading, market }: Screen) {
  const last = session.at(-1);
  const report = last && book && valueSession([last], book);
  const line = report?.lines[0];
  const group = report?.unpriced[0];
  const verdict = last && reviewRares([last])[0]?.verdict;
  const listing = last?.kind === "rare" && last.ask ? last : null;
  const asked = listing && askInDiv(listing, book);
  // El número cambia aunque se copie dos veces lo mismo: así se ve que la segunda también entró.
  setText("last-count", last ? `Última lectura, n.º ${session.length}` : "Última lectura");
  setText("last-name", last ? say.readingText(last) : "Todavía ninguna");
  setText("last-value", !last ? "" : listing ? (asked ? `piden ${say.money(inBoth(asked, book))}` : "sin precio") : verdict ? say.levelText[verdict.level] : line ? say.money(line.value) : group || !loading ? "sin precio" : "cargando…");
  setText("last-note", listing ? say.listingText(asked ? inBoth(asked, book) : null, market.filter((l) => l.itemClass === listing.itemClass).length) : verdict ? say.verdictText(verdict) : group ? say.reasonText[group.reason] : (line?.doubts ?? []).map((d) => say.doubtText(d, book?.exPerDiv ?? 0)).join(". "));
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

function lineItem(line: Line, exPerDiv: number): HTMLElement {
  const item = el("li");
  const row = el("p", "row");
  row.append(itemName(say.quantity(line.qty, say.withBase(line.name, line.base))), " ", el("span", "value", say.money(line.value)));
  item.append(row);
  const detail = [line.qty > 1 && `${say.money(line.unit)} cada uno`, say.copiesText(line.copies)].filter(Boolean).join(", ");
  if (detail) item.append(el("p", "quiet", detail));
  item.append(...line.doubts.map((d) => el("p", "warn", say.doubtText(d, exPerDiv))));
  return item;
}

function rareItem({ rare, copies, verdict }: Reviewed, { market, book }: Screen): HTMLElement {
  const item = el("li");
  const row = el("p", "row");
  const price = estimate(rare, market, book);
  const money = (div: number) => inBoth(div, book);
  const value = price.state === "ready" ? el("span", "value", say.rangeText(money(price.low), money(price.high))) : el("span", `value ${verdict.level}`, say.levelText[verdict.level]);
  row.append(itemName(say.withBase(rare.name, rare.base)), " ", value);
  item.append(row, el("p", "quiet", [say.verdictText(verdict), say.copiesText(copies)].filter(Boolean).join(". ")));
  if (price.state === "ready") {
    item.append(el("p", "ask", say.estimateText(price)), list(price.matches.slice(0, 3).map((m) => say.matchText(m.listing.name, money(m.div), m.similarity))));
  } else {
    if (verdict.search.length) item.append(el("p", "ask", "Marca solo esto en el buscador:"), list(verdict.search.map(say.modText)));
    if (verdict.also.length) item.append(el("p", "quiet", `También ayuda: ${say.modsText(verdict.also)}`));
    if (verdict.rest.length) item.append(el("p", "quiet", `No suma: ${say.modsText(verdict.rest)}`));
    item.append(el("p", "ask", say.estimateText(price)));
  }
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
