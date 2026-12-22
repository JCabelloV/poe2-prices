// Dueño del estado. Cada cambio termina en paint().
import { loadBook, type PriceBook } from "../core/book.ts";
import type { Loaded } from "../core/cached.ts";
import { loadLeagues, type League } from "../core/leagues.ts";
import type { DownReason } from "../core/messages.ts";
import { add, EMPTY, type Session } from "../core/session.ts";
import { leaguesResource, pricesResource, watchClipboard, type ClipboardEvent } from "./platform.ts";
import { on, render } from "./view.ts";

/** Cada cuánto se revisa la caché al copiar. Solo se descarga lo que ya tenga más de una hora. */
const RECHECK = 5 * 60_000;

const state = {
  history: [EMPTY] as Session[], // la última es la actual; deshacer quita una
  book: null as PriceBook | null, // null hasta la primera carga de esta liga
  loadedAt: 0,
  loads: new Map<string, Promise<PriceBook>>(), // cargas en curso, por liga
  league: localStorage.getItem("league"),
  leagues: null as Loaded<League[]> | null, // null mientras se carga la lista
  clipboardDown: null as DownReason | null, // null = escuchando
};

const session = () => state.history.at(-1)!;

function paint() {
  render({
    session: session(),
    canUndo: state.history.length > 1,
    book: state.book,
    loading: state.leagues === null || state.loads.has(state.league ?? ""),
    league: state.league,
    leagues: state.leagues,
    clipboardDown: state.clipboardDown,
    now: Date.now(),
  });
}

async function loadPrices() {
  const { league } = state;
  if (league === null) return;
  let load = state.loads.get(league);
  if (!load) {
    load = loadBook((type) => pricesResource(league, type)).finally(() => state.loads.delete(league));
    state.loads.set(league, load);
  }
  paint();
  const book = await load;
  // Si mientras tanto se eligió otra liga, estos precios ya no valen.
  if (state.league === league) {
    state.book = book;
    state.loadedAt = Date.now();
  }
  paint();
}

async function loadLeagueList() {
  state.leagues = null;
  paint();
  const leagues = await loadLeagues(leaguesResource);
  state.leagues = leagues;
  const gone = leagues.state === "fresh" && !leagues.value.some((l) => l.id === state.league);
  if (leagues.state !== "missing" && (state.league === null || gone)) chooseLeague(leagues.value[0].id);
  else paint();
}

function chooseLeague(id: string) {
  state.league = id;
  localStorage.setItem("league", id);
  state.book = null;
  void loadPrices();
}

function reload() {
  if (state.leagues?.state === "missing") void loadLeagueList();
  void loadPrices();
}

function change(next: Session) {
  if (next === session()) return;
  state.history.push(next);
  paint();
}

function onClipboard(event: ClipboardEvent) {
  if (event.kind === "down") {
    state.clipboardDown = event.reason;
    paint();
    return;
  }
  const before = session();
  change(add(before, event.text));
  if (session() !== before && Date.now() - state.loadedAt >= RECHECK) reload();
}

function listen() {
  state.clipboardDown = null;
  watchClipboard(onClipboard);
  paint();
}

on({
  undo() {
    if (state.history.length > 1) state.history.pop();
    paint();
  },
  startOver: () => change(EMPTY),
  retry: reload,
  listen,
  chooseLeague,
});
listen();
void loadLeagueList();
void loadPrices();
