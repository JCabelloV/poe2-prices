// Lo que la ventana pide a Rust. Es el único módulo que conoce Tauri.
import { recent, type Listing } from "../core/compare.ts";
import { Channel, invoke } from "@tauri-apps/api/core";
import { STACK_TYPES, type SourceType } from "../core/book.ts";
import type { Resource } from "../core/cached.ts";
import type { DownReason } from "../core/messages.ts";

export type ClipboardEvent = { kind: "text"; text: string } | { kind: "down"; reason: DownReason };

/** Sustituye a la escucha anterior, si la había. */
export function watchClipboard(onEvent: (event: ClipboardEvent) => void): void {
  invoke("watch_clipboard", { onEvent: new Channel(onEvent) }).catch(() => onEvent({ kind: "down", reason: "stopped" }));
}

const API = "https://poe.ninja/poe2/api/economy";

const resource = (key: string, url: string): Resource => ({
  now: Date.now,
  download: () => invoke("fetch_json", { url }),
  readCache: () => invoke("read_cache", { key }),
  writeCache: (value) => invoke("write_cache", { key, value }),
});

export const leaguesResource = resource("leagues", `${API}/leagues`);

export function pricesResource(league: string, type: SourceType): Resource {
  const route = (STACK_TYPES as readonly string[]).includes(type) ? "exchange/current" : "stash/current/item";
  return resource(`${league}-${type}`, `${API}/${route}/overview?${new URLSearchParams({ league, type })}`);
}

// Los anuncios que copia el jugador, por liga. Solo salen de aquí al borrarlos o al caducar.
const marketKey = (league: string | null) => `market-1:${league ?? ""}`;
export function readMarket(league: string | null): Listing[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(marketKey(league)) ?? "[]");
    return Array.isArray(saved) ? recent(saved, Date.now()) : [];
  } catch {
    return [];
  }
}
export const writeMarket = (league: string | null, market: Listing[]) => localStorage.setItem(marketKey(league), JSON.stringify(market));
