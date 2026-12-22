// Uso: npm run demo [-- carpeta con respuestas de poe.ninja]. Sin red. Por defecto, la caché del prototipo.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { loadBook, type SourceType } from "./book.ts";
import type { Resource } from "./cached.ts";
import { both, doubtText, money, reasonText, sourceNotices } from "./messages.ts";
import { add, EMPTY, valueSession } from "./session.ts";

const dir = process.argv[2] ?? join(import.meta.dirname, "../prototype/.cache");
const read = async (type: string) => JSON.parse(await readFile(join(dir, `${encodeURIComponent(`Conquerors of Wraeclast-${type}`)}.json`), "utf8"));
const now = (await read("Currency")).at + 600_000;
const offline = (at: number) => (type: SourceType): Resource => ({ now: () => at, download: () => Promise.reject(new Error("sin red")), readCache: () => read(type), writeCache: async () => {} });
const captures: { origin: string; raw: string }[] = JSON.parse(await readFile(join(import.meta.dirname, "captures.json"), "utf8"));

async function show(title: string, raws: string[], at = now) {
  const book = await loadBook(offline(at));
  const report = valueSession(raws.reduce(add, EMPTY), book);
  console.log(`\n=== ${title} ===`);
  for (const n of sourceNotices(book, at)) console.log(`! ${n}`);
  for (const l of report.lines) {
    console.log(`${money(l.value).padStart(10)}  ${l.qty > 1 ? `${l.qty} x ` : ""}${l.name}${l.base ? ` (${l.base})` : ""}${l.copies > 1 ? `  [${l.copies} copias]` : ""}`);
    for (const d of l.doubts) console.log(`            ! ${doubtText(d, book.exPerDiv ?? 0)}`);
  }
  for (const g of report.unpriced) {
    console.log(`${String(g.count).padStart(4)} sin precio. ${reasonText[g.reason]}`);
    const labels = g.items.flatMap((i) => (i.label ? [i.qty > 1 ? `${i.label} x${i.qty}` : i.label] : []));
    if (labels.length) console.log(`     ${labels.join(", ")}`);
  }
  console.log(`TOTAL ${both(report.total)}${report.doubtful.div ? `, de los que ${money(report.doubtful)} son dudosos` : ""}`);
}

await show("Las 36 capturas", captures.map((c) => c.raw));
await show("Sesión real (29)", captures.filter((c) => c.origin === "sesion-real").map((c) => c.raw));
await show("Sin red, 5 horas después", captures.slice(12, 15).map((c) => c.raw), now + 5 * 3_600_000);
