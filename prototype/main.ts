// PROTOTIPO DESECHABLE. Responde a una pregunta: ¿es cómodo copiar objeto por objeto?
// Uso: npm start [-- "Nombre de la liga"]
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const API = "https://poe.ninja/poe2/api/economy";
const CACHE = join(import.meta.dirname, ".cache");
const LOG = join(import.meta.dirname, "sesiones.jsonl");
const HOUR = 3_600_000;
const EXCHANGE = ["Currency", "Fragments", "Abyss", "UncutGems", "LineageSupportGems", "Essences", "SoulCores", "Idols", "Runes", "Ritual", "Expedition", "Delirium", "Breach", "Verisium"];
const UNIQUES = ["UniqueWeapons", "UniqueArmours", "UniqueAccessories", "UniqueFlasks", "UniqueCharms", "UniqueJewels", "UniqueSanctumRelics", "UniqueTablets"];

type Parsed =
  | { kind: "item"; key: string; label: string; qty: number }
  | { kind: "skip"; label: string; reason: string }
  | { kind: "not-item" };
type Entry = { at: number; label: string; qty: number; div: number | null; note: string };

// --- Precios ---------------------------------------------------------------

async function cached(name: string, url: string): Promise<any> {
  const file = join(CACHE, encodeURIComponent(name) + ".json");
  let old: { at: number; data: any } | undefined;
  try { old = JSON.parse(readFileSync(file, "utf8")); } catch {}
  if (old && Date.now() - old.at < HOUR) return old.data;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    writeFileSync(file, JSON.stringify({ at: Date.now(), data }));
    return data;
  } catch (e) {
    if (!old) throw new Error(`${name}: ${(e as Error).message}`);
    console.log(`⚠ ${name}: ${(e as Error).message}. Uso precios de hace ${Math.round((Date.now() - old.at) / 60_000)} min.`);
    return old.data;
  }
}

async function loadPrices(league: string) {
  const prices = new Map<string, number>(); // valor en divine
  let exPerDiv = 0;
  const load = async (route: string, type: string) => {
    const d = await cached(`${league}-${type}`, `${API}/${route}/overview?league=${encodeURIComponent(league)}&type=${type}`);
    if (d.core.primary !== "divine") throw new Error(`${type}: esperaba precios en divine y llegan en ${d.core.primary}`);
    if (!d.lines.length) console.log(`⚠ ${type}: poe.ninja no devuelve precios en esta liga.`);
    return d;
  };
  for (const type of EXCHANGE) {
    const d = await load("exchange/current", type);
    if (type === "Currency") exPerDiv = d.core.rates.exalted;
    const names = new Map(d.items.map((i: any) => [i.id, i.name]));
    for (const l of d.lines) prices.set(String(names.get(l.id)), l.primaryValue);
  }
  for (const type of UNIQUES) {
    const d = await load("stash/current/item", type);
    for (const l of d.lines) prices.set(`${l.name}|${l.baseType}`, l.primaryValue);
  }
  return { prices, exPerDiv };
}

// --- Texto del juego -------------------------------------------------------

function parseItem(raw: string): Parsed {
  const text = raw.replace(/\r/g, "").trim();
  const header = text.split("\n--------")[0].split("\n").map((s) => s.trim());
  if (!header[0].startsWith("Item Class:")) {
    return text.includes("\n--------\n")
      ? { kind: "skip", label: header[0].slice(0, 40), reason: "no está en inglés; pon el juego en inglés" }
      : { kind: "not-item" };
  }
  const at = header.findIndex((l) => l.startsWith("Rarity:"));
  const rarity = header[at]?.slice(7).trim();
  const [name, base] = header.slice(at + 1);
  if (at < 0 || !name) return { kind: "skip", label: header[0], reason: "formato desconocido" };
  if (rarity === "Rare" || rarity === "Magic") return { kind: "skip", label: name, reason: `${rarity}, fuera de alcance` };
  if (rarity === "Unique") {
    return base
      ? { kind: "item", key: `${name}|${base}`, label: name, qty: 1 }
      : { kind: "skip", label: name, reason: "único sin identificar" };
  }
  const stack = text.match(/^Stack Size: ([\d.,\s]+)\//m);
  const qty = stack ? Number(stack[1].replace(/\D/g, "")) : 1;
  const level = name.startsWith("Uncut ") && !name.includes("(Level") && text.match(/^Level: (\d+)/m);
  const key = level ? `${name} (Level ${level[1]})` : name;
  return { kind: "item", key, label: key, qty };
}

// --- Terminal --------------------------------------------------------------

mkdirSync(CACHE, { recursive: true });
const league = process.argv[2] ?? (await cached("leagues", `${API}/leagues`))[0].id;
console.log(`Liga: ${league}. Cargando precios...`);
const { prices, exPerDiv } = await loadPrices(league);

let mode: "auto" | "tecla" = "auto";
let entries: Entry[] = [];
const money = (div: number) => (div >= 1 ? `${div.toFixed(2)} div` : `${(div * exPerDiv).toFixed(2)} ex`);
const total = () => entries.reduce((s, e) => s + (e.div ?? 0), 0);

function read(raw: string) {
  const item = parseItem(raw);
  if (item.kind === "not-item") {
    // En automático se calla: puede ser cualquier texto privado que hayas copiado.
    if (mode === "tecla") console.log("  (el portapapeles no contiene un objeto de PoE2)");
    return;
  }
  const unit = item.kind === "item" ? prices.get(item.key) : undefined;
  const qty = item.kind === "item" ? item.qty : 1;
  const note = item.kind === "skip" ? item.reason : unit === undefined ? "sin precio en poe.ninja" : "";
  const e: Entry = { at: Date.now(), label: item.label, qty, div: unit === undefined ? null : unit * qty, note };
  entries.push(e);
  const what = `${qty > 1 ? `${qty}x ` : ""}${e.label}`.padEnd(42);
  console.log(`${String(entries.length).padStart(3)}  ${what} ${(e.div === null ? `- ${note}` : money(e.div)).padEnd(14)} TOTAL ${money(total())}`);
}

function summary() {
  if (!entries.length) return;
  const gaps = entries.slice(1).map((e, i) => (e.at - entries[i].at) / 1000).sort((a, b) => a - b);
  const median = gaps.length ? gaps[Math.floor(gaps.length / 2)] : null;
  const seconds = (entries.at(-1)!.at - entries[0].at) / 1000;
  const unpriced = entries.filter((e) => e.div === null).length;
  console.log(`\n── Resumen (modo ${mode}) ──`);
  console.log(`Total: ${money(total())} = ${(total() * exPerDiv).toFixed(1)} ex`);
  console.log(`Objetos: ${entries.length}, sin precio: ${unpriced}, duración: ${seconds.toFixed(0)} s`);
  if (median !== null) console.log(`Mediana entre copias: ${median.toFixed(1)} s. A ese ritmo, 60 objetos: ${median.toFixed(1)} min`);
  appendFileSync(LOG, JSON.stringify({ end: new Date().toISOString(), league, mode, totalDiv: total(), seconds, median, unpriced, entries }) + "\n");
}

const paste = () => {
  try { return execFileSync("wl-paste", ["--no-newline", "--type", "text"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); }
  catch { return ""; } // portapapeles vacío o sin texto
};

// wl-paste --watch emite al arrancar lo que ya había: se descarta esa primera lectura.
const initial = paste();
const started = Date.now();
let first = true;
let buffer = "";
const watcher = spawn("wl-paste", ["--type", "text", "--watch", "sh", "-c", "cat; printf '\\0'"], { stdio: ["ignore", "pipe", "inherit"] });
watcher.stdout.setEncoding("utf8").on("data", (chunk: string) => {
  buffer += chunk;
  const parts = buffer.split("\0");
  buffer = parts.pop()!;
  for (const p of parts) {
    const stale = first && Date.now() - started < 1000 && p.trim() === initial.trim();
    first = false;
    if (!stale && mode === "auto") read(p);
  }
});
let quitting = false;
watcher.on("error", (e) => console.log(`⚠ wl-paste no arranca: ${e.message}`));
watcher.on("exit", () => { if (!quitting) console.log("⚠ wl-paste --watch se ha cerrado. Usa el modo tecla (m)."); });

const help = () => console.log(mode === "auto"
  ? "\nModo AUTO: en el juego, cursor sobre el objeto y Ctrl+C. No vuelvas a la terminal."
  : "\nModo TECLA: Ctrl+C en el juego y luego espacio en esta terminal.");
console.log(`${prices.size} precios. 1 div = ${exPerDiv} ex`);
console.log("Teclas: [m] cambiar modo  [u] deshacer  [n] resumen y empezar de cero  [q] resumen y salir");
help();

process.stdin.setRawMode?.(true);
process.stdin.setEncoding("utf8").on("data", (keys: string) => {
  for (const k of keys) {
    if (k === " " && mode === "tecla") read(paste());
    else if (k === "u" && entries.length) console.log(`  deshecho: ${entries.pop()!.label}. TOTAL ${money(total())}`);
    else if (k === "m" || k === "n") {
      summary();
      entries = [];
      if (k === "m") mode = mode === "auto" ? "tecla" : "auto";
      help();
    } else if (k === "q" || k === "\x03") {
      quitting = true;
      summary();
      watcher.kill();
      process.exit(0);
    }
  }
});
